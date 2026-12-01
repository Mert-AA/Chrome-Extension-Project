// Giriş sahnesi: gerçek chrome/API yok. Metin ve tonlar main.js login yoluna sadık.
// Kullanım: login-stage.html; parent giris.js postMessage ile konuşur.

const loginView = document.getElementById("loginView");
const mainView = document.getElementById("mainView");
const appTabs = document.getElementById("appTabs");
const loginEmail = document.getElementById("loginEmail");
const loginPass = document.getElementById("loginPass");
const loginBtn = document.getElementById("loginBtn");
const statusEl = document.getElementById("status");
const toastDock = document.getElementById("toastDock");
const resetBtn = document.getElementById("resetToLogin");
const popupChrome = document.getElementById("popupChrome");
const scrapeBlocker = document.getElementById("scrapeBlocker");
const LOGIN_FRAME_H = 301;
const SCRAPE_FRAME_H = 600;
const CAPSULE_MS = 2000;
let statusHideTimer = null;
let scenarioPlaying = false;

const ACCOUNTS = {
  ok: { email: "ok@test.com", password: "1234" },
  invalid: { email: "wrong@example.com", password: "bad-pass" },
  noCompany: { email: "nocompany@test.com", password: "1234" },
  offline: { email: "offline@test.com", password: "1234" },
  meFail: { email: "mefail@test.com", password: "1234" }
};

// Parent rapora topic ve isteğe bağlı iletişim adımlarını (wire) bildirir.
// wire === undefined: sol paneli değiştirme. wire === null: gizle. dizi: bas.
// Kullanım: setStatus, login tık, focus, playScenario, resetStage.
function notifyParent(topic, wire) {
  if (!window.parent || window.parent === window) return;
  const msg = { source: "tt-login-stage", topic: topic };
  if (wire !== undefined) msg.wire = wire;
  window.parent.postMessage(msg, "*");
}

// JWT create adımını sol iletişim paneli için paketler.
// Kullanım: runLogin sonuçları; showBusyOnly.
function wireJwt(email, password, responseText) {
  return {
    method: "POST",
    path: "/api/jwt/create/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ email: email, password: password }, null, 2),
    response: responseText
  };
}

// /api/me/ adımını sol iletişim paneli için paketler.
// Kullanım: runLogin company / meFail / success; play meAuth / meDown.
function wireMe(responseText) {
  return {
    method: "GET",
    path: "/api/me/",
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Access doğrulama. Kullanım: play reopenExpired / reopenOffline.
function wireVerify(responseText) {
  return {
    method: "POST",
    path: "/api/jwt/verify/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ token: "<access>" }, null, 2),
    response: responseText
  };
}

// Refresh ile yeni access. Kullanım: play meAuth / reopenExpired.
function wireRefresh(responseText) {
  return {
    method: "POST",
    path: "/api/jwt/refresh/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ refresh: "<refresh>" }, null, 2),
    response: responseText
  };
}

// Alt #status kapsülünü gerçek popup setStatus ile aynı sınıflarla boyar.
// Hata / bilgi / ok CAPSULE_MS sonra silinir; busy sonraki setStatus’a kadar kalır.
// Kapsül .capsule-dock içinde sabitlenir, sahne yüksekliğini değiştirmez.
// Kullanım: loginBtn akışı, playScenario, resetStage.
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

// Kısa toast balonu (CAPSULE_MS ≈ 2000). Başarı yolunda main.js showToast.
// Kullanım: başarılı giriş.
function showToast(message, tone) {
  toastDock.innerHTML = "";
  const bubble = document.createElement("div");
  bubble.className = "toast-bubble " + (tone || "success");
  bubble.textContent = message;
  toastDock.appendChild(bubble);
  requestAnimationFrame(() => bubble.classList.add("show"));
  setTimeout(() => {
    bubble.classList.remove("show");
    bubble.classList.add("hide");
    setTimeout(() => { if (bubble.parentNode === toastDock) bubble.remove(); }, 280);
  }, 2000);
}

// E-posta/şifreye göre stub sonuç. Gerçek fetch yok.
// Kullanım: runLogin.
function resolveLogin(email, password) {
  if (email === ACCOUNTS.offline.email) {
    const err = new Error("Failed to fetch");
    throw err;
  }
  if (email === ACCOUNTS.noCompany.email && password === ACCOUNTS.noCompany.password) {
    const err = new Error("Hesabınız bir şirkete bağlı değil.");
    err.code = "COMPANY_REQUIRED";
    throw err;
  }
  if (email === ACCOUNTS.meFail.email && password === ACCOUNTS.meFail.password) {
    throw new Error("Oturum bilgisi alınamadı.");
  }
  if (email === ACCOUNTS.ok.email && password === ACCOUNTS.ok.password) {
    return { access: "access-token", refresh: "refresh-token" };
  }
  throw new Error("Giriş başarısız. Lütfen bilgilerinizi kontrol edin.");
}

// main.js loginBtn dinleyicisinin sahne kopyası (chrome.storage yok).
// Başarıda Tarama (#mainView) açılır; lockScrapePreview arkayı kilitler.
// Kullanım: loginBtn click; playScenario.
async function runLogin() {
  await pace(loginBtn);
  notifyParent("loginBtn");

  const email = loginEmail.value.trim();
  const password = loginPass.value.trim();

  if (!email || !password) {
    setStatus("Lütfen e-posta ve şifrenizi girin.", "error");
    notifyParent("empty", null);
    return;
  }

  setStatus("Giriş yapılıyor...", "busy");
  notifyParent("busy", [
    wireJwt(email, password, "Henüz yanıt yok — istek sürüyor.")
  ]);
  await wait(400);

  const jwtOk = "HTTP 200\n" + JSON.stringify({ access: "access-token", refresh: "refresh-token" }, null, 2);

  try {
    resolveLogin(email, password);
    setStatus("");
    showToast("Giriş başarılı.", "success");
    loginView.classList.add("hidden");
    mainView.classList.remove("hidden");
    appTabs.classList.remove("hidden");
    lockScrapePreview(true);
    notifyParent("success", [
      wireJwt(email, password, jwtOk),
      wireMe("HTTP 200\n" + JSON.stringify({
        user_id: 1,
        company_id: 1,
        company_name: "Company X"
      }, null, 2))
    ]);
  } catch (error) {
    if (error && error.code === "COMPANY_REQUIRED") {
      lockScrapePreview(false);
      loginView.classList.remove("hidden");
      mainView.classList.add("hidden");
      appTabs.classList.add("hidden");
      setStatus(error.message, "error");
      notifyParent("company", [
        wireJwt(email, password, jwtOk),
        wireMe("HTTP 403\n" + JSON.stringify({
          error_code: "COMPANY_REQUIRED",
          message: "Hesabınız bir şirkete bağlı değil."
        }, null, 2))
      ]);
      return;
    }
    if (error.message.includes("fetch")) {
      setStatus("Bağlantı kurulamadı. Lütfen tekrar deneyin.", "error");
      notifyParent("offline", [
        wireJwt(email, password, "Yanıt yok. Ağ / sunucu hatası (fetch).")
      ]);
      return;
    }
    if (error.message.includes("Oturum bilgisi")) {
      setStatus(error.message, "error");
      notifyParent("meFail", [
        wireJwt(email, password, jwtOk),
        wireMe("HTTP !ok\nmessage yoksa popup “Oturum bilgisi alınamadı.” yazar.")
      ]);
      return;
    }
    setStatus(error.message, "error");
    notifyParent("fail", [
      wireJwt(email, password, "HTTP 400\n" + JSON.stringify({
        detail: "Giriş bilgileri hatalı."
      }, null, 2) + "\nPopup gövdeyi okumaz.")
    ]);
  }
}

let sessionLocked = false;

// Parent iframe yüksekliğini giriş (301, gerçek popup) veya Tarama (600) olarak bildirir.
// Oturum kilidi Giriş yüksekliğinde kalır.
// Kullanım: setStatus; lockScrapePreview; lockSessionEnd; resetStage; yükleme.
function reportStageHeight() {
  const scrapeLocked = !sessionLocked && scrapeBlocker && !scrapeBlocker.classList.contains("hidden");
  const height = scrapeLocked ? SCRAPE_FRAME_H : LOGIN_FRAME_H;
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ source: "tt-login-stage", type: "resize", height: height }, "*");
  }
}

// Başarı sonrası Tarama önizlemesini 600px + silik kilitler; ortada dönüş düğmesi.
// Kullanım: runLogin başarı; resetStage.
function lockScrapePreview(on) {
  sessionLocked = false;
  if (resetBtn) resetBtn.textContent = "Giriş sayfasına dön";
  document.documentElement.classList.toggle("history-layout", on);
  document.body.classList.toggle("history-layout", on);
  if (on) {
    popupChrome.classList.add("dimmed");
    scrapeBlocker.classList.remove("hidden");
  } else {
    popupChrome.classList.remove("dimmed");
    scrapeBlocker.classList.add("hidden");
  }
  reportStageHeight();
}

// Oturum düşünce Giriş’te kalır. Ekran silik kalır; ortada Sahneyi sıfırla durur.
// Kapsül forceLogin ile aynı hata tonundadır ve yaklaşık 2 sn sonra silinir.
// Kullanım: playKind meAuth; reopenExpired.
function lockSessionEnd() {
  sessionLocked = true;
  loginView.classList.remove("hidden");
  mainView.classList.add("hidden");
  appTabs.classList.add("hidden");
  document.documentElement.classList.remove("history-layout");
  document.body.classList.remove("history-layout");
  popupChrome.classList.add("dimmed");
  scrapeBlocker.classList.remove("hidden");
  if (resetBtn) resetBtn.textContent = "Sahneyi sıfırla";
  setStatus("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.", "error");
  reportStageHeight();
}

// Sahneyi ilk açılış haline getirir (login görünür, status/toast boş).
// Kullanım: resetBtn; playScenario başı; parent reset.
function resetStage() {
  loginEmail.value = "";
  loginPass.value = "";
  loginView.classList.remove("hidden");
  mainView.classList.add("hidden");
  appTabs.classList.add("hidden");
  lockScrapePreview(false);
  setStatus("");
  toastDock.innerHTML = "";
  ring(null);
  reportStageHeight();
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ source: "tt-login-stage", type: "wire", wire: null }, "*");
  }
}

// E-posta ve şifreyi sırayla, 40 ms arayla harf harf yazar.
// Kullanım: showBusyOnly; playKind.
async function fillLogin(acc) {
  await typeInto(loginEmail, acc.email, 40);
  await typeInto(loginPass, acc.password, 40);
}

// Busy oynat: form dolu, “Giriş yapılıyor...” kapsülü; resolveLogin çağrılmaz.
// Kullanım: playScenario("busy").
async function showBusyOnly() {
  await fillLogin(ACCOUNTS.ok);
  await pace(loginBtn);
  setStatus("Giriş yapılıyor...", "busy");
  notifyParent("busy", [
    wireJwt(ACCOUNTS.ok.email, ACCOUNTS.ok.password, "Henüz yanıt yok — istek sürüyor.")
  ]);
}

// Rapordaki oynat. Her seferinde sahne sıfırlanır, senaryo o halden başlar.
// busy: yalnızca busy kapsülü (başarı/hata yok). Kullanım: parent postMessage play.
async function playScenario(kind) {
  resetStage();
  scenarioPlaying = true;
  try {
    await playKind(kind);
  } finally {
    scenarioPlaying = false;
  }
}

// Senaryo gövdesi. pace açıkken Giriş düğmesi 1 sn durur.
// Kullanım: playScenario (empty / busy / fail / company / offline / me* / reopen* / success).
async function playKind(kind) {
  resetStage();
  if (kind === "empty") {
    notifyParent("empty");
    await runLogin();
    return;
  }
  if (kind === "busy") {
    await showBusyOnly();
    return;
  }
  if (kind === "meAuth") {
    await fillLogin(ACCOUNTS.ok);
    await pace(loginBtn);
    lockSessionEnd();
    notifyParent("meAuth", [
      wireJwt(ACCOUNTS.ok.email, ACCOUNTS.ok.password, "HTTP 200\n" + JSON.stringify({ access: "access-token", refresh: "refresh-token" }, null, 2)),
      wireMe("HTTP 401\n" + JSON.stringify({
        detail: "Given token not valid for any token type",
        code: "token_not_valid",
        messages: [{ token_class: "AccessToken", token_type: "access", message: "Token is invalid or expired" }]
      }, null, 2) + "\nmessage yok."),
      wireRefresh("HTTP 401\n" + JSON.stringify({ detail: "Token is invalid or expired", code: "token_not_valid" }, null, 2) + "\nmessage yok. Gövde okunur.")
    ]);
    return;
  }
  if (kind === "meDown") {
    await fillLogin(ACCOUNTS.ok);
    await pace(loginBtn);
    setStatus("Bağlantı kurulamadı. Lütfen tekrar deneyin.", "error");
    notifyParent("meDown", [
      wireJwt(ACCOUNTS.ok.email, ACCOUNTS.ok.password, "HTTP 200\n" + JSON.stringify({ access: "access-token", refresh: "refresh-token" }, null, 2)),
      wireMe("Yanıt yok. Ağ hatası (fetch). Token silinir.")
    ]);
    return;
  }
  if (kind === "reopenExpired") {
    await pace(loginBtn);
    lockSessionEnd();
    notifyParent("reopenExpired", [
      wireVerify("HTTP !ok\nGövde okunmaz."),
      wireRefresh("HTTP !ok\nGövde okunmaz.\n/api/me/ gitmez. Token silinir.")
    ]);
    return;
  }
  if (kind === "reopenOffline") {
    await pace(loginBtn);
    setStatus("Sunucuya erişilemiyor.", "error");
    notifyParent("reopenOffline", [
      wireVerify("Yanıt yok. Ağ veya 2,5 sn zaman aşımı. Token silinmez.")
    ]);
    return;
  }
  const map = {
    fail: ACCOUNTS.invalid,
    company: ACCOUNTS.noCompany,
    offline: ACCOUNTS.offline,
    meFail: ACCOUNTS.meFail,
    success: ACCOUNTS.ok
  };
  const acc = map[kind];
  if (!acc) return;
  await fillLogin(acc);
  await runLogin();
}

loginBtn.addEventListener("click", () => { void runLogin(); });
resetBtn.addEventListener("click", () => {
  resetStage();
  notifyParent("overview");
});

loginEmail.addEventListener("focus", () => {
  if (scenarioPlaying) return;
  ring(loginEmail);
  notifyParent("email");
});
loginPass.addEventListener("focus", () => {
  if (scenarioPlaying) return;
  ring(loginPass);
  notifyParent("password");
});

window.addEventListener("message", (ev) => {
  const data = ev.data;
  if (!data || data.source !== "tt-login-report") return;
  if (data.type === "play") void playScenario(data.topic);
  if (data.type === "reset") resetStage();
  if (data.type === "ring") {
    const el = document.getElementById(data.id);
    ring(el || null);
  }
});

reportStageHeight();
