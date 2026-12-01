// Adaylar sahnesi: history-ui stub. Chrome / API yok.
// Liste GET /api/saved_profile_urls/; gönderilmiş aday kartı GET /api/saved_candidate/;
// Tara / Toplu tara: lookup sonrası dialogs.js uyarı panelleri, sonra tarama ekranı.
// Seçim çubuğu şirkette olmayan taslakta uyarı açmaz. Kartın Tara düğmesi depo/taslak uyarısı açmaz.
// İnceleme: gerçek #reviewView; başlık/sekme silik ve kilitli.
// Yalnızca Geri ve Sahneyi sıfırla çalışır.
// Kullanım: adaylar-stage.html; parent giris.js.

const historyView = document.getElementById("historyView");
const scrapeView = document.getElementById("scrapeView");
const scrapeProgressMsg = document.getElementById("scrapeProgressMsg");
const scrapeCancelBtn = document.getElementById("scrapeCancelBtn");
const reviewView = document.getElementById("reviewView");
const historyList = document.getElementById("historyList");
const histSearch = document.getElementById("histSearch");
const histFilterStatus = document.getElementById("histFilterStatus");
const histFilterDepot = document.getElementById("histFilterDepot");
const histFilters = document.getElementById("histFilters");
const historyRefreshBtn = document.getElementById("historyRefreshBtn");
const historyResetBtn = document.getElementById("historyResetBtn");
const historyBulkBar = document.getElementById("historyBulkBar");
const historyBulkScrapeBtn = document.getElementById("historyBulkScrapeBtn");
const historyBulkDelBtn = document.getElementById("historyBulkDelBtn");
const historyBulkDelWrap = document.getElementById("historyBulkDelWrap");
const historyBulkClearBtn = document.getElementById("historyBulkClearBtn");
const draftHint = document.getElementById("historyBtnDraftHint");
const tabAdaylar = document.getElementById("tabAdaylar");
const statusEl = document.getElementById("status");
const toastDock = document.getElementById("toastDock");
const rvBackBtn = document.getElementById("rvBackBtn");
const rvBackLink = document.getElementById("rvBackLink");
const rvSaveBtn = document.getElementById("rvSaveBtn");
const askOverlay = document.getElementById("askOverlay");
const askTitle = document.getElementById("askTitle");
const askText = document.getElementById("askText");
const askWarn = document.getElementById("askWarn");
const askNo = document.getElementById("askNo");
const askYes = document.getElementById("askYes");
const askExtra = document.getElementById("askExtra");
const reviewLock = document.getElementById("reviewLock");
const loginView = document.getElementById("loginView");
const loginBlocker = document.getElementById("loginBlocker");
const loginResetBtn = document.getElementById("loginResetBtn");
const appTabs = document.getElementById("appTabs");
const SESSION_CAPSULE = "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.";
const reviewFormResetBtn = document.getElementById("reviewFormResetBtn");
const rvFetchDepotBtn = document.getElementById("rvFetchDepotBtn");
const popupChrome = document.getElementById("popupChrome");

const MERT_URL = "https://www.linkedin.com/in/demo-aday";
const AYSE_URL = "https://www.linkedin.com/in/demo-taslak";
const CAN_URL = "https://www.linkedin.com/in/demo-hafta";
const ELIF_URL = "https://www.linkedin.com/in/demo-ay";
const BURAK_URL = "https://www.linkedin.com/in/demo-eski";
const DEPOT_DRAFT_URL = "https://www.linkedin.com/in/demo-kayit";
const JOB_DRAFT_URL = "https://www.linkedin.com/in/demo-basvuru";

const STAGE_NOW = Date.now();
const MS_DAY = 86400000;

// Liste yaş kapsülü için kayıt zamanı (popup historyAgeInfo ile aynı mantık).
// Kullanım: PEOPLE savedAt; buildHistoryRow.
function daysAgo(n) {
  return STAGE_NOW - Number(n) * MS_DAY;
}

// popup/history.js historyAgeInfo kopyası (handover).
// Kullanım: buildHistoryRow.
function historyAgeInfo(ts, nowMs) {
  if (!ts) return null;
  const now = nowMs || Date.now();
  const days = Math.floor(Math.max(0, now - Number(ts)) / MS_DAY);
  if (!Number.isFinite(days)) return null;
  if (days <= 7) {
    return { label: days === 0 ? "Bugün" : days + " gün", tone: "fresh" };
  }
  const weeks = Math.floor(days / 7);
  if (weeks < 4) {
    return { label: weeks + " hafta", tone: "fresh" };
  }
  const months = Math.floor(weeks / 4);
  return { label: months + " ay", tone: months <= 3 ? "aging" : "stale" };
}

// Minimal taslak modeli (yaş demo satırları).
// Kullanım: PEOPLE age-* girdileri.
function minimalDraftModel(url, name) {
  return {
    profileUrl: url,
    basics: { name, email: "", location: "" },
    skills: [],
    education: [],
    work: [],
    languages: []
  };
}

const PEOPLE = [
  {
    id: "mert",
    name: "Demo-Aday",
    savedAt: daysAgo(0),
    email: "mert@test.com",
    handle: "/demo-aday",
    url: MERT_URL,
    status: "sent",
    inDepot: true,
    fromCompany: true,
    model: {
      profileUrl: MERT_URL,
      basics: { name: "Demo-Aday", email: "mert@test.com", location: "İstanbul" },
      skills: ["JavaScript", "Python"],
      education: [{
        institution: "Örnek Üniversite",
        area: "Bilgisayar Mühendisliği",
        studyType: "Lisans",
        startDate: "2016-09-01",
        endDate: "2020-06-01"
      }],
      work: [{
        position: "Yazılım Geliştirici",
        company: "Örnek A.Ş.",
        startDate: "2021-01-01",
        endDate: "",
        summary: ""
      }],
      languages: [
        { language: "Türkçe", fluency: "Ana dil" },
        { language: "İngilizce", fluency: "İleri" }
      ]
    }
  },
  {
    id: "ayse",
    name: "Demo-Taslak",
    savedAt: daysAgo(0),
    email: "demo-taslak@test.com",
    handle: "/demo-taslak",
    url: AYSE_URL,
    status: "draft",
    inDepot: false,
    fromCompany: false,
    model: {
      profileUrl: AYSE_URL,
      basics: { name: "Demo-Taslak", email: "demo-taslak@test.com", location: "Ankara" },
      skills: ["İletişim", "Excel"],
      education: [{
        institution: "Ankara Üniversitesi",
        area: "İşletme",
        studyType: "Lisans",
        startDate: "2015-09-01",
        endDate: "2019-06-01"
      }],
      work: [{
        position: "İK Uzmanı",
        company: "Örnek Ltd.",
        startDate: "2020-03-01",
        endDate: "",
        summary: ""
      }],
      languages: [
        { language: "Türkçe", fluency: "Ana dil" },
        { language: "İngilizce", fluency: "Orta" }
      ]
    }
  },
  {
    id: "age-2w",
    name: "Demo-Hafta",
    savedAt: daysAgo(14),
    handle: "/demo-hafta",
    url: CAN_URL,
    status: "draft",
    inDepot: false,
    fromCompany: false,
    model: minimalDraftModel(CAN_URL, "Demo-Hafta")
  },
  {
    id: "age-3m",
    name: "Demo-Ay",
    savedAt: daysAgo(92),
    handle: "/demo-ay",
    url: ELIF_URL,
    status: "draft",
    inDepot: false,
    fromCompany: false,
    model: minimalDraftModel(ELIF_URL, "Demo-Ay")
  },
  {
    id: "age-6m",
    name: "Demo-Eski",
    savedAt: daysAgo(182),
    handle: "/demo-eski",
    url: BURAK_URL,
    status: "draft",
    inDepot: false,
    fromCompany: false,
    model: minimalDraftModel(BURAK_URL, "Demo-Eski")
  },
  {
    id: "depot-draft",
    name: "Demo-Kayit",
    savedAt: daysAgo(1),
    handle: "/demo-kayit",
    url: DEPOT_DRAFT_URL,
    status: "draft",
    inDepot: true,
    fromCompany: false,
    model: minimalDraftModel(DEPOT_DRAFT_URL, "Demo-Kayit")
  },
  {
    id: "depot-job",
    name: "Demo-Basvuru",
    savedAt: daysAgo(2),
    handle: "/demo-basvuru",
    url: JOB_DRAFT_URL,
    status: "draft",
    inDepot: true,
    fromCompany: false,
    hasApplications: true,
    model: minimalDraftModel(JOB_DRAFT_URL, "Demo-Basvuru")
  }
];

let rows = [];
let depotKnown = true;
let selectedIds = new Set();
/** Silinen yerel taslak id’leri. Şirkette yoksa Yenile geri getirmez.
 *  Şirkette kayıtlıysa index 200 Yenile kişiyi Gönderildi aday kartı yapar.
 *  Sahneyi sıfırla temizler. */
let deletedDraftIds = new Set();
/** Boş liste senaryosu; Yenile de boş kalır (sıfırlayana kadar). */
let listEmptyMode = false;
let statusHideTimer = null;
let scenarioPlaying = false;
let askResolve = null;
let saveGen = 0;

// Parent’a topic ve isteğe bağlı iletişim adımlarını bildirir.
// Kullanım: senaryo sonları; resetStage.
function notifyParent(topic, wire) {
  if (!window.parent || window.parent === window) return;
  const msg = { source: "tt-adaylar-stage", topic: topic };
  if (wire !== undefined) msg.wire = wire;
  window.parent.postMessage(msg, "*");
}

// Seçim kutusunun görünen etiketini döner (işaret halkası kutunun kendisinden büyük).
// Kullanım: playScenario select*.
function checkBoxEl(id) {
  const input = document.getElementById("check-" + id);
  if (!input) return null;
  return input.closest(".hist-check") || input;
}

const CAPSULE_MS = 2000;

// Alt #status kapsülünü boyar. Hata / bilgi / ok CAPSULE_MS sonra silinir; busy sonraki setStatus’a kadar kalır.
// Kullanım: yükleme / hata / senaryo sonuçları.
function setStatus(msg, tone) {
  const text = msg == null ? "" : String(msg);
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.classList.remove("is-error", "is-info", "is-ok", "is-busy");
  if (statusHideTimer) {
    clearTimeout(statusHideTimer);
    statusHideTimer = null;
  }
  if (!text) return;
  let kind = "is-info";
  if (tone === "error") kind = "is-error";
  else if (tone === "busy") kind = "is-busy";
  else if (tone === "ok" || tone === "success") kind = "is-ok";
  statusEl.classList.add(kind);
  if (kind === "is-busy") return;
  statusHideTimer = setTimeout(() => {
    if (statusEl.textContent !== text) return;
    statusEl.textContent = "";
    statusEl.classList.remove("is-error", "is-info", "is-ok", "is-busy");
    statusHideTimer = null;
  }, CAPSULE_MS);
}

// Kısa toast (popup showToast).
// Kullanım: taslak silindi; kaydet.
function showToast(message, tone) {
  if (!toastDock || !message) return;
  toastDock.innerHTML = "";
  const bubble = document.createElement("div");
  bubble.className = "toast-bubble " + (tone || "success");
  bubble.textContent = message;
  toastDock.appendChild(bubble);
  requestAnimationFrame(() => bubble.classList.add("show"));
  setTimeout(() => {
    bubble.classList.remove("show");
    bubble.remove();
  }, 2000);
}

// Depo index GET adımını paketler.
// Kullanım: loadOk / loadFail / depotDown / refresh.
function wireIndex(responseText) {
  return {
    method: "GET",
    path: "/api/saved_profile_urls/",
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

function indexOkText() {
  return "HTTP 200\n" + JSON.stringify({
    urls: [MERT_URL, DEPOT_DRAFT_URL, JOB_DRAFT_URL],
    count: 3,
    application_urls: [JOB_DRAFT_URL],
    candidates: [{
      name: "Demo-Aday",
      linkedin_handle: "demo-aday",
      profile_url: MERT_URL,
      has_applications: false,
      updated_at: "2026-09-24T00:00:00"
    }, {
      name: "Demo-Kayit",
      linkedin_handle: "demo-kayit",
      profile_url: DEPOT_DRAFT_URL,
      has_applications: false,
      updated_at: "2026-09-23T00:00:00"
    }, {
      name: "Demo-Basvuru",
      linkedin_handle: "demo-basvuru",
      profile_url: JOB_DRAFT_URL,
      has_applications: true,
      updated_at: "2026-09-22T00:00:00"
    }]
  }, null, 2);
}

// Gönderilmiş aday kartının form GET adımını paketler.
// Kullanım: openCompany.
function wireSavedCandidate(url, responseText) {
  return {
    method: "GET",
    path: "/api/saved_candidate/?url=" + encodeURIComponent(url),
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Gönderilmiş kartın süreç GET adımını paketler.
// Kullanım: openPerson (Gönderildi / Şirkette kayıtlı).
function wirePipeline(url, responseText) {
  return {
    method: "GET",
    path: "/api/candidate_pipeline/?url=" + encodeURIComponent(url),
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

function pipelineOkText(url) {
  return "HTTP 200\n" + JSON.stringify({
    in_depot: true,
    candidate_id: 1,
    linkedin_handle: (url || "").split("/in/")[1] || "",
    profile_url: url,
    applications: [],
    available_jobs: [],
    activities: []
  }, null, 2);
}

// Tarama ve taslak açılış lookup POST adımını paketler.
// Kullanım: rescan / bulkScrape; openPerson (taslak kart); scrapeAuth.
function wireLookup(urls, responseText) {
  return {
    method: "POST",
    path: "/api/saved_profile_urls/lookup/",
    request: "Authorization: Bearer <access>\nAccept: application/json\nContent-Type: application/json\n\n" +
      JSON.stringify({ urls: urls }, null, 2),
    response: responseText
  };
}

// 401 sonrası access yenileme. Kullanım: authExpired / openAuth / openDraftAuth / scrapeAuth.
function wireRefresh(responseText) {
  return {
    method: "POST",
    path: "/api/jwt/refresh/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ refresh: "<refresh>" }, null, 2),
    response: responseText
  };
}

const JWT_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Given token not valid for any token type",
  code: "token_not_valid",
  messages: [{
    token_class: "AccessToken",
    token_type: "access",
    message: "Token is invalid or expired"
  }]
}, null, 2) + "\nmessage yok. Refresh token varsa POST /api/jwt/refresh/.";
const LIST_REFRESH_FAIL = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Liste çizilmez.";
const OPEN_REFRESH_FAIL = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Form açılmaz.";
const SCRAPE_REFRESH_FAIL = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Tarama başlamaz.";
const DRAFT_LOOKUP_REFRESH_FAIL = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Kayıtlı olanı Getir açılmaz.";

function lookupOkText(urls, inDepot) {
  const results = (urls || []).map((url) => ({ url, in_depot: !!inDepot }));
  return "HTTP 200\n" + JSON.stringify({ results }, null, 2);
}

// Onay kutusunu açar; Vazgeç false, onay true.
// opts.extraRows: toplu tarama listesi; opts.scrapeYes: mavi Devam / Taramaya devam düğmesi.
// Kullanım: taslak sil; Tara / Toplu tara uyarıları; play del* / scrapeWarn*.
function showAsk(opts) {
  askTitle.textContent = opts.title || "";
  askText.textContent = opts.text || "";
  askText.classList.toggle("hidden", !opts.text);
  if (opts.warn) {
    askWarn.textContent = opts.warn;
    askWarn.classList.remove("hidden");
  } else {
    askWarn.textContent = "";
    askWarn.classList.add("hidden");
  }
  if (askExtra) {
    askExtra.innerHTML = "";
    if (opts.extraRows && opts.extraRows.length) {
      opts.extraRows.forEach((rowSpec) => {
        const row = document.createElement("div");
        row.className = "ask-extra-row";
        if (typeof rowSpec === "string") {
          row.textContent = rowSpec;
        } else {
          const nameLine = document.createElement("div");
          nameLine.textContent = rowSpec.line || "";
          row.appendChild(nameLine);
          if (rowSpec.tag) {
            const tag = document.createElement("div");
            tag.className = "ask-extra-tag";
            tag.textContent = rowSpec.tag;
            row.appendChild(tag);
          }
        }
        askExtra.appendChild(row);
      });
      askExtra.classList.remove("hidden");
    } else {
      askExtra.classList.add("hidden");
    }
  }
  askNo.textContent = opts.noLabel || "Vazgeç";
  askYes.textContent = opts.yesLabel || "Sil";
  askYes.className = opts.scrapeYes ? "ask-yes-scrape" : "ask-yes-danger";
  askNo.classList.remove("is-pressing");
  askYes.classList.remove("is-pressing");
  askOverlay.classList.remove("hidden");
  return new Promise((resolve) => {
    askResolve = resolve;
  });
}

function hideAsk(value) {
  askNo.classList.remove("is-pressing");
  askYes.classList.remove("is-pressing");
  askOverlay.classList.add("hidden");
  if (askResolve) {
    const fn = askResolve;
    askResolve = null;
    fn(value);
  }
}

function markAskPress(accept) {
  askNo.classList.toggle("is-pressing", !accept);
  askYes.classList.toggle("is-pressing", !!accept);
}

// Overlay görününce hedef düğmeyi 1 sn halkalar, sonra o düğmeyle kapatır.
// Kullanım: playScenario delCancel / delGo ve tarama onayları.
async function finishAskAfter(runPromise, accept) {
  const start = Date.now();
  while (askOverlay.classList.contains("hidden") && Date.now() - start < 8000) {
    await wait(40);
  }
  markAskPress(accept);
  await pace(accept ? askYes : askNo);
  hideAsk(accept);
  await runPromise;
}

// Depoda kayıtlı taslakta depo cümlesi; değilse “henüz gönderilmedi”.
// Kullanım: showDeleteAsk.
function draftDeleteWarn(person) {
  if (person.inDepot) {
    return "Bu kişi şirket deposunda kayıtlı. Silinen yalnızca eklentideki taslaktır; depo kaydı durur. Tekrar taratınca bilgiler LinkedIn’den gelir.";
  }
  return "Bu taslak yalnızca eklentide duruyor; henüz şirket deposuna gönderilmedi. Silince listeden kalkar. Tekrar taratınca bilgiler LinkedIn’den gelir.";
}

// Taslak sil overlay’i (askDeleteHistoryEntry).
// Depoda kayıtlı taslakta “henüz gönderilmedi” denmez. İş süreci varsa sarı ek.
// Kullanım: satır çöp; play del*.
function showDeleteAsk(person) {
  const extra = person.hasApplications
    ? [{
      line: "Bu kişi şirket deposunda kayıtlı ve bir işe atanmış. Taslağı silmek depo kaydını ve başvuruları silmez."
    }]
    : null;
  return showAsk({
    title: "Taslak silinsin mi?",
    text: [person.name, person.handle, "Taslak"].filter(Boolean).join(" — "),
    warn: draftDeleteWarn(person),
    extraRows: extra,
    noLabel: "Vazgeç",
    yesLabel: "Sil"
  });
}

// Birden fazla yerel taslak silme onayı (askDeleteHistoryDrafts).
// Kullanım: runDeleteMany; seçim çubuğu Sil.
function showDeleteManyAsk(people) {
  if (people.length === 1) return showDeleteAsk(people[0]);
  const inDepot = people.some((p) => p.inDepot);
  const extra = people.some((p) => p.hasApplications)
    ? [{
      line: "Seçilenlerden biri şirket deposunda kayıtlı ve bir işe atanmış. Taslağı silmek depo kaydını ve başvuruları silmez."
    }]
    : null;
  return showAsk({
    title: people.length + " taslak silinsin mi?",
    text: people.map((p) => [p.name, p.handle].filter(Boolean).join(" — ")).join("\n"),
    warn: inDepot
      ? "Seçilenlerden biri şirket deposunda kayıtlı. Silinen yalnızca eklentideki taslaklardır; depo kaydı durur."
      : "Bu taslaklar yalnızca eklentide duruyor; henüz şirket deposuna gönderilmedi. Silince listeden kalkar.",
    extraRows: extra,
    noLabel: "Vazgeç",
    yesLabel: "Sil"
  });
}

// Lookup null: askDepotUnreachable (tekil ve toplu aynı metin).
// Kullanım: runRescan / runBulkScrape lookupDown.
function showUnreachableAsk() {
  return showAsk({
    title: "Sunucuyla bağlantı kurulamadı",
    warn: "Şirket deposunda bu profilin kayıtlı olup olmadığını kontrol edemedik. Yine de tarayabilirsiniz; kaydederken çakışma çıkabilir.",
    noLabel: "İptal",
    yesLabel: "Yine de tara",
    scrapeYes: true
  });
}

// popup/dialogs.js scrapeConflictCountSummary (handover).
// Kullanım: showBeforeScrapeAsk; showBatchScrapeAsk.
function scrapeConflictCountSummary(nDepot, nDraft) {
  const parts = [];
  if (nDepot) {
    parts.push(nDepot === 1
      ? "1 profil şirket deposunda"
      : nDepot + " profil şirket deposunda");
  }
  if (nDraft) {
    parts.push(nDraft === 1
      ? "1 profil Adaylar’da taslak"
      : nDraft + " profil Adaylar’da taslak");
  }
  return parts.length ? parts.join(", ") + "." : "";
}

// Tek profil tarama öncesi uyarı (askBeforeScrape).
// Kullanım: runRescan.
function showBeforeScrapeAsk(person, inBackend, inHistory) {
  const title = inBackend
    ? "Bu profil bu şirkette kayıtlı."
    : "Bu profil daha önce tarandı.";
  const warn = scrapeConflictCountSummary(inBackend ? 1 : 0, inHistory ? 1 : 0);
  return showAsk({
    title,
    text: [person.name, person.handle].filter(Boolean).join(" — "),
    warn,
    noLabel: "Vazgeç",
    yesLabel: inHistory ? "Yeniden tarat" : "Devam et",
    scrapeYes: true
  });
}

// Toplu tarama öncesi uyarı (askBatchRegisteredProfiles).
// Kullanım: runBulkScrape.
function showBatchScrapeAsk(conflicts) {
  const nDepot = conflicts.filter((c) => c.inBackend).length;
  const nDraft = conflicts.filter((c) => c.inHistory).length;
  let title;
  if (nDepot && nDraft) {
    title = conflicts.length === 1 ? "1 profil zaten kayıtlı" : conflicts.length + " profil zaten kayıtlı";
  } else if (nDraft) {
    title = nDraft === 1 ? "1 profil Adaylar’da taslak" : nDraft + " profil Adaylar’da taslak";
  } else {
    title = nDepot === 1 ? "1 profil şirkette kayıtlı" : nDepot + " profil şirkette kayıtlı";
  }
  const extraRows = conflicts.map((item) => {
    const where = [];
    if (item.inHistory) where.push("Taslak");
    if (item.inBackend) where.push("Depo");
    return {
      line: [item.name, item.handle].filter(Boolean).join(" — "),
      tag: where.join(" · ")
    };
  });
  return showAsk({
    title,
    warn: scrapeConflictCountSummary(nDepot, nDraft),
    noLabel: "Vazgeç",
    yesLabel: "Taramaya devam",
    scrapeYes: true,
    extraRows
  });
}

// Seçili URL’ler için depo / taslak çakışma satırları (ignoreDraftConflicts: Adaylar listesi).
// Kullanım: runBulkScrape.
function buildScrapeConflicts(urls, ignoreDraftConflicts) {
  const conflicts = [];
  for (const url of urls) {
    const person = rows.find((p) => p.url === url);
    if (!person) continue;
    const inBackend = depotKnown && !!person.inDepot;
    let inHistory = person.status === "draft";
    if (ignoreDraftConflicts) inHistory = false;
    if (!inBackend && !inHistory) continue;
    conflicts.push({
      url,
      handle: person.handle,
      name: person.name,
      inHistory,
      inBackend
    });
  }
  return conflicts;
}

// Adaylar sekmesi taslak rozetini günceller.
// Kullanım: paintList; resetStage.
function paintDraftBadge() {
  const n = rows.filter((p) => p.status === "draft").length;
  if (!draftHint || !tabAdaylar) return;
  if (!n) {
    draftHint.textContent = "";
    draftHint.classList.add("hidden");
    tabAdaylar.setAttribute("aria-label", "Adaylar");
    return;
  }
  draftHint.textContent = String(n);
  draftHint.classList.remove("hidden");
  tabAdaylar.setAttribute("aria-label", "Adaylar, " + n + " taslak");
}

// Popup history-ui satırına yakın bir Adaylar satırı üretir.
// Kullanım: paintList.
function buildHistoryRow(person) {
  const sent = person.status === "sent";
  const depot = depotKnown ? !!person.inDepot : null;
  const row = document.createElement("div");
  row.className = "hist-row";
  row.id = "row-" + person.id;
  row.dataset.id = person.id;

  const checkLabel = document.createElement("label");
  checkLabel.className = "hist-check";
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.id = "check-" + person.id;
  if (person.id === "mert") cb.id = "check-mert";
  if (person.id === "ayse") cb.id = "check-ayse";
  cb.setAttribute("aria-label", "Adayı seç");
  cb.checked = selectedIds.has(person.id);
  if (cb.checked) row.classList.add("is-selected");
  checkLabel.addEventListener("click", (e) => e.stopPropagation());
  cb.addEventListener("change", () => {
    if (cb.checked) selectedIds.add(person.id);
    else selectedIds.delete(person.id);
    row.classList.toggle("is-selected", cb.checked);
    paintBulkBar();
  });
  checkLabel.appendChild(cb);

  const btn = document.createElement("div");
  btn.className = "hist-item";
  btn.id = "item-" + person.id;
  btn.setAttribute("role", "button");
  btn.tabIndex = 0;
  btn.addEventListener("click", () => void openPerson(person.id));
  btn.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      void openPerson(person.id);
    }
  });

  const body = document.createElement("div");
  body.className = "hist-body";
  const main = document.createElement("div");
  main.className = "hist-main";
  const idEl = document.createElement("div");
  idEl.className = "hist-id";
  idEl.textContent = person.handle;
  idEl.title = person.url;
  const nameEl = document.createElement("div");
  nameEl.className = "hist-name";
  nameEl.textContent = person.name;
  const meta = document.createElement("div");
  meta.className = "hist-meta";
  const pill = document.createElement("span");
  const age = historyAgeInfo(person.savedAt, STAGE_NOW);
  pill.className = "hist-age hist-age-" + (age ? age.tone : "fresh");
  pill.textContent = age ? age.label : "Bugün";
  meta.appendChild(pill);
  main.append(idEl, nameEl, meta);

  const badges = document.createElement("div");
  badges.className = "hist-badges";
  const statusBadge = document.createElement("span");
  statusBadge.className = "hist-badge " + (sent ? "sent" : "draft");
  statusBadge.textContent = sent ? "Gönderildi" : "Taslak";
  const depotBadge = document.createElement("span");
  depotBadge.className = "hist-badge hist-backend";
  if (depot == null) {
    depotBadge.classList.add("unknown");
    depotBadge.textContent = "Şirket ?";
  } else {
    depotBadge.classList.add(depot ? "present" : "absent");
    depotBadge.textContent = depot ? "Şirkette kayıtlı" : "Şirkette yok";
  }
  badges.append(statusBadge, depotBadge);
  body.append(main, badges);

  const actions = document.createElement("div");
  actions.className = "hist-actions";
  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "hist-open";
  openBtn.id = "open-" + person.id;
  openBtn.title = "LinkedIn profilini aç";
  openBtn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="2" y="2" width="20" height="20" rx="4" fill="currentColor"></rect>' +
    '<path fill="#fff" d="M7.15 9.15h2.05v7.7H7.15V9.15zm1.02-3.35c.68 0 1.23.55 1.23 1.22s-.55 1.22-1.23 1.22-1.22-.55-1.22-1.22.54-1.22 1.22-1.22zM11.35 9.15h1.95v1.05h.03c.27-.5.94-1.12 1.94-1.12 2.08 0 2.46 1.37 2.46 3.15v4.62h-2.05v-4.1c0-.98-.02-2.23-1.36-2.23-1.36 0-1.57 1.06-1.57 2.16v4.17h-2.05V9.15z"></path>' +
    "</svg>";
  openBtn.addEventListener("click", (e) => e.stopPropagation());
  const rescanBtn = document.createElement("button");
  rescanBtn.type = "button";
  rescanBtn.className = "hist-rescan";
  rescanBtn.id = "rescan-" + person.id;
  rescanBtn.title = "Profili tara";
  rescanBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M3 7V5a2 2 0 0 1 2-2h2"></path>' +
    '<path d="M17 3h2a2 2 0 0 1 2 2v2"></path>' +
    '<path d="M21 17v2a2 2 0 0 1-2 2h-2"></path>' +
    '<path d="M7 21H5a2 2 0 0 1-2-2v-2"></path>' +
    '<circle cx="12" cy="10" r="2.2"></circle>' +
    '<path d="M8 16.5c.8-1.8 2.3-2.8 4-2.8s3.2 1 4 2.8"></path>' +
    "</svg>";
  rescanBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    void runRescan(person);
  });
  actions.append(openBtn, rescanBtn);
  if (person.status === "draft") {
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "hist-del";
    delBtn.id = "del-" + person.id;
    delBtn.title = "Listeden sil";
    delBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<polyline points="3 6 5 6 21 6"></polyline>' +
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>' +
      '<line x1="10" y1="11" x2="10" y2="17"></line>' +
      '<line x1="14" y1="11" x2="14" y2="17"></line>' +
      "</svg>";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      void runDelete(person.id, { topic: "delHold" });
    });
    actions.append(delBtn);
  }
  btn.append(body, actions);
  row.append(checkLabel, btn);
  return row;
}

// Filtre + aramaya göre listeyi çizer; boş / yüklenemedi metinleri history-ui ile aynı.
// Kullanım: reset; filtre; senaryolar.
function paintList(opts) {
  const fail = opts && opts.fail;
  historyList.innerHTML = "";
  if (fail) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Adaylar yüklenemedi. Yenile’yi deneyin.";
    historyList.appendChild(empty);
    paintDraftBadge();
    paintBulkBar();
    return;
  }
  const q = ((histSearch && histSearch.value) || "").trim().toLowerCase();
  const st = (histFilterStatus && histFilterStatus.value) || "all";
  const dep = (histFilterDepot && histFilterDepot.value) || "all";
  const filtered = rows.filter((p) => {
    if (st === "draft" && p.status !== "draft") return false;
    if (st === "sent" && p.status !== "sent") return false;
    if (dep === "present" && !p.inDepot) return false;
    if (dep === "absent") {
      if (!depotKnown) return false;
      if (p.inDepot) return false;
    }
    if (q && (p.name + " " + p.handle + " " + p.url).toLowerCase().indexOf(q) === -1) return false;
    return true;
  });
  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu şirkette kayıtlı aday yok. Yeni tarama taslak olarak burada görünür.";
    historyList.appendChild(empty);
  } else if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Filtreyle eşleşen aday yok.";
    historyList.appendChild(empty);
  } else {
    filtered.forEach((p) => historyList.appendChild(buildHistoryRow(p)));
  }
  if (rows.length && filtered.length !== rows.length) {
    setStatus(rows.length + " kayıttan " + filtered.length + " gösteriliyor.", "info");
  } else if (depotKnown) {
    setStatus("");
  }
  paintDraftBadge();
  paintBulkBar();
}

// Seçili satırları döner (filtre dışı id’ler dahil).
// Kullanım: paintBulkBar; toplu tara / sil.
function selectedPeople() {
  return rows.filter((p) => selectedIds.has(p.id));
}

// Seçim çubuğu: Tara / Toplu tara metni; Sil yalnızca tümü taslaksa (history-ui).
// Kullanım: checkbox; paintList.
function paintBulkBar() {
  if (!historyBulkBar) return;
  const selected = selectedPeople();
  const n = selected.length;
  historyBulkBar.classList.toggle("hidden", n < 1);
  if (historyBulkScrapeBtn) {
    historyBulkScrapeBtn.textContent = n === 1 ? "Tara" : "Toplu tara";
    historyBulkScrapeBtn.disabled = !selected.some((p) => p.url);
  }
  const canDelete = n > 0 && selected.every((p) => p.status === "draft");
  if (historyBulkDelBtn) {
    historyBulkDelBtn.disabled = !canDelete;
    historyBulkDelBtn.classList.toggle("is-disabled", !canDelete);
    historyBulkDelBtn.setAttribute("aria-disabled", canDelete ? "false" : "true");
  }
  if (historyBulkDelWrap) {
    if (canDelete) historyBulkDelWrap.removeAttribute("data-tip");
    else historyBulkDelWrap.setAttribute(
      "data-tip",
      "Şirkette kayıtlı olan ve gönderilmiş kullanıcılar silinemez."
    );
  }
}

// İnceleme kilidini kaldırır; başlık ve sekmeler yine tıklanabilir.
// Kullanım: showList; resetStage.
function hideReviewLock() {
  if (popupChrome) popupChrome.classList.remove("handover-form");
  if (reviewView) reviewView.classList.remove("handover-locked");
  if (reviewLock) reviewLock.classList.add("hidden");
}

// Giriş kilidini kapatır; sekmeler geri gelir.
// Kullanım: showList.
function hideLoginLock() {
  if (popupChrome) popupChrome.classList.remove("dimmed");
  if (loginBlocker) loginBlocker.classList.add("hidden");
  if (loginView) loginView.classList.add("hidden");
  if (appTabs) appTabs.classList.remove("hidden");
}

// Oturum düşünce Giriş’i açar. Ekran silik kalır; ortada Sahneyi sıfırla durur.
// Kapsül forceLogin ile aynı hata tonundadır ve yaklaşık 2 sn sonra silinir.
// Kapsül dock’tadır, silik katmanın üstünde kalır.
// Kullanım: openPerson authExpired / lookupAuth; play scrapeAuth / authExpired.
function showLoginLock() {
  hideAsk(false);
  hideReviewLock();
  if (reviewView) reviewView.classList.add("hidden");
  if (scrapeView) scrapeView.classList.add("hidden");
  if (historyView) historyView.classList.add("hidden");
  if (loginView) loginView.classList.remove("hidden");
  if (appTabs) appTabs.classList.add("hidden");
  if (popupChrome) popupChrome.classList.add("dimmed");
  if (loginBlocker) loginBlocker.classList.remove("hidden");
  setStatus(SESSION_CAPSULE, "error");
}

// Liste görünümünü açar; inceleme / tarama kapatılır.
// Kullanım: resetStage; Geri; yükleme; taramayı iptal.
function showList() {
  hideLoginLock();
  hideReviewLock();
  if (reviewView) reviewView.classList.add("hidden");
  if (scrapeView) scrapeView.classList.add("hidden");
  if (historyView) historyView.classList.remove("hidden");
  if (historyRefreshBtn) historyRefreshBtn.classList.remove("hidden");
  paintAppTab("adaylar");
}

// Asıl aday formunu açar. Form alanları kilitli; Geri ve Sahneyi sıfırla durur.
// Başlık ve sekmeler silik, tıklanamaz.
// Kullanım: openPerson.
function showReviewForm(person) {
  if (scrapeView) scrapeView.classList.add("hidden");
  if (historyView) historyView.classList.add("hidden");
  if (reviewView) {
    reviewView.classList.remove("hidden");
    reviewView.classList.add("handover-locked");
  }
  if (historyRefreshBtn) historyRefreshBtn.classList.add("hidden");
  if (popupChrome) popupChrome.classList.add("handover-form");
  if (reviewLock) reviewLock.classList.remove("hidden");
  if (rvFetchDepotBtn) rvFetchDepotBtn.classList.add("hidden");
  if (typeof renderReview === "function") renderReview(person.model);
  if (rvSaveBtn) rvSaveBtn.textContent = person.status === "sent" ? "Değişiklikleri Kaydet" : "Adayı Kaydet";
}

// Tarama sürüyor ekranı (popup #scrapeView).
// Kullanım: startScrapeFromSelection; satırdan Tara.
function showScrapeView(msg) {
  if (reviewView) reviewView.classList.add("hidden");
  if (historyView) historyView.classList.add("hidden");
  if (scrapeView) scrapeView.classList.remove("hidden");
  if (historyRefreshBtn) historyRefreshBtn.classList.add("hidden");
  if (scrapeProgressMsg) scrapeProgressMsg.textContent = msg || "Profil verileri çekiliyor...";
  paintAppTab("tarama");
}

// Taramayı keser; Adaylar listesine döner.
// Kullanım: scrapeCancelBtn; play scrapeCancel.
function cancelScrape() {
  showList();
  paintList();
  setStatus("");
}

// Yükleniyor göstergesi (history-ui showHistoryLoading).
// Kullanım: runLoad.
function showLoading() {
  historyList.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "hist-loading";
  const spin = document.createElement("div");
  spin.className = "hist-spinner";
  spin.setAttribute("aria-hidden", "true");
  const label = document.createElement("div");
  label.className = "hist-loading-text";
  label.textContent = "Yükleniyor...";
  wrap.append(spin, label);
  historyList.appendChild(wrap);
  if (historyBulkBar) historyBulkBar.classList.add("hidden");
  if (histFilters) histFilters.classList.add("disabled");
  if (historyRefreshBtn) historyRefreshBtn.disabled = true;
}

// Liste yükleme stub’u: 200 / depo yok (null) / hata.
// opts.topic: parent kartı (varsayılan kind). Index 200’de silinmiş depo taslağı gönderilmiş aday kartına döner.
// Kullanım: ilk yükleme; Yenile; play load* / delDepotReturn.
async function runLoad(kind, opts) {
  const topic = (opts && opts.topic) || (kind === "empty" ? "listEmpty" : (kind || "loadOk"));
  const gen = ++saveGen;
  showList();
  showLoading();
  setStatus("Adaylar yükleniyor...", "info");
  if (topic === "loadFail") {
    notifyParent(topic, [wireIndex("Beklenmeyen istisna (HTTP !ok buraya düşmez; o null → depo alınamadı).")]);
  } else if (topic === "depotDown") {
    notifyParent(topic, [wireIndex("Yanıt yok veya HTTP !ok — popup null sayar; yerel taslaklar kalır. 401 ayrı (oturum).")]);
  } else {
    notifyParent(topic, [wireIndex(indexOkText())]);
  }
  await wait(400);
  if (gen !== saveGen) return;
  if (historyRefreshBtn) historyRefreshBtn.disabled = false;
  if (topic === "loadFail") {
    rows = [];
    depotKnown = false;
    if (histFilters) histFilters.classList.add("disabled");
    paintList({ fail: true });
    setStatus("Adaylar yüklenemedi.", "error");
    return;
  }
  if (histFilters) histFilters.classList.remove("disabled");
  if (topic === "listEmpty") {
    listEmptyMode = true;
    rows = [];
  } else {
    if (topic === "loadOk" || topic === "refresh") listEmptyMode = false;
    applyRowsFromSeed({ skipDepotRestore: topic === "depotDown" });
  }
  depotKnown = topic !== "depotDown";
  paintList();
  if (topic === "depotDown") {
    setStatus("Adaylar yüklendi (şirket deposu durumu alınamadı).", "info");
  } else {
    setStatus("");
  }
}

// Aday kartını inceler. Asıl popup: gönderilmiş kart GET saved_candidate + GET pipeline;
// taslak kart yerel form + tek URL lookup. Süreç isteği taslakta yoktur.
// Oynatmada açılacak kart 1 sn halkalanır, sonra form, hata kapsülü veya Giriş gelir.
// opts.notFound: 404. opts.authExpired: 401, sonra refresh.
// opts.formFail: diğer !ok. opts.lookupAuth: taslak lookup 401, Giriş açılır. Form açık kalmaz.
// Kullanım: satır tık; play open*.
async function openPerson(id, topic, opts) {
  const person = rows.find((p) => p.id === id);
  if (!person) return;
  const card = document.getElementById("item-" + id);
  await pace(card);
  if (opts && opts.authExpired) {
    notifyParent(topic || "openAuth", [
      wireSavedCandidate(person.url, JWT_401),
      wireRefresh(OPEN_REFRESH_FAIL)
    ]);
    showLoginLock();
    return;
  }
  if (opts && opts.notFound) {
    notifyParent(topic || "openCompany404", [
      wireSavedCandidate(person.url, "HTTP 404\n" + JSON.stringify({
        error_code: "NOT_FOUND",
        message: "Aday şirket deposunda bulunamadı."
      }, null, 2))
    ]);
    setStatus("Aday şirket deposunda bulunamadı.", "error");
    return;
  }
  if (opts && opts.formFail) {
    notifyParent(topic || "openFormFail", [
      wireSavedCandidate(person.url, "HTTP 500\n" + JSON.stringify({
        message: "Aday formu alınamadı."
      }, null, 2))
    ]);
    setStatus("Aday formu alınamadı.", "error");
    return;
  }
  if (person.status === "sent" || person.fromCompany) {
    notifyParent(topic || "openSent", [
      wireSavedCandidate(person.url, "HTTP 200\n" + JSON.stringify({
        id: 1,
        review_model: person.model
      }, null, 2)),
      wirePipeline(person.url, pipelineOkText(person.url))
    ]);
    setStatus("Aday şirket deposundan yükleniyor...", "info");
    await wait(300);
    setStatus("");
    showReviewForm(person);
    return;
  }
  if (opts && opts.lookupAuth) {
    notifyParent(topic || "openDraftAuth", [
      wireLookup([person.url], JWT_401),
      wireRefresh(DRAFT_LOOKUP_REFRESH_FAIL)
    ]);
    showLoginLock();
    return;
  }
  notifyParent(topic || (person.inDepot ? "openDraftDepot" : "openDraftAbsent"), [
    wireLookup([person.url], lookupOkText([person.url], !!person.inDepot))
  ]);
  showReviewForm(person);
}

// Taslak sil: overlay; onayda satır düşer, depo kaydı silinmez.
// Tek bilgi kapsülü: “N taslak silindi.” Yaklaşık 2 sn sonra silinir. Toast yok.
// Oynatmada çöp düğmesi 1 sn durur, sonra overlay.
// Kullanım: çöp; play del*.
async function runDelete(id, opts) {
  const topic = (opts && opts.topic) || "delHold";
  const person = rows.find((p) => p.id === id);
  if (!person || person.status !== "draft") return;
  const gen = ++saveGen;
  await pace(document.getElementById("del-" + id));
  notifyParent(topic, null);
  const go = await showDeleteAsk(person);
  if (gen !== saveGen) return;
  if (!go) {
    notifyParent(topic, null);
    return;
  }
  rows = rows.filter((p) => p.id !== id);
  deletedDraftIds.add(id);
  selectedIds.delete(id);
  paintList();
  setStatus("1 taslak silindi.", "info");
  notifyParent(topic, null);
}

// Seçili yerel taslakları siler (tek kayıtta askDeleteHistoryEntry, çokta çoğul overlay).
// Tek bilgi kapsülü; toast yok.
// Kullanım: historyBulkDelBtn; play delBulk*.
async function runDeleteMany(ids, opts) {
  const topic = (opts && opts.topic) || "delBulkHold";
  const people = rows.filter((p) => ids.indexOf(p.id) !== -1 && p.status === "draft");
  if (!people.length) return;
  const gen = ++saveGen;
  await pace(historyBulkDelBtn);
  notifyParent(topic, null);
  const go = await showDeleteManyAsk(people);
  if (gen !== saveGen) return;
  if (!go) return;
  people.forEach((p) => {
    deletedDraftIds.add(p.id);
    selectedIds.delete(p.id);
  });
  rows = rows.filter((p) => ids.indexOf(p.id) === -1);
  paintList();
  setStatus(people.length + " taslak silindi.", "info");
  notifyParent(topic, null);
}

// Üst sekme vurgusu (Adaylar / Tarama).
// Kullanım: showList; showScrapeView.
function paintAppTab(which) {
  document.querySelectorAll("#appTabs [data-tab]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-tab") === which);
  });
}

// Silinmiş, şirkette kayıtlı taslağı index birleştirmesine çevirir: Gönderildi, fromCompany.
// Kullanım: applyRowsFromSeed.
function depotRowAfterDraftDelete(p) {
  return Object.assign({}, p, {
    status: "sent",
    fromCompany: true,
    inDepot: true
  });
}

// PEOPLE’dan listeyi kurar. Silinen ve şirkette olmayan taslak düşer.
// Index 200’de (skipDepotRestore yokken) silinen depo taslağı Gönderildi aday kartı olur.
// Kullanım: runLoad; resetStage.
function applyRowsFromSeed(opts) {
  if (listEmptyMode) {
    rows = [];
    return;
  }
  const restoreDepot = !(opts && opts.skipDepotRestore);
  rows = PEOPLE.map((p) => {
    if (!deletedDraftIds.has(p.id)) return Object.assign({}, p);
    if (restoreDepot && p.inDepot) return depotRowAfterDraftDelete(p);
    return null;
  }).filter(Boolean);
  rows.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

// Kişi listesini varsayılan veya boş hale getirir; filtre / seçim sıfırlanır.
// Kullanım: resetStage.
function resetPeople(fullReset) {
  if (fullReset) {
    deletedDraftIds = new Set();
    listEmptyMode = false;
  }
  applyRowsFromSeed();
  selectedIds = new Set();
  depotKnown = true;
  if (histSearch) histSearch.value = "";
  if (histFilterStatus) histFilterStatus.value = "all";
  if (histFilterDepot) histFilterDepot.value = "all";
}

// Lookup sonrası tarama ekranına geçer (tek veya çoklu URL).
// wireTopic: parent kart. singleUrl: satır Tara kısayolu. opts.quiet: parent’a topic basmaz.
// Çoklu tarama “1 / n taranıyor...” ile açılır (popup showScrape).
// Kullanım: rescan; historyBulkScrapeBtn; play bulkScrape / rescan / scrapeCancel.
function startScrapeFromSelection(wireTopic, singleUrl, opts) {
  const selected = selectedPeople();
  const urls = singleUrl ? [singleUrl] : selected.map((p) => p.url);
  if (!urls.length) return;
  const topic = wireTopic || (urls.length > 1 ? "bulkScrape" : "rescan");
  if (!(opts && opts.quiet)) {
    notifyParent(topic, [
      wireLookup(urls, "HTTP 200\n" + JSON.stringify({
        results: urls.map((url) => {
          const p = rows.find((r) => r.url === url);
          return { url, in_depot: !!(p && p.inDepot) };
        })
      }, null, 2))
    ]);
  }
  const msg = urls.length > 1
    ? ("1 / " + urls.length + " taranıyor...")
    : "Profil verileri çekiliyor...";
  showScrapeView(msg);
  setStatus("");
}

// Lookup yanıt metnini seçili URL’lere göre üretir.
// Kullanım: runRescan; runBulkScrape; wire bildirimi.
function lookupWireForUrls(urls) {
  return wireLookup(urls, "HTTP 200\n" + JSON.stringify({
    results: (urls || []).map((url) => {
      const p = rows.find((r) => r.url === url);
      return { url, in_depot: !!(p && p.inDepot) };
    })
  }, null, 2));
}

// Satırdan Tara: lookup; null ise askDepotUnreachable. Kartın Tara düğmesi depo/taslak uyarısı açmaz ve kutuyu işaretlemez.
// Seçim çubuğu (fromBulk) şirkette olmayan taslağı atlar, depodakine sorar; mevcut seçim durur.
// opts.ignoreDraftConflicts: seçim çubuğu; şirkette olmayan taslakta panel yok.
// opts.fromBulk: halka kartın Tara düğmesine değil, çubuktaki Tara’ya gider.
// opts.holdOnly: ilk overlay açık kalır. opts.lookupDown: lookup null.
// Kullanım: rescan düğmesi; runBulkScrape (tek seçim); play rescan / scrapeLookupDown*.
async function runRescan(person, opts) {
  if (!(opts && opts.fromBulk)) {
    await pace(document.getElementById("rescan-" + person.id));
  }
  const wireTopic = (opts && opts.wireTopic) || "rescan";
  const fromCard = !(opts && opts.fromBulk);
  if (opts && opts.lookupDown) {
    notifyParent(wireTopic, [wireLookup([person.url], "Yanıt yok. lookup null — askDepotUnreachable.")]);
    if (opts.holdOnly) {
      void showUnreachableAsk();
      return;
    }
    const offline = await showUnreachableAsk();
    if (!offline) {
      setStatus("Tarama yapılmadı. Sunucu bağlantısı kurulamadı.", "info");
      return;
    }
    if (!fromCard && person.status === "draft" && !(opts && opts.ignoreDraftConflicts)) {
      const goDraft = await showBeforeScrapeAsk(person, false, true);
      if (!goDraft) {
        setStatus("");
        return;
      }
    }
    startScrapeFromSelection(wireTopic === "rescan" ? "rescan" : wireTopic + "Go", person.url);
    return;
  }
  const inBackend = depotKnown && !!person.inDepot;
  const inHistory = person.status === "draft" && !(opts && opts.ignoreDraftConflicts);
  if (!fromCard && (inBackend || inHistory)) {
    notifyParent(wireTopic, [lookupWireForUrls([person.url])]);
    if (opts && opts.holdOnly) {
      void showBeforeScrapeAsk(person, inBackend, inHistory);
      return;
    }
    const go = await showBeforeScrapeAsk(person, inBackend, inHistory);
    if (!go) {
      setStatus("");
      return;
    }
  } else if (fromCard) {
    notifyParent(wireTopic, [lookupWireForUrls([person.url])]);
  }
  startScrapeFromSelection(wireTopic === "rescan" ? "rescan" : wireTopic + "Go", person.url);
}

// Seçim çubuğu: tek veya çoklu. ignoreDraftConflicts. Şirkette olmayan taslak panel açmaz.
// Depodaki kart uyarısı durur. opts.lookupDown: lookup null; devamda ikinci panel yok.
// Kullanım: historyBulkScrapeBtn; play bulkScrape / scrapeWarnBatch* / scrapeBatchDrafts / scrapeCheckDraft.
async function runBulkScrape(opts) {
  const selected = selectedPeople();
  if (!selected.length) return;
  if (selected.length === 1) {
    await pace(historyBulkScrapeBtn);
    await runRescan(selected[0], Object.assign({}, opts, {
      ignoreDraftConflicts: true,
      fromBulk: true
    }));
    return;
  }
  await pace(historyBulkScrapeBtn);
  const urls = selected.map((p) => p.url);
  const wireTopic = (opts && opts.wireTopic) || "bulkScrape";
  if (opts && opts.lookupDown) {
    notifyParent(wireTopic, [wireLookup(urls, "Yanıt yok. lookup null — askDepotUnreachable.")]);
    if (opts.holdOnly) {
      void showUnreachableAsk();
      return;
    }
    const offline = await showUnreachableAsk();
    if (!offline) {
      setStatus("Tarama yapılmadı. Sunucu bağlantısı kurulamadı.", "info");
      return;
    }
    startScrapeFromSelection("bulkScrape", null, opts);
    return;
  }
  const conflicts = buildScrapeConflicts(urls, true);
  if (conflicts.length) {
    if (!(opts && opts.quiet)) notifyParent(wireTopic, [lookupWireForUrls(urls)]);
    if (opts && opts.holdOnly) {
      void showBatchScrapeAsk(conflicts);
      return;
    }
    const go = await showBatchScrapeAsk(conflicts);
    if (!go) {
      setStatus("");
      return;
    }
  }
  startScrapeFromSelection(wireTopic, null, opts);
}

// Sahneyi ilk Adaylar listesine getirir.
// Kullanım: play başı (gerekirse); parent reset; Sahneyi sıfırla.
function resetStage() {
  saveGen += 1;
  hideAsk(false);
  resetPeople(true);
  showList();
  paintList();
  setStatus("");
  ring(null);
  if (toastDock) toastDock.innerHTML = "";
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ source: "tt-adaylar-stage", type: "wire", wire: null }, "*");
  }
}

// Durum filtresi satırları. pickValue seçilecek değerdir.
// Kullanım: play filterDraft / filterSent.
function statusMenuItems(pickValue) {
  return [
    { value: "all", label: "Tümü (durum)", pick: pickValue === "all" },
    { value: "draft", label: "Taslak", pick: pickValue === "draft" },
    { value: "sent", label: "Gönderildi", pick: pickValue === "sent" }
  ];
}

// Depo filtresi satırları. pickValue seçilecek değerdir.
// Kullanım: play filterDepot / filterDepotAbsent / filterAbsentUnknown.
function depotMenuItems(pickValue) {
  return [
    { value: "all", label: "Tümü (kayıt)", pick: pickValue === "all" },
    { value: "present", label: "Şirkette kayıtlı", pick: pickValue === "present" },
    { value: "absent", label: "Yalnızca taslak", pick: pickValue === "absent" }
  ];
}

// Rapordaki oynat. Her seferinde sahne sıfırlanır, senaryo o halden başlar.
// Kullanım: parent postMessage play.
async function playScenario(kind) {
  resetStage();
  scenarioPlaying = true;
  try {
    await playKind(kind);
  } finally {
    scenarioPlaying = false;
  }
}

// Senaryo gövdesi. pace açıkken her düğme 1 sn durur.
// Kullanım: playScenario.
async function playKind(kind) {
  resetStage();
  if (kind === "overview") {
    notifyParent("overview", null);
    return;
  }
  if (kind === "loadOk" || kind === "refresh") {
    await pace(historyRefreshBtn);
    await runLoad("loadOk");
    return;
  }
  if (kind === "loadFail") {
    await pace(historyRefreshBtn);
    await runLoad("loadFail");
    return;
  }
  if (kind === "depotDown") {
    await pace(historyRefreshBtn);
    await runLoad("depotDown");
    return;
  }
  if (kind === "empty" || kind === "listEmpty") {
    await runLoad("empty");
    return;
  }
  if (kind === "filterDraft") {
    await playDropList(histFilterStatus, 1000, statusMenuItems("draft"));
    notifyParent("filterDraft", null);
    return;
  }
  if (kind === "filterSent") {
    await playDropList(histFilterStatus, 1000, statusMenuItems("sent"));
    notifyParent("filterSent", null);
    return;
  }
  if (kind === "filterDepot") {
    await playDropList(histFilterDepot, 1000, depotMenuItems("present"));
    notifyParent("filterDepot", null);
    return;
  }
  if (kind === "filterDepotAbsent") {
    await playDropList(histFilterDepot, 1000, depotMenuItems("absent"));
    notifyParent("filterDepotAbsent", null);
    return;
  }
  if (kind === "filterAbsentUnknown") {
    depotKnown = false;
    await playDropList(histFilterDepot, 1000, depotMenuItems("absent"));
    notifyParent("filterAbsentUnknown", null);
    return;
  }
  if (kind === "search") {
    await typeInto(histSearch, "Demo-Taslak");
    await wait(1000);
    histSearch.value = "";
    histSearch.dispatchEvent(new Event("input", { bubbles: true }));
    await wait(1000);
    await typeInto(histSearch, "zzz");
    notifyParent("search", null);
    return;
  }
  if (kind === "openCard" || kind === "openSent") {
    await openPerson("mert", "openSent");
    return;
  }
  if (kind === "openDraftDepot") {
    await openPerson("depot-draft", "openDraftDepot");
    return;
  }
  if (kind === "openDraftAbsent") {
    await openPerson("ayse", "openDraftAbsent");
    return;
  }
  if (kind === "openDraftAuth") {
    await openPerson("ayse", "openDraftAuth", { lookupAuth: true });
    return;
  }
  if (kind === "openCompany404") {
    await openPerson("mert", "openCompany404", { notFound: true });
    return;
  }
  if (kind === "openAuth") {
    await openPerson("mert", "openAuth", { authExpired: true });
    return;
  }
  if (kind === "openFormFail") {
    await openPerson("mert", "openFormFail", { formFail: true });
    return;
  }
  if (kind === "scrapeAuth") {
    const mert = rows.find((p) => p.id === "mert");
    if (mert) await pace(document.getElementById("rescan-mert"));
    showLoginLock();
    notifyParent("scrapeAuth", [
      wireLookup(mert ? [mert.url] : [], JWT_401),
      wireRefresh(SCRAPE_REFRESH_FAIL)
    ]);
    return;
  }
  if (kind === "authExpired") {
    historyList.innerHTML = "";
    if (historyBulkBar) historyBulkBar.classList.add("hidden");
    showLoginLock();
    notifyParent("authExpired", [wireIndex(JWT_401), wireRefresh(LIST_REFRESH_FAIL)]);
    return;
  }
  if (kind === "delHold") {
    resetStage();
    await runDelete("ayse", { topic: "delHold" });
    return;
  }
  if (kind === "delCancel") {
    resetStage();
    await finishAskAfter(runDelete("ayse", { topic: "delCancel" }), false);
    return;
  }
  if (kind === "delGo") {
    resetStage();
    await finishAskAfter(runDelete("ayse", { topic: "delGo" }), true);
    return;
  }
  if (kind === "delAppsHold") {
    resetStage();
    await runDelete("depot-draft", { topic: "delAppsHold" });
    return;
  }
  if (kind === "delJobHold") {
    resetStage();
    await runDelete("depot-job", { topic: "delJobHold" });
    return;
  }
  if (kind === "delDepotReturn") {
    resetStage();
    await finishAskAfter(runDelete("depot-draft", { topic: "delDepotReturn" }), true);
    await wait(700);
    await pace(historyRefreshBtn);
    await runLoad("loadOk", { topic: "delDepotReturn" });
    await pace(document.getElementById("item-depot-draft"));
    return;
  }
  if (kind === "delBulkHold") {
    resetStage();
    selectedIds = new Set(["ayse", "depot-draft"]);
    paintList();
    await runDeleteMany(["ayse", "depot-draft"], { topic: "delBulkHold" });
    return;
  }
  if (kind === "delBulkGo") {
    resetStage();
    selectedIds = new Set(["ayse", "depot-draft"]);
    paintList();
    await finishAskAfter(runDeleteMany(["ayse", "depot-draft"], { topic: "delBulkGo" }), true);
    return;
  }
  if (kind === "rescan") {
    resetStage();
    const mert = rows.find((p) => p.id === "mert");
    if (mert) await runRescan(mert);
    ring(scrapeProgressMsg);
    return;
  }
  if (kind === "scrapeWarnBatchHold") {
    selectedIds = new Set(["mert", "ayse"]);
    paintList();
    await runBulkScrape({ wireTopic: "scrapeWarnBatch", holdOnly: true });
    notifyParent(kind, null);
    return;
  }
  if (kind === "scrapeWarnBatchCancel") {
    resetStage();
    selectedIds = new Set(["mert", "ayse"]);
    paintList();
    await finishAskAfter(runBulkScrape({ wireTopic: "scrapeWarnBatch" }), false);
    return;
  }
  if (kind === "scrapeWarnBatchGo") {
    resetStage();
    selectedIds = new Set(["mert", "ayse"]);
    paintList();
    await finishAskAfter(runBulkScrape({ wireTopic: "scrapeWarnBatch" }), true);
    ring(scrapeProgressMsg);
    return;
  }
  if (kind === "scrapeLookupDownHold") {
    const mert = rows.find((p) => p.id === "mert");
    if (mert) await runRescan(mert, { wireTopic: "scrapeLookupDownHold", lookupDown: true, holdOnly: true });
    return;
  }
  if (kind === "scrapeLookupDownCancel") {
    resetStage();
    const mert = rows.find((p) => p.id === "mert");
    if (mert) await finishAskAfter(runRescan(mert, { wireTopic: "scrapeLookupDown", lookupDown: true }), false);
    return;
  }
  if (kind === "scrapeLookupDownGo") {
    resetStage();
    const mert = rows.find((p) => p.id === "mert");
    if (mert) await finishAskAfter(runRescan(mert, { wireTopic: "scrapeLookupDown", lookupDown: true }), true);
    ring(scrapeProgressMsg);
    return;
  }
  if (kind === "select") {
    resetStage();
    selectedIds = new Set(["ayse"]);
    paintList();
    await pace(checkBoxEl("ayse"));
    notifyParent("select", null);
    return;
  }
  if (kind === "selectDrafts") {
    resetStage();
    selectedIds = new Set();
    paintList();
    for (const id of ["ayse", "age-2w"]) {
      selectedIds.add(id);
      paintList();
      await pace(checkBoxEl(id));
    }
    notifyParent("selectDrafts", null);
    return;
  }
  if (kind === "selectSent") {
    resetStage();
    selectedIds = new Set(["mert"]);
    paintList();
    await pace(checkBoxEl("mert"));
    notifyParent("selectSent", null);
    return;
  }
  if (kind === "selectBulk") {
    resetStage();
    selectedIds = new Set();
    paintList();
    for (const id of ["mert", "ayse"]) {
      selectedIds.add(id);
      paintList();
      await pace(checkBoxEl(id));
    }
    notifyParent("selectBulk", null);
    return;
  }
  if (kind === "bulkClear") {
    resetStage();
    const ids = rows.slice(0, 3).map((p) => p.id);
    selectedIds = new Set();
    paintList();
    for (const id of ids) {
      selectedIds.add(id);
      paintList();
      await pace(checkBoxEl(id));
    }
    await pace(historyBulkClearBtn);
    selectedIds = new Set();
    paintList();
    notifyParent("bulkClear", null);
    return;
  }
  if (kind === "bulkScrape") {
    selectedIds = new Set(["mert", "ayse"]);
    paintList();
    await finishAskAfter(runBulkScrape({ wireTopic: "bulkScrape" }), true);
    ring(scrapeProgressMsg);
    return;
  }
  if (kind === "scrapeBatchDrafts") {
    selectedIds = new Set(["ayse", "age-2w"]);
    paintList();
    await runBulkScrape({ wireTopic: "scrapeBatchDrafts" });
    ring(scrapeProgressMsg);
    return;
  }
  if (kind === "scrapeCheckDraft") {
    selectedIds = new Set(["ayse"]);
    paintList();
    ring(checkBoxEl("ayse"));
    await wait(1000);
    await runBulkScrape({ wireTopic: "scrapeCheckDraft" });
    ring(scrapeProgressMsg);
    return;
  }
  if (kind === "scrapeCheckDepotHold") {
    selectedIds = new Set(["mert"]);
    paintList();
    ring(checkBoxEl("mert"));
    await wait(1000);
    await runBulkScrape({ wireTopic: "scrapeCheckDepot", holdOnly: true });
    return;
  }
  if (kind === "scrapeCheckDepotGo") {
    resetStage();
    selectedIds = new Set(["mert"]);
    paintList();
    await finishAskAfter(runBulkScrape({ wireTopic: "scrapeCheckDepot" }), true);
    ring(scrapeProgressMsg);
    return;
  }
  if (kind === "scrapeCheckLookupHold") {
    selectedIds = new Set(["ayse"]);
    paintList();
    ring(checkBoxEl("ayse"));
    await wait(1000);
    await runBulkScrape({ wireTopic: "scrapeCheckLookup", lookupDown: true, holdOnly: true });
    return;
  }
  if (kind === "scrapeCheckLookupGo") {
    resetStage();
    selectedIds = new Set(["ayse"]);
    paintList();
    await finishAskAfter(runBulkScrape({ wireTopic: "scrapeCheckLookup", lookupDown: true }), true);
    ring(scrapeProgressMsg);
    return;
  }
  if (kind === "scrapeCancel") {
    selectedIds = new Set(["mert", "ayse"]);
    paintList();
    await finishAskAfter(runBulkScrape({ wireTopic: "bulkScrape", quiet: true }), true);
    await pace(scrapeCancelBtn);
    cancelScrape();
    ring(null);
    notifyParent("scrapeCancel", null);
    return;
  }
  notifyParent("overview");
}

if (historyRefreshBtn) {
  historyRefreshBtn.addEventListener("click", () => {
    void runLoad("refresh");
  });
}
if (scrapeCancelBtn) {
  scrapeCancelBtn.addEventListener("click", () => {
    ring(scrapeCancelBtn);
    cancelScrape();
    notifyParent("scrapeCancel", null);
  });
}
if (historyResetBtn) {
  historyResetBtn.addEventListener("click", () => {
    resetStage();
    notifyParent("overview", null);
  });
}
if (loginResetBtn) {
  loginResetBtn.addEventListener("click", () => {
    resetStage();
    notifyParent("overview", null);
  });
}
if (histSearch) histSearch.addEventListener("input", () => paintList());
if (histFilterStatus) histFilterStatus.addEventListener("change", () => paintList());
if (histFilterDepot) histFilterDepot.addEventListener("change", () => paintList());
if (historyBulkScrapeBtn) {
  historyBulkScrapeBtn.addEventListener("click", () => {
    void runBulkScrape();
  });
}
if (historyBulkClearBtn) {
  historyBulkClearBtn.addEventListener("click", () => {
    ring(historyBulkClearBtn);
    selectedIds = new Set();
    paintList();
    notifyParent("bulkClear", null);
  });
}
if (historyBulkDelBtn) {
  historyBulkDelBtn.addEventListener("click", () => {
    const drafts = rows.filter((p) => selectedIds.has(p.id) && p.status === "draft" && !p.fromCompany);
    if (!drafts.length) return;
    if (drafts.length !== selectedPeople().length) return;
    void runDeleteMany(drafts.map((p) => p.id), { topic: drafts.length > 1 ? "delBulkHold" : "delHold" });
  });
}
if (rvBackBtn) rvBackBtn.addEventListener("click", () => {
  showList();
  paintList();
  notifyParent("overview", null);
});
if (reviewFormResetBtn) {
  reviewFormResetBtn.addEventListener("click", () => {
    ring(reviewFormResetBtn);
    resetStage();
    notifyParent("overview", null);
  });
}
if (rvBackLink) rvBackLink.addEventListener("click", () => {
  showList();
  paintList();
});
if (rvSaveBtn) {
  rvSaveBtn.addEventListener("click", () => {
    ring(rvSaveBtn);
    notifyParent("save", null);
    showToast("Aday şirket deposuna kaydedildi.", "success");
  });
}
askNo.addEventListener("click", () => hideAsk(false));
askYes.addEventListener("click", () => hideAsk(true));

const rvSkillInput = document.getElementById("rvSkillInput");
const rvAddSkill = document.getElementById("rvAddSkill");
if (rvAddSkill && rvSkillInput && typeof addSkillBadge === "function") {
  const addSkillFromInput = () => {
    addSkillBadge(rvSkillInput.value);
    rvSkillInput.value = "";
  };
  rvAddSkill.addEventListener("click", addSkillFromInput);
  rvSkillInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addSkillFromInput();
    }
  });
}
const rvAddEdu = document.getElementById("rvAddEdu");
if (rvAddEdu && typeof addEducationCard === "function") {
  rvAddEdu.addEventListener("click", () => addEducationCard());
}
const rvAddExp = document.getElementById("rvAddExp");
if (rvAddExp && typeof addExperienceCard === "function") {
  rvAddExp.addEventListener("click", () => addExperienceCard());
}
const rvAddLang = document.getElementById("rvAddLang");
if (rvAddLang && typeof addLanguageCard === "function") {
  rvAddLang.addEventListener("click", () => addLanguageCard());
}

resetStage();

window.addEventListener("message", (ev) => {
  const data = ev.data;
  if (!data || data.source !== "tt-adaylar-report") return;
  if (data.type === "play") void playScenario(data.topic);
  if (data.type === "reset") resetStage();
  if (data.type === "ring") {
    const el = document.getElementById(data.id);
    ring(el || null);
  }
});
