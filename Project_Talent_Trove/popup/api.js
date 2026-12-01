// =============================================================================
// api.js — Django ATS HTTP istemcisi (JWT + iş / süreç / depo)
// =============================================================================
// Popup’ın backend ile konuştuğu tek HTTP katmanı. config.apiUrl kullanır.
//
// İçerik / görev:
// - Oturum: ensureValidSession, fetchSessionCompany, handleAuthExpired,
//   throwIfAuthExpired / throwIfCompanyRequired.
// - Aday: saveCandidate (URL check_only + üzerine yaz onayı + token yenileme),
//   fetchDepotReviewModel, fetchSavedDepotIndex / fetchSavedProfileUrlSet /
//   lookupDepotProfiles.
// - İşe alım: fetchCandidatePipeline, startCandidatePipeline,
//   undo/updateCandidatePipeline, fetchPipelineCandidates / fetchPipelineLedger.
// - Pozisyonlar: fetchJobsList, createJob, updateJobRequirements, deleteJob,
//   fetchJobDetail, assignJobCandidates.
//
// UI çizmez; hata kodlarını (AUTH_EXPIRED, COMPANY_REQUIRED, EMPLOYEE_EXISTS)
// çağıran katmana fırlatır. dialogs.askOverwrite save yolunda kullanılır.
// =============================================================================

// Backend JSON yanıtından kullanıcıya gösterilecek hata metnini üretir:
// data.message doluysa onu, değilse verilen fallback’i döner.
// Kullanım: api.js (saveCandidate 400/genel hata yolları).
function apiErrorMessage(data, fallback) {
  const msg = data && typeof data.message === "string" ? data.message.trim() : "";
  return msg || fallback;
}

// Kaydet gövdesinden profil URL’sini okur: basics.profiles[0].url, yoksa kök alanlar.
// Kullanım: api.js (saveCandidate check_only isteği).
function profileUrlFromSavePayload(payload) {
  const basics = payload && payload.basics && typeof payload.basics === "object"
    ? payload.basics
    : {};
  const profiles = Array.isArray(basics.profiles) ? basics.profiles : [];
  const first = profiles[0] && typeof profiles[0] === "object" ? profiles[0] : {};
  return String(
    first.url || (payload && (payload.profileUrl || payload.profile_url || payload.url)) || ""
  ).trim();
}

// İncelenen aday payload’ını backend’e kaydeder.
// override istenmezse önce yalnızca URL + check_only gider; EMPLOYEE_EXISTS’te
// askOverwrite ile onay alır, sonra tam formu override:true yazar. Depoda yoksa
// tam form override:false gider. 401’de JWT yenileyip tekrar dener.
// opts.override=true kontrol atlar, üzerine yazmayı baştan ister.
// Kullanım: main.js (kaydet), scrape-review-panel.js (kaydet); api.js banner notu.
async function saveCandidate(payload, onStatus, opts) {
  const result = await chrome.storage.local.get(['accessToken', 'refreshToken']);
  if (!result.accessToken) throw new Error("Lütfen önce giriş yapın.");
  let token = result.accessToken;
  const forceOverride = !!(opts && opts.override);

  // save_employee_data endpoint’ine Authorization ile POST atar.
  // extraBody varsa (check_only) onu gönderir; yoksa payload + override yazar.
  // Kullanım: api.js (saveWithAuth içinden).
  async function attemptSave(accessToken, override, extraBody) {
    const body = extraBody || { ...payload, override };
    return await fetch(apiUrl("/api/save_employee_data/"), {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + accessToken },
      body: JSON.stringify(body)
    });
  }

  // Kaydı dener; 401 gelirse refresh token ile access yenileyip bir kez daha dener.
  // Refresh başarısızsa AUTH_EXPIRED oturum hatası fırlatır.
  // Kullanım: api.js (saveCandidate URL kontrolü, ilk kayıt ve üzerine yaz yolları).
  async function saveWithAuth(override, extraBody) {
    let res = await attemptSave(token, override, extraBody);
    if (res.status === 401 && result.refreshToken) {
      const refreshRes = await fetch(apiUrl("/api/jwt/refresh/"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: result.refreshToken })
      });
      if (!refreshRes.ok) {
        const err = new Error("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
        err.code = "AUTH_EXPIRED";
        throw err;
      }
      const refreshData = await refreshRes.json();
      token = refreshData.access;
      await chrome.storage.local.set({ accessToken: token });
      res = await attemptSave(token, override, extraBody);
    }
    return res;
  }

  let response;
  if (!forceOverride) {
    const profileUrl = profileUrlFromSavePayload(payload);
    if (onStatus) onStatus("Kayıt kontrol ediliyor...");
    const checkRes = await saveWithAuth(false, { url: profileUrl, check_only: true });
    if (checkRes.status === 400) {
      const raw = await checkRes.text();
      let data = null;
      try { data = JSON.parse(raw); } catch (_) { }
      if (data && data.error_code === "EMPLOYEE_EXISTS") {
        const confirmed = await askOverwrite(
          data.name || data.full_name || "",
          data.profile_url || data.profileUrl || profileUrl
        );
        if (!confirmed) return { ok: false, cancelled: true };
        if (onStatus) onStatus("Mevcut kayıt güncelleniyor...");
        response = await saveWithAuth(true);
      } else {
        throw new Error(apiErrorMessage(data, "Aday kaydedilemedi."));
      }
    } else if (checkRes.status === 401) {
      const data = await checkRes.json().catch(() => ({}));
      throwIfAuthExpired(checkRes, data);
    } else if (!checkRes.ok) {
      const raw = await checkRes.text();
      let data = null;
      try { data = JSON.parse(raw); } catch (_) { }
      throwIfAuthExpired(checkRes, data);
      throwIfCompanyRequired(checkRes, data);
      throw new Error(apiErrorMessage(data, "Aday kaydedilemedi."));
    } else {
      if (onStatus) onStatus("Kaydediliyor...");
      response = await saveWithAuth(false);
    }
  } else {
    response = await saveWithAuth(true);
  }

  if (response.status === 400) {
    const raw = await response.text();
    let data = null;
    try { data = JSON.parse(raw); } catch (_) { }

    if (data && data.error_code === "EMPLOYEE_EXISTS") {
      const confirmed = await askOverwrite(data.name || data.full_name || "", data.profile_url || data.profileUrl || "");
      if (!confirmed) return { ok: false, cancelled: true };
      if (onStatus) onStatus("Mevcut kayıt güncelleniyor...");
      response = await saveWithAuth(true);
    } else {
      throw new Error(apiErrorMessage(data, "Aday kaydedilemedi."));
    }
  }

  if (response.status === 401) {
    const data = await response.json().catch(() => ({}));
    throwIfAuthExpired(response, data);
  }

  if (!response.ok) {
    const raw = await response.text();
    let data = null;
    try { data = JSON.parse(raw); } catch (_) { }
    throwIfAuthExpired(response, data);
    throwIfCompanyRequired(response, data);
    throw new Error(apiErrorMessage(data, "Aday kaydedilemedi."));
  }

  return { ok: true };
}

// Depodaki adayın inceleme form modelini profil URL’siyle getirir; yoksa 404 hatası.
// Kullanım: history-ui.js (openHistoryEntry), main.js (depo kaydı getirme / inceleme).
async function fetchDepotReviewModel(profileUrl) {
  const res = await fetchJobsApi(
    "/api/saved_candidate/?url=" + encodeURIComponent(profileUrl || ""),
    { method: "GET" }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (res.status === 404) {
    throw new Error(data.message || "Aday şirket deposunda bulunamadı.");
  }
  if (!res.ok || !data.review_model) {
    throw new Error(data.message || "Aday formu alınamadı.");
  }
  return data.review_model;
}

// Şirket deposundaki aday URL’leri, başvurusu olanlar ve aday listesi özetini alır.
// Ağ/HTTP hatasında null, iptalde AbortError; Adaylar / pozisyon rozetleri için.
// Tarama varlık kontrolü lookupDepotProfiles.
// Kullanım: api.js (fetchSavedProfileUrlSet), history-ui.js (liste), jobs-ui.js.
async function fetchSavedDepotIndex(signal) {
  try {
    const res = await fetchJobsApi("/api/saved_profile_urls/", { method: "GET", signal });
    const data = await res.json().catch(() => ({}));
    throwIfAuthExpired(res, data);
    if (!res.ok) return null;
    const urls = new Set(
      (Array.isArray(data.urls) ? data.urls : [])
        .map((u) => normalizeProfileUrl(u))
        .filter(Boolean)
    );
    const applicationUrls = new Set(
      (Array.isArray(data.application_urls) ? data.application_urls : [])
        .map((u) => normalizeProfileUrl(u))
        .filter(Boolean)
    );
    return {
      urls,
      applicationUrls,
      candidates: Array.isArray(data.candidates) ? data.candidates : []
    };
  } catch (err) {
    if (err && err.name === "AbortError") throw err;
    if (err && err.code === "AUTH_EXPIRED") throw err;
    return null;
  }
}

// Depo indeksinden yalnızca normalize edilmiş profil URL Set’ini döner.
// Tek profil kontrolü lookupDepotProfiles ile yapılır.
// Kullanım: şu an doğrudan çağrılmıyor.
async function fetchSavedProfileUrlSet(signal) {
  const index = await fetchSavedDepotIndex(signal);
  return index ? index.urls : null;
}

// Tarama öncesi: URL listesini gönderir, URL başına in_depot alır.
// Ağ/HTTP hatasında null, iptalde AbortError; 401 AUTH_EXPIRED.
// Kullanım: main.js (tekli / toplu tarama çakışma kontrolü; isProfileInCompanyDepot).
async function lookupDepotProfiles(urls, signal) {
  try {
    const list = (urls || []).map((u) => String(u || "").trim()).filter(Boolean);
    const res = await fetchJobsApi(
      "/api/saved_profile_urls/lookup/",
      {
        method: "POST",
        signal,
        body: JSON.stringify({ urls: list })
      },
      { headers: { "Content-Type": "application/json" } }
    );
    const data = await res.json().catch(() => ({}));
    throwIfAuthExpired(res, data);
    if (!res.ok) return null;
    return Array.isArray(data.results) ? data.results : [];
  } catch (err) {
    if (err && err.name === "AbortError") throw err;
    if (err && err.code === "AUTH_EXPIRED") throw err;
    return null;
  }
}

// Adayın depodaki iş akışlarını, atanabilir işleri ve aktiviteleri getirir.
// Kullanım: pipeline-ui.js (refreshReviewPipelineQuiet, refreshReviewPipeline).
async function fetchCandidatePipeline(profileUrl) {
  const res = await fetchJobsApi(
    "/api/candidate_pipeline/?url=" + encodeURIComponent(profileUrl || ""),
    { method: "GET" }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) throw new Error(data.message || "İş akışları alınamadı.");
  return data;
}

// Depodaki adaya iş + aktivite atayarak süreç başlatır.
// Aday yoksa veya seçim geçersizse hata; başarıda güncel pipeline state döner.
// Kullanım: pipeline-ui.js (submitStartPipeline).
async function startCandidatePipeline(profileUrl, jobId, activityId) {
  const res = await fetchJobsApi(
    "/api/candidate_pipeline/start/",
    {
      method: "POST",
      body: JSON.stringify({
        url: profileUrl || "",
        job_id: jobId,
        activity_id: activityId
      })
    },
    { headers: { "Content-Type": "application/json" } }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (res.status === 404) {
    throw new Error(data.message || "Aday şirket deposunda yok. Önce kaydedin.");
  }
  if (!res.ok) {
    throw new Error(data.message || "Süreç başlatılamadı.");
  }
  return data;
}

// Verilen süre (ms) dolunca AbortController ile iptal eden fetch sarmalayıcısı.
// Oturum doğrulama / yenilemede ağın takılı kalmasını önler.
// Kullanım: api.js (ensureValidSession verify ve refresh istekleri).
async function fetchWithTimeout(url, options, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Access token geçerli mi bakar; değilse refresh dener.
// "ok" | "expired" | "offline" döner; ağ hatasında oturumu kapatmaz (taslak silinmesin).
// Kullanım: main.js (restoreSession).
async function ensureValidSession() {
  const stored = await chrome.storage.local.get(["accessToken", "refreshToken"]);
  if (!stored.accessToken) return "expired";
  try {
    let res = await fetchWithTimeout(apiUrl("/api/jwt/verify/"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: stored.accessToken })
    }, 2500);
    if (res.ok) return "ok";
    if (!stored.refreshToken) return "expired";
    const refreshRes = await fetchWithTimeout(apiUrl("/api/jwt/refresh/"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: stored.refreshToken })
    }, 2500);
    if (!refreshRes.ok) return "expired";
    const refreshData = await refreshRes.json();
    if (!refreshData.access) return "expired";
    await chrome.storage.local.set({ accessToken: refreshData.access });
    return "ok";
  } catch (_) {
    return "offline";
  }
}

// 401 yanıtını oturum hatasına çevirir; popup login’e atsın diye code=AUTH_EXPIRED.
// Kullanım: api.js (saveCandidate, depo/pipeline/jobs isteklerinin çoğu).
function throwIfAuthExpired(res, data) {
  if (res.status !== 401) return;
  const err = new Error(
    (data && data.message) || "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın."
  );
  err.code = "AUTH_EXPIRED";
  throw err;
}

// 403 COMPANY_REQUIRED: hesap şirketsiz; panele girilmesin diye hata fırlatır.
// Kullanım: api.js (saveCandidate, fetchSessionCompany).
function throwIfCompanyRequired(res, data) {
  if (res.status !== 403) return;
  if (!data || data.error_code !== "COMPANY_REQUIRED") return;
  const err = new Error(
    (data && data.message) || "Hesabınız bir şirkete bağlı değil."
  );
  err.code = "COMPANY_REQUIRED";
  throw err;
}

// Giriş yapan kullanıcının şirket bilgisini /api/me/ ile doğrular.
// Şirket yoksa COMPANY_REQUIRED; başarılıysa taslak storage kullanıcısını bağlar.
// Kullanım: main.js (restoreSession, giriş sonrası şirket doğrulama).
async function fetchSessionCompany() {
  const res = await fetchJobsApi("/api/me/", { method: "GET" });
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  throwIfCompanyRequired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "Oturum bilgisi alınamadı.");
  }
  if (typeof bindDraftStorageUser === "function") {
    await bindDraftStorageUser(data.user_id);
  }
  return data;
}

// AUTH_EXPIRED ise verilen login geri çağrısını çalıştırır; true döner.
// Çağıranın ayrıca toast basmaması için kullanılır.
// Kullanım: main.js, pipeline-ui.js, processes-ui.js, scrape-review-panel.js.
function handleAuthExpired(err, onExpired) {
  if (!err || err.code !== "AUTH_EXPIRED") return false;
  if (typeof onExpired === "function") onExpired(err.message);
  return true;
}

// JWT Bearer ile API isteği atar; 401’de refresh dener ve bir kez tekrarlar.
// Liste ve yazma uçları için ortak HTTP girişi; tokersiz tekrar yok.
// Kullanım: api.js (depo, pipeline, jobs, me ve ilgili tüm fetch* sarmalayıcıları).
async function fetchJobsApi(path, options, opts) {
  const extraHeaders = (opts && opts.headers) || {};
  const stored = await chrome.storage.local.get(["accessToken", "refreshToken"]);
  let token = stored.accessToken || "";

  const send = (access) => {
    const headers = { Accept: "application/json", ...extraHeaders };
    if (access) headers.Authorization = "Bearer " + access;
    return fetch(apiUrl(path), { ...options, headers });
  };

  let res = await send(token);
  if (res.status === 401 && stored.refreshToken) {
    const refreshRes = await fetch(apiUrl("/api/jwt/refresh/"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: stored.refreshToken })
    });
    if (refreshRes.ok) {
      const refreshData = await refreshRes.json();
      token = refreshData.access;
      await chrome.storage.local.set({ accessToken: token });
      res = await send(token);
    } else {
      const data = await refreshRes.json().catch(() => ({}));
      throwIfAuthExpired({ status: 401 }, data);
    }
  }
  return res;
}

// Depodaki açık pozisyon listesini alır; token varsa can_delete sahibi için hesaplanır.
// AbortError / AUTH_EXPIRED yeniden fırlatılır; diğer hatalarda null.
// Kullanım: jobs-ui.js (renderJobsList).
async function fetchJobsList(signal) {
  try {
    const res = await fetchJobsApi("/api/jobs/", { method: "GET", signal });
    const data = await res.json().catch(() => ({}));
    throwIfAuthExpired(res, data);
    if (!res.ok) return null;
    return Array.isArray(data.jobs) ? data.jobs : [];
  } catch (err) {
    if (err && err.name === "AbortError") throw err;
    if (err && err.code === "AUTH_EXPIRED") throw err;
    return null;
  }
}

// Yeni pozisyon ekler; created_by olarak giriş yapan kullanıcıyı yazar.
// requirements verilirse yetenek/okul/iş yeri JSON’u iş kaydına yazılır.
// Kullanım: jobs-ui.js (pozisyon oluşturma / gereklilik paneli kaydı).
async function createJob(title, requirements) {
  const body = { title: title || "" };
  if (requirements && typeof requirements === "object") {
    body.requirements = requirements;
  }
  const res = await fetchJobsApi(
    "/api/jobs/",
    { method: "POST", body: JSON.stringify(body) },
    { headers: { "Content-Type": "application/json" } }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "Pozisyon eklenemedi.");
  }
  return data;
}

// Pozisyon gerekliliklerini PATCH ile günceller; mevcut atamalara dokunmaz.
// Yanıt güncel iş detayıdır.
// Kullanım: jobs-ui.js (submitJobReqPanel).
async function updateJobRequirements(jobId, requirements) {
  const res = await fetchJobsApi(
    "/api/jobs/" + jobId + "/",
    {
      method: "PATCH",
      body: JSON.stringify({ requirements: requirements || {} })
    },
    { headers: { "Content-Type": "application/json" } }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "Gereklilikler kaydedilemedi.");
  }
  return data;
}

// Sahibinin başvurusuz pozisyonunu depodan siler.
// Başvuru veya sahiplik ihlalinde hata fırlatır.
// Kullanım: jobs-ui.js (pozisyon silme).
async function deleteJob(jobId) {
  const res = await fetchJobsApi("/api/jobs/" + jobId + "/", { method: "DELETE" });
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "Pozisyon silinemedi.");
  }
  return data;
}

// Tek pozisyonun atanmış / atanabilir adaylarını şirket bağlamında getirir.
// Kullanım: jobs-ui.js (showJobDetail, refreshJobDetailQuiet).
async function fetchJobDetail(jobId) {
  const res = await fetchJobsApi("/api/jobs/" + jobId + "/", { method: "GET" });
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "Pozisyon detayı alınamadı.");
  }
  return data;
}

// Pozisyona bir veya daha fazla aday+aktivite atar; yanıtta güncel şirket detayı gelir.
// Kullanım: jobs-ui.js (submitJobAssign).
async function assignJobCandidates(jobId, assignments) {
  const res = await fetchJobsApi(
    "/api/jobs/" + jobId + "/assign/",
    {
      method: "POST",
      body: JSON.stringify({ assignments: assignments || [] })
    },
    { headers: { "Content-Type": "application/json" } }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "Aday atanamadı.");
  }
  return data;
}

// Şirkette iş akışı başlamış adayları depodan listeler.
// AbortError / AUTH_EXPIRED yeniden fırlatılır; diğer hatalarda null.
// Kullanım: processes-ui.js (renderProcessList).
async function fetchPipelineCandidates(signal) {
  try {
    const res = await fetchJobsApi(
      "/api/pipeline/candidates/",
      { method: "GET", signal }
    );
    if (res.status === 401) {
      const data = await res.json().catch(() => ({}));
      throwIfAuthExpired(res, data);
    }
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.candidates) ? data.candidates : [];
  } catch (err) {
    if (err && err.name === "AbortError") throw err;
    if (err && err.code === "AUTH_EXPIRED") throw err;
    return null;
  }
}

// Bir adayın iş bloklarını ve aktivite log’larını LinkedIn handle ile getirir.
// Kullanım: jobs-ui.js (iş süreci paneli), processes-ui.js (süreç detayı).
async function fetchPipelineLedger(handleOrUrl) {
  const handle = profileHandleKey(handleOrUrl, handleOrUrl);
  const res = await fetchJobsApi(
    "/api/pipeline/ledger/",
    { method: "POST", body: JSON.stringify({ handle: handle || "" }) },
    { headers: { "Content-Type": "application/json" } }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "Süreç defteri alınamadı.");
  }
  return data;
}

// Son aktivite adımını geri alır; yanıtta güncel pipeline state gelir.
// Kullanım: processes-ui.js (undoProcessApp).
async function undoCandidatePipeline(appId) {
  const res = await fetchJobsApi(
    "/api/candidate_pipeline/applications/" + appId + "/undo/",
    { method: "POST" },
    { headers: { "Content-Type": "application/json" } }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "Son adım geri alınamadı.");
  }
  return data;
}

// Mevcut başvurunun aktivitesini değiştirir; yanıtta güncel pipeline state gelir.
// Kullanım: processes-ui.js (submitProcessUpdate).
async function updateCandidatePipeline(appId, activityId) {
  const res = await fetchJobsApi(
    "/api/candidate_pipeline/applications/" + appId + "/",
    { method: "POST", body: JSON.stringify({ activity_id: activityId }) },
    { headers: { "Content-Type": "application/json" } }
  );
  const data = await res.json().catch(() => ({}));
  throwIfAuthExpired(res, data);
  if (!res.ok) {
    throw new Error(data.message || "İş akışı güncellenemedi.");
  }
  return data;
}
