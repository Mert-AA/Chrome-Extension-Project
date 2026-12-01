// =============================================================================
// history.js — Yerel taslak storage ve oturum / panel draft katmanı
// =============================================================================
// Depoya gönderilmemiş aday taslaklarını kullanıcıya özel kovada tutar
// (candidateHistory:<userId>). Şirket deposundaki kayıtlar storage’a yazılmaz;
// liste birleşimi history-ui tarafında yapılır.
//
// İçerik / görev:
// - Taslak CRUD: get/setHistoryList, addHistoryDraft, update/removeHistoryEntry,
//   findHistoryByProfileUrl, isStoredDraft, prune/sync depo ile.
// - Şirket satırı yardımcıları: companyHistoryId, mergeLocalAndCompanyHistory,
//   companyHistoryEntry, isCompanyHistoryId.
// - newHistoryId / cloneModel: id ve model kopyası (scrape-inbox da kullanır).
// - Oturum temizliği: SESSION_LOCAL_KEYS, clearPopupSessionStorage.
// - Panel / batch draft persist: popupPanelDraft, batchUrlDraft, history seçimleri,
//   bindPanelDraftPersistence, bindPopupInputCursorFix.
// - Liste meta: historyAgeInfo, formatHistoryWhen, historyStatusLabel, countHistoryDrafts.
//
// URL yardımcıları profile-url.js’te; ekran state nav-state.js’te;
// Adaylar listesi UI history-ui.js’tedir. SW scrape-inbox için newHistoryId /
// cloneModel / URL helper zincirine ihtiyaç duyar → importScripts sırası önemli.
// =============================================================================
// Taslak adaylar chrome.storage.local’da kullanıcıya göre tutulur (candidateHistory:<userId>).
// Depoya kaydedilenler storage’da kalmaz; şirket deposu kaynak.
// URL yardımcıları: profile-url.js — navigasyon state: nav-state.js
const HISTORY_KEY = "candidateHistory";
const STORAGE_USER_ID_KEY = "storageUserId";
const PENDING_REVIEW_BASELINE_KEY = "pendingReviewBaseline";
const POPUP_PANEL_KEY = "popupPanelDraft";
const BATCH_URL_DRAFT_KEY = "batchUrlDraft";
const HISTORY_SELECTED_KEY = "historySelectedIds";
// Oturum değişince silinenler. Taslak listesi (candidateHistory:<id>) durur.
const SESSION_LOCAL_KEYS = [
  "pendingReview",
  PENDING_REVIEW_BASELINE_KEY,
  ACTIVE_HISTORY_ID_KEY,
  POPUP_VIEW_KEY,
  REVIEW_RETURN_KEY,
  ACTIVE_JOB_ID_KEY,
  ACTIVE_PROCESS_HANDLE_KEY,
  "activeProcessCandidateId",
  PROCESS_RETURN_KEY,
  POPUP_PANEL_KEY,
  BATCH_URL_DRAFT_KEY,
  HISTORY_SELECTED_KEY,
  "scrapeInbox",
  "scrapeReviewKeptAny",
  "scrapeState",
  "accessToken",
  "refreshToken",
  STORAGE_USER_ID_KEY
];
const panelDraftCollectors = [];
let panelDraftTimer = null;
let panelDraftRestoreLock = false;
let panelDraftPersistenceBound = false;
// En fazla bu kadar aday tutulur; aşımda en eskiler düşer (en yeni üstte).
const HISTORY_MAX = 500;

// JWT auth_user.id değerini pozitif tam sayı string’e çevirir; geçersizse null
// döner — böylece taslak yanlış kullanıcı kovasına yazılmaz.
// Kullanım: history.js (getStorageUserId, bindDraftStorageUser).
function normalizeStorageUserId(userId) {
  const n = Number(userId);
  if (!Number.isInteger(n) || n <= 0) return null;
  return String(n);
}

// Kullanıcıya özel candidateHistory storage anahtarını üretir
// (candidateHistory:<userId>).
// Kullanım: history.js (migrateLegacyHistoryIfNeeded, getHistoryList, setHistoryList).
function historyStorageKey(userId) {
  return HISTORY_KEY + ":" + userId;
}

// chrome.storage.local’daki storageUserId’yi okuyup normalize eder; oturum yoksa null.
// Kullanım: history.js (get/setHistoryList, addHistoryDraft); main.js (oturum),
// scrape-review-panel.js (taslak kaydı öncesi).
async function getStorageUserId() {
  const data = await chrome.storage.local.get(STORAGE_USER_ID_KEY);
  return normalizeStorageUserId(data[STORAGE_USER_ID_KEY]);
}

// Depoya gitmemiş, şirket satırı olmayan yerel taslak mı diye bakar.
// Kullanım: main.js (tekli / toplu tarama ve çıkış öncesi taslak kontrolü).
function isStoredDraft(entry) {
  return !!(
    entry &&
    !entry.fromCompany &&
    entry.status !== "sent" &&
    entry.id &&
    !isCompanyHistoryId(entry.id)
  );
}

// Listeden yalnızca isStoredDraft geçen kayıtları bırakır (yazmadan önce süzgeç).
// Kullanım: history.js (migrateLegacyHistoryIfNeeded, setHistoryList).
function onlyStoredDrafts(list) {
  return (Array.isArray(list) ? list : []).filter(isStoredDraft);
}

// Eski tek kova candidateHistory’yi bu kullanıcının anahtarına bir kez taşır;
// dolu kova varsa legacy silinir, karışmaz.
// Kullanım: history.js (bindDraftStorageUser).
async function migrateLegacyHistoryIfNeeded(userId) {
  const key = historyStorageKey(userId);
  const data = await chrome.storage.local.get([HISTORY_KEY, key]);
  const legacy = data[HISTORY_KEY];
  if (!Array.isArray(legacy) || !legacy.length) {
    if (Object.prototype.hasOwnProperty.call(data, HISTORY_KEY)) {
      await chrome.storage.local.remove(HISTORY_KEY);
    }
    return;
  }
  const current = onlyStoredDrafts(data[key]);
  if (current.length) {
    await chrome.storage.local.remove(HISTORY_KEY);
    return;
  }
  await chrome.storage.local.set({ [key]: onlyStoredDrafts(legacy) });
  await chrome.storage.local.remove(HISTORY_KEY);
}

// Giriş /api/me/ sonrası storageUserId’yi yazar ve legacy taslak migrasyonunu tetikler.
// Kullanım: api.js (fetchSessionCompany / oturum bağlama).
async function bindDraftStorageUser(userId) {
  const id = normalizeStorageUserId(userId);
  if (!id) return;
  await chrome.storage.local.set({ [STORAGE_USER_ID_KEY]: id });
  await migrateLegacyHistoryIfNeeded(id);
}

// Yerel geçmiş kaydı için rastgele hex id üretir (liste silme/güncelleme anahtarı;
// kişi kimliği değil — o profileUrl).
// Kullanım: history.js (addHistoryDraft), scrape-inbox.js (inbox öğesi id).
function newHistoryId() {
  const alphabet = "0123456789abcdef";
  const len = 10;
  let id = "";
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) {
      id += alphabet[bytes[i] % 16];
    }
    return id;
  }
  for (let i = 0; i < len; i++) {
    id += alphabet[Math.floor(Math.random() * 16)];
  }
  return id;
}

// Şirket adayı için sentetik liste id’si üretir (company:<handle>); yerel storage’a yazılmaz.
// Kullanım: history.js (mergeLocalAndCompanyHistory), main.js (şirket kaydı inceleme).
function companyHistoryId(handle) {
  return "company:" + (handle || "");
}

// Şirket API satırlarını yerel taslaklarla birleştirir; depo kişileri storage’a basılmaz.
// Aynı handle’da yerel taslak varsa o önceliklidir; sonuç en yeni üstte sıralanır.
// Kullanım: history-ui.js (renderHistoryList).
function mergeLocalAndCompanyHistory(localList, companyPeople) {
  const local = Array.isArray(localList) ? localList : [];
  const people = Array.isArray(companyPeople) ? companyPeople : [];
  const localByHandle = new Map();
  for (const e of local) {
    const h = profileHandleKey(entryProfileUrl(e), "");
    if (h) localByHandle.set(h, e);
  }
  const out = [];
  const seen = new Set();
  for (const p of people) {
    const h = profileHandleKey(p.profile_url, p.linkedin_handle);
    if (!h) continue;
    seen.add(h);
    const localEntry = localByHandle.get(h);
    if (localEntry && localEntry.status !== "sent") {
      out.push(localEntry);
      continue;
    }
    const url = normalizeProfileUrl(p.profile_url) || ("https://www.linkedin.com/in/" + h);
    const savedAt = p.updated_at ? Date.parse(p.updated_at) : 0;
    out.push({
      id: companyHistoryId(h),
      fromCompany: true,
      status: "sent",
      savedAt: Number.isFinite(savedAt) ? savedAt : 0,
      model: {
        profileUrl: url,
        basics: { name: p.name || "" }
      }
    });
  }
  for (const e of local) {
    const h = profileHandleKey(entryProfileUrl(e), "");
    if (h && seen.has(h)) continue;
    out.push(e);
  }
  return sortHistoryNewestFirst(out);
}

// Id’nin şirket satırı (company:…) olup olmadığını denetler; storage anahtarı değildir.
// Kullanım: history-ui.js, history.js (taslak/sent süzgeçleri), main.js (inceleme / kaydet).
function isCompanyHistoryId(id) {
  return typeof id === "string" && id.indexOf("company:") === 0;
}

// İnceleme formu için sentetik şirket kaydı üretir; candidateHistory’ye yazılmaz.
// Kullanım: history-ui.js (openHistoryEntry), history.js (updateHistoryEntry şirket yolu),
// main.js (şirket kaydı inceleme).
function companyHistoryEntry(id, extra) {
  return Object.assign(
    {
      id,
      fromCompany: true,
      status: "sent",
      sentLocalDirty: false
    },
    extra || {}
  );
}

// Depoda bulunan yerel "sent" kopyaları listeden siler (açılmış şirket satırı /
// kaydedilmiş taslak temizliği); değişiklik varsa true döner.
// Kullanım: history-ui.js (renderHistoryList).
async function pruneLocalSentIfPresentInDepot(backendUrls) {
  if (!backendUrls) return false;
  const list = await getHistoryList();
  const next = list.filter((e) => {
    if (e.fromCompany || isCompanyHistoryId(e.id)) return false;
    if (e.status !== "sent") return true;
    const url = normalizeProfileUrl(entryProfileUrl(e));
    return !(url && backendUrls.has(url));
  });
  if (next.length === list.length) return false;
  await setHistoryList(next);
  return true;
}

// İnceleme modelinin bağımsız JSON kopyasını üretir; çağıran orijinali bozmasın diye.
// Kullanım: history.js (addHistoryDraft, updateHistoryEntry), scrape-inbox.js.
function cloneModel(model) {
  return JSON.parse(JSON.stringify(model || {}));
}

// Bu kullanıcının chrome.storage taslak listesini okur; oturum yoksa veya dizi
// değilse boş dizi; fromCompany satırları elenir.
// Kullanım: history-ui.js, history.js (CRUD/prune/sync), main.js (toplu tarama öncesi).
async function getHistoryList() {
  const userId = await getStorageUserId();
  if (!userId) return [];
  const key = historyStorageKey(userId);
  const data = await chrome.storage.local.get(key);
  const list = data[key];
  if (!Array.isArray(list)) return [];
  return list.filter((e) => e && !e.fromCompany);
}

// Taslak listeyi bu kullanıcının anahtarına yazar; sent / şirket satırı yazılmaz.
// Kullanım: history.js (prune, add/update/removeHistoryEntry, syncHistoryDraft…).
async function setHistoryList(list) {
  const userId = await getStorageUserId();
  if (!userId) return onlyStoredDrafts(list);
  const drafts = onlyStoredDrafts(list);
  await chrome.storage.local.set({ [historyStorageKey(userId)]: drafts });
  return drafts;
}

// Tarama bitince yeni taslak geçmiş kaydı ekler; aynı profil URL’si varsa eski
// kayıt(lar) silinir — listede link başına tek kayıt, en yeni üstte, HISTORY_MAX sınırı.
// Kullanım: scrape-review-panel.js (kaydet / taslak bırakma).
async function addHistoryDraft(model) {
  const userId = await getStorageUserId();
  if (!userId) {
    throw new Error("Taslak kaydedilemedi: oturum kullanıcısı yok. Tekrar giriş yapın.");
  }
  const now = Date.now();
  const id = newHistoryId();
  const nextModel = cloneModel(model);
  delete nextModel.scrapeId;
  delete nextModel.candidateId;
  if (nextModel.profileUrl) {
    nextModel.profileUrl = nextModel.profileUrl.split("?")[0].split("#")[0].replace(/\/+$/, "");
  }

  const entry = {
    id,
    status: "draft",
    savedAt: now,
    updatedAt: now,
    model: nextModel
  };

  const norm = normalizeProfileUrl(nextModel.profileUrl);
  let list = await getHistoryList();
  if (norm) {
    list = list.filter((e) => normalizeProfileUrl(entryProfileUrl(e)) !== norm);
  }
  list.unshift(entry);
  if (list.length > HISTORY_MAX) {
    list.length = HISTORY_MAX;
  }
  await setHistoryList(list);
  return entry;
}

// Normalize profil URL’sine göre listedeki tek kaydı bulur; yoksa null.
// Kullanım: main.js (tarama öncesi / çıkış), scrape-review-panel.js (çakışma).
async function findHistoryByProfileUrl(url) {
  const norm = normalizeProfileUrl(url);
  if (!norm) return null;
  const list = await getHistoryList();
  return list.find((e) => normalizeProfileUrl(entryProfileUrl(e)) === norm) || null;
}

// Yerel geçmiş id’sine göre kaydı getirir; id yoksa veya bulunamazsa null.
// Kullanım: history-ui.js (openHistoryEntry), main.js (inceleme / dirty bağlamı).
async function getHistoryEntry(id) {
  if (!id) return null;
  const list = await getHistoryList();
  return list.find((e) => e.id === id) || null;
}

// Kayıt alanlarını günceller (status, model, dirty vb.). Şirket id’sinde sentetik
// entry döner; model verilirse kopyalanır, updatedAt her seferinde yenilenir.
// Kullanım: history-ui.js (openHistoryEntry model temizliği), main.js (autosave / dirty).
async function updateHistoryEntry(id, patch) {
  if (!id) return null;
  if (isCompanyHistoryId(id)) {
    return companyHistoryEntry(id, patch);
  }
  const list = await getHistoryList();
  const idx = list.findIndex((e) => e.id === id);
  if (idx < 0) return null;
  const next = {
    ...list[idx],
    ...patch,
    updatedAt: Date.now()
  };
  if (patch.model) next.model = cloneModel(patch.model);
  list[idx] = next;
  await setHistoryList(list);
  return next;
}

// Depo sorgusu başarılıysa: depoda olmayan "sent" kayıtları "draft" yapar.
// backendUrls == null (sorgu fail) → dokunulmaz; değişiklik varsa true.
// Kullanım: history-ui.js (renderHistoryList).
async function syncHistoryDraftIfMissingInBackend(backendUrls) {
  if (!backendUrls) return false;
  const list = await getHistoryList();
  let changed = false;
  const next = list.map((e) => {
    if (e.fromCompany || isCompanyHistoryId(e.id)) return e;
    if (e.status !== "sent") return e;
    const url = normalizeProfileUrl(entryProfileUrl(e));
    if (url && backendUrls.has(url)) return e;
    changed = true;
    const copy = { ...e, status: "draft", updatedAt: Date.now() };
    delete copy.lastSentModel;
    return copy;
  });
  if (changed) await setHistoryList(next);
  return changed;
}

// Açık inceleme (pendingReview) kopyasının bu geçmiş satırındaki kişiye ait olup
// olmadığını profil URL eşleşmesiyle kontrol eder.
// Kullanım: history.js (removeHistoryEntry — inceleme silme kararı).
function pendingReviewMatchesEntry(pending, entry) {
  if (!pending || !entry) return false;
  const a = normalizeProfileUrl(pending.profileUrl);
  const b = normalizeProfileUrl(entryProfileUrl(entry));
  return !!(a && b && a === b);
}

// Popup’taki bu adaya ait yerel kaydı siler; aktif inceleme bu kayıtsa pendingReview
// ve aktif id de temizlenir. Depo ve iş başvurularına dokunulmaz.
// Kullanım: history-ui.js (satır / toplu silme), main.js, scrape-review-panel.js.
async function removeHistoryEntry(id) {
  if (!id) return false;
  const list = await getHistoryList();
  const entry = list.find((e) => e.id === id);
  if (!entry) return false;
  await setHistoryList(list.filter((e) => e.id !== id));

  const data = await chrome.storage.local.get([
    "pendingReview",
    ACTIVE_HISTORY_ID_KEY
  ]);
  const wipeReview =
    data[ACTIVE_HISTORY_ID_KEY] === id ||
    pendingReviewMatchesEntry(data.pendingReview, entry);
  if (wipeReview) {
    await chrome.storage.local.remove([
      "pendingReview",
      PENDING_REVIEW_BASELINE_KEY,
      ACTIVE_HISTORY_ID_KEY
    ]);
  }
  return true;
}

// Liste UI sıralaması: yerel taslaklar üstte; her grupta en yeni üstte (savedAt desc).
// Kullanım: history.js (mergeLocalAndCompanyHistory).
function sortHistoryNewestFirst(list) {
  return [...list].sort((a, b) => {
    const da = isLocalHistoryDraft(a) ? 0 : 1;
    const db = isLocalHistoryDraft(b) ? 0 : 1;
    if (da !== db) return da - db;
    return (b.savedAt || 0) - (a.savedAt || 0);
  });
}

// Status kodunu listedeki Türkçe rozete çevirir (sent → Gönderildi, aksi → Taslak).
// Kullanım: history-ui.js (buildHistoryRow).
function historyStatusLabel(status) {
  return status === "sent" ? "Gönderildi" : "Taslak";
}

// Yerel tarama taslağı mı: storage’da, henüz depoya gönderilmemiş. Çöp kutusu /
// toplu silme yalnızca bunlarda.
// Kullanım: history-ui.js (satır / bulk bar / toplu sil), history.js (sort).
function isLocalHistoryDraft(entry) {
  return !!(entry && !entry.fromCompany && entry.status !== "sent" && entry.id);
}

// Taranmadan bu yana yaş rozeti: 7 güne kadar gün, sonra hafta; 4 haftada aya geçer.
// Tone: fresh (yeşil) / aging (sarı, 1–3 ay) / stale (kırmızı, 3+ ay).
// Kullanım: history-ui.js (buildHistoryRow), jobs-ui.js (atama listesi yaşı).
function historyAgeInfo(ts, nowMs) {
  if (!ts) return null;
  const now = nowMs || Date.now();
  const days = Math.floor(Math.max(0, now - Number(ts)) / 86400000);
  if (!Number.isFinite(days)) return null;
  if (days <= 7) {
    return {
      label: days === 0 ? "Bugün" : days + " gün",
      tone: "fresh"
    };
  }
  const weeks = Math.floor(days / 7);
  if (weeks < 4) {
    return { label: weeks + " hafta", tone: "fresh" };
  }
  const months = Math.floor(weeks / 4);
  return {
    label: months + " ay",
    tone: months <= 3 ? "aging" : "stale"
  };
}

// Unix zamanını tr-TR kısa tarih+saat metnine çevirir; geçersizse boş string.
// Kullanım: history-ui.js (yaş rozeti title), jobs-ui.js (atama listesi).
function formatHistoryWhen(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch (_) {
    return "";
  }
}

// Henüz depoya gönderilmemiş yerel taslak sayısını döner (çıkış / süre dolumu bildirimi
// ve Adaylar sekmesi rozeti).
// Kullanım: history-ui.js (refreshHistoryDraftHint), main.js (logout / session expired).
async function countHistoryDrafts() {
  const list = await getHistoryList();
  return list.filter((e) => e.status !== "sent").length;
}

// Login/çıkış: scrape inceleme panelini kapatır, SESSION_LOCAL_KEYS’i siler, batch URL
// draft UI’ını temizler. Kullanıcı taslak kovasına dokunulmaz.
// Kullanım: main.js (forceLogin / çıkış akışı).
async function clearPopupSessionStorage() {
  if (typeof closeScrapeReviewPanel === "function") {
    try { await closeScrapeReviewPanel({ discard: true }); } catch (_) { /* yoksay */ }
  }
  await chrome.storage.local.remove(SESSION_LOCAL_KEYS);
  clearBatchUrlDraftUi();
}

// Açık overlay panellerinden draft toplayıcı callback kaydeder (jobs / pipeline / processes).
// Kullanım: jobs-ui.js, pipeline-ui.js, processes-ui.js (bind*Ui sonunda).
function registerPanelDraftCollector(fn) {
  if (typeof fn === "function") panelDraftCollectors.push(fn);
}

// Kayıtlı toplayıcılardan ilk geçerli { kind, … } draft’ı döner; hiçbiri yoksa null.
// Kullanım: history.js (persistOpenPanelDraft).
function snapshotOpenPanelDraft() {
  for (const fn of panelDraftCollectors) {
    try {
      const draft = fn();
      if (draft && draft.kind) return draft;
    } catch (_) { /* bir toplayıcı düşse diğerleri dursun */ }
  }
  return null;
}

// Adaylar listesi seçili id’lerini HISTORY_SELECTED_KEY altına yazar; boşsa anahtarı siler.
// Kullanım: history-ui.js (persistHistorySelectionNow).
async function persistHistorySelectedIds(ids) {
  const list = (Array.isArray(ids) ? ids : [...ids]).map(String).filter(Boolean);
  if (!list.length) {
    await chrome.storage.local.remove(HISTORY_SELECTED_KEY);
    return;
  }
  await chrome.storage.local.set({ [HISTORY_SELECTED_KEY]: list });
}

// Kayıtlı history seçim id listesini okur; yoksa veya dizi değilse [].
// Kullanım: history-ui.js (hydrateHistorySelection).
async function loadHistorySelectedIds() {
  const data = await chrome.storage.local.get(HISTORY_SELECTED_KEY);
  const raw = data[HISTORY_SELECTED_KEY];
  if (!Array.isArray(raw)) return [];
  return raw.map(String).filter(Boolean);
}

// Toplu URL listesi + input metnini BATCH_URL_DRAFT_KEY’e yazar; ikisi de boşsa siler.
// Kullanım: history.js (persistBatchUrlList / FromDom, restore zinciri), main.js (batch URL).
async function persistBatchUrlDraftState(urls, inputText) {
  const list = (Array.isArray(urls) ? urls : []).filter((u) => typeof u === "string" && u.trim());
  const input = String(inputText || "");
  if (!list.length && !input.trim()) {
    await chrome.storage.local.remove(BATCH_URL_DRAFT_KEY);
    return;
  }
  await chrome.storage.local.set({
    [BATCH_URL_DRAFT_KEY]: { urls: list, input }
  });
}

// DOM’daki batchUrlInput değeriyle birlikte URL listesini draft state’e yazar.
// Kullanım: yalnızca tanım / event binding içinde (doğrudan dış çağrı yok).
async function persistBatchUrlList(urls) {
  const inputEl = document.getElementById("batchUrlInput");
  await persistBatchUrlDraftState(urls, inputEl ? inputEl.value : "");
}

// BATCH_URL_DRAFT_KEY’ten legacy dizi/string veya { urls, input } şeklini okuyup
// normalize { urls, input } döner.
// Kullanım: history.js (restoreBatchUrlDraft).
async function loadBatchUrlDraftState() {
  const data = await chrome.storage.local.get(BATCH_URL_DRAFT_KEY);
  const raw = data[BATCH_URL_DRAFT_KEY];
  if (Array.isArray(raw)) {
    return { urls: raw.filter((u) => typeof u === "string" && u.trim()), input: "" };
  }
  if (raw && typeof raw === "object") {
    const urls = Array.isArray(raw.urls)
      ? raw.urls.filter((u) => typeof u === "string" && u.trim())
      : [];
    return { urls, input: typeof raw.input === "string" ? raw.input : "" };
  }
  if (typeof raw === "string" && raw.trim()) {
    if (typeof parseLinkedInProfileInputs === "function") {
      const parsed = parseLinkedInProfileInputs(raw);
      if (parsed.urls.length) return { urls: parsed.urls, input: "" };
    }
    return { urls: [], input: raw };
  }
  return { urls: [], input: "" };
}

let applyBatchUrlDraftUi = null;
let snapshotBatchUrlDraftUi = null;
let batchUrlDraftReady = false;

// main.js’ten batch URL UI apply/snapshot callback’lerini kaydeder.
// Kullanım: main.js (batch URL paneli kurulumu).
function registerBatchUrlDraftUi(applyFn, snapshotFn) {
  if (typeof applyFn === "function") applyBatchUrlDraftUi = applyFn;
  if (typeof snapshotFn === "function") snapshotBatchUrlDraftUi = snapshotFn;
}

// Hazırsa kayıtlı snapshotFn veya DOM (#batchUrlList / #batchUrlInput) üzerinden
// batch URL draft’ını storage’a yazar.
// Kullanım: history.js (persistOpenPanelDraft).
async function persistBatchUrlDraftFromDom() {
  if (!batchUrlDraftReady) return;
  if (typeof snapshotBatchUrlDraftUi === "function") {
    const snap = snapshotBatchUrlDraftUi();
    await persistBatchUrlDraftState(snap.urls, snap.input);
    return;
  }
  const box = document.getElementById("batchUrlList");
  const inputEl = document.getElementById("batchUrlInput");
  if (!box && !inputEl) return;
  const urls = [];
  if (box) {
    box.querySelectorAll("[data-url]").forEach((el) => {
      if (el.dataset.url) urls.push(el.dataset.url);
    });
  }
  await persistBatchUrlDraftState(urls, inputEl ? inputEl.value : "");
}

// Kayıtlı batch URL draft’ını UI’ya uygular ve batchUrlDraftReady bayrağını açar.
// Kullanım: main.js (oturum restore / batch paneli açılışı).
async function restoreBatchUrlDraft() {
  const state = await loadBatchUrlDraftState();
  if (typeof applyBatchUrlDraftUi === "function") applyBatchUrlDraftUi(state);
  batchUrlDraftReady = true;
}

// Batch URL input’unu ve UI draft’ını boşaltır; çıkış/oturum temizliğinde çağrılır.
// Kullanım: history.js (clearPopupSessionStorage).
function clearBatchUrlDraftUi() {
  batchUrlDraftReady = true;
  const el = document.getElementById("batchUrlInput");
  if (el) el.value = "";
  if (typeof applyBatchUrlDraftUi === "function") {
    applyBatchUrlDraftUi({ urls: [], input: "" });
  }
}

// Açık panel draft’ını + batch URL draft’ını storage’a yazar; restore kilidi varken no-op.
// Kullanım: history.js (schedule/flush), jobs-ui.js, pipeline-ui.js, processes-ui.js.
async function persistOpenPanelDraft() {
  if (panelDraftRestoreLock) return;
  const draft = snapshotOpenPanelDraft();
  if (draft) await chrome.storage.local.set({ [POPUP_PANEL_KEY]: draft });
  else await chrome.storage.local.remove(POPUP_PANEL_KEY);
  await persistBatchUrlDraftFromDom();
}

// Panel draft persist’ini 80 ms debounce ile zamanlar (input/change/click).
// Kullanım: jobs-ui.js, pipeline-ui.js, processes-ui.js (form etkileşimleri).
function schedulePersistOpenPanelDraft() {
  if (panelDraftRestoreLock) return;
  if (panelDraftTimer) clearTimeout(panelDraftTimer);
  panelDraftTimer = setTimeout(() => {
    panelDraftTimer = null;
    persistOpenPanelDraft().catch(() => {});
  }, 80);
}

// Bekleyen debounce timer’ı iptal edip persistOpenPanelDraft’ı hemen çalıştırır.
// Kullanım: history.js (bindPanelDraftPersistence — visibilitychange / pagehide).
function flushPersistOpenPanelDraft() {
  if (panelDraftTimer) {
    clearTimeout(panelDraftTimer);
    panelDraftTimer = null;
  }
  void persistOpenPanelDraft();
}

// popupPanelDraft anahtarını storage’dan okur; yoksa null.
// Kullanım: main.js (oturum restore — panel draft uygulama öncesi).
async function loadPopupPanelDraft() {
  const data = await chrome.storage.local.get(POPUP_PANEL_KEY);
  return data[POPUP_PANEL_KEY] || null;
}

// Draft.kind’e göre jobs / process / pipeline restore fonksiyonlarını sırayla dener.
// Kullanım: main.js (oturum restore).
async function applyPopupPanelDraft(draft) {
  if (!draft || !draft.kind) return;
  if (typeof restoreJobsPanelDraft === "function") {
    if (await restoreJobsPanelDraft(draft)) return;
  }
  if (typeof restoreProcessPanelDraft === "function") {
    if (await restoreProcessPanelDraft(draft)) return;
  }
  if (typeof restorePipelinePanelDraft === "function") {
    await restorePipelinePanelDraft(draft);
  }
}

// Overlay backdrop’a mousedown’da preventDefault ekler; tıklanınca popup odak kaybını önler.
// Kullanım: jobs-ui.js, pipeline-ui.js, processes-ui.js, scrape-review-panel.js (overlay’ler).
function ignoreOverlayBackdropClick(overlayEl) {
  if (!overlayEl) return;
  overlayEl.addEventListener("mousedown", (e) => {
    if (e.target === overlayEl) e.preventDefault();
  });
}

// Belge genelinde input/change/click ile schedulePersistOpenPanelDraft; gizlenince
// flushPersistOpenPanelDraft bağlar (tek seferlik).
// Kullanım: main.js (popup init).
function bindPanelDraftPersistence() {
  if (panelDraftPersistenceBound) return;
  panelDraftPersistenceBound = true;
  document.addEventListener("input", schedulePersistOpenPanelDraft, true);
  document.addEventListener("change", schedulePersistOpenPanelDraft, true);
  document.addEventListener("click", schedulePersistOpenPanelDraft, true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPersistOpenPanelDraft();
  });
  window.addEventListener("pagehide", flushPersistOpenPanelDraft);
}

// Odaklı text input/textarea’da imleç/caret görünürlüğünü düzeltir (MV3 popup
// focus tuhaflığı); mousemove’da keep-pointer sınıfını kaldırır.
// Kullanım: main.js (popup init).
function bindPopupInputCursorFix() {
  const pin = () => {
    const el = document.activeElement;
    if (!el) return;
    const tag = (el.tagName || "").toLowerCase();
    if (tag !== "input" && tag !== "textarea") return;
    const type = (el.type || "").toLowerCase();
    if (type === "checkbox" || type === "radio" || type === "button" || type === "submit") return;
    document.documentElement.classList.add("keep-pointer");
    el.style.cursor = "text";
    const prev = el.style.caretColor;
    el.style.caretColor = "#222";
    requestAnimationFrame(() => {
      if (document.activeElement === el) {
        el.style.cursor = "text";
        el.style.caretColor = prev || "#222";
      }
    });
  };
  document.addEventListener("keydown", pin, true);
  document.addEventListener("keyup", pin, true);
  document.addEventListener("focusin", pin, true);
  document.addEventListener("mousemove", () => {
    document.documentElement.classList.remove("keep-pointer");
  }, true);
}
