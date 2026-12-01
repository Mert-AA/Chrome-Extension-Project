// Aday formu sahnesi: popup #reviewView stub. Chrome / API yok.
// Üç kart türü: sent, draftDepot, draftAbsent.
// Gönderildi: kaydet, Geri, süreç (başlat / aktivite / undo + fail-401). Taslak/depo: Adayı Kaydet, Kayıtlı olanı Getir.
// Kullanım: form-stage.html; parent giris.js.

const rvSaveBtn = document.getElementById("rvSaveBtn");
const rvFetchDepotBtn = document.getElementById("rvFetchDepotBtn");
const formResetBtn = document.getElementById("formResetBtn");
const rvBackBtn = document.getElementById("rvBackBtn");
const rvBackLink = document.getElementById("rvBackLink");
const statusEl = document.getElementById("status");
const CAPSULE_MS = 2000;
let statusHideTimer = null;
const pipelineStack = document.getElementById("pipelineStack");
const startPipelineBtn = document.getElementById("startPipelineBtn");
const pipelineHint = document.getElementById("pipelineHint");
const pipelineBlock = document.getElementById("pipelineBlock");
const pipelineApps = document.getElementById("pipelineApps");
const toastDock = document.getElementById("toastDock");
const loginView = document.getElementById("loginView");
const popupChrome = document.getElementById("popupChrome");
const loginBlocker = document.getElementById("loginBlocker");
const loginResetBtn = document.getElementById("loginResetBtn");
const appTabs = document.getElementById("appTabs");
const reviewView = document.getElementById("reviewView");
const askOverlay = document.getElementById("askOverlay");
const askTitle = document.getElementById("askTitle");
const askText = document.getElementById("askText");
const askWarn = document.getElementById("askWarn");
const askNo = document.getElementById("askNo");
const askYes = document.getElementById("askYes");
const pipelinePanel = document.getElementById("pipelinePanel");
const pipelineStartStep1 = document.getElementById("pipelineStartStep1");
const pipelineStartStep2 = document.getElementById("pipelineStartStep2");
const pipelineStartActivity = document.getElementById("pipelineStartActivity");
const pipelineStartJobHint = document.getElementById("pipelineStartJobHint");
const pipelineStartBack = document.getElementById("pipelineStartBack");
const pipelineStartSubmit = document.getElementById("pipelineStartSubmit");
const pipelinePanelClose = document.getElementById("pipelinePanelClose");
const jobAppProcessPanel = document.getElementById("jobAppProcessPanel");
const jobAppProcessTitle = document.getElementById("jobAppProcessTitle");
const jobAppProcessBody = document.getElementById("jobAppProcessBody");
const jobAppProcessClose = document.getElementById("jobAppProcessClose");
const processUpdatePanel = document.getElementById("processUpdatePanel");
const processUpdateHint = document.getElementById("processUpdateHint");
const processUpdateActivity = document.getElementById("processUpdateActivity");
const processUpdateCancel = document.getElementById("processUpdateCancel");
const processUpdateSubmit = document.getElementById("processUpdateSubmit");
const processUpdateClose = document.getElementById("processUpdateClose");

const MERT_URL = "https://www.linkedin.com/in/demo-aday";
const DEPOT_URL = "https://www.linkedin.com/in/demo-kayit";
const TASLAK_URL = "https://www.linkedin.com/in/demo-taslak";
const AUTH_MSG = "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.";
// Form uçları IsAuthenticated. 401 gövdesi AUTH_REQUIRED değil; SimpleJWT token_not_valid.
// Kullanım: play saveAuth / pipeAuth / startAuth / activityAuth / undoAuth / draftSaveAuth / draftAbsentSaveAuth / fetchAuth.
const AUTH_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Given token not valid for any token type",
  code: "token_not_valid",
  messages: [{
    token_class: "AccessToken",
    token_type: "access",
    message: "Token is invalid or expired"
  }]
}, null, 2);
const REFRESH_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2);

const SENT_MODEL = {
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
};

const DRAFT_DEPOT_MODEL = {
  profileUrl: DEPOT_URL,
  basics: { name: "Demo-Kayit", email: "demo-kayit@test.com", location: "İzmir" },
  skills: ["Python", "SQL"],
  education: [{
    institution: "Ege Üniversitesi",
    area: "Yazılım Mühendisliği",
    studyType: "Lisans",
    startDate: "2017-09-01",
    endDate: "2021-06-01"
  }],
  work: [{
    position: "Veri Analisti",
    company: "Örnek Ltd.",
    startDate: "2022-02-01",
    endDate: "",
    summary: ""
  }],
  languages: [
    { language: "Türkçe", fluency: "Ana dil" },
    { language: "İngilizce", fluency: "Orta" }
  ]
};

const DRAFT_ABSENT_MODEL = {
  profileUrl: TASLAK_URL,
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
};

const JOBS = [
  { id: 11, title: "Yazılım Geliştirici" },
  { id: 12, title: "Ürün Yöneticisi" }
];
const ACTIVITIES = [
  { id: 21, name: "Ön eleme" },
  { id: 22, name: "Mülakat" },
  { id: 23, name: "Teklif" }
];

let currentKind = "sent";
let baselineJson = "";
let pipelineState = null;
let processApp = null;
let saveBusy = false;
let scenarioPlaying = false;
let playGen = 0;
let askResolve = null;

function still(gen) {
  return gen === playGen;
}

// Parent’a topic ve isteğe bağlı iletişim adımlarını bildirir.
// Kullanım: applyKind; playKind sonları; resetStage.
function notifyParent(topic, wire) {
  if (!window.parent || window.parent === window) return;
  const msg = { source: "tt-form-stage", topic: topic };
  if (wire !== undefined) msg.wire = wire;
  window.parent.postMessage(msg, "*");
}

// Alt durum kapsülü (#status). tone: error | info | ok | busy (varsayılan info).
// Hata, bilgi ve ok CAPSULE_MS sonra silinir; busy sonraki setStatus’a kadar kalır.
// Kullanım: applyKind; kaydet / süreç / getir; showLoginLock.
function setStatus(msg, tone) {
  if (!statusEl) return;
  const text = msg == null ? "" : String(msg);
  statusEl.textContent = text;
  statusEl.removeAttribute("style");
  statusEl.classList.remove("is-error", "is-info", "is-ok", "is-busy");
  if (statusHideTimer) {
    clearTimeout(statusHideTimer);
    statusHideTimer = null;
  }
  if (!text) return;
  let kind = "is-info";
  if (tone === "error") kind = "is-error";
  else if (tone === "ok" || tone === "success") kind = "is-ok";
  else if (tone === "busy" || tone === "blue") kind = "is-busy";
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
// Kullanım: kaydet / süreç / güncelle / geri al sonuçları.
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

// Form anlık görüntüsü. Kullanım: isFormDirty; applyKind baseline.
function formSnapshot() {
  if (typeof snapshotFormToModel === "function") {
    return JSON.stringify(snapshotFormToModel());
  }
  const nameEl = document.getElementById("rvName");
  const emailEl = document.getElementById("rvEmail");
  const locEl = document.getElementById("rvLocation");
  return JSON.stringify({
    name: nameEl ? nameEl.value : "",
    email: emailEl ? emailEl.value : "",
    location: locEl ? locEl.value : ""
  });
}

// Gönderilmiş formda baseline’dan sapma var mı.
// Kullanım: syncSentDirty; tryLeaveReview.
function isFormDirty() {
  if (currentKind !== "sent" || !baselineJson) return false;
  return formSnapshot() !== baselineJson;
}

// Gönderilmiş kayıtta Kaydet’i dirty’ye göre açar / kapatır.
// Kullanım: applyKind; alan input; play saveDirty / saveEmpty.
function syncSentDirty() {
  if (!rvSaveBtn || currentKind !== "sent" || saveBusy) return;
  rvSaveBtn.disabled = !isFormDirty();
}

// Konum alanına metni 40 ms arayla harf harf yazar. Kullanım: play save* / leave*.
async function dirtyLocation() {
  const loc = document.getElementById("rvLocation");
  if (!loc) return;
  await typeInto(loc, "İstanbul / Kadıköy", 40);
  syncSentDirty();
}

// Adı boşaltır. Kullanım: play saveEmpty.
function clearName() {
  const nameEl = document.getElementById("rvName");
  if (!nameEl) return;
  nameEl.value = "";
  nameEl.dispatchEvent(new Event("input", { bubbles: true }));
  syncSentDirty();
}

// 401 sonrası access yenileme. Refresh de olmazsa Giriş açılır.
// Kullanım: play saveAuth / pipeAuth / startAuth / activityAuth / undoAuth / draftSaveAuth / draftAbsentSaveAuth / fetchAuth.
function wireRefreshFail() {
  return {
    method: "POST",
    path: "/api/jwt/refresh/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ refresh: "<refresh>" }, null, 2),
    response: REFRESH_401
  };
}

// Kaydet POST gövdesini paketler. Gönderilmiş form override:true gider.
// Kullanım: play saveOk / saveFail / saveAuth; notifyParent.
function wireSaveSent(responseText) {
  const payload = (typeof collectPayloadFromForm === "function")
    ? collectPayloadFromForm()
    : { basics: SENT_MODEL.basics, profileUrl: MERT_URL };
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify(Object.assign({}, payload, { override: true }), null, 2),
    response: responseText
  };
}

// Süreç GET adımını paketler. url verilmezse gönderilmiş kartın adresini kullanır.
// Kullanım: play pipeEmpty / pipeFail / pipeAuth; draftSaveGo; draftAbsentSave; fetchOk; activityOk; undoOk; undoLast.
function wirePipelineGet(responseText, url) {
  return {
    method: "GET",
    path: "/api/candidate_pipeline/?url=" + encodeURIComponent(url || MERT_URL),
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Süreç başlat POST adımını paketler. Kullanım: play startOk / startFail / startAssigned / startAuth.
function wirePipelineStart(responseText) {
  return {
    method: "POST",
    path: "/api/candidate_pipeline/start/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ url: MERT_URL, job_id: 11, activity_id: 21 }, null, 2),
    response: responseText
  };
}

// Sahne sürecini backend _pipeline_state şekline çevirir (logs yok, işte title).
// Kullanım: play startOk / activityOk / undo* notifyParent.
function apiPipelineState(state) {
  const apps = ((state && state.applications) || []).map((app) => ({
    id: app.id,
    job_id: app.job_id,
    job_title: app.job_title,
    activity_id: app.activity_id,
    activity_name: app.activity_name,
    used_activity_ids: app.used_activity_ids || [],
    log_count: (app.logs && app.logs.length) || app.log_count || 0
  }));
  const jobs = ((state && state.available_jobs) || []).map((job) => ({
    id: job.id,
    title: job.title || job.name
  }));
  return {
    in_depot: true,
    candidate_id: 1,
    linkedin_handle: "demo-aday",
    profile_url: MERT_URL,
    applications: apps,
    available_jobs: jobs,
    activities: ACTIVITIES
  };
}

// Aktivite güncelle POST adımını paketler. Kullanım: play activityOk / activityFail / activityAuth.
function wirePipelineUpdate(responseText) {
  return {
    method: "POST",
    path: "/api/candidate_pipeline/applications/101/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ activity_id: 23 }, null, 2),
    response: responseText
  };
}

// Son adım geri al POST adımını paketler. Kullanım: play undoOk / undoLast / undoFail / undoAuth.
function wirePipelineUndo(responseText) {
  return {
    method: "POST",
    path: "/api/candidate_pipeline/applications/101/undo/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json",
    response: responseText
  };
}

// Açık pozisyon + aktivite listeli boş süreç. Kullanım: applyKind sent; start* play.
function emptyPipeline(hasJobs) {
  return {
    in_depot: true,
    candidate_id: 1,
    linkedin_handle: "demo-aday",
    profile_url: MERT_URL,
    applications: [],
    available_jobs: hasJobs === false ? [] : JOBS.slice(),
    activities: ACTIVITIES.slice()
  };
}

// Tabloda bir başvurusu olan süreç. logCount 1 → tek adım (geri alınca başvuru kalkar).
// Kullanım: play update* / activity* / undo*.
function appPipeline(logCount) {
  const logs = [
    { id: 501, activity_id: 21, activity_name: "Ön eleme", changed_at: "20.09.2026 10:00" }
  ];
  if ((logCount || 1) > 1) {
    logs.push({
      id: 502,
      activity_id: 22,
      activity_name: "Mülakat",
      changed_at: "24.09.2026 12:00"
    });
  }
  const last = logs[logs.length - 1];
  return {
    in_depot: true,
    candidate_id: 1,
    linkedin_handle: "demo-aday",
    profile_url: MERT_URL,
    applications: [{
      id: 101,
      job_id: 11,
      job_title: "Yazılım Geliştirici",
      activity_id: last.activity_id,
      activity_name: last.activity_name,
      used_activity_ids: logs.map((row) => row.activity_id),
      logs: logs
    }],
    available_jobs: [{ id: 12, title: "Ürün Yöneticisi" }],
    activities: ACTIVITIES.slice()
  };
}

// Kullanılmış aktivite id’leri. Kullanım: fillSelect; submitProcessUpdate.
function usedActivityIds(app) {
  if (app && Array.isArray(app.used_activity_ids) && app.used_activity_ids.length) {
    return app.used_activity_ids.map(Number);
  }
  const ids = [];
  if (app && app.activity_id) ids.push(Number(app.activity_id));
  for (const log of (app && app.logs) || []) {
    if (log && log.activity_id) ids.push(Number(log.activity_id));
  }
  return ids;
}

// Select’i doldurur; usedIds varsa geçilmiş adımlar disabled + “(Geçildi)”.
// Kullanım: openStartPipelinePanel; goPipelineStartStep2; openProcessUpdatePanel.
function fillSelect(select, items, placeholder, usedIds) {
  if (!select) return;
  select.innerHTML = "";
  const first = document.createElement("option");
  first.value = "";
  first.textContent = placeholder;
  select.append(first);
  const used = new Set();
  const raw = Array.isArray(usedIds) ? usedIds : [];
  for (const id of raw) {
    const n = Number(id);
    if (!Number.isNaN(n)) used.add(n);
  }
  const markUsed = usedIds !== undefined;
  for (const item of items || []) {
    const opt = document.createElement("option");
    opt.value = String(item.id);
    const label = item.title || item.name || "";
    if (markUsed && used.has(Number(item.id))) {
      opt.disabled = true;
      opt.textContent = label + " (Geçildi)";
    } else {
      opt.textContent = label;
    }
    select.append(opt);
  }
}

// Süreç kutusunu kilitler / açar. Taslakta orijinal hint kapsülü durur.
// Kullanım: applyKind; paintPipelineState; play pipeFail.
function setPipelineLocked(locked, hintText) {
  if (pipelineStack) pipelineStack.classList.toggle("locked", locked);
  if (pipelineBlock) pipelineBlock.classList.toggle("inactive", locked);
  if (startPipelineBtn) startPipelineBtn.disabled = locked;
  if (pipelineHint) {
    if (locked && hintText) {
      pipelineHint.textContent = hintText;
      pipelineHint.classList.remove("hidden");
    } else {
      pipelineHint.textContent = "";
      pipelineHint.classList.add("hidden");
    }
  }
}

// İş akışları kutusuna tek satır basar.
// Kullanım: applyKind taslak; paintPipelineState boş / hata.
function renderPipelinePlaceholder(text) {
  if (!pipelineApps) return;
  pipelineApps.innerHTML = "";
  const empty = document.createElement("div");
  empty.className = "app-empty";
  empty.textContent = text;
  pipelineApps.append(empty);
}

// Başvuru tablosunu çizer; Güncelle openProcessPanel açar.
// Kullanım: paintPipelineState; play startOk / activityOk / undo*.
function renderPipelineApps(state) {
  if (!pipelineApps) return;
  pipelineApps.innerHTML = "";
  const apps = (state && state.applications) || [];
  if (!apps.length) {
    renderPipelinePlaceholder("Bu aday henüz bir iş akışında değil.");
    return;
  }
  const table = document.createElement("table");
  table.className = "app-table";
  table.innerHTML = "<thead><tr><th>İş</th><th>Aktivite</th><th></th></tr></thead>";
  const tbody = document.createElement("tbody");
  for (const app of apps) {
    const tr = document.createElement("tr");
    const jobTd = document.createElement("td");
    jobTd.textContent = app.job_title || "—";
    const actTd = document.createElement("td");
    actTd.textContent = app.activity_name || "—";
    const actionTd = document.createElement("td");
    actionTd.className = "actions";
    const upd = document.createElement("button");
    upd.type = "button";
    upd.className = "update-app-btn";
    upd.id = "updateAppBtn";
    upd.textContent = "Güncelle";
    upd.addEventListener("click", () => openProcessPanel(app));
    actionTd.append(upd);
    tr.append(jobTd, actTd, actionTd);
    tbody.append(tr);
  }
  table.append(tbody);
  pipelineApps.append(table);
}

// pipelineState’e göre kutu + tabloyu boyar.
// Kullanım: applyKind sent; play pipe* / start* / update*.
function paintPipelineState(state, opts) {
  pipelineState = state;
  const fail = opts && opts.fail;
  const lockedDraft = currentKind !== "sent";
  if (lockedDraft) {
    setPipelineLocked(true, "İşe alım süreci başlatmak için adayı önce kaydedin.");
    renderPipelinePlaceholder("Kayıt sonrası iş akışları burada listelenir.");
    return;
  }
  if (fail) {
    setPipelineLocked(true, "İş akışları yüklenemedi. Biraz sonra tekrar deneyin.");
    renderPipelinePlaceholder("İş akışları yüklenemedi.");
    return;
  }
  if (!state || !state.in_depot) {
    setPipelineLocked(true, "Bu aday şirket deposunda kayıtlı değil. Süreç için adayı kaydedin.");
    renderPipelinePlaceholder("Kayıt sonrası iş akışları burada listelenir.");
    return;
  }
  setPipelineLocked(false);
  renderPipelineApps(state);
}

// Seçilen kart türünün formunu ve düğmelerini boyar.
// sent: Değişiklikleri Kaydet, Kayıtlı olanı Getir gizli, süreç açık.
// draftDepot: Adayı Kaydet, Kayıtlı olanı Getir görünür, süreç kilitli.
// draftAbsent: Adayı Kaydet, Kayıtlı olanı Getir gizli, süreç kilitli.
// Kullanım: play; parent kind; resetStage.
function applyKind(kind, opts) {
  hideLoginLock();
  const next = kind === "draftDepot" || kind === "draftAbsent" ? kind : "sent";
  currentKind = next;
  saveBusy = false;
  if (next === "sent") {
    if (typeof renderReview === "function") renderReview(SENT_MODEL);
    if (rvSaveBtn) {
      rvSaveBtn.textContent = "Değişiklikleri Kaydet";
      rvSaveBtn.disabled = true;
    }
    if (rvFetchDepotBtn) rvFetchDepotBtn.classList.add("hidden");
    paintPipelineState(emptyPipeline(true));
    setStatus("");
  } else if (next === "draftDepot") {
    if (typeof renderReview === "function") renderReview(DRAFT_DEPOT_MODEL);
    if (rvSaveBtn) {
      rvSaveBtn.textContent = "Adayı Kaydet";
      rvSaveBtn.disabled = false;
    }
    if (rvFetchDepotBtn) rvFetchDepotBtn.classList.remove("hidden");
    paintPipelineState(null);
    setStatus("");
  } else {
    if (typeof renderReview === "function") renderReview(DRAFT_ABSENT_MODEL);
    if (rvSaveBtn) {
      rvSaveBtn.textContent = "Adayı Kaydet";
      rvSaveBtn.disabled = false;
    }
    if (rvFetchDepotBtn) rvFetchDepotBtn.classList.add("hidden");
    paintPipelineState(null);
    setStatus("");
  }
  baselineJson = formSnapshot();
  if (!opts || !opts.silent) notifyParent(next, null);
}

// Overlay / toast / halkayı kapatır; türü değiştirmez.
// Kullanım: resetStage; playScenario başı.
function clearChrome() {
  hideAsk(false);
  closePipelinePanel();
  closeProcessPanel();
  closeUpdatePanel();
  closeDropList();
  if (toastDock) toastDock.innerHTML = "";
  ring(null);
  saveBusy = false;
}

// Giriş kilidini kapatır; form ve sekmeler geri gelir.
// Kullanım: applyKind.
function hideLoginLock() {
  if (popupChrome) popupChrome.classList.remove("dimmed");
  if (loginBlocker) loginBlocker.classList.add("hidden");
  if (loginView) loginView.classList.add("hidden");
  if (reviewView) reviewView.classList.remove("hidden");
  if (appTabs) appTabs.classList.remove("hidden");
}

// Oturum düşünce form ve panelleri kapatıp Giriş’i açar. Ekran silik kalır; ortada Sahneyi sıfırla durur.
// Kapsül forceLogin ile aynı hata tonundadır, dock’ta silik katmanın üstünde durur ve yaklaşık 2 sn sonra silinir.
// Kullanım: runSentSave auth; pipeAuth; startAuth; activityAuth; undoAuth; draftSaveAuth; fetchAuth; draftAbsentSaveAuth.
function showLoginLock() {
  closePipelinePanel();
  closeProcessPanel();
  closeUpdatePanel();
  hideAsk(false);
  if (reviewView) reviewView.classList.add("hidden");
  if (loginView) loginView.classList.remove("hidden");
  if (appTabs) appTabs.classList.add("hidden");
  if (popupChrome) popupChrome.classList.add("dimmed");
  if (loginBlocker) loginBlocker.classList.remove("hidden");
  setStatus(AUTH_MSG, "error");
}

// Gönderilmiş forma döner. Kullanım: Sahneyi sıfırla; parent reset.
function resetStage() {
  playGen += 1;
  scenarioPlaying = false;
  clearChrome();
  applyKind("sent");
}

function closePipelinePanel() {
  closeDropList();
  if (!pipelinePanel) return;
  pipelinePanel.classList.add("hidden");
  pipelinePanel.setAttribute("aria-hidden", "true");
  if (pipelineStartStep1) pipelineStartStep1.classList.remove("hidden");
  if (pipelineStartStep2) pipelineStartStep2.classList.add("hidden");
  if (pipelineStartActivity) pipelineStartActivity.value = "";
}

function openPipelinePanel() {
  if (!pipelinePanel) return;
  pipelinePanel.classList.remove("hidden");
  pipelinePanel.setAttribute("aria-hidden", "false");
}

function closeProcessPanel() {
  if (!jobAppProcessPanel) return;
  jobAppProcessPanel.classList.add("hidden");
  jobAppProcessPanel.setAttribute("aria-hidden", "true");
  if (jobAppProcessBody) jobAppProcessBody.innerHTML = "";
}

function closeUpdatePanel() {
  if (!processUpdatePanel) return;
  processUpdatePanel.classList.add("hidden");
  processUpdatePanel.setAttribute("aria-hidden", "true");
}

// İş + aktivite seçim panelini açar. İş yoksa bilgi + Kapat.
// Kullanım: startPipelineBtn; play start*.
function openStartPipelinePanel() {
  if (!startPipelineBtn || startPipelineBtn.disabled) return;
  if (!pipelineState || !pipelineState.in_depot) {
    showToast("İş akışları yüklenemedi.", "error");
    return;
  }
  closePipelinePanel();
  const title = document.getElementById("pipelinePanelTitle");
  if (title) title.textContent = "İşe alım süreci başlat";
  if (pipelineStartStep2) pipelineStartStep2.classList.add("hidden");
  if (!pipelineStartStep1) {
    openPipelinePanel();
    return;
  }
  pipelineStartStep1.innerHTML = "";
  pipelineStartStep1.classList.remove("hidden");
  const jobs = pipelineState.available_jobs || [];
  if (!jobs.length) {
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = "Şirketteki tüm açık pozisyonlarda bu aday var.";
    const actions = document.createElement("div");
    actions.className = "panel-actions";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "btn-ghost";
    close.id = "pipelineStartClose";
    close.textContent = "Kapat";
    close.addEventListener("click", closePipelinePanel);
    actions.append(close);
    pipelineStartStep1.append(hint, actions);
    openPipelinePanel();
    return;
  }
  const jobLabel = document.createElement("label");
  jobLabel.setAttribute("for", "pipelineStartJob");
  jobLabel.textContent = "İş";
  const jobSelect = document.createElement("select");
  jobSelect.id = "pipelineStartJob";
  fillSelect(jobSelect, jobs, "İş seç…");
  const actions1 = document.createElement("div");
  actions1.className = "panel-actions";
  const cancel1 = document.createElement("button");
  cancel1.type = "button";
  cancel1.className = "btn-ghost";
  cancel1.id = "pipelineStartCancel";
  cancel1.textContent = "İptal";
  cancel1.addEventListener("click", closePipelinePanel);
  const next = document.createElement("button");
  next.type = "button";
  next.id = "pipelineStartNext";
  next.textContent = "İleri";
  next.addEventListener("click", () => {
    if (!jobSelect.value) {
      jobSelect.focus();
      return;
    }
    goPipelineStartStep2();
  });
  actions1.append(cancel1, next);
  pipelineStartStep1.append(jobLabel, jobSelect, actions1);
  openPipelinePanel();
}

// İş listesi. pick: seçilecek satır. Kullanım: play start* playDropList.
function jobMenuItems() {
  return [
    { value: "", label: "İş seç…" },
    { value: "11", label: "Yazılım Geliştirici", pick: true },
    { value: "12", label: "Ürün Yöneticisi" }
  ];
}

// Aktivite listesi. pickId seçilecek satırdır. Kullanım: play start* / activity* playDropList.
function activityMenuItems(pickId) {
  return [
    { value: "", label: "Aktivite seç…" },
    { value: "21", label: "Ön eleme", pick: pickId === "21" },
    { value: "22", label: "Mülakat", pick: pickId === "22" },
    { value: "23", label: "Teklif", pick: pickId === "23" }
  ];
}

// Seçilen işe göre aktivite adımını açar.
// Kullanım: openStartPipelinePanel İleri; play startStep2 / startOk*.
function goPipelineStartStep2() {
  const jobSelect = document.getElementById("pipelineStartJob");
  if (!jobSelect || !jobSelect.value) return;
  const label = jobSelect.options[jobSelect.selectedIndex]
    ? jobSelect.options[jobSelect.selectedIndex].textContent
    : "";
  if (pipelineStartJobHint) pipelineStartJobHint.textContent = "İş: " + label;
  fillSelect(pipelineStartActivity, (pipelineState && pipelineState.activities) || [], "Aktivite seç…");
  if (pipelineStartStep1) pipelineStartStep1.classList.add("hidden");
  if (pipelineStartStep2) pipelineStartStep2.classList.remove("hidden");
}

// Başlat: iş + aktivite seçiliyse tabloyu günceller.
// Kullanım: pipelineStartSubmit; play startOk.
function submitStartPipeline() {
  const jobSelect = document.getElementById("pipelineStartJob");
  const jobId = jobSelect && jobSelect.value;
  const activityId = pipelineStartActivity && pipelineStartActivity.value;
  if (!jobId || !activityId || !pipelineStartStep2 || pipelineStartStep2.classList.contains("hidden")) return false;
  const jobLabel = jobSelect.options[jobSelect.selectedIndex]
    ? jobSelect.options[jobSelect.selectedIndex].textContent
    : "İş";
  const actLabel = pipelineStartActivity.options[pipelineStartActivity.selectedIndex]
    ? pipelineStartActivity.options[pipelineStartActivity.selectedIndex].textContent
    : "Aktivite";
  pipelineState = appPipeline(1);
  pipelineState.applications[0].job_id = Number(jobId);
  pipelineState.applications[0].job_title = jobLabel;
  pipelineState.applications[0].activity_id = Number(activityId);
  pipelineState.applications[0].activity_name = actLabel;
  pipelineState.applications[0].logs[0].activity_id = Number(activityId);
  pipelineState.applications[0].logs[0].activity_name = actLabel;
  pipelineState.applications[0].used_activity_ids = [Number(activityId)];
  pipelineState.available_jobs = JOBS.filter((job) => String(job.id) !== String(jobId));
  paintPipelineState(pipelineState);
  closePipelinePanel();
  setStatus("");
  showToast("İşe alım süreci başlatıldı.", "success");
  return true;
}

// Güncelle paneli: iş başlığı + log + Aktivite güncelle + Geri al.
// Kullanım: renderPipelineApps Güncelle; play updateOpen / activity* / undo*.
function openProcessPanel(app) {
  processApp = app || ((pipelineState && pipelineState.applications) || [])[0] || null;
  if (!processApp || !jobAppProcessPanel) return;
  if (jobAppProcessTitle) jobAppProcessTitle.textContent = processApp.job_title || "Süreç";
  if (jobAppProcessBody) {
    jobAppProcessBody.innerHTML = "";
    jobAppProcessBody.append(paintProcessJobBlock(processApp));
  }
  jobAppProcessPanel.classList.remove("hidden");
  jobAppProcessPanel.setAttribute("aria-hidden", "false");
}

// Tek iş bloğunu üretir. Kullanım: openProcessPanel.
function paintProcessJobBlock(app) {
  const block = document.createElement("div");
  block.className = "process-job";
  const head = document.createElement("div");
  head.className = "process-job-head";
  const title = document.createElement("div");
  title.className = "process-job-title";
  title.textContent = (app && app.job_title) || "İsimsiz pozisyon";
  const upd = document.createElement("button");
  upd.type = "button";
  upd.id = "processActBtn";
  upd.textContent = "Aktivite güncelle";
  upd.addEventListener("click", () => openProcessUpdatePanel(app));
  head.append(title, upd);
  block.append(head);
  const logs = Array.isArray(app && app.logs) ? app.logs : [];
  if (!logs.length) {
    const empty = document.createElement("div");
    empty.className = "process-log";
    empty.textContent = "Bu işte henüz aktivite kaydı yok.";
    block.append(empty);
    return block;
  }
  const lastId = logs[logs.length - 1] && logs[logs.length - 1].id;
  for (const log of logs) {
    const row = document.createElement("div");
    row.className = "process-log" + (log.id === lastId ? " is-current" : "");
    const when = document.createElement("span");
    when.className = "when";
    when.textContent = log.changed_at || "—";
    const name = document.createElement("span");
    name.className = "act";
    name.textContent = log.activity_name || "—";
    row.append(when, name);
    if (log.id === lastId) {
      const undo = document.createElement("button");
      undo.type = "button";
      undo.className = "undo-app-btn";
      undo.id = "undoAppBtn";
      undo.textContent = "Geri al";
      undo.addEventListener("click", () => void undoProcessApp(app));
      row.append(undo);
    }
    block.append(row);
  }
  return block;
}

// Aktivite güncelle overlay’ini açar. Kullanım: paintProcessJobBlock; play activity*.
function openProcessUpdatePanel(app) {
  processApp = app || processApp;
  if (!processApp || !processUpdatePanel) return;
  if (processUpdateHint) {
    processUpdateHint.textContent =
      (processApp.job_title || "") +
      (processApp.activity_name ? " · Şu an: " + processApp.activity_name : "");
  }
  fillSelect(processUpdateActivity, ACTIVITIES, "Aktivite seç…", usedActivityIds(processApp));
  processUpdatePanel.classList.remove("hidden");
  processUpdatePanel.setAttribute("aria-hidden", "false");
}

// Seçilen aktiviteyi kaydeder. Boş / geçilmişte toast, istek yok.
// Kullanım: processUpdateSubmit; play activityOk / activityUsed / activityFail.
function submitProcessUpdate() {
  const activityId = processUpdateActivity && processUpdateActivity.value
    ? Number(processUpdateActivity.value)
    : 0;
  if (!processApp || !activityId || usedActivityIds(processApp).indexOf(activityId) !== -1) {
    showToast("Geçilmiş bir aktivite seçilemez.", "error");
    return false;
  }
  const opt = processUpdateActivity.options[processUpdateActivity.selectedIndex];
  const label = opt ? opt.textContent : "Aktivite";
  const logs = (processApp.logs || []).slice();
  logs.push({
    id: 600 + logs.length,
    activity_id: activityId,
    activity_name: label,
    changed_at: "25.09.2026 00:10"
  });
  processApp.activity_id = activityId;
  processApp.activity_name = label;
  processApp.logs = logs;
  processApp.used_activity_ids = usedActivityIds(processApp).concat([activityId]);
  if (pipelineState && pipelineState.applications) {
    pipelineState.applications = [processApp];
  }
  paintPipelineState(pipelineState);
  closeUpdatePanel();
  openProcessPanel(processApp);
  setStatus("");
  showToast("İş akışı güncellendi.", "success");
  return true;
}

// Onay kutusunu açar. Kullanım: tryLeaveReview; undoProcessApp; play leave* / undo*.
function showAsk(opts) {
  if (!askOverlay) return Promise.resolve(false);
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
  askNo.textContent = opts.noLabel || "İptal";
  askYes.textContent = opts.yesLabel || "Tamam";
  askYes.classList.toggle("ask-yes-danger", !!opts.yesDanger);
  askYes.classList.toggle("ask-yes-warn", !!opts.yesWarn);
  askYes.classList.toggle("ask-yes-ok", !!opts.yesOk);
  askNo.classList.remove("is-pressing");
  askYes.classList.remove("is-pressing");
  askOverlay.classList.remove("hidden");
  return new Promise((resolve) => {
    askResolve = resolve;
  });
}

function hideAsk(value) {
  if (!askOverlay) return;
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

// Overlay açılsın, hedef düğme 1 sn yansın, sonra kapansın.
// Kullanım: play leaveCancel / leaveGo / undoCancel / undoOk / undoLast / undoFail / undoAuth.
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

// Geri: dirty ise discard sorar. Kullanım: rvBackBtn / rvBackLink; play leave*.
async function tryLeaveReview() {
  if (currentKind === "sent" && isFormDirty()) {
    const discard = await showAsk({
      title: "Değişiklikler silinecek",
      warn: "Kaydetmeden çıkarsanız yaptığınız düzenlemeler kaybolur.",
      noLabel: "Düzenlemeye dön",
      yesLabel: "Sil ve çık",
      yesDanger: true
    });
    if (!discard) return false;
    if (typeof renderReview === "function") renderReview(SENT_MODEL);
    baselineJson = formSnapshot();
    syncSentDirty();
    setStatus("");
    return true;
  }
  return true;
}

// Son adımı geri alma onayı. Kullanım: paintProcessJobBlock Geri al; play undo*.
async function undoProcessApp(app) {
  const target = app || processApp;
  if (!target) return false;
  const logCount = (target.logs && target.logs.length) || 1;
  const ok = await showAsk({
    title: "Son adımı geri al",
    warn: logCount > 1
      ? "Son aktivite logdan silinecek ve bir önceki adım yüklenecek."
      : "Bu başvurunun tek adımı var. Geri alınca başvuru kalkar.",
    noLabel: "İptal",
    yesLabel: "Geri al",
    yesWarn: true
  });
  if (!ok) return false;
  setStatus("Son adım geri alınıyor...", "info");
  if (logCount > 1) {
    pipelineState = appPipeline(1);
  } else {
    pipelineState = emptyPipeline(true);
  }
  paintPipelineState(pipelineState);
  closeUpdatePanel();
  closeProcessPanel();
  setStatus("");
  showToast("Son adım geri alındı.", "success");
  return true;
}

// Gönderilmiş formda Kaydet. Başarıda form açık kalır, Kaydet kapanır.
// Kullanım: rvSaveBtn; play save*.
function runSentSave(mode) {
  if (currentKind === "sent" && rvSaveBtn && rvSaveBtn.disabled && mode !== "empty") return;
  const payload = (typeof collectPayloadFromForm === "function")
    ? collectPayloadFromForm()
    : { basics: { name: "", email: "" } };
  const name = payload.basics && payload.basics.name;
  const email = payload.basics && payload.basics.email;
  if (!name || !email) {
    setStatus("Ad ve e-posta zorunludur.", "error");
    return;
  }
  saveBusy = true;
  rvSaveBtn.disabled = true;
  setStatus("Kaydediliyor...", "busy");
  if (mode === "fail") {
    setStatus("Kaydetme başarısız: Aday kaydedilemedi.", "error");
    saveBusy = false;
    syncSentDirty();
    return;
  }
  if (mode === "auth") {
    showLoginLock();
    saveBusy = false;
    syncSentDirty();
    return;
  }
  showToast("Değişiklikler şirket deposuna kaydedildi.", "success");
  baselineJson = formSnapshot();
  saveBusy = false;
  syncSentDirty();
  setStatus("");
}

// Senaryonun form türü. Taslak/depo alt kartları draftDepot’ta kalır.
// Kullanım: playScenario; parent kind ile aynı kural.
function playFormKind(kind) {
  if (kind === "draftAbsent" || (kind && kind.indexOf("draftAbsentSave") === 0)) return "draftAbsent";
  if (kind === "draftDepot" || (kind && kind.indexOf("draftSave") === 0) || (kind && kind.indexOf("fetch") === 0)) {
    return "draftDepot";
  }
  return "sent";
}

// Üzerine yaz overlay’i (askOverwrite). Kullanım: play draftSave*; rvSaveBtn taslak.
function showOverwriteAsk() {
  const nameEl = document.getElementById("rvName");
  const name = nameEl ? nameEl.value.trim() : "";
  return showAsk({
    title: "Bu kişi bu şirkette zaten kayıtlı.",
    text: [name, DEPOT_URL].filter(Boolean).join(" — "),
    warn: "Devam ederseniz bu şirketteki kaydın deneyim, eğitim, yetenek ve dil bilgileri silinip yeniden yazılır.",
    noLabel: "İptal",
    yesLabel: "Üzerine yaz",
    yesDanger: true
  });
}

// Kayıtlı olanı Getir overlay’i (askFetchDepotRecord).
// Kullanım: play fetch*; rvFetchDepotBtn.
function showFetchAsk() {
  const nameEl = document.getElementById("rvName");
  const name = nameEl ? nameEl.value.trim() : "";
  return showAsk({
    title: "Şirket deposundaki kaydı getir",
    text: [name, "/demo-kayit"].filter(Boolean).join(" — "),
    warn: "Taranan taslak silinir. Aday listenizde gönderildi ve şirkette kayıtlı görünür. Depodaki bilgiler değişmez.",
    noLabel: "Vazgeç",
    yesLabel: "Kayıtlı olanı getir",
    yesOk: true
  });
}

// Taslak kaydı öncesi yalnızca URL + check_only.
// Kullanım: play draftSave*; play draftAbsentSave*.
function wireDraftCheck(responseText, url) {
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ url: url || DEPOT_URL, check_only: true }, null, 2),
    response: responseText
  };
}

// Taslak kaydı POST gövdesini paketler. Kullanım: play draftSaveGo / draftSaveFail.
function wireDraftSave(override, responseText) {
  const payload = (typeof collectPayloadFromForm === "function")
    ? collectPayloadFromForm()
    : { basics: DRAFT_DEPOT_MODEL.basics, profileUrl: DEPOT_URL };
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify(Object.assign({}, payload, { override: !!override }), null, 2),
    response: responseText
  };
}

function draftExistsText() {
  return "HTTP 400\n" + JSON.stringify({
    error_code: "EMPLOYEE_EXISTS",
    message: "Bu profil bu şirkette zaten kayıtlı.",
    name: "Demo-Kayit",
    full_name: "Demo-Kayit",
    profile_url: DEPOT_URL,
    profileUrl: DEPOT_URL
  }, null, 2);
}

function draftSaveOkText() {
  return "HTTP 201\n" + JSON.stringify({
    status: "success",
    message: "Mevcut aday kaydı güncellendi.",
    replaced: 1,
    id: 2,
    linkedin_handle: "demo-kayit"
  }, null, 2);
}

// Taslak depoya yazılınca formda kalınınca giden süreç GET yanıtı. Başvuru yoktur.
// Kullanım: play draftSaveGo; draftAbsentSave; fetchOk.
function draftPipelineOkText(url, handle) {
  return "HTTP 200\n" + JSON.stringify({
    in_depot: true,
    candidate_id: 2,
    linkedin_handle: handle,
    profile_url: url,
    applications: [],
    available_jobs: [{ id: 11, title: "Yazılım Geliştirici" }],
    activities: ACTIVITIES
  }, null, 2);
}

function draftAbsentCheckText() {
  return "HTTP 200\n" + JSON.stringify({ exists: false }, null, 2);
}

function draftAbsentSaveOkText() {
  return "HTTP 201\n" + JSON.stringify({
    status: "success",
    message: "Veri başarıyla kaydedildi!",
    replaced: 0,
    id: 3,
    linkedin_handle: "demo-taslak"
  }, null, 2);
}

// Getir GET adımını paketler. Kullanım: play fetchOk / fetchFail / fetchAuth.
function wireFetchDepot(responseText) {
  return {
    method: "GET",
    path: "/api/saved_candidate/?url=" + encodeURIComponent(DEPOT_URL),
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Taslak depoya yazıldıktan sonra formu gönderilmiş kayda çevirir.
// Kaydet “Değişiklikleri Kaydet”, Getir gizlenir, iş akışları açılır.
// Kullanım: play draftSaveGo; play draftAbsentSave.
function applySentAfterDraftSave() {
  currentKind = "sent";
  saveBusy = false;
  if (rvSaveBtn) {
    rvSaveBtn.textContent = "Değişiklikleri Kaydet";
    rvSaveBtn.disabled = true;
  }
  if (rvFetchDepotBtn) rvFetchDepotBtn.classList.add("hidden");
  paintPipelineState(emptyPipeline(true));
  baselineJson = formSnapshot();
  setStatus("");
}

// Getir başarısında formu depo kaydı / gönderildi haline getirir.
// Kullanım: play fetchOk; rvFetchDepotBtn onay.
function applyFetchedDepot() {
  currentKind = "sent";
  if (typeof renderReview === "function") renderReview(DRAFT_DEPOT_MODEL);
  if (rvSaveBtn) {
    rvSaveBtn.textContent = "Değişiklikleri Kaydet";
    rvSaveBtn.disabled = true;
  }
  if (rvFetchDepotBtn) rvFetchDepotBtn.classList.add("hidden");
  paintPipelineState(emptyPipeline(true));
  baselineJson = formSnapshot();
  setStatus("");
}

// Taslak / şirkette kayıtlı Kaydet. İlk istek URL + check_only → EMPLOYEE_EXISTS paneli.
// Kullanım: rvSaveBtn; play draftSave*.
function startDraftSave() {
  const payload = (typeof collectPayloadFromForm === "function")
    ? collectPayloadFromForm()
    : { basics: { name: "", email: "" } };
  const name = payload.basics && payload.basics.name;
  const email = payload.basics && payload.basics.email;
  if (!name || !email) {
    setStatus("Ad ve e-posta zorunludur.", "error");
    return null;
  }
  saveBusy = true;
  if (rvSaveBtn) rvSaveBtn.disabled = true;
  setStatus("Kayıt kontrol ediliyor...", "busy");
  return showOverwriteAsk();
}

// Taslak / şirkette yok Kaydet. URL kontrolü overlay açmaz; ardından tam form gider.
// Kullanım: rvSaveBtn; play draftAbsentSave*.
function startDraftAbsentSave() {
  const payload = (typeof collectPayloadFromForm === "function")
    ? collectPayloadFromForm()
    : { basics: { name: "", email: "" } };
  const name = payload.basics && payload.basics.name;
  const email = payload.basics && payload.basics.email;
  if (!name || !email) {
    setStatus("Ad ve e-posta zorunludur.", "error");
    return null;
  }
  saveBusy = true;
  if (rvSaveBtn) rvSaveBtn.disabled = true;
  setStatus("Kayıt kontrol ediliyor...", "busy");
  return payload;
}

// Getir onayını açar. URL yoksa istek gitmez.
// Kullanım: rvFetchDepotBtn; play fetch*.
function startFetchDepot() {
  const snap = (typeof snapshotFormToModel === "function") ? snapshotFormToModel() : null;
  const url = (snap && snap.profileUrl) || DEPOT_URL;
  if (!url) {
    setStatus("Profil URL’si yok; kayıt getirilemedi.", "error");
    return null;
  }
  return showFetchAsk();
}

// Rapordaki oynat. Her seferinde sahne sıfırlanır, senaryo o halden başlar.
// Kullanım: parent postMessage play.
async function playScenario(kind) {
  playGen += 1;
  const gen = playGen;
  clearChrome();
  scenarioPlaying = true;
  try {
    applyKind(playFormKind(kind), { silent: true });
    await playKind(kind, gen);
  } finally {
    if (gen === playGen) scenarioPlaying = false;
  }
}

// Senaryo gövdesi. pace açıkken her düğme 1 sn durur.
// Kullanım: playScenario.
async function playKind(kind, gen) {
  if (kind === "draftDepot" || kind === "draftAbsent" || kind === "sent" || kind === "overview") {
    notifyParent(kind === "overview" ? currentKind : kind, null);
    return;
  }

  if (kind === "saveDirty") {
    await pace(rvSaveBtn);
    if (!still(gen)) return;
    await dirtyLocation();
    if (!still(gen)) return;
    await pace(rvSaveBtn);
    if (!still(gen)) return;
    notifyParent(kind, null);
    return;
  }
  if (kind === "saveEmpty") {
    clearName();
    await pace(document.getElementById("rvName"));
    if (!still(gen)) return;
    await pace(rvSaveBtn);
    if (!still(gen)) return;
    runSentSave("empty");
    notifyParent(kind, null);
    return;
  }
  if (kind === "saveOk" || kind === "saveFail" || kind === "saveAuth") {
    await dirtyLocation();
    if (!still(gen)) return;
    await pace(rvSaveBtn);
    if (!still(gen)) return;
    runSentSave(kind === "saveOk" ? "ok" : (kind === "saveFail" ? "fail" : "auth"));
    const res = kind === "saveOk"
      ? "HTTP 201\n" + JSON.stringify({
        status: "success",
        message: "Mevcut aday kaydı güncellendi.",
        replaced: 1,
        id: 1,
        linkedin_handle: "demo-aday"
      }, null, 2)
      : (kind === "saveFail"
        ? "HTTP !ok\nmessage yok"
        : AUTH_401);
    notifyParent(kind, kind === "saveAuth"
      ? [wireSaveSent(res), wireRefreshFail()]
      : [wireSaveSent(res)]);
    return;
  }

  if (kind === "leaveHold" || kind === "leaveCancel" || kind === "leaveGo") {
    await dirtyLocation();
    if (!still(gen)) return;
    await pace(rvBackBtn);
    if (!still(gen)) return;
    const leaveP = tryLeaveReview();
    if (kind === "leaveHold") {
      notifyParent(kind, null);
      return;
    }
    await finishAskAfter(leaveP, kind === "leaveGo");
    notifyParent(kind, null);
    return;
  }

  if (kind === "pipeEmpty") {
    paintPipelineState(emptyPipeline(true));
    await pace(pipelineBlock);
    if (!still(gen)) return;
    notifyParent(kind, [wirePipelineGet("HTTP 200\n" + JSON.stringify(apiPipelineState({
      applications: [],
      available_jobs: JOBS
    }), null, 2))]);
    return;
  }
  if (kind === "pipeFail") {
    paintPipelineState(null, { fail: true });
    await pace(pipelineBlock);
    if (!still(gen)) return;
    notifyParent(kind, [wirePipelineGet("HTTP !ok\nmessage yok")]);
    return;
  }
  if (kind === "pipeAuth") {
    paintPipelineState(null, { fail: true });
    await pace(pipelineBlock);
    if (!still(gen)) return;
    showLoginLock();
    notifyParent(kind, [wirePipelineGet(AUTH_401), wireRefreshFail()]);
    return;
  }

  if (kind === "startHold" || kind === "startCancel" || kind === "startNoJob" ||
      kind === "startStep2" || kind === "startOk" || kind === "startFail" ||
      kind === "startAssigned" || kind === "startAuth") {
    paintPipelineState(emptyPipeline(true));
    await pace(startPipelineBtn);
    if (!still(gen)) return;
    if (startPipelineBtn) startPipelineBtn.click();
    if (kind === "startHold") {
      notifyParent(kind, null);
      return;
    }
    if (kind === "startCancel") {
      await pace(document.getElementById("pipelineStartCancel"));
      if (!still(gen)) return;
      closePipelinePanel();
      notifyParent(kind, null);
      return;
    }
    if (kind === "startNoJob") {
      await pace(document.getElementById("pipelineStartNext"));
      if (!still(gen)) return;
      const jobSelect = document.getElementById("pipelineStartJob");
      if (jobSelect) jobSelect.focus();
      notifyParent(kind, null);
      return;
    }
    const jobSelect = document.getElementById("pipelineStartJob");
    await playDropList(jobSelect, 1000, jobMenuItems());
    if (!still(gen)) return;
    const next = document.getElementById("pipelineStartNext");
    await pace(next);
    if (!still(gen)) return;
    if (next) next.click();
    if (kind === "startStep2") {
      notifyParent(kind, null);
      return;
    }
    await playDropList(pipelineStartActivity, 1000, activityMenuItems("21"));
    if (!still(gen)) return;
    await pace(pipelineStartSubmit);
    if (!still(gen)) return;
    if (kind === "startFail") {
      setStatus("");
      showToast("İş ve aktivite seçilmeli.", "error");
      notifyParent(kind, [wirePipelineStart("HTTP 400\n" + JSON.stringify({
        error_code: "INVALID_SELECTION",
        message: "İş ve aktivite seçilmeli."
      }, null, 2))]);
      return;
    }
    if (kind === "startAssigned") {
      setStatus("");
      showToast("Bu aday bu işe zaten atanmış.", "error");
      notifyParent(kind, [wirePipelineStart("HTTP 409\n" + JSON.stringify({
        error_code: "ALREADY_ASSIGNED",
        message: "Bu aday bu işe zaten atanmış."
      }, null, 2))]);
      return;
    }
    if (kind === "startAuth") {
      closePipelinePanel();
      showLoginLock();
      notifyParent(kind, [wirePipelineStart(AUTH_401), wireRefreshFail()]);
      return;
    }
    setStatus("Süreç başlatılıyor...", "info");
    submitStartPipeline();
    notifyParent(kind, [wirePipelineStart("HTTP 201\n" + JSON.stringify(apiPipelineState(pipelineState), null, 2))]);
    return;
  }

  if (kind === "startNoJobs") {
    paintPipelineState(emptyPipeline(false));
    await pace(startPipelineBtn);
    if (!still(gen)) return;
    openStartPipelinePanel();
    await pace(document.getElementById("pipelineStartClose"));
    notifyParent(kind, null);
    return;
  }

  if (kind === "updateOpen" || kind === "activityHold" || kind === "activityOk" ||
      kind === "activityUsed" || kind === "activityFail" || kind === "activityAuth") {
    paintPipelineState(appPipeline(2));
    await pace(document.getElementById("updateAppBtn"));
    if (!still(gen)) return;
    openProcessPanel((pipelineState.applications || [])[0]);
    if (kind === "updateOpen") {
      notifyParent(kind, null);
      return;
    }
    await pace(document.getElementById("processActBtn"));
    if (!still(gen)) return;
    openProcessUpdatePanel(processApp);
    if (kind === "activityHold") {
      notifyParent(kind, null);
      return;
    }
    if (kind === "activityUsed") {
      await pace(processUpdateSubmit);
      if (!still(gen)) return;
      submitProcessUpdate();
      notifyParent(kind, null);
      return;
    }
    if (processUpdateActivity) {
      await playDropList(processUpdateActivity, 1000, [
        { value: "", label: "Aktivite seç…" },
        { value: "21", label: "Ön eleme (Geçildi)" },
        { value: "22", label: "Mülakat (Geçildi)" },
        { value: "23", label: "Teklif", pick: true }
      ]);
      if (!still(gen)) return;
    }
    await pace(processUpdateSubmit);
    if (!still(gen)) return;
    if (kind === "activityFail") {
      showToast("İş akışı bulunamadı.", "error");
      notifyParent(kind, [wirePipelineUpdate("HTTP 404\n" + JSON.stringify({
        error_code: "NOT_FOUND",
        message: "İş akışı bulunamadı."
      }, null, 2))]);
      return;
    }
    if (kind === "activityAuth") {
      showLoginLock();
      notifyParent(kind, [wirePipelineUpdate(AUTH_401), wireRefreshFail()]);
      return;
    }
    setStatus("Aktivite güncelleniyor...", "info");
    submitProcessUpdate();
    const activityBody = "HTTP 200\n" + JSON.stringify(apiPipelineState(pipelineState), null, 2);
    notifyParent(kind, [wirePipelineUpdate(activityBody), wirePipelineGet(activityBody)]);
    return;
  }

  if (kind === "undoHold" || kind === "undoCancel" || kind === "undoOk" || kind === "undoLast" ||
      kind === "undoFail" || kind === "undoAuth") {
    paintPipelineState(appPipeline(kind === "undoLast" ? 1 : 2));
    await pace(document.getElementById("updateAppBtn"));
    if (!still(gen)) return;
    openProcessPanel((pipelineState.applications || [])[0]);
    await pace(document.getElementById("undoAppBtn"));
    if (!still(gen)) return;
    if (kind === "undoFail" || kind === "undoAuth") {
      const askP = showAsk({
        title: "Son adımı geri al",
        warn: "Son aktivite logdan silinecek ve bir önceki adım yüklenecek.",
        noLabel: "İptal",
        yesLabel: "Geri al",
        yesWarn: true
      });
      await finishAskAfter(askP, true);
      if (!still(gen)) return;
      if (kind === "undoAuth") {
        showLoginLock();
        notifyParent(kind, [wirePipelineUndo(AUTH_401), wireRefreshFail()]);
        return;
      }
      setStatus("");
      showToast("İş akışı bulunamadı.", "error");
      notifyParent(kind, [wirePipelineUndo("HTTP 404\n" + JSON.stringify({
        error_code: "NOT_FOUND",
        message: "İş akışı bulunamadı."
      }, null, 2))]);
      return;
    }
    const undoP = undoProcessApp(processApp);
    if (kind === "undoHold") {
      notifyParent(kind, null);
      return;
    }
    await finishAskAfter(undoP, kind !== "undoCancel");
    if (!still(gen)) return;
    if (kind === "undoCancel") {
      notifyParent(kind, null);
      return;
    }
    const undoBody = "HTTP 200\n" + JSON.stringify(apiPipelineState(pipelineState), null, 2);
    notifyParent(kind, [wirePipelineUndo(undoBody), wirePipelineGet(undoBody)]);
    return;
  }

  if (kind === "draftSaveEmpty") {
    clearName();
    await pace(document.getElementById("rvName"));
    if (!still(gen)) return;
    await pace(rvSaveBtn);
    if (!still(gen)) return;
    startDraftSave();
    notifyParent(kind, null);
    return;
  }
  if (kind === "draftSaveHold" || kind === "draftSaveCancel" || kind === "draftSaveGo" ||
      kind === "draftSaveFail" || kind === "draftSaveAuth") {
    await pace(rvSaveBtn);
    if (!still(gen)) return;
    if (kind === "draftSaveAuth") {
      showLoginLock();
      notifyParent(kind, [wireDraftCheck(AUTH_401), wireRefreshFail()]);
      return;
    }
    const saveP = startDraftSave();
    if (!saveP) {
      notifyParent(kind, null);
      return;
    }
    notifyParent(kind, [wireDraftCheck(draftExistsText())]);
    if (kind === "draftSaveHold") return;
    await finishAskAfter(saveP, kind !== "draftSaveCancel");
    if (!still(gen)) return;
    saveBusy = false;
    if (kind === "draftSaveCancel") {
      if (rvSaveBtn) rvSaveBtn.disabled = false;
      setStatus("");
      showToast("Kaydetme iptal edildi. Mevcut kayıt korundu.", "info");
      notifyParent(kind, [wireDraftCheck(draftExistsText())]);
      return;
    }
    if (kind === "draftSaveFail") {
      if (rvSaveBtn) rvSaveBtn.disabled = false;
      setStatus("Kaydetme başarısız: Aday kaydedilemedi.", "error");
      notifyParent(kind, [
        wireDraftCheck(draftExistsText()),
        wireDraftSave(true, "HTTP !ok\nmessage yok")
      ]);
      return;
    }
    setStatus("Mevcut kayıt güncelleniyor...", "busy");
    showToast("Aday şirket deposuna kaydedildi.", "success");
    applySentAfterDraftSave();
    notifyParent(kind, [
      wireDraftCheck(draftExistsText()),
      wireDraftSave(true, draftSaveOkText()),
      wirePipelineGet(draftPipelineOkText(DEPOT_URL, "demo-kayit"), DEPOT_URL)
    ]);
    return;
  }

  if (kind === "draftAbsentSave" || kind === "draftAbsentSaveFail" || kind === "draftAbsentSaveAuth") {
    await pace(rvSaveBtn);
    if (!still(gen)) return;
    if (kind === "draftAbsentSaveAuth") {
      showLoginLock();
      notifyParent(kind, [wireDraftCheck(AUTH_401, TASLAK_URL), wireRefreshFail()]);
      return;
    }
    if (!startDraftAbsentSave()) {
      notifyParent(kind, null);
      return;
    }
    if (kind === "draftAbsentSaveFail") {
      saveBusy = false;
      if (rvSaveBtn) rvSaveBtn.disabled = false;
      setStatus("Kaydetme başarısız: Aday kaydedilemedi.", "error");
      notifyParent(kind, [
        wireDraftCheck(draftAbsentCheckText(), TASLAK_URL),
        wireDraftSave(false, "HTTP !ok\nmessage yok")
      ]);
      return;
    }
    setStatus("Kaydediliyor...", "busy");
    showToast("Aday şirket deposuna kaydedildi.", "success");
    applySentAfterDraftSave();
    notifyParent(kind, [
      wireDraftCheck(draftAbsentCheckText(), TASLAK_URL),
      wireDraftSave(false, draftAbsentSaveOkText()),
      wirePipelineGet(draftPipelineOkText(TASLAK_URL, "demo-taslak"), TASLAK_URL)
    ]);
    return;
  }

  if (kind === "fetchHold" || kind === "fetchCancel" || kind === "fetchOk" ||
      kind === "fetchFail" || kind === "fetchAuth") {
    await pace(rvFetchDepotBtn);
    if (!still(gen)) return;
    const fetchP = startFetchDepot();
    if (!fetchP) {
      notifyParent(kind, null);
      return;
    }
    if (kind === "fetchHold") {
      notifyParent(kind, null);
      return;
    }
    await finishAskAfter(fetchP, kind !== "fetchCancel");
    if (!still(gen)) return;
    if (kind === "fetchCancel") {
      notifyParent(kind, null);
      return;
    }
    if (kind === "fetchAuth") {
      showLoginLock();
      notifyParent(kind, [wireFetchDepot(AUTH_401), wireRefreshFail()]);
      return;
    }
    if (kind === "fetchFail") {
      setStatus("Kayıt getirilemedi: Aday şirket deposunda bulunamadı.", "error");
      notifyParent(kind, [wireFetchDepot("HTTP 404\n" + JSON.stringify({
        error_code: "NOT_FOUND",
        message: "Aday şirket deposunda bulunamadı."
      }, null, 2))]);
      return;
    }
    setStatus("Şirket kaydı getiriliyor...", "busy");
    applyFetchedDepot();
    showToast("Depodaki kayıt listenize alındı. Taslak silindi.", "success");
    notifyParent(kind, [
      wireFetchDepot("HTTP 200\n" + JSON.stringify({
        id: 2,
        review_model: DRAFT_DEPOT_MODEL
      }, null, 2)),
      wirePipelineGet(draftPipelineOkText(DEPOT_URL, "demo-kayit"), DEPOT_URL)
    ]);
    return;
  }

  notifyParent(kind, null);
}

if (formResetBtn) {
  formResetBtn.addEventListener("click", () => resetStage());
}
if (loginResetBtn) {
  loginResetBtn.addEventListener("click", () => resetStage());
}
if (rvBackBtn) {
  rvBackBtn.addEventListener("click", () => {
    void tryLeaveReview();
  });
}
if (rvBackLink) {
  rvBackLink.addEventListener("click", () => {
    void tryLeaveReview();
  });
}
if (rvSaveBtn) {
  rvSaveBtn.addEventListener("click", () => {
    if (currentKind === "sent") {
      runSentSave("ok");
      return;
    }
    if (currentKind === "draftDepot") void startDraftSave();
    if (currentKind === "draftAbsent") {
      if (startDraftAbsentSave()) {
        setStatus("Kaydediliyor...", "busy");
        showToast("Aday şirket deposuna kaydedildi.", "success");
        applySentAfterDraftSave();
      }
    }
  });
}
if (rvFetchDepotBtn) {
  rvFetchDepotBtn.addEventListener("click", () => {
    if (currentKind !== "draftDepot" || saveBusy) return;
    void startFetchDepot();
  });
}
if (startPipelineBtn) {
  startPipelineBtn.addEventListener("click", () => openStartPipelinePanel());
}
if (pipelinePanelClose) pipelinePanelClose.addEventListener("click", closePipelinePanel);
if (pipelineStartBack) {
  pipelineStartBack.addEventListener("click", () => {
    if (pipelineStartStep2) pipelineStartStep2.classList.add("hidden");
    if (pipelineStartStep1) pipelineStartStep1.classList.remove("hidden");
  });
}
if (pipelineStartSubmit) {
  pipelineStartSubmit.addEventListener("click", () => {
    setStatus("Süreç başlatılıyor...", "info");
    if (!submitStartPipeline()) setStatus("");
  });
}
if (jobAppProcessClose) jobAppProcessClose.addEventListener("click", closeProcessPanel);
if (processUpdateClose) processUpdateClose.addEventListener("click", closeUpdatePanel);
if (processUpdateCancel) processUpdateCancel.addEventListener("click", closeUpdatePanel);
if (processUpdateSubmit) {
  processUpdateSubmit.addEventListener("click", () => {
    setStatus("Aktivite güncelleniyor...", "info");
    if (!submitProcessUpdate()) setStatus("");
  });
}
if (askNo) askNo.addEventListener("click", () => hideAsk(false));
if (askYes) askYes.addEventListener("click", () => hideAsk(true));

["rvName", "rvEmail", "rvLocation"].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener("input", () => syncSentDirty());
});

window.addEventListener("message", (ev) => {
  const data = ev.data;
  if (!data || data.source !== "tt-form-report") return;
  if (data.type === "reset") resetStage();
  if (data.type === "kind") applyKind(data.kind);
  if (data.type === "play") void playScenario(data.topic);
  if (data.type === "ring") {
    const el = document.getElementById(data.id);
    if (el) ring(el);
  }
});

applyKind("sent");
