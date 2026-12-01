// =============================================================================
// jobs-ui.js — Açık pozisyonlar listesi, detay, gereksinim ve atama UI
// =============================================================================
// “Pozisyonlar” sekmesi: şirketin açık işlerini listeler, detaya girer,
// gereksinim düzenler, aday atar ve işe bağlı süreç panelini açar.
//
// İçerik / görev:
// - Liste: showJobs, renderJobsList, filtre, pozisyon ekle/sil.
// - Detay: showJobDetail, atanmış adaylar, gereksinim özeti / düzenleme paneli.
// - Atama: jobAssignPanel (aday seç → aktivite → submit).
// - jobCandidateReviewPanel: atama listesinden şirket adayını salt okunur inceleme.
// - jobAppProcessPanel: pozisyon satırından süreç log / güncelle.
// - bindJobsUi: main’den toast/status/auth/hideAllViews geri çağrıları.
//
// api.js jobs/pipeline çağrıları + dialogs askDeleteJob kullanır.
// #reviewView scrape paneli açıksa önce soft-close edilir (paylaşılan form DOM).
// =============================================================================
// Popup açık pozisyonlar: depo İşler listesi + detay + çoklu atama.
// Sil her satırda durur; silemezse pasif + hover gerekçesi, silebilirse onay paneli.
let jobsOpts = {
  hideAllViews: () => {},
  setHistoryLayoutMode: () => {},
  showMain: async () => {},
  markLoggedInTab: () => {},
  onToast: () => {},
  onStatus: () => {},
  onAuthExpired: () => {},
  onOpenCandidateReview: async () => {},
  onRequestCloseCandidateReview: async () => {}
};

// Yazma isteklerinde AUTH_EXPIRED gelirse login geri çağrısını tetikler; diğer hatalarda false döner.
// Kullanım: jobs-ui.js (silme, liste, gereklilik kaydı, süreç paneli, aday inceleme, detay, atama catch yolları).
function handleJobsAuthExpired(err) {
  if (!err || err.code !== "AUTH_EXPIRED") return false;
  jobsOpts.onAuthExpired(err.message);
  return true;
}

let jobsCache = [];
let jobsLoadSeq = 0;
let jobsLoadAbort = null;
let jobDetailState = null;
let jobAppProcessId = 0;
let jobAppCandidateHandle = "";
let jobAppProcessOnAfter = null;
let jobReqMode = "";
let jobCandidateReviewHandle = "";
let jobCandidateReviewUrl = "";

const JOB_DEL_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<polyline points="3 6 5 6 21 6"></polyline>' +
  '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>' +
  '<line x1="10" y1="11" x2="10" y2="17"></line>' +
  '<line x1="14" y1="11" x2="14" y2="17"></line>' +
  "</svg>";

const LINKEDIN_OPEN_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true">' +
  '<rect x="2" y="2" width="20" height="20" rx="4" fill="currentColor"></rect>' +
  '<path fill="#fff" d="M7.15 9.15h2.05v7.7H7.15V9.15zm1.02-3.35c.68 0 1.23.55 1.23 1.22s-.55 1.22-1.23 1.22-1.22-.55-1.22-1.22.54-1.22 1.22-1.22zM11.35 9.15h1.95v1.05h.03c.27-.5.94-1.12 1.94-1.12 2.08 0 2.46 1.37 2.46 3.15v4.62h-2.05v-4.1c0-.98-.02-2.23-1.36-2.23-1.36 0-1.57 1.06-1.57 2.16v4.17h-2.05V9.15z"></path>' +
  "</svg>";

// Pozisyon listesi, detay, gereklilik, atama, süreç ve aday inceleme panellerinin DOM referanslarını toplar.
// Kullanım: jobs-ui.js içindeki neredeyse tüm liste/detay/panel yardımcıları.
function jobsEls() {
  return {
    jobsView: document.getElementById("jobsView"),
    jobDetailView: document.getElementById("jobDetailView"),
    list: document.getElementById("jobsList"),
    filters: document.getElementById("jobsFilters"),
    search: document.getElementById("jobsSearch"),
    addBar: document.getElementById("jobsAddBar"),
    addBtn: document.getElementById("jobsAddBtn"),
    refreshBtn: document.getElementById("jobsRefreshBtn"),
    detailTitle: document.getElementById("jobDetailTitle"),
    reqBox: document.getElementById("jobReqBox"),
    reqSummary: document.getElementById("jobReqSummary"),
    reqViewBtn: document.getElementById("jobReqViewBtn"),
    reqEditBtn: document.getElementById("jobReqEditBtn"),
    reqViewPanel: document.getElementById("jobReqViewPanel"),
    reqViewBody: document.getElementById("jobReqViewBody"),
    reqViewClose: document.getElementById("jobReqViewClose"),
    reqViewCloseX: document.getElementById("jobReqViewCloseX"),
    reqViewEdit: document.getElementById("jobReqViewEdit"),
    reqPanel: document.getElementById("jobReqPanel"),
    reqPanelTitle: document.getElementById("jobReqPanelTitle"),
    reqTitleWrap: document.getElementById("jobReqTitleWrap"),
    reqJobTitle: document.getElementById("jobReqJobTitle"),
    reqSkills: document.getElementById("jobReqSkills"),
    reqSkillInput: document.getElementById("jobReqSkillInput"),
    reqAddSkill: document.getElementById("jobReqAddSkill"),
    reqEducation: document.getElementById("jobReqEducation"),
    reqAddEdu: document.getElementById("jobReqAddEdu"),
    reqWork: document.getElementById("jobReqWork"),
    reqAddWork: document.getElementById("jobReqAddWork"),
    reqLocation: document.getElementById("jobReqLocation"),
    reqLanguages: document.getElementById("jobReqLanguages"),
    reqAddLang: document.getElementById("jobReqAddLang"),
    reqClose: document.getElementById("jobReqClose"),
    reqCancel: document.getElementById("jobReqCancel"),
    reqSubmit: document.getElementById("jobReqSubmit"),
    detailList: document.getElementById("jobDetailList"),
    detailRefresh: document.getElementById("jobDetailRefreshBtn"),
    detailBack: document.getElementById("jobDetailBackBtn"),
    assignBox: document.getElementById("jobAssignBox"),
    assignOpen: document.getElementById("jobAssignOpenBtn"),
    assignHint: document.getElementById("jobAssignHint"),
    assignPanel: document.getElementById("jobAssignPanel"),
    assignTitle: document.getElementById("jobAssignTitle"),
    assignClose: document.getElementById("jobAssignClose"),
    assignStep1: document.getElementById("jobAssignStep1"),
    assignStep2: document.getElementById("jobAssignStep2"),
    assignMatchWrap: document.getElementById("jobAssignMatchWrap"),
    assignMatchOnly: document.getElementById("jobAssignMatchOnly"),
    assignFilter: document.getElementById("jobAssignFilter"),
    assignCheckList: document.getElementById("jobAssignCheckList"),
    assignEmpty: document.getElementById("jobAssignEmpty"),
    assignCancel1: document.getElementById("jobAssignCancel1"),
    assignNext: document.getElementById("jobAssignNext"),
    assignBulk: document.getElementById("jobAssignBulk"),
    assignRows: document.getElementById("jobAssignRows"),
    assignBack: document.getElementById("jobAssignBack"),
    assignSubmit: document.getElementById("jobAssignSubmit"),
    appProcessPanel: document.getElementById("jobAppProcessPanel"),
    appProcessTitle: document.getElementById("jobAppProcessTitle"),
    appProcessClose: document.getElementById("jobAppProcessClose"),
    appProcessBody: document.getElementById("jobAppProcessBody"),
    candReviewPanel: document.getElementById("jobCandidateReviewPanel"),
    candReviewTitle: document.getElementById("jobCandidateReviewTitle"),
    candReviewLinkedin: document.getElementById("jobCandidateReviewLinkedin"),
    candReviewClose: document.getElementById("jobCandidateReviewClose"),
    candReviewMount: document.getElementById("jobCandidateReviewMount")
  };
}

// Liste ve detay ekranlarını gizler; açık atama / gereklilik / süreç / inceleme panellerini de kapatır.
// Kullanım: main.js (hideAllViews).
function hideJobsViews() {
  const { jobsView, jobDetailView } = jobsEls();
  if (jobsView) jobsView.classList.add("hidden");
  if (jobDetailView) jobDetailView.classList.add("hidden");
  closeJobCandidateReviewPanel();
  closeJobAssignPanel();
  closeJobAppProcessPanel();
  closeJobReqPanel();
  closeJobReqViewPanel();
}

// Yükleme sırasında arama filtresi ve pozisyon ekleme çubuğunu kilitler veya açar.
// Kullanım: jobs-ui.js (showJobsLoading, renderJobsList başarı/hata yolları).
function setJobsFiltersEnabled(on) {
  const { filters, addBar } = jobsEls();
  if (filters) filters.classList.toggle("disabled", !on);
  if (addBar) addBar.classList.toggle("disabled", !on);
}

// Süren pozisyon listesi isteğini iptal eder; sıra numarasını artırarak eski yanıtın uygulanmasını engeller.
// Kullanım: jobs-ui.js (showJobs).
function cancelJobsLoad() {
  jobsLoadSeq += 1;
  if (jobsLoadAbort) {
    try { jobsLoadAbort.abort(); } catch (_) { /* yoksay */ }
    jobsLoadAbort = null;
  }
}

// Verilen yükleme sırasının hâlâ güncel olup olmadığını ve liste ekranının açık olup olmadığını kontrol eder.
// Kullanım: jobs-ui.js (renderJobsList başarı ve hata dalları).
function isJobsLoadActive(seq) {
  const { jobsView } = jobsEls();
  return seq === jobsLoadSeq && jobsView && !jobsView.classList.contains("hidden");
}

// Arama kutusundaki metne göre pozisyon başlığını daraltır; boş aramada tüm listeyi döndürür.
// Kullanım: jobs-ui.js (paintJobsList).
function filterJobs(list) {
  const { search } = jobsEls();
  const q = ((search && search.value) || "").trim().toLowerCase();
  if (!q) return list;
  return list.filter((job) => (job.title || "").toLowerCase().includes(q));
}

// Hedef liste yerine “Yükleniyor…” göstergesi basar; filtreleri kilitler ve yenile butonunu pasifleştirir.
// Kullanım: jobs-ui.js (renderJobsList, showJobDetail).
function showJobsLoading(targetEl, refreshBtn) {
  setJobsFiltersEnabled(false);
  if (!targetEl) return;
  targetEl.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "hist-loading";
  const spin = document.createElement("div");
  spin.className = "hist-spinner";
  spin.setAttribute("aria-hidden", "true");
  const label = document.createElement("div");
  label.className = "hist-loading-text";
  label.textContent = "Yükleniyor...";
  wrap.append(spin, label);
  targetEl.appendChild(wrap);
  if (refreshBtn) refreshBtn.disabled = true;
}

// Başvuru sayısını kısa Türkçe rozet metnine çevirir (“Başvuru yok” / “N başvuru”).
// Kullanım: jobs-ui.js (buildJobRow).
function jobAppBadgeLabel(count) {
  const n = Number(count) || 0;
  if (n === 0) return "Başvuru yok";
  return n + " başvuru";
}

// Silinememe gerekçesini API metninden veya başvuru/sahiplik kurallarından üretir (hover / aria için).
// Kullanım: jobs-ui.js (buildJobRow, can_delete false dalı).
function jobDeleteReason(job) {
  const fromApi = ((job && job.delete_reason) || "").trim();
  if (fromApi) return fromApi;
  if ((job && job.application_count) > 0) {
    return "Bu pozisyonda başvuru var. Silmek için önce başvuruları kaldırın.";
  }
  return "Bu pozisyonu siz eklemediniz. Yalnızca kendi eklediğiniz pozisyonlar silinir.";
}

// Tek pozisyon satırını çizer: başlık, ID, başvuru/gereklilik rozetleri, detaya gitme ve sil butonu.
// Sil her zaman görünür; can_delete değilse pasif + hover gerekçe; silebilirse askDeleteJob onayı.
// Kullanım: jobs-ui.js (paintJobsList).
function buildJobRow(job) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "hist-item";

  const body = document.createElement("div");
  body.className = "hist-body";

  const main = document.createElement("div");
  main.className = "hist-main";

  const nameEl = document.createElement("div");
  nameEl.className = "hist-name";
  nameEl.textContent = job.title || "İsimsiz pozisyon";
  nameEl.title = job.title || "";

  const meta = document.createElement("div");
  meta.className = "hist-meta";
  meta.textContent = "ID " + job.id;
  main.append(nameEl, meta);

  const badges = document.createElement("div");
  badges.className = "hist-badges";
  const badge = document.createElement("span");
  badge.className = "hist-badge " + ((job.application_count || 0) ? "sent" : "draft");
  badge.textContent = jobAppBadgeLabel(job.application_count);
  badges.append(badge);
  if (job && job.has_requirements) {
    const reqBadge = document.createElement("span");
    reqBadge.className = "hist-badge sent";
    reqBadge.textContent = "Gereklilik";
    badges.append(reqBadge);
  }

  body.append(main, badges);
  btn.append(body);
  btn.addEventListener("click", () => showJobDetail(job.id));

  const canDelete = !!(job && job.can_delete);
  const row = document.createElement("div");
  row.className = "hist-row";
  if (job && job.id) row.dataset.jobId = String(job.id);
  const wrap = document.createElement("div");
  wrap.className = "hist-del-wrap";
  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "hist-del" + (canDelete ? "" : " is-disabled");
  delBtn.innerHTML = JOB_DEL_SVG;
  if (canDelete) {
    delBtn.setAttribute("aria-label", "Pozisyonu sil");
    delBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const confirmed = await askDeleteJob({ title: job.title || "" });
      if (!confirmed) return;
      try {
        jobsOpts.onStatus("Pozisyon siliniyor...");
        await deleteJob(job.id);
        jobsOpts.onToast("Pozisyon silindi.", "info");
        await renderJobsList();
      } catch (err) {
        if (handleJobsAuthExpired(err)) return;
        jobsOpts.onStatus("");
        jobsOpts.onToast((err && err.message) || "Pozisyon silinemedi.", "error");
      }
    });
  } else {
    const reason = jobDeleteReason(job);
    wrap.setAttribute("data-tip", reason);
    delBtn.setAttribute("aria-label", reason);
    delBtn.setAttribute("aria-disabled", "true");
    delBtn.tabIndex = -1;
  }
  wrap.append(delBtn);
  row.append(btn, wrap);
  return row;
}

// Önbellekteki pozisyonları filtreleyip listeye basar; boş veya arama eşleşmezse boş durum metni gösterir.
// Kullanım: jobs-ui.js (renderJobsList), bindJobsUi (arama input).
function paintJobsList() {
  const { list } = jobsEls();
  if (!list) return;
  list.innerHTML = "";
  if (!jobsCache.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu şirkette açık pozisyon yok. Aşağıdan ekleyin.";
    list.appendChild(empty);
    jobsOpts.onStatus("");
    return;
  }
  const filtered = filterJobs(jobsCache);
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Aramayla eşleşen pozisyon yok.";
    list.appendChild(empty);
    jobsOpts.onStatus(jobsCache.length + " kayıttan 0 gösteriliyor.");
    return;
  }
  for (const job of filtered) {
    list.appendChild(buildJobRow(job));
  }
  jobsOpts.onStatus(
    filtered.length === jobsCache.length
      ? ""
      : jobsCache.length + " kayıttan " + filtered.length + " gösteriliyor."
  );
}

// Depodan pozisyon listesini çeker (abort + sıra koruması), jobsCache’i günceller ve paintJobsList ile çizer.
// Kullanım: jobs-ui.js (silme sonrası, create sonrası, showJobs), bindJobsUi (yenile).
async function renderJobsList() {
  const { list, refreshBtn } = jobsEls();
  if (jobsLoadAbort) {
    try { jobsLoadAbort.abort(); } catch (_) { /* yoksay */ }
  }
  const abort = new AbortController();
  jobsLoadAbort = abort;
  const seq = ++jobsLoadSeq;
  showJobsLoading(list, refreshBtn);
  jobsOpts.onStatus("Pozisyonlar yükleniyor...");
  try {
    const jobs = await fetchJobsList(abort.signal);
    if (!isJobsLoadActive(seq)) return;
    if (jobs == null) {
      jobsCache = [];
      if (list) {
        list.innerHTML = "";
        const empty = document.createElement("div");
        empty.className = "hist-empty";
        empty.textContent = "Pozisyonlar yüklenemedi. Yenile’yi deneyin.";
        list.appendChild(empty);
      }
      if (refreshBtn) refreshBtn.disabled = false;
      setJobsFiltersEnabled(true);
      jobsOpts.onStatus("Pozisyonlar yüklenemedi.", "error");
      return;
    }
    jobsCache = jobs;
    if (refreshBtn) refreshBtn.disabled = false;
    setJobsFiltersEnabled(true);
    paintJobsList();
  } catch (err) {
    if (err && err.name === "AbortError") return;
    if (handleJobsAuthExpired(err)) return;
    if (!isJobsLoadActive(seq)) return;
    jobsCache = [];
    if (list) {
      list.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "hist-empty";
      empty.textContent = "Pozisyonlar yüklenemedi. Yenile’yi deneyin.";
      list.appendChild(empty);
    }
    if (refreshBtn) refreshBtn.disabled = false;
    setJobsFiltersEnabled(true);
    jobsOpts.onStatus("Pozisyonlar yüklenemedi.", "error");
  }
}

// Atama overlay’ini kapatır; adımları, aramayı, seçimleri ve bulk aktiviteyi sıfırlar; aday incelemesini de kapatır.
// Kullanım: jobs-ui.js (hideJobsViews, gereklilik açma, openJobAssignPanel, submitJobAssign, Escape).
function closeJobAssignPanel() {
  closeJobCandidateReviewPanel();
  const els = jobsEls();
  if (!els.assignPanel) return;
  els.assignPanel.classList.add("hidden");
  els.assignPanel.setAttribute("aria-hidden", "true");
  if (els.assignStep1) els.assignStep1.classList.remove("hidden");
  if (els.assignStep2) els.assignStep2.classList.add("hidden");
  if (els.assignFilter) els.assignFilter.value = "";
  if (els.assignCheckList) els.assignCheckList.innerHTML = "";
  if (els.assignRows) els.assignRows.innerHTML = "";
  if (els.assignBulk) els.assignBulk.value = "";
  if (els.assignTitle) els.assignTitle.textContent = "Pozisyona Aday Ata";
  if (els.assignMatchOnly) els.assignMatchOnly.checked = true;
  if (typeof schedulePersistOpenPanelDraft === "function") schedulePersistOpenPanelDraft();
}

// Pozisyon detayındaki jobCandidateReviewPanel’in görünür olup olmadığını döndürür.
// Kullanım: jobs-ui.js (closeJobCandidateReviewPanel, snapshotJobsPanelDraft, Escape), main.js, scrape-review-panel.js.
function isJobCandidateReviewPanelOpen() {
  const els = jobsEls();
  return !!(els.candReviewPanel && !els.candReviewPanel.classList.contains("hidden"));
}

// #reviewView’ı atama inceleme mount’undan alıp kayıtlı ana DOM yuvasına geri taşır.
// Kullanım: jobs-ui.js (closeJobCandidateReviewPanel).
function restoreReviewViewHome() {
  const reviewView = document.getElementById("reviewView");
  if (!reviewView || !reviewView._homeParent) return;
  const home = reviewView._homeParent;
  const next = reviewView._homeNext;
  if (reviewView.parentElement === home) return;
  if (next && next.parentNode === home) home.insertBefore(reviewView, next);
  else home.appendChild(reviewView);
}

// Atama listesinden açılan salt okunur aday inceleme panelini kapatır; formu yazılabilir yapar ve reviewView’ı yuvaya döndürür.
// Kullanım: jobs-ui.js (hideJobsViews, closeJobAssignPanel, kapat/Escape), main.js, scrape-review-panel.js.
function closeJobCandidateReviewPanel() {
  const els = jobsEls();
  const wasOpen = isJobCandidateReviewPanelOpen();
  if (typeof setReviewFormReadonly === "function") setReviewFormReadonly(false);
  restoreReviewViewHome();
  const reviewView = document.getElementById("reviewView");
  if (reviewView) reviewView.classList.add("hidden");
  jobCandidateReviewHandle = "";
  jobCandidateReviewUrl = "";
  if (els.candReviewPanel) {
    els.candReviewPanel.classList.add("hidden");
    els.candReviewPanel.setAttribute("aria-hidden", "true");
  }
  if (wasOpen && typeof schedulePersistOpenPanelDraft === "function") {
    schedulePersistOpenPanelDraft();
  }
}

// #reviewView’ı jobCandidateReviewMount’a taşıyarak atama üstünde salt okunur aday inceleme panelini açar.
// Scrape inceleme paneli açıksa önce soft-close edilir (paylaşılan form DOM).
// Kullanım: main.js (onOpenCandidateReview / aday formu yükleme).
async function openJobCandidateReviewPanel(opts) {
  const els = jobsEls();
  const reviewView = document.getElementById("reviewView");
  const mount = els.candReviewMount;
  if (!els.candReviewPanel || !reviewView || !mount) return;
  // scrape paneli aynı #reviewView’ı kullanır; önce soft-close.
  if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) {
    if (typeof closeScrapeReviewPanel === "function") {
      await closeScrapeReviewPanel({ discard: false });
    }
  }
  const scrapeMount = document.getElementById("scrapeReviewMount");
  if (!reviewView._homeParent) {
    // Mount üstündeyken yuva sanma; ana DOM yuvasını bekle / kullan.
    if (!(scrapeMount && reviewView.parentElement === scrapeMount)) {
      reviewView._homeParent = reviewView.parentElement;
      reviewView._homeNext = reviewView.nextSibling;
    }
  }
  if (!reviewView._homeParent) return;
  mount.appendChild(reviewView);
  reviewView.classList.remove("hidden");
  jobCandidateReviewHandle = (opts && opts.handle) || "";
  jobCandidateReviewUrl = (opts && opts.url) || "";
  if (els.candReviewTitle) {
    els.candReviewTitle.textContent = (opts && opts.name) || "Aday İnceleme";
  }
  if (els.candReviewLinkedin) {
    const openUrl = (typeof normalizeProfileUrl === "function" && normalizeProfileUrl(jobCandidateReviewUrl))
      || jobCandidateReviewUrl;
    const ok = !!(openUrl && /^https?:\/\//i.test(openUrl));
    els.candReviewLinkedin.disabled = !ok;
    els.candReviewLinkedin.dataset.url = ok ? openUrl : "";
  }
  els.candReviewPanel.classList.remove("hidden");
  els.candReviewPanel.setAttribute("aria-hidden", "false");
  if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
}

// Gereklilik oluşturma/düzenleme overlay’ini kapatır; jobReqMode’u sıfırlar ve panel taslağını planlar.
// Kullanım: jobs-ui.js (hideJobsViews, view açma, submit sonrası, restore/open assign, Escape).
function closeJobReqPanel() {
  const els = jobsEls();
  jobReqMode = "";
  if (!els.reqPanel) return;
  els.reqPanel.classList.add("hidden");
  els.reqPanel.setAttribute("aria-hidden", "true");
  if (typeof schedulePersistOpenPanelDraft === "function") schedulePersistOpenPanelDraft();
}

// Salt okunur gereklilik özet overlay’ini kapatır ve panel taslağı persist’ini planlar.
// Kullanım: jobs-ui.js (hideJobsViews, edit açma, restore assign, bindJobsUi kapat, Escape).
function closeJobReqViewPanel() {
  const els = jobsEls();
  if (!els.reqViewPanel) return;
  els.reqViewPanel.classList.add("hidden");
  els.reqViewPanel.setAttribute("aria-hidden", "true");
  if (typeof schedulePersistOpenPanelDraft === "function") schedulePersistOpenPanelDraft();
}

// Gereklilik nesnesini yetenek/eğitim/iş/konum/dil gruplarına ve toplam sayıya çevirir (özet/view için).
// Kullanım: jobs-ui.js (paintJobReqViewBody, paintJobRequirements).
function jobReqItemGroups(req) {
  const data = req || emptyJobRequirements();
  const skills = (data.skills || []).filter(Boolean);
  const education = (data.education || [])
    .map((e) => [e.institution, e.area, e.studyType].filter(Boolean).join(" · "))
    .filter(Boolean);
  const work = (data.work || [])
    .map((w) => [w.company, w.position].filter(Boolean).join(" · "))
    .filter(Boolean);
  const location = data.location ? [data.location] : [];
  const languages = (data.languages || [])
    .map((lang) => [lang.language, lang.fluency].filter(Boolean).join(" · "))
    .filter(Boolean);
  return {
    skills,
    education,
    work,
    location,
    languages,
    skills_mode: data.skills_mode === "or" ? "or" : "and",
    count: skills.length + education.length + work.length + location.length + languages.length
  };
}

// Gereklilik görüntüleme panelinin gövdesine grup satırlarını (chip’ler) basar; yoksa boş metin gösterir.
// Kullanım: jobs-ui.js (openJobReqViewPanel).
function paintJobReqViewBody(req) {
  const { reqViewBody } = jobsEls();
  if (!reqViewBody) return;
  reqViewBody.innerHTML = "";
  const groups = jobReqItemGroups(req);
  if (!groups.count) {
    const lead = document.createElement("div");
    lead.className = "job-req-view-empty";
    lead.textContent = "Gereklilik yok. Atamada tüm atanmamış adaylar görünür.";
    reqViewBody.appendChild(lead);
    return;
  }
  const rows = document.createElement("div");
  rows.className = "job-req-rows";
  appendJobReqSummaryRow(
    rows,
    groups.skills_mode === "or" ? "Yetenek · biri" : "Yetenek",
    groups.skills
  );
  appendJobReqSummaryRow(rows, "Eğitim", groups.education);
  appendJobReqSummaryRow(rows, "İş yeri", groups.work);
  appendJobReqSummaryRow(rows, "Konum", groups.location);
  appendJobReqSummaryRow(rows, "Dil", groups.languages);
  reqViewBody.appendChild(rows);
}

// Diğer overlay’leri kapatıp salt okunur gereklilik özet panelini açar; mevcut detay state’inden boyar.
// Kullanım: jobs-ui.js (restoreJobsPanelDraft), bindJobsUi (jobReqViewBtn).
function openJobReqViewPanel() {
  const els = jobsEls();
  if (!els.reqViewPanel) return;
  closeJobAssignPanel();
  closeJobAppProcessPanel();
  closeJobReqPanel();
  paintJobReqViewBody(jobRequirementsFromState(jobDetailState));
  els.reqViewPanel.classList.remove("hidden");
  els.reqViewPanel.setAttribute("aria-hidden", "false");
  if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
}

// Boş gereklilik şablonu döndürür (skills_mode and, boş diziler, boş konum).
// Kullanım: jobs-ui.js (jobReqItemGroups, fillJobReqForm, openJobReqPanel, restoreJobsPanelDraft).
function emptyJobRequirements() {
  return {
    skills_mode: "and",
    skills: [],
    education: [],
    work: [],
    location: "",
    languages: []
  };
}

// Detay state’indeki requirements alanını normalize eder (diziler, skills_mode, trim edilmiş konum).
// Kullanım: jobs-ui.js (openJobReqViewPanel, paintJobRequirements), bindJobsUi (düzenle butonları).
function jobRequirementsFromState(state) {
  const raw = (state && state.requirements) || {};
  const skills = Array.isArray(raw.skills) ? raw.skills.filter(Boolean) : [];
  const education = Array.isArray(raw.education) ? raw.education : [];
  const work = Array.isArray(raw.work) ? raw.work : [];
  const languages = Array.isArray(raw.languages) ? raw.languages : [];
  const mode = raw.skills_mode === "or" ? "or" : "and";
  return {
    skills_mode: mode,
    skills,
    education,
    work,
    location: (raw.location || "").trim(),
    languages
  };
}

// Gereklilik formuna yetenek rozeti ekler; aynı isim varsa yok sayar, çarpı ile kaldırılabilir.
// Kullanım: jobs-ui.js (submitJobReqSkillFromInput; fillJobReqForm forEach).
function addJobReqSkillBadge(name) {
  const { reqSkills } = jobsEls();
  if (!reqSkills || typeof h !== "function") return;
  const clean = (name || "").trim();
  if (!clean) return;
  const exists = [...reqSkills.querySelectorAll(".rv-badge")].some(
    (b) => ((b.dataset.name || "").trim().toLowerCase() === clean.toLowerCase())
  );
  if (exists) return;
  const x = h("button", { type: "button", class: "rv-badge-x", title: "Kaldır" }, "×");
  const badge = h("span", { class: "rv-badge" }, clean + " ", x);
  badge.dataset.name = clean;
  x.addEventListener("click", () => badge.remove());
  reqSkills.append(badge);
}

// Gereklilik formuna eğitim kartı ekler (okul, bölüm, eğitim düzeyi) ve sil butonu bağlar.
// Kullanım: jobs-ui.js (fillJobReqForm), bindJobsUi (reqAddEdu).
function addJobReqEducationCard(edu) {
  const { reqEducation } = jobsEls();
  if (!reqEducation || typeof h !== "function" || typeof fieldGroup !== "function") return;
  edu = edu || {};
  const inst = h("input", { type: "text", class: "job-req-edu-inst", value: edu.institution || "", placeholder: "Okul" });
  const area = h("input", { type: "text", class: "job-req-edu-area", value: edu.area || "", placeholder: "Bölüm" });
  const type = h("input", { type: "text", class: "job-req-edu-type", value: edu.studyType || "", placeholder: "Eğitim düzeyi" });
  const del = h("button", { type: "button", class: "rv-del", title: "Sil" }, "×");
  const card = h("div", { class: "rv-card" },
    del,
    fieldGroup("Okul", inst),
    h("div", { class: "rv-2col" }, fieldGroup("Bölüm", area), fieldGroup("Eğitim düzeyi", type))
  );
  del.addEventListener("click", () => card.remove());
  reqEducation.append(card);
}

// Gereklilik formuna iş yeri kartı ekler (şirket, ünvan) ve sil butonu bağlar.
// Kullanım: jobs-ui.js (fillJobReqForm), bindJobsUi (reqAddWork).
function addJobReqWorkCard(exp) {
  const { reqWork } = jobsEls();
  if (!reqWork || typeof h !== "function" || typeof fieldGroup !== "function") return;
  exp = exp || {};
  const company = h("input", { type: "text", class: "job-req-work-company", value: exp.company || "", placeholder: "Şirket" });
  const position = h("input", { type: "text", class: "job-req-work-position", value: exp.position || "", placeholder: "Ünvan" });
  const del = h("button", { type: "button", class: "rv-del", title: "Sil" }, "×");
  const card = h("div", { class: "rv-card" },
    del,
    h("div", { class: "rv-2col" }, fieldGroup("Şirket", company), fieldGroup("Ünvan", position))
  );
  del.addEventListener("click", () => card.remove());
  reqWork.append(card);
}

// Gereklilik formuna dil kartı ekler (dil, seviye) ve sil butonu bağlar.
// Kullanım: jobs-ui.js (fillJobReqForm), bindJobsUi (reqAddLang).
function addJobReqLanguageCard(lang) {
  const { reqLanguages } = jobsEls();
  if (!reqLanguages || typeof h !== "function" || typeof fieldGroup !== "function") return;
  lang = lang || {};
  const name = h("input", { type: "text", class: "job-req-lang-name", value: lang.language || "", placeholder: "Dil" });
  const level = h("input", { type: "text", class: "job-req-lang-level", value: lang.fluency || "", placeholder: "Seviye" });
  const del = h("button", { type: "button", class: "rv-del", title: "Sil" }, "×");
  const card = h("div", { class: "rv-card" },
    del,
    h("div", { class: "rv-2col" }, fieldGroup("Dil", name), fieldGroup("Seviye", level))
  );
  del.addEventListener("click", () => card.remove());
  reqLanguages.append(card);
}

// Gereklilik form alanlarını temizleyip verilen req ile yetenek/eğitim/iş/dil/konum/mode doldurur.
// Kullanım: jobs-ui.js (openJobReqPanel).
function fillJobReqForm(req) {
  const els = jobsEls();
  const data = req || emptyJobRequirements();
  if (els.reqSkills) els.reqSkills.innerHTML = "";
  if (els.reqEducation) els.reqEducation.innerHTML = "";
  if (els.reqWork) els.reqWork.innerHTML = "";
  if (els.reqLanguages) els.reqLanguages.innerHTML = "";
  if (els.reqSkillInput) els.reqSkillInput.value = "";
  if (els.reqLocation) els.reqLocation.value = data.location || "";
  const mode = data.skills_mode === "or" ? "or" : "and";
  document.querySelectorAll('input[name="jobReqSkillsMode"]').forEach((el) => {
    el.checked = el.value === mode;
  });
  (data.skills || []).forEach(addJobReqSkillBadge);
  (data.education || []).forEach(addJobReqEducationCard);
  (data.work || []).forEach(addJobReqWorkCard);
  (data.languages || []).forEach(addJobReqLanguageCard);
}

// Form DOM’undan gereklilik payload’ını toplar; keepEmpty ve consumeSkill seçeneklerini destekler.
// Kullanım: jobs-ui.js (snapshotJobRequirements, snapshotJobsPanelDraft).
function collectJobRequirements(opts) {
  const keepEmpty = !!(opts && opts.keepEmpty);
  const consumeSkill = !opts || opts.consumeSkill !== false;
  if (consumeSkill) submitJobReqSkillFromInput();
  const els = jobsEls();
  const modeEl = document.querySelector('input[name="jobReqSkillsMode"]:checked');
  const skills = [...(els.reqSkills ? els.reqSkills.querySelectorAll(".rv-badge") : [])]
    .map((b) => (b.dataset.name || "").trim())
    .filter(Boolean);
  const education = [...(els.reqEducation ? els.reqEducation.querySelectorAll(".rv-card") : [])]
    .map((c) => ({
      institution: ((c.querySelector(".job-req-edu-inst") || {}).value || "").trim(),
      area: ((c.querySelector(".job-req-edu-area") || {}).value || "").trim(),
      studyType: ((c.querySelector(".job-req-edu-type") || {}).value || "").trim()
    }))
    .filter((row) => keepEmpty || row.institution || row.area || row.studyType);
  const work = [...(els.reqWork ? els.reqWork.querySelectorAll(".rv-card") : [])]
    .map((c) => ({
      company: ((c.querySelector(".job-req-work-company") || {}).value || "").trim(),
      position: ((c.querySelector(".job-req-work-position") || {}).value || "").trim()
    }))
    .filter((row) => keepEmpty || row.company || row.position);
  const languages = [...(els.reqLanguages ? els.reqLanguages.querySelectorAll(".rv-card") : [])]
    .map((c) => ({
      language: ((c.querySelector(".job-req-lang-name") || {}).value || "").trim(),
      fluency: ((c.querySelector(".job-req-lang-level") || {}).value || "").trim()
    }))
    .filter((row) => keepEmpty || row.language || row.fluency);
  return {
    skills_mode: modeEl && modeEl.value === "or" ? "or" : "and",
    skills,
    education,
    work,
    location: ((els.reqLocation && els.reqLocation.value) || "").trim(),
    languages
  };
}

// Kaydetmeden önce yetenek input’unu tüketip boş kartları atarak gereklilik anlık görüntüsü alır.
// Kullanım: jobs-ui.js (submitJobReqPanel).
function snapshotJobRequirements() {
  return collectJobRequirements({ keepEmpty: false, consumeSkill: true });
}

// Yetenek input’undaki metni rozete çevirir ve input’u temizler; boşsa hiçbir şey yapmaz.
// Kullanım: jobs-ui.js (collectJobRequirements), bindJobsUi (Ekle / Enter).
function submitJobReqSkillFromInput() {
  const { reqSkillInput } = jobsEls();
  const name = ((reqSkillInput && reqSkillInput.value) || "").trim();
  if (!name) return;
  addJobReqSkillBadge(name);
  if (reqSkillInput) reqSkillInput.value = "";
}

// Gereklilik özet/view gövdesine etiket + chip satırı ekler; values boşsa atlar.
// Kullanım: jobs-ui.js (paintJobReqViewBody — yetenek/eğitim/iş/konum/dil satırları).
function appendJobReqSummaryRow(parent, label, values) {
  if (!values.length) return;
  const row = document.createElement("div");
  row.className = "job-req-row";
  const name = document.createElement("div");
  name.className = "job-req-row-label";
  name.textContent = label;
  const wrap = document.createElement("div");
  wrap.className = "job-req-chips";
  values.forEach((text) => {
    const chip = document.createElement("span");
    chip.className = "job-req-chip";
    chip.textContent = text;
    wrap.appendChild(chip);
  });
  row.append(name, wrap);
  parent.appendChild(row);
}

// Detay üstündeki gereklilik kutusunu gösterir ve özet metnini (“N gereklilik” / “Gereklilik yok”) günceller.
// Kullanım: jobs-ui.js (paintJobDetail, showJobDetail yükleme/hata).
function paintJobRequirements(state) {
  const { reqBox, reqSummary } = jobsEls();
  if (!reqBox) return;
  if (!state) {
    reqBox.classList.add("hidden");
    return;
  }
  reqBox.classList.remove("hidden");
  const groups = jobReqItemGroups(jobRequirementsFromState(state));
  if (!reqSummary) return;
  reqSummary.textContent = groups.count
    ? groups.count + " gereklilik"
    : "Gereklilik yok";
}

// Pozisyon ekleme (create) veya gereklilik düzenleme (edit) overlay’ini açar; formu doldurur ve mod başlığını ayarlar.
// Kullanım: jobs-ui.js (restoreJobsPanelDraft), bindJobsUi (ekle / düzenle / view→edit).
function openJobReqPanel(mode, req, extra) {
  const els = jobsEls();
  if (!els.reqPanel) return;
  closeJobAssignPanel();
  closeJobAppProcessPanel();
  closeJobReqViewPanel();
  jobReqMode = mode === "edit" ? "edit" : "create";
  if (els.reqPanelTitle) {
    els.reqPanelTitle.textContent = jobReqMode === "edit"
      ? "Gereklilikleri düzenle"
      : "Pozisyon ekle";
  }
  if (els.reqTitleWrap) els.reqTitleWrap.classList.toggle("hidden", jobReqMode === "edit");
  if (els.reqSubmit) els.reqSubmit.textContent = jobReqMode === "edit" ? "Kaydet" : "Pozisyon ekle";
  fillJobReqForm(req || emptyJobRequirements());
  if (els.reqJobTitle) els.reqJobTitle.value = (extra && extra.title) || "";
  if (els.reqSkillInput) els.reqSkillInput.value = (extra && extra.skillInput) || "";
  els.reqPanel.classList.remove("hidden");
  els.reqPanel.setAttribute("aria-hidden", "false");
  if (jobReqMode === "create" && els.reqJobTitle && !(extra && extra.restore)) els.reqJobTitle.focus();
  if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
}

// Atama adım-1 listesinde gösterilecek adayları seçer; “yalnızca eşleşenler” açıksa matches_requirements filtreler.
// Kullanım: jobs-ui.js (paintAssignCheckList).
function assignCandidatesToShow(state) {
  const all = (state && state.available_candidates) || [];
  const els = jobsEls();
  const hasReq = !!(state && state.has_requirements);
  const matchOnly = hasReq && els.assignMatchOnly && els.assignMatchOnly.checked;
  if (!matchOnly) return all;
  return all.filter((c) => c.matches_requirements);
}

// Adayın kayıt/güncelleme zamanını milisaniye olarak çıkarır (savedAt veya updated_at/created_at).
// Kullanım: jobs-ui.js (hydrateJobCandidateDates, paintAssignCheckList yaş rozeti).
function assignCandidateSavedAt(cand) {
  if (!cand) return 0;
  if (typeof cand.savedAt === "number" && Number.isFinite(cand.savedAt) && cand.savedAt > 0) {
    return cand.savedAt;
  }
  const raw = cand.updated_at || cand.created_at || cand.updatedAt || "";
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (!raw) return 0;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) && ts > 0 ? ts : 0;
}

// Aday için eşleştirme anahtarı üretir (profileHandleKey veya linkedin_handle küçük harf).
// Kullanım: jobs-ui.js (hydrateJobCandidateDates).
function assignCandidateHandleKey(cand) {
  if (typeof profileHandleKey === "function") {
    return profileHandleKey((cand && cand.profile_url) || "", (cand && cand.linkedin_handle) || "");
  }
  return String((cand && cand.linkedin_handle) || "").toLowerCase();
}

// Atanabilir adaylarda eksik tarihler varsa depo indeksinden updated_at doldurur (yaş rozeti için).
// Kullanım: jobs-ui.js (restoreJobAssignPanel, openJobAssignPanel).
async function hydrateJobCandidateDates(state) {
  const list = (state && state.available_candidates) || [];
  if (!list.length || list.every((c) => assignCandidateSavedAt(c))) return;
  if (typeof fetchSavedDepotIndex !== "function") return;
  const index = await fetchSavedDepotIndex();
  const people = (index && index.candidates) || [];
  if (!people.length) return;
  const byHandle = new Map();
  for (const person of people) {
    const key = assignCandidateHandleKey(person);
    if (key && (person.updated_at || assignCandidateSavedAt(person))) {
      byHandle.set(key, person.updated_at || person.created_at || "");
    }
  }
  for (const cand of list) {
    if (assignCandidateSavedAt(cand)) continue;
    const key = assignCandidateHandleKey(cand);
    if (key && byHandle.has(key)) cand.updated_at = byHandle.get(key);
  }
}

// Create modunda yeni pozisyon + gereklilik kaydeder; edit’te updateJobRequirements çağırır ve detayı yeniler.
// Kullanım: bindJobsUi (jobReqSubmit tıklaması).
async function submitJobReqPanel() {
  const els = jobsEls();
  const req = snapshotJobRequirements();
  if (els.reqSubmit) els.reqSubmit.disabled = true;
  try {
    if (jobReqMode === "create") {
      const title = ((els.reqJobTitle && els.reqJobTitle.value) || "").trim();
      if (!title) {
        if (els.reqJobTitle) els.reqJobTitle.focus();
        jobsOpts.onToast("Pozisyon adı boş olamaz.", "error");
        return;
      }
      jobsOpts.onStatus("Pozisyon ekleniyor...");
      const created = await createJob(title, req);
      closeJobReqPanel();
      jobsOpts.onToast("Pozisyon eklendi.", "success");
      if (created && created.id) {
        await showJobDetail(created.id);
      } else {
        await renderJobsList();
      }
      return;
    }
    const jobId = jobDetailState && jobDetailState.id;
    if (!jobId) return;
    jobsOpts.onStatus("Gereklilikler kaydediliyor...");
    jobDetailState = await updateJobRequirements(jobId, req);
    closeJobReqPanel();
    await paintJobDetail(jobDetailState);
    jobsOpts.onStatus("");
    jobsOpts.onToast("Gereklilikler kaydedildi.", "success");
  } catch (err) {
    if (handleJobsAuthExpired(err)) return;
    jobsOpts.onStatus("");
    jobsOpts.onToast((err && err.message) || "Kaydedilemedi.", "error");
  } finally {
    if (els.reqSubmit) els.reqSubmit.disabled = false;
  }
}

// Pozisyon detayı üstündeki aday süreç overlay’ini kapatır; süreç güncelleme hook’unu temizler (süreçler sayfasına gitmez).
// Kullanım: jobs-ui.js (hideJobsViews, panel geçişleri, yenileme/kapanış yolları, Escape).
function closeJobAppProcessPanel() {
  const els = jobsEls();
  jobAppProcessId = 0;
  jobAppCandidateHandle = "";
  jobAppProcessOnAfter = null;
  if (typeof closeProcessUpdatePanel === "function") closeProcessUpdatePanel();
  if (typeof setProcessChangeHook === "function") setProcessChangeHook(null);
  if (!els.appProcessPanel) return;
  els.appProcessPanel.classList.add("hidden");
  els.appProcessPanel.setAttribute("aria-hidden", "true");
  if (els.appProcessBody) els.appProcessBody.innerHTML = "";
  if (typeof schedulePersistOpenPanelDraft === "function") schedulePersistOpenPanelDraft();
}

// Pipeline defterinden yalnızca bu başvurunun bloğunu panele basar; başvuru yoksa false döner.
// Kullanım: jobs-ui.js (refreshJobAppProcessAfterChange, openJobAppProcessPanel).
function paintJobAppProcessBody(ledger, applicationId) {
  const { appProcessBody } = jobsEls();
  if (!appProcessBody) return false;
  appProcessBody.innerHTML = "";
  const app = ((ledger && ledger.applications) || []).find((a) => a.id === applicationId);
  if (!app) return false;
  const canUpdate = !!((ledger && ledger.activities) || []).length;
  appProcessBody.appendChild(paintProcessJobBlock(app, canUpdate));
  return true;
}

// Detay ekranı açıkken görünümü gizlemeden pozisyon detayını yeniden çeker ve boyar (rozet güncellemesi).
// Kullanım: jobs-ui.js (refreshJobAppProcessAfterChange).
async function refreshJobDetailQuiet() {
  const { jobDetailView } = jobsEls();
  if (!jobDetailView || jobDetailView.classList.contains("hidden")) return;
  const jobId = jobDetailState && jobDetailState.id;
  if (!jobId) return;
  try {
    jobDetailState = await fetchJobDetail(jobId);
    await paintJobDetail(jobDetailState);
  } catch (_) { /* rozet yenilenmese de panel durur */ }
}

// Süreç güncelle/geri al sonrası paneli yerinde yeniler; kayıt kalmadıysa kapatır ve detayı sessiz yeniler.
// Kullanım: setProcessChangeHook ile bağlanır (openJobAppProcessPanel).
async function refreshJobAppProcessAfterChange() {
  const extra = jobAppProcessOnAfter;
  const appId = jobAppProcessId;
  const handle = jobAppCandidateHandle;
  if (!appId || !handle) {
    closeJobAppProcessPanel();
    await refreshJobDetailQuiet();
    if (typeof extra === "function") await extra();
    jobsOpts.onStatus("");
    return;
  }
  try {
    processLedger = await fetchPipelineLedger(handle);
    if (!paintJobAppProcessBody(processLedger, appId)) {
      closeJobAppProcessPanel();
    }
  } catch (_) {
    closeJobAppProcessPanel();
  }
  await refreshJobDetailQuiet();
  if (typeof extra === "function") await extra();
  jobsOpts.onStatus("");
}

// Atanmış aday kartından o başvurunun süreç defterini overlay olarak açar; süreçler sayfasına gitmez.
// Kullanım: jobs-ui.js (restoreJobsPanelDraft, paintJobDetail tıklama), pipeline-ui.js.
async function openJobAppProcessPanel(app, opts) {
  const els = jobsEls();
  const handle = profileHandleKey(
    (app && app.profile_url) || "",
    (app && app.linkedin_handle) || (opts && opts.handle) || ""
  );
  if (!els.appProcessPanel || !app || !app.id || !handle) {
    jobsOpts.onToast("Süreç paneli açılamadı.", "error");
    return;
  }
  jobAppProcessId = app.id;
  jobAppCandidateHandle = handle;
  jobAppProcessOnAfter = opts && typeof opts.onAfterChange === "function"
    ? opts.onAfterChange
    : null;
  if (els.appProcessTitle) {
    els.appProcessTitle.textContent =
      (opts && opts.title) ||
      app.candidate_name ||
      app.linkedin_handle ||
      app.job_title ||
      "Süreç";
  }
  if (els.appProcessBody) {
    els.appProcessBody.innerHTML = "";
    const loading = document.createElement("div");
    loading.className = "hint";
    loading.textContent = "Süreç yükleniyor...";
    els.appProcessBody.appendChild(loading);
  }
  els.appProcessPanel.classList.remove("hidden");
  els.appProcessPanel.setAttribute("aria-hidden", "false");
  if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
  setProcessChangeHook(refreshJobAppProcessAfterChange);
  jobsOpts.onStatus("Süreç yükleniyor...");
  try {
    processLedger = await fetchPipelineLedger(handle);
    if (jobAppProcessId !== app.id) return;
    if (!paintJobAppProcessBody(processLedger, app.id)) {
      closeJobAppProcessPanel();
      jobsOpts.onToast("Bu işin süreç kaydı bulunamadı.", "error");
      jobsOpts.onStatus("");
      return;
    }
    jobsOpts.onStatus("");
  } catch (err) {
    if (jobAppProcessId !== app.id) return;
    if (handleJobsAuthExpired(err)) return;
    closeJobAppProcessPanel();
    jobsOpts.onToast((err && err.message) || "Süreç paneli açılamadı.", "error");
    jobsOpts.onStatus("");
  }
}

// Detaydaki atama kutusunu gösterir; atanacak aday ve aktivite varsa buton, yoksa neden ipucu metni.
// Kullanım: jobs-ui.js (paintJobDetail, showJobDetail hata yolu).
function paintJobAssign(state, availableOverride) {
  const { assignBox, assignOpen, assignHint } = jobsEls();
  if (!assignBox) return;
  if (!state) {
    assignBox.classList.add("hidden");
    return;
  }
  const available = availableOverride || (state.available_candidates || []);
  const activities = state.activities || [];
  assignBox.classList.remove("hidden");
  const canAssign = !!(available.length && activities.length);
  if (assignOpen) assignOpen.classList.toggle("hidden", !canAssign);
  if (!assignHint) return;
  if (canAssign) {
    assignHint.textContent = "";
    assignHint.classList.add("hidden");
    return;
  }
  assignHint.textContent = activities.length
    ? "Bu şirkette atanacak aday kalmadı."
    : "Önce depoda aktivite tanımlayın.";
  assignHint.classList.remove("hidden");
}

// Atama adım-1’de atanabilir aday checkbox listesini çizer; İncele/LinkedIn aksiyonları ve boş durum metinleri.
// Kullanım: jobs-ui.js (restoreJobAssignPanel, openJobAssignPanel), bindJobsUi (eşleşme filtresi change).
function paintAssignCheckList(state) {
  const {
    assignCheckList, assignEmpty, assignFilter, assignNext, assignCancel1,
    assignMatchWrap
  } = jobsEls();
  if (!assignCheckList) return;
  assignCheckList.innerHTML = "";
  const all = (state && state.available_candidates) || [];
  const hasReq = !!(state && state.has_requirements);
  if (assignMatchWrap) assignMatchWrap.classList.toggle("hidden", !hasReq);
  const available = assignCandidatesToShow(state);
  if (assignFilter) assignFilter.value = "";
  if (!all.length) {
    assignCheckList.classList.add("hidden");
    if (assignEmpty) {
      assignEmpty.textContent = "Bu şirketteki tüm kayıtlı adaylar bu pozisyona atanmış.";
      assignEmpty.classList.remove("hidden");
    }
    if (assignFilter) assignFilter.classList.add("hidden");
    if (assignNext) assignNext.classList.add("hidden");
    if (assignCancel1) assignCancel1.textContent = "Kapat";
    return;
  }
  if (!available.length) {
    assignCheckList.classList.add("hidden");
    if (assignEmpty) {
      assignEmpty.textContent = "Gerekliliğe uyan aday yok. Filtreyi kapatarak tüm adayları görebilirsiniz.";
      assignEmpty.classList.remove("hidden");
    }
    if (assignFilter) assignFilter.classList.add("hidden");
    if (assignNext) assignNext.classList.add("hidden");
    if (assignCancel1) assignCancel1.textContent = "İptal";
    return;
  }
  assignCheckList.classList.remove("hidden");
  if (assignEmpty) assignEmpty.classList.add("hidden");
  if (assignFilter) assignFilter.classList.remove("hidden");
  if (assignNext) assignNext.classList.remove("hidden");
  if (assignCancel1) assignCancel1.textContent = "İptal";
  for (const cand of available) {
    const row = document.createElement("div");
    row.className = "check-row";
    const hay = [cand.name, cand.linkedin_handle].filter(Boolean).join(" ");
    row.dataset.label = hay;

    const select = document.createElement("label");
    select.className = "check-row-select";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "job-cand-check";
    box.value = cand.linkedin_handle || "";

    const profileUrl =
      (typeof normalizeProfileUrl === "function" && normalizeProfileUrl(cand.profile_url || "")) ||
      cand.profile_url ||
      (cand.linkedin_handle ? "https://www.linkedin.com/in/" + cand.linkedin_handle : "");
    const handleLabel =
      (typeof formatProfileHandle === "function" && formatProfileHandle(profileUrl)) ||
      (cand.linkedin_handle ? "/" + cand.linkedin_handle : "—");

    const main = document.createElement("span");
    main.className = "check-row-main";
    const handleEl = document.createElement("span");
    handleEl.className = "hist-id";
    handleEl.textContent = handleLabel;
    handleEl.title = profileUrl || handleLabel;

    const nameLine = document.createElement("span");
    nameLine.className = "check-row-name-line";
    const name = document.createElement("span");
    name.className = "check-row-name";
    name.textContent = cand.name || cand.linkedin_handle || "İsimsiz aday";
    name.title = name.textContent;
    nameLine.append(name);
    const ts = assignCandidateSavedAt(cand);
    const age = typeof historyAgeInfo === "function" && ts ? historyAgeInfo(ts) : null;
    if (age) {
      const pill = document.createElement("span");
      pill.className = "hist-age hist-age-" + age.tone;
      pill.textContent = age.label;
      const when = typeof formatHistoryWhen === "function" ? formatHistoryWhen(ts) : "";
      if (when) pill.title = when;
      nameLine.append(pill);
    }
    main.append(handleEl, nameLine);
    select.append(box, main);

    const reviewBtn = document.createElement("button");
    reviewBtn.type = "button";
    reviewBtn.className = "job-cand-review";
    reviewBtn.textContent = "İncele";
    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "hist-open";
    openBtn.title = "LinkedIn profilini aç";
    openBtn.setAttribute("aria-label", "LinkedIn profilini aç");
    openBtn.innerHTML = LINKEDIN_OPEN_SVG;
    if (profileUrl && /^https?:\/\//i.test(profileUrl)) {
      reviewBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await openAssignCandidateReview(cand, profileUrl);
      });
      openBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        chrome.tabs.create({ url: profileUrl, active: true });
      });
    } else {
      reviewBtn.disabled = true;
      openBtn.disabled = true;
    }

    const actions = document.createElement("div");
    actions.className = "check-row-actions";
    actions.append(reviewBtn, openBtn);
    row.append(select, actions);
    assignCheckList.append(row);
  }
}

// Atama listesindeki İncele: şirket deposundan adayı yükleyip onOpenCandidateReview ile paneli açar.
// Kullanım: jobs-ui.js (paintAssignCheckList satır İncele butonu).
async function openAssignCandidateReview(cand, profileUrl) {
  const handle = cand.linkedin_handle || "";
  const url = profileUrl || cand.profile_url || "";
  if (!url) {
    jobsOpts.onToast("Profil URL’si yok; kayıt getirilemedi.", "error");
    return;
  }
  const ts = cand.updated_at ? Date.parse(cand.updated_at) : 0;
  jobsOpts.onStatus("Aday şirket deposundan yükleniyor...");
  try {
    await jobsOpts.onOpenCandidateReview({
      handle,
      url,
      savedAt: Number.isFinite(ts) ? ts : 0
    });
  } catch (err) {
    if (handleJobsAuthExpired(err)) return;
    jobsOpts.onStatus("");
    jobsOpts.onToast((err && err.message) || "Aday formu alınamadı.", "error");
  }
}

// Seçilen adaylar için aktivite seçim satırlarını adım-2’ye basar; birden fazla adayda bulk select gösterir.
// Kullanım: jobs-ui.js (goJobAssignStep2).
function paintAssignActivityRows(selected) {
  const { assignRows, assignBulk } = jobsEls();
  if (!assignRows) return;
  assignRows.innerHTML = "";
  const activities = (jobDetailState && jobDetailState.activities) || [];
  const bulkWrap = assignBulk && assignBulk.closest(".jobs-bulk");
  if (bulkWrap) bulkWrap.classList.toggle("hidden", (selected || []).length < 2);
  if (assignBulk && (selected || []).length >= 2) {
    fillSelect(assignBulk, activities, "Hepsine aynı aktivite…");
  }
  for (const cand of selected) {
    const row = document.createElement("div");
    row.className = "jobs-assign-row";
    row.dataset.handle = cand.linkedin_handle || "";
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = cand.name || cand.linkedin_handle || "İsimsiz aday";
    const sel = document.createElement("select");
    sel.className = "job-row-activity";
    fillSelect(sel, activities, "Aktivite seç…");
    row.append(name, sel);
    assignRows.append(row);
  }
}

// Atama adım-1’de işaretli aday checkbox’larından linkedin_handle listesini döndürür.
// Kullanım: jobs-ui.js (snapshotJobAssignDraft), bindJobsUi (İleri).
function selectedAssignHandles() {
  return [...document.querySelectorAll(".job-cand-check:checked")]
    .map((box) => box.value || "")
    .filter(Boolean);
}

// Seçilen handle’larla aktivite seçim adımına geçer; başlığı ve adım görünürlüğünü günceller.
// Kullanım: jobs-ui.js (restoreJobAssignPanel), bindJobsUi (assignNext).
function goJobAssignStep2(handles) {
  const els = jobsEls();
  const available = (jobDetailState && jobDetailState.available_candidates) || [];
  const selected = (handles || []).map((handle) => {
    return available.find((c) => c.linkedin_handle === handle) || {
      linkedin_handle: handle,
      name: handle
    };
  });
  paintAssignActivityRows(selected);
  if (els.assignTitle) els.assignTitle.textContent = "Aktivite seç";
  if (els.assignStep1) els.assignStep1.classList.add("hidden");
  if (els.assignStep2) els.assignStep2.classList.remove("hidden");
}

// Kayıtlı atama paneli taslağını geri yükler (filtre, seçimler, adım-2 aktiviteleri, bulk).
// Kullanım: jobs-ui.js (restoreJobsPanelDraft — jobAssign / jobCandidateReview).
async function restoreJobAssignPanel(draft) {
  const els = jobsEls();
  if (!els.assignPanel || !jobDetailState) return;
  closeJobReqPanel();
  closeJobAppProcessPanel();
  closeJobReqViewPanel();
  if (els.assignMatchOnly) els.assignMatchOnly.checked = draft.matchOnly !== false;
  await hydrateJobCandidateDates(jobDetailState);
  paintAssignCheckList(jobDetailState);
  const handles = draft.selectedHandles || [];
  document.querySelectorAll(".job-cand-check").forEach((box) => {
    box.checked = handles.indexOf(box.value) !== -1;
  });
  if (els.assignFilter) {
    els.assignFilter.value = draft.filter || "";
    const q = (draft.filter || "").trim().toLowerCase();
    if (els.assignCheckList) {
      els.assignCheckList.querySelectorAll(".check-row").forEach((row) => {
        const hay = (row.dataset.label || "").toLowerCase();
        row.classList.toggle("hidden", !!(q && !hay.includes(q)));
      });
    }
  }
  if (draft.step === 2 && handles.length) {
    goJobAssignStep2(handles);
    const map = draft.activities || {};
    document.querySelectorAll(".jobs-assign-row").forEach((row) => {
      const sel = row.querySelector(".job-row-activity");
      const handle = row.dataset.handle;
      if (sel && map[handle]) sel.value = String(map[handle]);
    });
    if (els.assignBulk && draft.bulk) els.assignBulk.value = String(draft.bulk);
  }
  els.assignPanel.classList.remove("hidden");
  els.assignPanel.setAttribute("aria-hidden", "false");
}

// Açık atama panelinin durumunu (adım, filtre, seçimler, aktiviteler, bulk) draft nesnesine çevirir.
// Kullanım: jobs-ui.js (snapshotJobsPanelDraft — inceleme iç içe + varsayılan).
function snapshotJobAssignDraft() {
  const els = jobsEls();
  if (!els.assignPanel || els.assignPanel.classList.contains("hidden")) return null;
  const step2 = !!(els.assignStep2 && !els.assignStep2.classList.contains("hidden"));
  const fromRows = [...document.querySelectorAll(".jobs-assign-row")]
    .map((row) => row.dataset.handle || "")
    .filter(Boolean);
  const activities = {};
  document.querySelectorAll(".jobs-assign-row").forEach((row) => {
    const sel = row.querySelector(".job-row-activity");
    if (sel && sel.value) activities[row.dataset.handle] = Number(sel.value);
  });
  return {
    kind: "jobAssign",
    jobId: jobDetailState && jobDetailState.id,
    step: step2 ? 2 : 1,
    matchOnly: !!(els.assignMatchOnly && els.assignMatchOnly.checked),
    filter: (els.assignFilter && els.assignFilter.value) || "",
    selectedHandles: step2 ? fromRows : selectedAssignHandles(),
    activities,
    bulk: (els.assignBulk && els.assignBulk.value) || ""
  };
}

// Açık jobs overlay’lerinden (aday inceleme, süreç, gereklilik, view, atama) hangisi varsa draft toplar.
// Kullanım: registerPanelDraftCollector ile history.js persist akışına bağlanır (bindJobsUi).
function snapshotJobsPanelDraft() {
  const els = jobsEls();
  if (isJobCandidateReviewPanelOpen()) {
    return {
      kind: "jobCandidateReview",
      jobId: jobDetailState && jobDetailState.id,
      handle: jobCandidateReviewHandle,
      url: jobCandidateReviewUrl,
      assign: snapshotJobAssignDraft()
    };
  }
  const updatePanel = document.getElementById("processUpdatePanel");
  const appOpen = !!(els.appProcessPanel && !els.appProcessPanel.classList.contains("hidden"));
  if (updatePanel && !updatePanel.classList.contains("hidden") && appOpen) {
    const activity = document.getElementById("processUpdateActivity");
    return {
      kind: "processUpdate",
      from: "jobAppProcess",
      jobId: jobDetailState && jobDetailState.id,
      handle: jobAppCandidateHandle,
      applicationId: jobAppProcessId,
      activityId: activity && activity.value ? Number(activity.value) : 0
    };
  }
  if (appOpen) {
    return {
      kind: "jobAppProcess",
      jobId: jobDetailState && jobDetailState.id,
      handle: jobAppCandidateHandle,
      applicationId: jobAppProcessId
    };
  }
  if (els.reqPanel && !els.reqPanel.classList.contains("hidden")) {
    return {
      kind: "jobReq",
      mode: jobReqMode || "create",
      jobId: jobReqMode === "edit" ? (jobDetailState && jobDetailState.id) : null,
      title: (els.reqJobTitle && els.reqJobTitle.value) || "",
      skillInput: (els.reqSkillInput && els.reqSkillInput.value) || "",
      requirements: collectJobRequirements({ keepEmpty: true, consumeSkill: false })
    };
  }
  if (els.reqViewPanel && !els.reqViewPanel.classList.contains("hidden")) {
    return { kind: "jobReqView", jobId: jobDetailState && jobDetailState.id };
  }
  return snapshotJobAssignDraft();
}

// Popup yeniden açılışında jobs panel taslağını (gereklilik / view / atama / inceleme / süreç) geri yükler.
// Kullanım: history.js (applyPopupPanelDraft).
async function restoreJobsPanelDraft(draft) {
  if (!draft) return false;
  if (draft.kind === "jobReq") {
    if (draft.mode === "edit") {
      if (!jobDetailState || (draft.jobId && jobDetailState.id !== draft.jobId)) return true;
      openJobReqPanel("edit", draft.requirements || emptyJobRequirements(), {
        skillInput: draft.skillInput || "",
        restore: true
      });
      return true;
    }
    openJobReqPanel("create", draft.requirements || emptyJobRequirements(), {
      title: draft.title || "",
      skillInput: draft.skillInput || "",
      restore: true
    });
    return true;
  }
  if (draft.kind === "jobReqView") {
    if (!jobDetailState) return true;
    openJobReqViewPanel();
    return true;
  }
  if (draft.kind === "jobAssign") {
    if (!jobDetailState) return true;
    await restoreJobAssignPanel(draft);
    return true;
  }
  if (draft.kind === "jobCandidateReview") {
    // scrape inceleme kuyruğu #reviewView’ı kullanır; ikisini birden restore etme.
    if (typeof getScrapeInbox === "function") {
      try {
        const inbox = await getScrapeInbox();
        if (inbox && inbox.items && inbox.items.length) return true;
      } catch (_) { /* yoksay */ }
    }
    if (!jobDetailState) return true;
    if (draft.assign) await restoreJobAssignPanel(draft.assign);
    else await restoreJobAssignPanel(draft);
    if (draft.url && typeof jobsOpts.onOpenCandidateReview === "function") {
      await jobsOpts.onOpenCandidateReview({
        handle: draft.handle || "",
        url: draft.url
      });
    }
    return true;
  }
  if (draft.kind === "jobAppProcess" || (draft.kind === "processUpdate" && draft.from === "jobAppProcess")) {
    if (!jobDetailState) return true;
    const app = ((jobDetailState.applications) || []).find((a) => a.id === draft.applicationId);
    if (!app) return true;
    await openJobAppProcessPanel(app);
    if (draft.kind === "processUpdate" && typeof openProcessUpdatePanel === "function") {
      const ledgerApp = ((processLedger && processLedger.applications) || [])
        .find((a) => a.id === draft.applicationId);
      if (ledgerApp) {
        openProcessUpdatePanel(ledgerApp);
        const activity = document.getElementById("processUpdateActivity");
        if (activity && draft.activityId) {
          activity.value = String(draft.activityId);
          if (typeof syncSelectDisplay === "function") syncSelectDisplay(activity);
        }
      }
    }
    return true;
  }
  return false;
}

// Çoklu atama panelini açar; diğer overlay’leri kapatır, tarihleri hydrate eder ve aday seçim adımını gösterir.
// Kullanım: bindJobsUi (jobAssignOpenBtn).
async function openJobAssignPanel() {
  if (!jobDetailState) return;
  const els = jobsEls();
  if (!els.assignPanel) return;
  closeJobAssignPanel();
  closeJobAppProcessPanel();
  closeJobReqPanel();
  if (els.assignMatchOnly) els.assignMatchOnly.checked = true;
  await hydrateJobCandidateDates(jobDetailState);
  paintAssignCheckList(jobDetailState);
  els.assignPanel.classList.remove("hidden");
  els.assignPanel.setAttribute("aria-hidden", "false");
  if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
}

// Pozisyon detayını boyar: başlık, gereklilik özeti, atanmış aday kartları ve atama kutusu.
// Kullanım: jobs-ui.js (submitJobReqPanel, refreshJobDetailQuiet, showJobDetail, submitJobAssign).
async function paintJobDetail(state) {
  const { detailList, detailTitle } = jobsEls();
  if (detailTitle) detailTitle.textContent = (state && state.title) || "Pozisyon";
  paintJobRequirements(state);
  if (!detailList) return;
  detailList.innerHTML = "";
  const apps = (state && state.applications) || [];
  const available = (state && state.available_candidates) || [];
  if (!apps.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu pozisyona henüz aday atanmadı.";
    detailList.appendChild(empty);
    paintJobAssign(state, available);
    return;
  }
  for (const app of apps) {
    const row = document.createElement("div");
    row.className = "hist-row";
    const card = document.createElement("button");
    card.type = "button";
    card.className = "hist-item jobs-app-card";
    const body = document.createElement("div");
    body.className = "hist-body";
    const main = document.createElement("div");
    main.className = "hist-main";
    const nameEl = document.createElement("div");
    nameEl.className = "hist-name";
    nameEl.textContent = app.candidate_name || app.linkedin_handle || "İsimsiz aday";
    const handleEl = document.createElement("div");
    handleEl.className = "hist-id";
    handleEl.textContent = app.linkedin_handle ? "/" + app.linkedin_handle : "—";
    main.append(nameEl, handleEl);
    const badges = document.createElement("div");
    badges.className = "hist-badges";
    const badge = document.createElement("span");
    badge.className = "hist-badge sent";
    badge.textContent = app.activity_name || "—";
    badges.append(badge);
    body.append(main, badges);
    card.append(body);
    card.addEventListener("click", () => {
      openJobAppProcessPanel(app);
    });
    row.append(card);
    detailList.appendChild(row);
  }
  paintJobAssign(state, available);
}

// Açık pozisyonlar listesini gösterir, navigasyon state’ini ayarlar ve depodan listeyi yükler.
// Kullanım: jobs-ui.js (showJobDetail boş id, geri), main.js (sekme / restore / navigasyon).
async function showJobs() {
  cancelJobsLoad();
  jobsOpts.hideAllViews();
  jobsOpts.setHistoryLayoutMode(true);
  const { jobsView } = jobsEls();
  if (jobsView) jobsView.classList.remove("hidden");
  document.body.dataset.page = "jobs";
  await setActiveJobId(null);
  await setPopupView("jobs");
  jobsOpts.markLoggedInTab("pozisyonlar");
  await renderJobsList();
}

// Pozisyon detayını açar: fetchJobDetail + paintJobDetail; atanmış adaylar ve atama kutusu.
// Kullanım: jobs-ui.js (buildJobRow tıklama, create sonrası, yenile), main.js (restore / navigasyon).
async function showJobDetail(jobId) {
  if (!jobId) {
    await showJobs();
    return;
  }
  jobsOpts.hideAllViews();
  jobsOpts.setHistoryLayoutMode(true);
  const { jobDetailView, detailList, detailRefresh } = jobsEls();
  if (jobDetailView) jobDetailView.classList.remove("hidden");
  document.body.dataset.page = "job-detail";
  await setActiveJobId(jobId);
  await setPopupView("jobDetail");
  jobsOpts.markLoggedInTab("pozisyonlar");
  showJobsLoading(detailList, detailRefresh);
  paintJobRequirements(null);
  jobsOpts.onStatus("Pozisyon yükleniyor...");
  try {
    jobDetailState = await fetchJobDetail(jobId);
    await paintJobDetail(jobDetailState);
    if (detailRefresh) detailRefresh.disabled = false;
    jobsOpts.onStatus("");
  } catch (err) {
    if (handleJobsAuthExpired(err)) return;
    jobDetailState = null;
    if (detailList) {
      detailList.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "hist-empty";
      empty.textContent = "Pozisyon yüklenemedi.";
      detailList.appendChild(empty);
    }
    paintJobAssign(null);
    paintJobRequirements(null);
    if (detailRefresh) detailRefresh.disabled = false;
    jobsOpts.onStatus((err && err.message) || "Pozisyon yüklenemedi.", "error");
  }
}

// Paneldeki seçili adayları aktiviteleriyle birlikte bu pozisyona atar; başarıda paneli kapatıp detayı yeniler.
// Kullanım: bindJobsUi (jobAssignSubmit).
async function submitJobAssign() {
  const { assignRows, assignSubmit } = jobsEls();
  const jobId = jobDetailState && jobDetailState.id;
  if (!jobId || !assignRows) return;
  const assignments = [...assignRows.querySelectorAll(".jobs-assign-row")].map((row) => {
    const sel = row.querySelector(".job-row-activity");
    return {
      handle: row.dataset.handle || "",
      activity_id: sel && sel.value ? Number(sel.value) : 0
    };
  });
  if (!assignments.length || assignments.some((a) => !a.handle || !a.activity_id)) {
    jobsOpts.onToast("Her aday için aktivite seçin.", "error");
    return;
  }
  if (assignSubmit) assignSubmit.disabled = true;
  try {
    jobsOpts.onStatus("Adaylar atanıyor...");
    jobDetailState = await assignJobCandidates(jobId, assignments);
    closeJobAssignPanel();
    await paintJobDetail(jobDetailState);
    jobsOpts.onStatus("");
    const n = assignments.length;
    jobsOpts.onToast(n === 1 ? "Aday pozisyona atandı." : n + " aday pozisyona atandı.", "success");
  } catch (err) {
    if (handleJobsAuthExpired(err)) return;
    jobsOpts.onStatus("");
    jobsOpts.onToast((err && err.message) || "Aday atanamadı.", "error");
  } finally {
    if (assignSubmit) assignSubmit.disabled = false;
  }
}

// Toast/status/auth/görünüm geri çağrılarını bağlar; liste, ekle, sil, gereklilik, atama ve Escape dinleyicilerini kurar.
// Kullanım: main.js (popup init).
function bindJobsUi(opts) {
  jobsOpts = Object.assign(jobsOpts, opts || {});
  const els = jobsEls();
  if (!els.jobsView || !els.jobDetailView) return;

  if (els.refreshBtn) {
    els.refreshBtn.addEventListener("click", () => {
      renderJobsList();
    });
  }
  if (els.search) {
    els.search.addEventListener("input", () => {
      if (els.filters && els.filters.classList.contains("disabled")) return;
      paintJobsList();
    });
  }
  if (els.addBtn) els.addBtn.addEventListener("click", () => openJobReqPanel("create"));
  if (els.detailBack) {
    els.detailBack.addEventListener("click", () => {
      showJobs();
    });
  }
  if (els.detailRefresh) {
    els.detailRefresh.addEventListener("click", () => {
      const id = jobDetailState && jobDetailState.id;
      if (id) showJobDetail(id);
    });
  }
  if (els.reqViewBtn) els.reqViewBtn.addEventListener("click", openJobReqViewPanel);
  if (els.reqEditBtn) {
    els.reqEditBtn.addEventListener("click", () => {
      openJobReqPanel("edit", jobRequirementsFromState(jobDetailState));
    });
  }
  if (els.reqViewClose) els.reqViewClose.addEventListener("click", closeJobReqViewPanel);
  if (els.reqViewCloseX) els.reqViewCloseX.addEventListener("click", closeJobReqViewPanel);
  if (els.reqViewEdit) {
    els.reqViewEdit.addEventListener("click", () => {
      closeJobReqViewPanel();
      openJobReqPanel("edit", jobRequirementsFromState(jobDetailState));
    });
  }
  if (typeof ignoreOverlayBackdropClick === "function") {
    ignoreOverlayBackdropClick(els.reqViewPanel);
    ignoreOverlayBackdropClick(els.reqPanel);
    ignoreOverlayBackdropClick(els.appProcessPanel);
    ignoreOverlayBackdropClick(els.assignPanel);
    ignoreOverlayBackdropClick(els.candReviewPanel);
  }
  if (els.reqClose) els.reqClose.addEventListener("click", closeJobReqPanel);
  if (els.reqCancel) els.reqCancel.addEventListener("click", closeJobReqPanel);
  if (els.reqAddSkill) els.reqAddSkill.addEventListener("click", submitJobReqSkillFromInput);
  if (els.reqSkillInput) {
    els.reqSkillInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitJobReqSkillFromInput();
      }
    });
  }
  if (els.reqAddEdu) els.reqAddEdu.addEventListener("click", () => addJobReqEducationCard());
  if (els.reqAddWork) els.reqAddWork.addEventListener("click", () => addJobReqWorkCard());
  if (els.reqAddLang) els.reqAddLang.addEventListener("click", () => addJobReqLanguageCard());
  if (els.reqSubmit) els.reqSubmit.addEventListener("click", submitJobReqPanel);
  if (els.appProcessClose) {
    els.appProcessClose.addEventListener("click", closeJobAppProcessPanel);
  }
  if (els.assignOpen) els.assignOpen.addEventListener("click", openJobAssignPanel);
  if (els.assignClose) els.assignClose.addEventListener("click", closeJobAssignPanel);
  if (els.assignCancel1) els.assignCancel1.addEventListener("click", closeJobAssignPanel);
  if (els.candReviewClose) {
    els.candReviewClose.addEventListener("click", () => {
      if (typeof jobsOpts.onRequestCloseCandidateReview === "function") {
        void jobsOpts.onRequestCloseCandidateReview();
        return;
      }
      closeJobCandidateReviewPanel();
    });
  }
  if (els.candReviewLinkedin) {
    els.candReviewLinkedin.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const url = els.candReviewLinkedin.dataset.url || "";
      if (!url || els.candReviewLinkedin.disabled) return;
      chrome.tabs.create({ url, active: true });
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const updateOpen = document.getElementById("processUpdatePanel");
    if (updateOpen && !updateOpen.classList.contains("hidden")) return;
    if (isJobCandidateReviewPanelOpen()) {
      if (typeof jobsOpts.onRequestCloseCandidateReview === "function") {
        void jobsOpts.onRequestCloseCandidateReview();
      } else {
        closeJobCandidateReviewPanel();
      }
      return;
    }
    if (els.reqPanel && !els.reqPanel.classList.contains("hidden")) {
      closeJobReqPanel();
      return;
    }
    if (els.reqViewPanel && !els.reqViewPanel.classList.contains("hidden")) {
      closeJobReqViewPanel();
      return;
    }
    if (els.assignPanel && !els.assignPanel.classList.contains("hidden")) {
      closeJobAssignPanel();
      return;
    }
    if (els.appProcessPanel && !els.appProcessPanel.classList.contains("hidden")) {
      closeJobAppProcessPanel();
    }
  });
  if (els.assignMatchOnly) {
    els.assignMatchOnly.addEventListener("change", () => {
      if (jobDetailState) paintAssignCheckList(jobDetailState);
    });
  }
  if (els.assignFilter) {
    els.assignFilter.addEventListener("input", () => {
      const q = els.assignFilter.value.trim().toLowerCase();
      if (!els.assignCheckList) return;
      els.assignCheckList.querySelectorAll(".check-row").forEach((row) => {
        const hay = (row.dataset.label || "").toLowerCase();
        row.classList.toggle("hidden", !!(q && !hay.includes(q)));
      });
    });
  }
  if (els.assignNext) {
    els.assignNext.addEventListener("click", () => {
      const handles = selectedAssignHandles();
      if (!handles.length) {
        jobsOpts.onToast("En az bir aday seçin.", "error");
        return;
      }
      goJobAssignStep2(handles);
      if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
    });
  }
  if (els.assignBack) {
    els.assignBack.addEventListener("click", () => {
      els.assignStep2.classList.add("hidden");
      els.assignStep1.classList.remove("hidden");
      if (els.assignTitle) els.assignTitle.textContent = "Pozisyona Aday Ata";
      if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
    });
  }
  if (els.assignBulk) {
    els.assignBulk.addEventListener("change", () => {
      const val = els.assignBulk.value;
      if (!val) return;
      document.querySelectorAll(".job-row-activity").forEach((sel) => { sel.value = val; });
    });
  }
  if (els.assignSubmit) els.assignSubmit.addEventListener("click", submitJobAssign);
  if (typeof registerPanelDraftCollector === "function") {
    registerPanelDraftCollector(snapshotJobsPanelDraft);
  }
}
