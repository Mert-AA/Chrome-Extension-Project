// İnceleme sahnesi: scrape-review-panel stub. Chrome / API yok.
// Form #reviewView popup ile aynı (form-ui.js). X / Kaydet overlay’leri dialogs.js metnine sadık.
// Depoda kayıtlı sekme her Kaydet’te URL check_only → EMPLOYEE_EXISTS; diğer sekme depoda değil.
// saveEmpty / saveFail incelemede kalır. saveAuth refresh olmazsa paneli kapatır.
// Kuyruk bitince: kayıt varsa Adaylar (yalnız altta sıfırla), yoksa Tarama (silik, ortada sıfırla).
// Kullanım: inceleme-stage.html; parent giris.js postMessage.

const srSaveBtn = document.getElementById("srSaveBtn");
const srDraftBtn = document.getElementById("srDraftBtn");
const srDeleteBtn = document.getElementById("srDeleteBtn");
const srCloseBtn = document.getElementById("srCloseBtn");
const statusEl = document.getElementById("status");
const CAPSULE_MS = 2000;
const srTabs = document.getElementById("srTabs");
const srTab1 = document.getElementById("srTab1");
const srTab2 = document.getElementById("srTab2");
const srPanel = document.getElementById("scrapeReviewPanel");
const mainView = document.getElementById("mainView");
const historyView = document.getElementById("historyView");
const historyList = document.getElementById("historyList");
const historyResetBtn = document.getElementById("historyResetBtn");
const taramaResetBtn = document.getElementById("taramaResetBtn");
const popupChrome = document.getElementById("popupChrome");
const loginView = document.getElementById("loginView");
const appTabs = document.getElementById("appTabs");
const SESSION_CAPSULE = "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.";
const scrapeBlocker = document.getElementById("scrapeBlocker");
const adaylarResetDock = document.getElementById("adaylarResetDock");
const historyRefreshBtn = document.getElementById("historyRefreshBtn");
const draftHint = document.getElementById("historyBtnDraftHint");
const tabAdaylar = document.getElementById("tabAdaylar");
const toastDock = document.getElementById("toastDock");
const askOverlay = document.getElementById("askOverlay");
const askTitle = document.getElementById("askTitle");
const askText = document.getElementById("askText");
const askWarn = document.getElementById("askWarn");
const askNo = document.getElementById("askNo");
const askYes = document.getElementById("askYes");

const EXISTS_NAME = "Demo-Aday";
const EXISTS_URL = "https://www.linkedin.com/in/demo-aday";
const SAVE_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Given token not valid for any token type",
  code: "token_not_valid",
  messages: [{
    token_class: "AccessToken",
    token_type: "access",
    message: "Token is invalid or expired"
  }]
}, null, 2) + "\nmessage yok. Refresh token varsa POST /api/jwt/refresh/.";
const SAVE_REFRESH_FAIL = "HTTP !ok\nGövde okunmaz.\nAUTH_EXPIRED. Giriş açılır. Tam form gitmez.";

const CANDIDATES = [
  {
    id: "c1",
    tab: srTab1,
    inDepot: true,
    name: EXISTS_NAME,
    email: "mert@test.com",
    handle: "/demo-aday",
    url: EXISTS_URL,
    model: {
      profileUrl: EXISTS_URL,
      basics: { name: EXISTS_NAME, email: "mert@test.com", location: "İstanbul" },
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
    id: "c2",
    tab: srTab2,
    inDepot: false,
    name: "Demo-Taslak",
    email: "demo-taslak@test.com",
    handle: "/demo-taslak",
    url: "https://www.linkedin.com/in/demo-taslak",
    model: {
      profileUrl: "https://www.linkedin.com/in/demo-taslak",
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
  }
];

let queue = [0, 1];
let outcomes = { 0: null, 1: null };
let activeIdx = 0;
let statusHideTimer = null;
let scenarioPlaying = false;
let askResolve = null;
let saveGen = 0;

// Parent’a topic ve isteğe bağlı iletişim adımlarını bildirir.
// Kullanım: senaryo sonları; resetStage.
function notifyParent(topic, wire) {
  if (!window.parent || window.parent === window) return;
  const msg = { source: "tt-inceleme-stage", topic: topic };
  if (wire !== undefined) msg.wire = wire;
  window.parent.postMessage(msg, "*");
}


// Alt #status kapsülünü gerçek popup setStatus ile aynı sınıflarla boyar.
// Hata / bilgi / ok CAPSULE_MS sonra silinir; busy sonraki setStatus’a kadar kalır.
// Kapsül .capsule-dock içinde sabitlenir, panelin üstüne binebilir.
// Kullanım: senaryo sonuçları; resetStage; finishCurrent.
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

// Formdaki ad; boşsa kuyruk adayı.
// Kullanım: draft başarı kapsülü.
function currentDraftName() {
  const nameEl = document.getElementById("rvName");
  const fromForm = nameEl && String(nameEl.value || "").trim();
  if (fromForm) return fromForm;
  const cand = CANDIDATES[activeIdx];
  return (cand && cand.name) || "Aday";
}

// Kısa toast: ekranın dibindeki kapsül (~2 sn). Kaydet ve taslak başarısı buraya gider.
// Panel açık veya kapalı olsa da görünür.
// Kullanım: kaydet iptal / başarı; taslak başarısı.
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
  }, CAPSULE_MS);
}

// Üst uygulama sekmesini boyar (Tarama / Adaylar).
// Kullanım: showReviewPanel; showAdaylar.
function paintAppTab(which) {
  document.querySelectorAll("#appTabs [data-tab]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-tab") === which);
  });
}

// Kuyruk sekmelerini kalan adaylara göre boyar; tek adayda sekmeyi gizler.
// Kullanım: setTab; finishCurrent; resetQueue; showReviewPanel.
function paintQueueTabs() {
  CANDIDATES.forEach((c, i) => {
    const on = queue.indexOf(i) !== -1;
    c.tab.classList.toggle("hidden", !on);
    c.tab.classList.toggle("is-active", on && i === activeIdx);
  });
  if (srTabs) srTabs.classList.toggle("hidden", queue.length < 2);
}

// Aktif kuyruk adayını değiştirir ve formunu çizer.
// Kullanım: srTab1 / srTab2.
function setTab(idx) {
  if (queue.indexOf(idx) === -1) return;
  activeIdx = idx;
  paintQueueTabs();
  fillReviewForm();
  ring(CANDIDATES[idx].tab);
  notifyParent(idx === 0 ? "tab1" : "tab2", null);
}

// Popup form-ui ile aktif taranmış adayı çizer.
// Kullanım: setTab; finishCurrent sonrası; resetStage.
function fillReviewForm() {
  const cand = CANDIDATES[activeIdx];
  if (cand && typeof renderReview === "function") renderReview(cand.model);
}

// Kuyruk ve sonuçları ilk inceleme haline alır (Adaylar’a geçmez).
// Kullanım: resetStage.
function resetQueue() {
  queue = [0, 1];
  outcomes = { 0: null, 1: null };
  activeIdx = 0;
}

// Kaydet öncesi yalnızca URL + check_only. Kullanım: notifyParent save / saveFail / saveAuth / saveExists*.
function wireSaveCheck(responseText, cand) {
  const c = cand || CANDIDATES[activeIdx];
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ url: c.url, check_only: true }, null, 2),
    response: responseText
  };
}

// URL kontrolü 401 sonrası refresh. Kullanım: runSaveAuth.
function wireRefreshFail() {
  return {
    method: "POST",
    path: "/api/jwt/refresh/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ refresh: "<refresh>" }, null, 2),
    response: SAVE_REFRESH_FAIL
  };
}

// Form modelinden collectPayloadFromForm gövdesini üretir (skills/name, work.name).
// Kullanım: wireSave form yokken.
function payloadFromCandidate(cand) {
  const c = cand || CANDIDATES[activeIdx];
  const model = (c && c.model) || {};
  const loc = (model.basics && model.basics.location) || "";
  return {
    basics: {
      email: (c && c.email) || "",
      name: (c && c.name) || "",
      summary: "",
      image: "",
      profiles: [{ url: (c && c.url) || "" }],
      location: { address: loc, city: "", country: "" }
    },
    skills: (model.skills || []).map((name) => ({ name: name })),
    languages: model.languages || [],
    education: (model.education || []).map((row) => ({
      institution: row.institution || "",
      area: row.area || "",
      studyType: row.studyType || "",
      startDate: row.startDate || null,
      endDate: row.endDate || null,
      score: ""
    })),
    work: (model.work || []).map((row) => ({
      name: row.company || row.name || "",
      position: row.position || "",
      startDate: row.startDate || null,
      endDate: row.endDate || null,
      summary: row.summary || ""
    }))
  };
}

// Kaydet POST adımını sol panel için paketler. Gövde collectPayloadFromForm + override.
// Kullanım: notifyParent save / saveFail / saveExistsGo telleri.
function wireSave(override, responseText, cand) {
  const payload = (typeof collectPayloadFromForm === "function")
    ? collectPayloadFromForm()
    : payloadFromCandidate(cand);
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify(Object.assign({}, payload, { override: !!override }), null, 2),
    response: responseText
  };
}

function existsRejectText() {
  return "HTTP 400\n" + JSON.stringify({
    error_code: "EMPLOYEE_EXISTS",
    message: "Bu profil bu şirkette zaten kayıtlı.",
    name: EXISTS_NAME,
    full_name: EXISTS_NAME,
    profile_url: EXISTS_URL,
    profileUrl: EXISTS_URL
  }, null, 2);
}

function saveCreatedText() {
  return "HTTP 201\n" + JSON.stringify({
    status: "success",
    message: "Veri başarıyla kaydedildi!",
    replaced: 0,
    id: 3,
    linkedin_handle: "demo-taslak"
  }, null, 2);
}

function saveReplacedText() {
  return "HTTP 201\n" + JSON.stringify({
    status: "success",
    message: "Mevcut aday kaydı güncellendi.",
    replaced: 1,
    id: 1,
    linkedin_handle: "demo-aday"
  }, null, 2);
}

// Onay kutusunu açar; İptal/Vazgeç false, onay true.
// Kullanım: X discard; Kaydet check_only EMPLOYEE_EXISTS.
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
  askNo.textContent = opts.noLabel || "İptal";
  askYes.textContent = opts.yesLabel || "Tamam";
  askYes.classList.toggle("ask-yes-danger", opts.yesDanger !== false);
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

// Otomatik senaryoda basılacak overlay düğmesini işaretler (çerçeve 4 Hz yanıp söner).
// Kullanım: finishAskAfter.
function markAskPress(accept) {
  askNo.classList.toggle("is-pressing", !accept);
  askYes.classList.toggle("is-pressing", !!accept);
}

// Overlay açılsın, hedef düğme işaretlensin, 1 sn sonra o düğmeyle kapansın.
// Kullanım: playScenario closeCancel / closeGo / saveExistsCancel / saveExistsGo.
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

// X overlay’i (askDiscardScrapeInbox). Metin kalan kuyruk sayısına göre.
// Kullanım: srCloseBtn; playScenario close*.
function showDiscardAsk() {
  const n = Math.max(1, queue.length);
  return showAsk({
    title: n === 1 ? "Taranan aday silinsin mi?" : (n + " taranan aday silinsin mi?"),
    text: n === 1
      ? "Kapatınca bu aday inceleme kuyruğundan kalkar. Taslak olarak kaydedilmez."
      : "Kapatınca tüm sekmeler kuyruktan silinir. Taslak olarak kaydedilmez.",
    noLabel: "Vazgeç",
    yesLabel: "Sil ve kapat",
    yesDanger: true
  });
}

// Depoda kayıtlı overlay’i (askOverwrite).
// Kullanım: playScenario saveExists*.
function showOverwriteAsk() {
  return showAsk({
    title: "Bu kişi bu şirkette zaten kayıtlı.",
    text: EXISTS_NAME + " — " + EXISTS_URL,
    warn: "Devam ederseniz bu şirketteki kaydın deneyim, eğitim, yetenek ve dil bilgileri silinip yeniden yazılır.",
    noLabel: "İptal",
    yesLabel: "Üzerine yaz",
    yesDanger: true
  });
}

// Dönüş kilidini kapatır: silik örtü ve alttaki sıfırlama düğmesi gizlenir.
// Kullanım: showReviewPanel; showTaramaLock; showAdaylarLock.
function clearStageLock() {
  document.body.classList.remove("handover-adaylar-lock");
  if (popupChrome) popupChrome.classList.remove("dimmed", "handover-inert");
  if (scrapeBlocker) scrapeBlocker.classList.add("hidden");
  if (adaylarResetDock) adaylarResetDock.classList.add("hidden");
}

// Tarama dönüşü: arka ekran silik, ortada Sahneyi sıfırla.
// Kullanım: closeReviewToMain.
function showTaramaLock() {
  clearStageLock();
  if (popupChrome) popupChrome.classList.add("dimmed");
  if (scrapeBlocker) scrapeBlocker.classList.remove("hidden");
}

// Oturum düşünce paneli kapatıp Giriş’i açar. Ekran silik kalır; ortada Sahneyi sıfırla durur.
// Kapsül forceLogin ile aynı hata tonundadır ve yaklaşık 2 sn sonra silinir.
// Kapsül dock’tadır, silik katmanın üstünde kalır.
// Kullanım: runSaveAuth.
function showLoginLock() {
  clearStageLock();
  hideAsk(false);
  if (srPanel) {
    srPanel.classList.add("hidden");
    srPanel.setAttribute("aria-hidden", "true");
  }
  if (mainView) mainView.classList.add("hidden");
  if (historyView) historyView.classList.add("hidden");
  if (loginView) loginView.classList.remove("hidden");
  if (appTabs) appTabs.classList.add("hidden");
  if (popupChrome) popupChrome.classList.add("dimmed");
  if (scrapeBlocker) scrapeBlocker.classList.remove("hidden");
  setStatus(SESSION_CAPSULE, "error");
}

// Adaylar dönüşü: ekran silik değil. Sıfırlama sahnenin dışındaki düğmededir.
// Kullanım: showAdaylar.
function showAdaylarLock() {
  clearStageLock();
  document.body.classList.add("handover-adaylar-lock");
  if (popupChrome) popupChrome.classList.add("handover-inert");
  if (adaylarResetDock) adaylarResetDock.classList.remove("hidden");
}

// İnceleme panelini açar; Adaylar görünümünü kapatır. Dönüş kilidini kaldırır.
// Kullanım: resetStage; finishCurrent (kuyruk kaldıysa).
function showReviewPanel() {
  clearStageLock();
  if (loginView) loginView.classList.add("hidden");
  if (appTabs) appTabs.classList.remove("hidden");
  if (historyView) historyView.classList.add("hidden");
  if (mainView) mainView.classList.remove("hidden");
  if (srPanel) {
    srPanel.classList.remove("hidden");
    srPanel.setAttribute("aria-hidden", "false");
  }
  if (historyRefreshBtn) historyRefreshBtn.classList.add("hidden");
  paintAppTab("tarama");
  paintQueueTabs();
  fillReviewForm();
}

// Popup history-ui satırına yakın bir Adaylar satırı üretir.
// Kullanım: paintAdaylarList.
function buildHistoryRow(cand, outcome) {
  const inDepot = !!(cand.inDepot || outcome === "save");
  const sent = outcome === "save" || (cand.inDepot && outcome !== "draft");
  const row = document.createElement("div");
  row.className = "hist-row";
  row.dataset.id = cand.id;

  const checkLabel = document.createElement("label");
  checkLabel.className = "hist-check";
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.setAttribute("aria-label", "Adayı seç");
  checkLabel.appendChild(cb);

  const btn = document.createElement("div");
  btn.className = "hist-item";
  btn.setAttribute("role", "button");
  btn.tabIndex = 0;

  const body = document.createElement("div");
  body.className = "hist-body";
  const main = document.createElement("div");
  main.className = "hist-main";

  const idEl = document.createElement("div");
  idEl.className = "hist-id";
  idEl.textContent = cand.handle;
  idEl.title = cand.url;

  const nameEl = document.createElement("div");
  nameEl.className = "hist-name";
  nameEl.textContent = cand.name;
  nameEl.title = cand.name;

  const meta = document.createElement("div");
  meta.className = "hist-meta";
  const pill = document.createElement("span");
  pill.className = "hist-age hist-age-fresh";
  pill.textContent = "Bugün";
  meta.appendChild(pill);
  main.append(idEl, nameEl, meta);

  const badges = document.createElement("div");
  badges.className = "hist-badges";
  const statusBadge = document.createElement("span");
  statusBadge.className = "hist-badge " + (sent ? "sent" : "draft");
  statusBadge.textContent = sent ? "Gönderildi" : "Taslak";
  const depotBadge = document.createElement("span");
  depotBadge.className = "hist-badge hist-backend " + (inDepot ? "present" : "absent");
  depotBadge.textContent = inDepot ? "Şirkette kayıtlı" : "Şirkette yok";
  badges.append(statusBadge, depotBadge);
  body.append(main, badges);

  const actions = document.createElement("div");
  actions.className = "hist-actions";
  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "hist-open";
  openBtn.title = "LinkedIn profilini aç";
  openBtn.setAttribute("aria-label", "LinkedIn profilini aç");
  openBtn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="2" y="2" width="20" height="20" rx="4" fill="currentColor"></rect>' +
    '<path fill="#fff" d="M7.15 9.15h2.05v7.7H7.15V9.15zm1.02-3.35c.68 0 1.23.55 1.23 1.22s-.55 1.22-1.23 1.22-1.22-.55-1.22-1.22.54-1.22 1.22-1.22zM11.35 9.15h1.95v1.05h.03c.27-.5.94-1.12 1.94-1.12 2.08 0 2.46 1.37 2.46 3.15v4.62h-2.05v-4.1c0-.98-.02-2.23-1.36-2.23-1.36 0-1.57 1.06-1.57 2.16v4.17h-2.05V9.15z"></path>' +
    "</svg>";
  const rescanBtn = document.createElement("button");
  rescanBtn.type = "button";
  rescanBtn.className = "hist-rescan";
  rescanBtn.title = "Profili tara";
  rescanBtn.setAttribute("aria-label", "Profili tara");
  rescanBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M3 7V5a2 2 0 0 1 2-2h2"></path>' +
    '<path d="M17 3h2a2 2 0 0 1 2 2v2"></path>' +
    '<path d="M21 17v2a2 2 0 0 1-2 2h-2"></path>' +
    '<path d="M7 21H5a2 2 0 0 1-2-2v-2"></path>' +
    '<circle cx="12" cy="10" r="2.2"></circle>' +
    '<path d="M8 16.5c.8-1.8 2.3-2.8 4-2.8s3.2 1 4 2.8"></path>' +
    "</svg>";
  actions.append(openBtn, rescanBtn);
  if (outcome === "draft") {
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "hist-del";
    delBtn.title = "Listeden sil";
    delBtn.setAttribute("aria-label", "Listeden sil");
    delBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<polyline points="3 6 5 6 21 6"></polyline>' +
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>' +
      '<line x1="10" y1="11" x2="10" y2="17"></line>' +
      '<line x1="14" y1="11" x2="14" y2="17"></line>' +
      "</svg>";
    actions.append(delBtn);
  }
  btn.append(body, actions);
  row.append(checkLabel, btn);
  return row;
}

// Sonuçlara göre Adaylar listesini çizer.
// Mert (inDepot) her zaman şirkette kayıtlıdır; sil/X depo kaydını düşürmez.
// Depoda olmayan aday yalnızca save / draft ile listede; save → kayıtlı, draft → şirkette yok.
// Kullanım: showAdaylar.
function paintAdaylarList() {
  if (!historyList) return;
  historyList.innerHTML = "";
  const kept = CANDIDATES.filter((cand, i) => {
    if (cand.inDepot) return true;
    return outcomes[i] === "save" || outcomes[i] === "draft";
  });
  if (!kept.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu şirkette kayıtlı aday yok. Yeni tarama taslak olarak burada görünür.";
    historyList.appendChild(empty);
    return;
  }
  kept.forEach((cand) => {
    const idx = CANDIDATES.indexOf(cand);
    historyList.appendChild(buildHistoryRow(cand, outcomes[idx]));
  });
}

// Adaylar sekmesi taslak rozetini günceller.
// Kullanım: showAdaylar; resetStage.
function paintDraftBadge() {
  if (!draftHint || !tabAdaylar) return;
  const n = CANDIDATES.filter((_, i) => outcomes[i] === "draft").length;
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

// Paneli kapatır. Altta silik Tarama kalır; ortada Sahneyi sıfırla durur.
// Kullanım: finishReviewToList (kayıt yok).
function closeReviewToMain() {
  hideAsk(false);
  if (srPanel) {
    srPanel.classList.add("hidden");
    srPanel.setAttribute("aria-hidden", "true");
  }
  if (historyView) historyView.classList.add("hidden");
  if (mainView) mainView.classList.remove("hidden");
  paintAppTab("tarama");
  showTaramaLock();
}

// İnceleme panelini kapatıp Adaylar listesini açar.
// Ekran silik kalmaz; listedeki düğmeler tıklanmaz. Sıfırlama sahnenin dışındaki düğmededir.
// Kullanım: finishReviewToList (en az bir taslak veya depo kaydı).
function showAdaylar() {
  hideAsk(false);
  if (srPanel) {
    srPanel.classList.add("hidden");
    srPanel.setAttribute("aria-hidden", "true");
  }
  if (mainView) mainView.classList.add("hidden");
  if (historyView) historyView.classList.remove("hidden");
  if (historyRefreshBtn) historyRefreshBtn.classList.remove("hidden");
  paintAppTab("adaylar");
  paintDraftBadge();
  paintAdaylarList();
  showAdaylarLock();
  notifyParent("adaylar", null);
}

// Bu oturumda en az bir aday depoya veya taslağa yazıldıysa true.
// outcomes { indeks: "save"|"draft"|"delete"|"discard"|null }.
// Kullanım: finishReviewToList.
function reviewKeptAny() {
  return Object.keys(outcomes).some((key) => {
    const outcome = outcomes[key];
    return outcome === "save" || outcome === "draft";
  });
}

// Kuyruk bittiğinde veya X onayında hedefi seçer. Kayıt varsa Adaylar, yoksa Tarama.
// Tekli ve çoklu kuyruk aynıdır. Kullanım: finishCurrent; runClose (Sil ve kapat).
function finishReviewToList() {
  if (reviewKeptAny()) showAdaylar();
  else closeReviewToMain();
}

// Aktif adayı kuyruktan düşürür; kaldıysa diğerine geçer, yoksa hedef ekrana gider.
// action: "save" | "draft" | "delete". Kullanım: runSaveOk; runSaveExists; draft/sil tıkları.
function finishCurrent(action) {
  const idx = activeIdx;
  if (queue.indexOf(idx) === -1) return;
  outcomes[idx] = action;
  queue = queue.filter((i) => i !== idx);
  setStatus("");
  if (!queue.length) {
    finishReviewToList();
    return;
  }
  activeIdx = queue[0];
  showReviewPanel();
}

// X senaryosu: overlay açar; onayda kuyruk silinir, panel kapanır. Bildirim yok.
// Kullanım: playScenario close*; srCloseBtn.
async function runClose(opts) {
  const topic = (opts && opts.topic) || "closeHold";
  const gen = ++saveGen;
  await pace(srCloseBtn);
  notifyParent(topic, null);
  const go = await showDiscardAsk();
  if (gen !== saveGen) return;
  if (!go) {
    notifyParent(topic, null);
    return;
  }
  queue.forEach((i) => {
    outcomes[i] = "discard";
  });
  queue = [];
  notifyParent(topic, null);
  finishReviewToList();
}

// Kaydet: önce check_only 200, sonra tam form 201 (depoda yok); aday kuyruktan düşer.
// Kullanım: runSave (depoda olmayan sekme); playScenario save.
async function runSaveOk() {
  await pace(srSaveBtn);
  notifyParent("save", [
    wireSaveCheck("HTTP 200\n" + JSON.stringify({ exists: false }, null, 2)),
    wireSave(false, saveCreatedText())
  ]);
  showToast("Aday şirket deposuna kaydedildi.", "success");
  finishCurrent("save");
}

// Adı boşaltır. Kullanım: play saveEmpty.
function clearName() {
  const nameEl = document.getElementById("rvName");
  if (!nameEl) return;
  nameEl.value = "";
  nameEl.dispatchEvent(new Event("input", { bubbles: true }));
}

// URL kontrolü 200, yazma POST başarısız. Aday panelde kalır.
// Kullanım: playScenario saveFail.
async function runSaveFail() {
  await pace(srSaveBtn);
  setStatus("Aday kaydedilemedi.", "error");
  notifyParent("saveFail", [
    wireSaveCheck("HTTP 200\n" + JSON.stringify({ exists: false }, null, 2)),
    wireSave(false, "HTTP !ok\nmessage yok")
  ]);
}

// URL kontrolü 401, sonra refresh !ok. Panel kapanır; silik Giriş açılır.
// Kapsül forceLogin ile aynı hata tonundadır ve yaklaşık 2 sn sonra silinir.
// Kullanım: playScenario saveAuth.
async function runSaveAuth() {
  await pace(srSaveBtn);
  showLoginLock();
  notifyParent("saveAuth", [wireSaveCheck(SAVE_401), wireRefreshFail()]);
}

// Aktif aday depodaysa URL check_only → EMPLOYEE_EXISTS, değilse kontrol 200 + kayıt 201.
// Kullanım: srSaveBtn; playScenario save.
async function runSave(opts) {
  const cand = CANDIDATES[activeIdx];
  if (cand && cand.inDepot) {
    await runSaveExists(opts || { topic: "saveExistsHold" });
    return;
  }
  await runSaveOk();
}

// Oynat hedefini seçer: Kaydet / boş / fail / 401 → depoda olmayan sekme, EMPLOYEE_EXISTS → depodaki sekme.
// Kullanım: playScenario.
function selectPlayTarget(kind) {
  if (kind === "save" || kind === "saveEmpty" || kind === "saveFail" || kind === "saveAuth") {
    if (queue.indexOf(1) !== -1) activeIdx = 1;
    else if (queue.length) activeIdx = queue[0];
  } else if (kind === "saveExistsHold" || kind === "saveExistsCancel" || kind === "saveExistsGo") {
    if (queue.indexOf(0) !== -1) activeIdx = 0;
    else if (queue.length) activeIdx = queue[0];
  } else if (queue.length && queue.indexOf(activeIdx) === -1) {
    activeIdx = queue[0];
  }
  paintQueueTabs();
  fillReviewForm();
}

// Kaydet EMPLOYEE_EXISTS yolu. hold’da overlay açık kalır; onayda kuyruk düşer.
// İlk istek yalnızca URL + check_only. Kullanım: playScenario saveExists*.
async function runSaveExists(opts) {
  const topic = (opts && opts.topic) || "saveExistsHold";
  const gen = ++saveGen;
  await pace(srSaveBtn);
  const first = [wireSaveCheck(existsRejectText())];
  notifyParent(topic, first);
  const go = await showOverwriteAsk();
  if (gen !== saveGen) return;
  if (!go) {
    showToast("Kaydetme iptal edildi. Aday incelemede kaldı.", "info");
    setStatus("");
    notifyParent(topic, first);
    return;
  }
  notifyParent(topic, [
    wireSaveCheck(existsRejectText()),
    wireSave(true, saveReplacedText())
  ]);
  showToast("Aday şirket deposuna kaydedildi.", "success");
  finishCurrent("save");
}

// Sahneyi ilk inceleme haline getirir (kuyruk, form, overlay, Adaylar kapalı).
// Kullanım: playScenario başı; parent reset; Sahneyi sıfırla.
function resetStage() {
  saveGen += 1;
  hideAsk(false);
  resetQueue();
  setStatus("");
  ring(null);
  if (toastDock) toastDock.innerHTML = "";
  paintDraftBadge();
  showReviewPanel();
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ source: "tt-inceleme-stage", type: "wire", wire: null }, "*");
  }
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
  selectPlayTarget(kind);
  if (kind === "save") {
    const cand = CANDIDATES[activeIdx];
    if (cand && cand.inDepot) {
      await finishAskAfter(runSaveExists({ topic: "save" }), true);
      return;
    }
    await runSaveOk();
    return;
  }
  if (kind === "saveEmpty") {
    clearName();
    await pace(document.getElementById("rvName"));
    await pace(srSaveBtn);
    setStatus("Ad ve e-posta zorunludur.", "error");
    notifyParent("saveEmpty", null);
    return;
  }
  if (kind === "saveFail") {
    await runSaveFail();
    return;
  }
  if (kind === "saveAuth") {
    await runSaveAuth();
    return;
  }
  if (kind === "saveExistsHold") {
    await runSaveExists({ topic: "saveExistsHold" });
    return;
  }
  if (kind === "saveExistsCancel") {
    await finishAskAfter(runSaveExists({ topic: "saveExistsCancel" }), false);
    return;
  }
  if (kind === "saveExistsGo") {
    await finishAskAfter(runSaveExists({ topic: "saveExistsGo" }), true);
    return;
  }
  if (kind === "draft") {
    await pace(srDraftBtn);
    notifyParent("draft", null);
    showToast(currentDraftName() + " taslak olarak kaydedildi", "success");
    setStatus("");
    finishCurrent("draft");
    return;
  }
  if (kind === "delete") {
    await pace(srDeleteBtn);
    notifyParent("delete", null);
    finishCurrent("delete");
    return;
  }
  if (kind === "close" || kind === "closeHold") {
    await runClose({ topic: "closeHold" });
    return;
  }
  if (kind === "closeCancel") {
    await finishAskAfter(runClose({ topic: "closeCancel" }), false);
    return;
  }
  if (kind === "closeGo") {
    await finishAskAfter(runClose({ topic: "closeGo" }), true);
    return;
  }
  notifyParent("overview");
}

srSaveBtn.addEventListener("click", () => {
  hideAsk(false);
  void runSave({ topic: "saveExistsHold" });
});
srDraftBtn.addEventListener("click", () => {
  hideAsk(false);
  ring(srDraftBtn);
  notifyParent("draft", null);
  showToast(currentDraftName() + " taslak olarak kaydedildi", "success");
  setStatus("");
  finishCurrent("draft");
});
srDeleteBtn.addEventListener("click", () => {
  hideAsk(false);
  ring(srDeleteBtn);
  notifyParent("delete", null);
  finishCurrent("delete");
});
srCloseBtn.addEventListener("click", () => {
  void runClose({ topic: "closeHold" });
});
srTab1.addEventListener("click", () => setTab(0));
srTab2.addEventListener("click", () => setTab(1));
askNo.addEventListener("click", () => hideAsk(false));
askYes.addEventListener("click", () => hideAsk(true));
if (historyResetBtn) {
  historyResetBtn.addEventListener("click", () => {
    resetStage();
    notifyParent("overview", null);
  });
}
if (taramaResetBtn) {
  taramaResetBtn.addEventListener("click", () => {
    resetStage();
    notifyParent("overview", null);
  });
}

const rvSkillInput = document.getElementById("rvSkillInput");
const rvAddSkill = document.getElementById("rvAddSkill");
if (rvAddSkill && rvSkillInput && typeof addSkillBadge === "function") {
  const addSkillFromInput = () => {
    addSkillBadge(rvSkillInput.value);
    rvSkillInput.value = "";
    rvSkillInput.focus();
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

showReviewPanel();

window.addEventListener("message", (ev) => {
  const data = ev.data;
  if (!data || data.source !== "tt-inceleme-report") return;
  if (data.type === "play") void playScenario(data.topic);
  if (data.type === "reset") resetStage();
  if (data.type === "ring") {
    const el = document.getElementById(data.id);
    ring(el || null);
  }
});
