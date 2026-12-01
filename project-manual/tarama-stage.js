// Tarama sahnesi: chrome / LinkedIn / API yok. Metinler main.js Tarama yoluna sadık.
// Kullanım: tarama-stage.html; parent giris.js postMessage ile konuşur.

const mainView = document.getElementById("mainView");
const scrapeView = document.getElementById("scrapeView");
const saveDbBtn = document.getElementById("saveDbBtn");
const saveDbHint = document.getElementById("saveDbHint");
const batchUrlInput = document.getElementById("batchUrlInput");
const batchAddBtn = document.getElementById("batchAddBtn");
const batchUrlListEl = document.getElementById("batchUrlList");
const batchUrlEmptyEl = document.getElementById("batchUrlEmpty");
const batchClearBtn = document.getElementById("batchClearBtn");
const batchScrapeBtn = document.getElementById("batchScrapeBtn");
const batchCsvBtn = document.getElementById("batchCsvBtn");
const scrapeProgressMsg = document.getElementById("scrapeProgressMsg");
const scrapeCancelBtn = document.getElementById("scrapeCancelBtn");
const scrapeResetBtn = document.getElementById("scrapeResetBtn");
const loginView = document.getElementById("loginView");
const popupChrome = document.getElementById("popupChrome");
const loginBlocker = document.getElementById("loginBlocker");
const loginResetBtn = document.getElementById("loginResetBtn");
const appTabs = document.getElementById("appTabs");
const statusEl = document.getElementById("status");
const SESSION_CAPSULE = "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.";
const CAPSULE_MS = 2000;
let statusHideTimer = null;
const askOverlay = document.getElementById("askOverlay");
const askTitle = document.getElementById("askTitle");
const askText = document.getElementById("askText");
const askNo = document.getElementById("askNo");
const askYes = document.getElementById("askYes");
const askExtra = document.getElementById("askExtra");

const SAMPLE_URL = "https://www.linkedin.com/in/ornek";
const CSV_URLS = [
  "https://www.linkedin.com/in/ornek",
  "https://www.linkedin.com/in/demo-profil-1",
  "https://www.linkedin.com/in/demo-profil-2"
];
const REGISTERED_URLS = [
  "https://www.linkedin.com/in/sirkette-kayitli-1",
  "https://www.linkedin.com/in/sirkette-kayitli-2",
  "https://www.linkedin.com/in/sirkette-kayitli-3"
];
const LOOKUP_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Given token not valid for any token type",
  code: "token_not_valid",
  messages: [{
    token_class: "AccessToken",
    token_type: "access",
    message: "Token is invalid or expired"
  }]
}, null, 2) + "\nmessage yok. Refresh token varsa POST /api/jwt/refresh/.";
const REFRESH_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Tarama başlamaz.";
let batchUrls = [];
let stubTab = { id: 99, url: SAMPLE_URL };
let stubDepot = "ok";
let askResolve = null;
let saveGen = 0;
let scenarioPlaying = false;

// Parent’a topic ve isteğe bağlı iletişim adımlarını bildirir.
// Kullanım: senaryo sonları; resetStage.
function notifyParent(topic, wire) {
  if (!window.parent || window.parent === window) return;
  const msg = { source: "tt-tarama-stage", topic: topic };
  if (wire !== undefined) msg.wire = wire;
  window.parent.postMessage(msg, "*");
}

// Alt #status kapsülünü gerçek popup setStatus ile aynı sınıflarla boyar.
// Hata / bilgi / ok CAPSULE_MS sonra silinir; busy sonraki setStatus’a kadar kalır.
// Kapsül .capsule-dock içinde sabitlenir, sahne yüksekliğini değiştirmez.
// Kullanım: senaryo sonuçları.
function setStatus(msg, tone) {
  const text = msg == null ? "" : String(msg);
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

// Adayı Getir ipucu balonu (2 sn).
// Kullanım: notLi senaryosu.
function showSaveDbHint(message) {
  if (!saveDbHint || !message) return;
  saveDbHint.innerHTML = "";
  const bubble = document.createElement("div");
  bubble.className = "batch-add-hint-bubble show";
  bubble.textContent = message;
  saveDbHint.appendChild(bubble);
  setTimeout(() => {
    if (bubble.parentNode === saveDbHint) bubble.remove();
  }, 2000);
}

// Lookup 401 sonrası refresh adımı. Kullanım: runSaveDb / runBatchScrape auth kolu.
function wireRefreshFail() {
  return {
    method: "POST",
    path: "/api/jwt/refresh/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ refresh: "<refresh>" }, null, 2),
    response: REFRESH_401
  };
}

// Depo lookup POST adımını sol panel için paketler.
// Kullanım: depot / kayıtlı / tarama senaryoları.
function wireDepot(urls, responseText) {
  const list = (urls || []).slice();
  return {
    method: "POST",
    path: "/api/saved_profile_urls/lookup/",
    request: "Authorization: Bearer <access>\nAccept: application/json\nContent-Type: application/json\n\n" +
      JSON.stringify({ urls: list }, null, 2),
    response: responseText
  };
}

// Lookup 200 gövdesini üretir (URL başına in_depot).
// Kullanım: runSaveDb, runBatchScrape.
function lookupOkText(urls, inDepot) {
  const results = (urls || []).map((url) => ({ url, in_depot: !!inDepot }));
  return "HTTP 200\n" + JSON.stringify({ results }, null, 2);
}

// Onay kutusunu açar; İptal false, onay true.
// Kullanım: depotCancel, depotGo, registered, registeredGo.
function showAsk(title, text, noLabel, yesLabel, extraRows) {
  askTitle.textContent = title;
  askText.textContent = text;
  askNo.textContent = noLabel;
  askYes.textContent = yesLabel;
  askNo.classList.remove("is-pressing");
  askYes.classList.remove("is-pressing");
  if (askExtra) {
    askExtra.innerHTML = "";
    if (extraRows && extraRows.length) {
      extraRows.forEach((line) => {
        const row = document.createElement("div");
        row.className = "ask-extra-row";
        row.textContent = line;
        askExtra.appendChild(row);
      });
      askExtra.classList.remove("hidden");
    } else {
      askExtra.classList.add("hidden");
    }
  }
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
// Kullanım: playScenario depotCancel / depotGo / registeredGo.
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

// Giriş kilidini kapatır; sekmeler geri gelir.
// Kullanım: showMainView.
function hideLoginLock() {
  if (popupChrome) popupChrome.classList.remove("dimmed");
  if (loginBlocker) loginBlocker.classList.add("hidden");
  if (loginView) loginView.classList.add("hidden");
  if (appTabs) appTabs.classList.remove("hidden");
}

// Oturum düşünce Giriş’i açar. Ekran silik kalır; ortada Sahneyi sıfırla durur.
// Kapsül forceLogin ile aynı hata tonundadır ve yaklaşık 2 sn sonra silinir.
// Kapsül dock’tadır, silik katmanın üstünde kalır.
// Kullanım: runSaveDb stubDepot auth; runBatchScrape stubDepot auth.
function showLoginLock() {
  hideAsk(false);
  if (mainView) mainView.classList.add("hidden");
  if (scrapeView) scrapeView.classList.add("hidden");
  if (loginView) loginView.classList.remove("hidden");
  if (appTabs) appTabs.classList.add("hidden");
  if (popupChrome) popupChrome.classList.add("dimmed");
  if (loginBlocker) loginBlocker.classList.remove("hidden");
  setStatus(SESSION_CAPSULE, "error");
}

// Ana Tarama görünümüne döner.
// Kullanım: resetStage; cancelScrape.
function showMainView() {
  hideLoginLock();
  mainView.classList.remove("hidden");
  scrapeView.classList.add("hidden");
}

// Tarama sürüyor ekranını açar; önceki CTA halkasını söndürür.
// Kullanım: saveOk, depotGo, registeredGo, batchScrape.
function showScrapeView(msg) {
  ring(null);
  mainView.classList.add("hidden");
  scrapeView.classList.remove("hidden");
  scrapeProgressMsg.textContent = msg || "Profil verileri çekiliyor...";
  scrapeCancelBtn.disabled = false;
  scrapeCancelBtn.textContent = "Taramayı İptal Et";
}

// Taramayı keser; liste / hint durur, önceki Tarama ekranına döner.
// Kullanım: scrapeCancelBtn.
function cancelScrape() {
  saveGen += 1;
  hideAsk(false);
  showMainView();
  ring(null);
  setStatus("");
}

// Senaryoyu komple sıfırlar; boş Tarama ekranına döner.
// Kullanım: scrapeResetBtn.
function resetScenario() {
  resetStage();
  notifyParent("overview", null);
}

// Batch satırlarını çizer (handle + çöp kutusu); silince kendini çağırır.
// Kullanım: addOk, batchClear, satır silme.
function renderBatch() {
  batchUrlListEl.innerHTML = "";
  batchUrls.forEach((url, idx) => {
    const row = document.createElement("div");
    row.className = "batch-url-row";
    row.dataset.url = url;
    const text = document.createElement("div");
    text.className = "batch-url-text";
    const handle = String(url).match(/linkedin\.com\/in\/([^/?#]+)/i);
    text.textContent = handle ? "/" + handle[1] : url;
    text.title = url;
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "hist-del";
    if (idx === 0) removeBtn.id = "batchRowDel";
    removeBtn.title = "Listeden sil";
    removeBtn.setAttribute("aria-label", "Listeden sil");
    removeBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<polyline points="3 6 5 6 21 6"></polyline>' +
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>' +
      '<line x1="10" y1="11" x2="10" y2="17"></line>' +
      '<line x1="14" y1="11" x2="14" y2="17"></line>' +
      "</svg>";
    removeBtn.addEventListener("click", () => {
      batchUrls.splice(idx, 1);
      renderBatch();
    });
    row.append(text, removeBtn);
    batchUrlListEl.appendChild(row);
  });
  batchUrlEmptyEl.classList.toggle("hidden", batchUrls.length > 0);
  batchClearBtn.classList.toggle("hidden", batchUrls.length < 1);
  batchScrapeBtn.disabled = !batchUrls.length;
}

// Sahneyi ilk Tarama haline getirir (halka / liste / overlay dahil).
// Kullanım: playScenario başı; parent reset; resetScenario.
function resetStage() {
  saveGen += 1;
  hideAsk(false);
  stubTab = { id: 99, url: SAMPLE_URL };
  stubDepot = "ok";
  batchUrls = [];
  if (batchUrlInput) batchUrlInput.value = "";
  saveDbHint.innerHTML = "";
  showMainView();
  renderBatch();
  setStatus("");
  ring(null);
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ source: "tt-tarama-stage", type: "wire", wire: null }, "*");
  }
}

// Adayı Getir yolunun stub’u.
// opts.downTopic: depo yok overlay açılınca işaretlenecek kart (depotHold / depotCancel).
// opts.regTopic: depoda kayıtlı panel açılınca işaretlenecek kart (registered / registeredGo).
// stubDepot "auth": lookup 401, sonra refresh !ok. Silik Giriş açılır, tarama başlamaz.
// Kullanım: saveDbBtn; playScenario.
async function runSaveDb(opts) {
  const downTopic = (opts && opts.downTopic) || "depotCancel";
  const regTopic = (opts && opts.regTopic) || "registered";
  const gen = ++saveGen;
  await pace(saveDbBtn);
  if (!stubTab || !stubTab.id) {
    setStatus("Aktif sekme bulunamadı.", "error");
    notifyParent("noTab", null);
    return;
  }
  if (!stubTab.url || stubTab.url.indexOf("linkedin.com/in/") === -1) {
    setStatus("");
    showSaveDbHint("Lütfen bir LinkedIn kişi profili sekmesinde olun.");
    notifyParent("notLi", null);
    return;
  }

  const lookupUrls = [SAMPLE_URL];
  const downMsg = "Yanıt yok. Ağ / sunucu hatası — popup null sayar.";

  if (stubDepot === "auth") {
    showLoginLock();
    notifyParent("depotAuth", [wireDepot(lookupUrls, LOOKUP_401), wireRefreshFail()]);
    return;
  }

  if (stubDepot === "down") {
    notifyParent(downTopic, [
      wireDepot(lookupUrls, downMsg)
    ]);
    const go = await showAsk(
      "Sunucuyla bağlantı kurulamadı",
      "Şirket deposunda bu profilin kayıtlı olup olmadığını kontrol edemedik. Yine de tarayabilirsiniz; kaydederken çakışma çıkabilir.",
      "İptal",
      "Yine de tara"
    );
    if (gen !== saveGen) return;
    if (!go) {
      setStatus("Tarama yapılmadı. Sunucu bağlantısı kurulamadı.", "info");
      notifyParent(downTopic, [
        wireDepot(lookupUrls, downMsg)
      ]);
      return;
    }
    showScrapeView("Profil verileri çekiliyor...");
    notifyParent("depotGo", [
      wireDepot(lookupUrls, downMsg + "\nKullanıcı: Yine de tara.")
    ]);
    return;
  }

  const depotText = lookupOkText(lookupUrls, stubDepot === "has");

  if (stubDepot === "has") {
    notifyParent(regTopic, [wireDepot(lookupUrls, depotText)]);
    const go = await showAsk(
      "Bu profil bu şirkette kayıtlı.",
      "1 profil şirket deposunda.",
      "Vazgeç",
      "Devam et"
    );
    if (gen !== saveGen) return;
    if (!go) {
      setStatus("");
      notifyParent(regTopic, [wireDepot(lookupUrls, depotText)]);
      return;
    }
    showScrapeView("Profil verileri çekiliyor...");
    notifyParent("registeredGo", [wireDepot(lookupUrls, depotText)]);
    return;
  }

  if (gen !== saveGen) return;
  showScrapeView("Profil verileri çekiliyor...");
  notifyParent("saveOk", [wireDepot(lookupUrls, depotText)]);
}

// Listeye URL ekleme stub’u. Oynatmada Ekle 1 sn durur.
// Kullanım: batchAddBtn; playScenario.
async function addFromInput() {
  await pace(batchAddBtn);
  const raw = (batchUrlInput.value || "").trim();
  if (!raw) {
    setStatus("Eklemek için bir profil linki yazın.", "error");
    notifyParent("addEmpty", null);
    return;
  }
  if (raw.indexOf("linkedin.com/in/") === -1) {
    setStatus("Geçerli LinkedIn profil linki yazın.", "error");
    notifyParent("addBad", null);
    return;
  }
  batchUrls.push(raw);
  batchUrlInput.value = "";
  renderBatch();
  setStatus("Link listeye eklendi.", "info");
  notifyParent("addOk", null);
}

// CSV yükle stub’u: 3 profil satırı ekler (gerçek dosya yok). Oynatmada düğme 1 sn durur.
// Kullanım: batchCsvBtn; playScenario("csvOk").
async function addFromCsv() {
  await pace(batchCsvBtn);
  batchUrls = CSV_URLS.slice();
  renderBatch();
  setStatus("CSV’den 3 link eklendi.", "info");
  notifyParent("csvOk", null);
}

// Listeye adayları koyar. Listeyi tara vurgusu runBatchScrape içindedir.
// Kullanım: playScenario batch* yolları.
async function prepBatchList(urls) {
  batchUrls = (urls || CSV_URLS).slice();
  renderBatch();
  return true;
}

function depotHandleLines() {
  return batchUrls.map((url) => {
    const m = String(url).match(/linkedin\.com\/in\/([^/?#]+)/i);
    return (m ? "/" + m[1] : url) + " — Depo";
  });
}

// Listeyi tara stub’u: depo overlay / kayıtlı overlay / 401+refresh / “k / n taranıyor...”.
// opts.downTopic / opts.regTopic: overlay ve tarama ekranında işaretlenecek kart.
// Yine de tara sonrası tel null kalır; 200 false yazılmaz.
// Kullanım: batchScrapeBtn; playScenario.
async function runBatchScrape(opts) {
  const downTopic = (opts && opts.downTopic) || "batchDepotCancel";
  const regTopic = (opts && opts.regTopic) || "batchRegHold";
  await pace(batchScrapeBtn);
  if (!batchUrls.length) {
    setStatus("Listeye en az bir profil linki ekleyin.", "error");
    notifyParent("batchEmpty", null);
    return;
  }
  const gen = saveGen;
  const n = batchUrls.length;
  const lookupUrls = batchUrls.slice();
  const downMsg = "Yanıt yok. Ağ / sunucu hatası — popup null sayar.";
  const emptyDepot = lookupOkText(lookupUrls, false);
  const fullDepot = lookupOkText(lookupUrls, true);

  if (stubDepot === "auth") {
    showLoginLock();
    notifyParent("batchDepotAuth", [wireDepot(lookupUrls, LOOKUP_401), wireRefreshFail()]);
    return;
  }

  if (stubDepot === "down") {
    notifyParent(downTopic, [
      wireDepot(lookupUrls, downMsg)
    ]);
    const go = await showAsk(
      "Sunucuyla bağlantı kurulamadı",
      "Şirket deposunda bu profillerin kayıtlı olup olmadığını kontrol edemedik. Yine de tarayabilirsiniz; kaydederken çakışma çıkabilir.",
      "İptal",
      "Yine de tara"
    );
    if (gen !== saveGen) return;
    if (!go) {
      setStatus("Tarama yapılmadı. Sunucu bağlantısı kurulamadı.", "info");
      notifyParent(downTopic, [
        wireDepot(lookupUrls, downMsg)
      ]);
      return;
    }
  } else if (stubDepot === "has") {
    notifyParent(regTopic, [wireDepot(lookupUrls, fullDepot)]);
    const go = await showAsk(
      "3 profil şirkette kayıtlı",
      "3 profil şirket deposunda.",
      "Vazgeç",
      "Taramaya devam",
      depotHandleLines()
    );
    if (gen !== saveGen) return;
    if (!go) {
      setStatus("");
      notifyParent(regTopic, [wireDepot(lookupUrls, fullDepot)]);
      return;
    }
  }

  if (gen !== saveGen) return;
  showScrapeView("1 / " + n + " taranıyor...");
  const stayTopic = stubDepot === "has" ? regTopic : (stubDepot === "down" ? downTopic : "batchScrape");
  const stayWire = stubDepot === "has"
    ? fullDepot
    : (stubDepot === "down" ? downMsg + "\nKullanıcı: Yine de tara." : emptyDepot);
  notifyParent(stayTopic, [wireDepot(lookupUrls, stayWire)]);
  for (let i = 2; i <= n; i++) {
    await wait(700);
    if (gen !== saveGen) return;
    scrapeProgressMsg.textContent = i + " / " + n + " taranıyor...";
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
// Kullanım: playScenario (depot* / batch* / add* / saveOk).
async function playKind(kind) {
  resetStage();
  if (kind === "notLi") {
    stubTab = { id: 1, url: "https://example.com" };
    await runSaveDb();
    return;
  }
  if (kind === "noTab") {
    stubTab = null;
    await runSaveDb();
    return;
  }
  if (kind === "depotCancel") {
    stubDepot = "down";
    await finishAskAfter(runSaveDb(), false);
    return;
  }
  if (kind === "depotGo") {
    stubDepot = "down";
    await finishAskAfter(runSaveDb(), true);
    return;
  }
  if (kind === "depotHold") {
    stubDepot = "down";
    await runSaveDb({ downTopic: "depotHold" });
    return;
  }
  if (kind === "depotAuth") {
    stubDepot = "auth";
    await runSaveDb();
    return;
  }
  if (kind === "registered") {
    stubDepot = "has";
    await runSaveDb({ regTopic: "registered" });
    return;
  }
  if (kind === "registeredGo") {
    stubDepot = "has";
    await finishAskAfter(runSaveDb({ regTopic: "registeredGo" }), true);
    return;
  }
  if (kind === "saveOk") {
    await runSaveDb();
    return;
  }
  if (kind === "addEmpty") {
    batchUrlInput.value = "";
    await addFromInput();
    return;
  }
  if (kind === "addBad") {
    await typeInto(batchUrlInput, "https://example.com", 40);
    await addFromInput();
    return;
  }
  if (kind === "addOk") {
    await typeInto(batchUrlInput, SAMPLE_URL, 40);
    await addFromInput();
    return;
  }
  if (kind === "csvOk") {
    await addFromCsv();
    return;
  }
  if (kind === "batchDel") {
    batchUrls = [SAMPLE_URL];
    renderBatch();
    await pace(document.getElementById("batchRowDel"));
    notifyParent("batchDel", null);
    batchUrls = [];
    renderBatch();
    setStatus("");
    notifyParent("batchDel", null);
    return;
  }
  if (kind === "batchEmpty") {
    await runBatchScrape();
    return;
  }
  if (kind === "batchScrape") {
    if (!(await prepBatchList())) return;
    stubDepot = "ok";
    await runBatchScrape();
    return;
  }
  if (kind === "batchDepotHold") {
    if (!(await prepBatchList())) return;
    stubDepot = "down";
    await runBatchScrape({ downTopic: "batchDepotHold" });
    return;
  }
  if (kind === "batchDepotCancel") {
    if (!(await prepBatchList())) return;
    stubDepot = "down";
    await finishAskAfter(runBatchScrape({ downTopic: "batchDepotCancel" }), false);
    return;
  }
  if (kind === "batchDepotGo") {
    if (!(await prepBatchList())) return;
    stubDepot = "down";
    await finishAskAfter(runBatchScrape({ downTopic: "batchDepotGo" }), true);
    return;
  }
  if (kind === "batchDepotAuth") {
    if (!(await prepBatchList())) return;
    stubDepot = "auth";
    await runBatchScrape();
    return;
  }
  if (kind === "batchRegHold") {
    if (!(await prepBatchList(REGISTERED_URLS))) return;
    stubDepot = "has";
    await runBatchScrape({ regTopic: "batchRegHold" });
    return;
  }
  if (kind === "batchRegCancel") {
    if (!(await prepBatchList(REGISTERED_URLS))) return;
    stubDepot = "has";
    await finishAskAfter(runBatchScrape({ regTopic: "batchRegCancel" }), false);
    return;
  }
  if (kind === "batchRegGo") {
    if (!(await prepBatchList(REGISTERED_URLS))) return;
    stubDepot = "has";
    await finishAskAfter(runBatchScrape({ regTopic: "batchRegGo" }), true);
    return;
  }
  if (kind === "batchClear") {
    batchUrls = CSV_URLS.slice();
    renderBatch();
    await pace(batchClearBtn);
    notifyParent("batchClear", null);
    batchUrls = [];
    renderBatch();
    setStatus("Liste temizlendi.", "info");
    notifyParent("batchClear", null);
    return;
  }
  notifyParent("overview");
}

saveDbBtn.addEventListener("click", () => { void runSaveDb(); });
batchAddBtn.addEventListener("click", () => addFromInput());
if (batchCsvBtn) {
  batchCsvBtn.addEventListener("click", () => addFromCsv());
}
batchScrapeBtn.addEventListener("click", () => { void runBatchScrape(); });
batchClearBtn.addEventListener("click", () => {
  if (!batchUrls.length) return;
  batchUrls = [];
  renderBatch();
  setStatus("Liste temizlendi.", "info");
  notifyParent("batchClear", null);
});
scrapeCancelBtn.addEventListener("click", () => cancelScrape());
if (scrapeResetBtn) {
  scrapeResetBtn.addEventListener("click", () => resetScenario());
}
if (loginResetBtn) {
  loginResetBtn.addEventListener("click", () => resetScenario());
}
askNo.addEventListener("click", () => hideAsk(false));
askYes.addEventListener("click", () => hideAsk(true));

saveDbBtn.addEventListener("focus", () => {
  ring(saveDbBtn);
  notifyParent("saveDb");
});

window.addEventListener("message", (ev) => {
  const data = ev.data;
  if (!data || data.source !== "tt-tarama-report") return;
  if (data.type === "play") void playScenario(data.topic);
  if (data.type === "reset") resetStage();
  if (data.type === "ring") {
    const el = document.getElementById(data.id);
    ring(el || null);
  }
});

renderBatch();
