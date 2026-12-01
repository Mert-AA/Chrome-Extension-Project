// =============================================================================
// nav-state.js — Popup navigasyon ve aktif ekran state’i
// =============================================================================
// Popup kapanıp açılınca hangi ekranın / hangi kaydın geleceğini
// chrome.storage.local anahtarlarıyla tutar.
//
// İçerik / görev:
// - Sabitler: POPUP_VIEW_KEY, REVIEW_RETURN_KEY, ACTIVE_HISTORY_ID_KEY,
//   ACTIVE_JOB_ID_KEY, ACTIVE_PROCESS_HANDLE_KEY, PROCESS_RETURN_KEY.
// - set/getActiveHistoryId, setPopupView, set/getActiveJobId,
//   set/getActiveProcessHandle, set/getProcessReturnTo, set/getReviewReturnTo.
//
// Service-worker tarama bitince çoğunlukla sabitleri doğrudan yazar;
// set/get fonksiyonları popup UI akışındadır. profile-url.js’ten sonra yüklenir
// (setActiveProcessHandle profileHandleKey kullanır).
// =============================================================================
// Popup navigasyon / aktif ekran state anahtarları (chrome.storage.local).
// SW yalnızca sabitleri yazar; set/get fonksiyonları popup’ta kullanılır.

const POPUP_VIEW_KEY = "popupView";
const REVIEW_RETURN_KEY = "reviewReturnTo";
const ACTIVE_HISTORY_ID_KEY = "activeHistoryId";
const ACTIVE_JOB_ID_KEY = "activeJobId";
const ACTIVE_PROCESS_HANDLE_KEY = "activeProcessHandle";
const PROCESS_RETURN_KEY = "processReturnTo";

// setActiveHistoryId — açık inceleme kartının hangi geçmiş satırına ait olduğunu saklar; id yoksa anahtarı siler.
// Kullanım: history-ui.js (kayıt açılınca), main.js (şirket geçmişi / kayıt sonrası aktif id).
async function setActiveHistoryId(id) {
  if (id) await chrome.storage.local.set({ [ACTIVE_HISTORY_ID_KEY]: id });
  else await chrome.storage.local.remove(ACTIVE_HISTORY_ID_KEY);
}

// getActiveHistoryId — storage’daki aktif geçmiş id’sini okur; yoksa null.
// Kullanım: main.js (inceleme dirty / kaydet / depo çek / aktif kayıt bağlamı).
async function getActiveHistoryId() {
  const data = await chrome.storage.local.get(ACTIVE_HISTORY_ID_KEY);
  return data[ACTIVE_HISTORY_ID_KEY] || null;
}

// setPopupView — popup kapanıp açılınca hangi ekranın geleceğini yazar. Geçersiz değer main sayılır.
// Kullanım: history-ui.js, jobs-ui.js, main.js, processes-ui.js (ekran geçişlerinde).
async function setPopupView(view) {
  const allowed =
    view === "history" ||
    view === "review" ||
    view === "main" ||
    view === "scrape" ||
    view === "jobs" ||
    view === "jobDetail" ||
    view === "processes" ||
    view === "processDetail";
  await chrome.storage.local.set({ [POPUP_VIEW_KEY]: allowed ? view : "main" });
}

// setActiveJobId — açık pozisyon detayının hangi iş kaydına ait olduğunu saklar; id yoksa anahtarı siler.
// Kullanım: jobs-ui.js (showJobs / showJobDetail geçişleri).
async function setActiveJobId(id) {
  if (id) await chrome.storage.local.set({ [ACTIVE_JOB_ID_KEY]: id });
  else await chrome.storage.local.remove(ACTIVE_JOB_ID_KEY);
}

// getActiveJobId — storage’daki aktif pozisyon id’sini okur; yoksa null.
// Kullanım: main.js (oturum restore / jobDetail ekranına dönüş).
async function getActiveJobId() {
  const data = await chrome.storage.local.get(ACTIVE_JOB_ID_KEY);
  return data[ACTIVE_JOB_ID_KEY] || null;
}

// setActiveProcessHandle — süreç defterinin hangi LinkedIn handle’a ait olduğunu saklar; yoksa siler.
// DB id yazılmaz; eski activeProcessCandidateId anahtarı temizlenir. profileHandleKey kullanır.
// Kullanım: processes-ui.js (süreç listesi / detay geçişleri).
async function setActiveProcessHandle(handle) {
  const key = profileHandleKey("", handle) || profileHandleKey(handle, "");
  if (key) {
    await chrome.storage.local.set({ [ACTIVE_PROCESS_HANDLE_KEY]: key });
    await chrome.storage.local.remove("activeProcessCandidateId");
  } else {
    await chrome.storage.local.remove([ACTIVE_PROCESS_HANDLE_KEY, "activeProcessCandidateId"]);
  }
}

// getActiveProcessHandle — storage’daki açık süreç handle’ını okur; yoksa null.
// Kullanım: main.js (oturum restore → processDetail).
async function getActiveProcessHandle() {
  const data = await chrome.storage.local.get(ACTIVE_PROCESS_HANDLE_KEY);
  return data[ACTIVE_PROCESS_HANDLE_KEY] || null;
}

// setProcessReturnTo — süreç defterinden Geri hedefini yazar: review veya processes.
// Kullanım: processes-ui.js (detay açılırken dönüş ekranı).
async function setProcessReturnTo(returnTo) {
  const v = returnTo === "review" ? "review" : "processes";
  await chrome.storage.local.set({ [PROCESS_RETURN_KEY]: v });
  return v;
}

// getProcessReturnTo — saklı süreç Geri hedefini okur; yoksa süreç listesi (processes).
// Kullanım: processes-ui.js (Geri / kapanış navigasyonu).
async function getProcessReturnTo() {
  const data = await chrome.storage.local.get(PROCESS_RETURN_KEY);
  return data[PROCESS_RETURN_KEY] === "review" ? "review" : "processes";
}

// setReviewReturnTo — incelemeden Geri’nin history | jobDetail | main olacağını kaydeder.
// Kullanım: main.js (showReview / tekil scrape başlangıcı).
async function setReviewReturnTo(returnTo) {
  const v =
    returnTo === "history" || returnTo === "jobDetail" ? returnTo : "main";
  await chrome.storage.local.set({ [REVIEW_RETURN_KEY]: v });
  return v;
}

// getReviewReturnTo — incelemeden Geri hedefini okur: history | jobDetail | main.
// Kullanım: main.js (showReview çağrıları, scrape state / leaveReview dönüşü).
async function getReviewReturnTo() {
  const data = await chrome.storage.local.get(REVIEW_RETURN_KEY);
  const v = data[REVIEW_RETURN_KEY];
  if (v === "history" || v === "jobDetail") return v;
  return "main";
}
