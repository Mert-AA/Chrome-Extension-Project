// =============================================================================
// history-ui.js — Adaylar (history) listesi UI
// =============================================================================
// “Adaylar” sekmesi: şirket deposu adayları + yerel taslakları birleşik listeler,
// filtreler, toplu tara/sil ve satırdan inceleme / yeniden tarama sağlar.
//
// İçerik / görev:
// - showHistory / renderHistoryList / paintHistoryList / buildHistoryRow.
// - Filtre (arama, taslak/sent, depoda var/yok), seçim çubuğu, bulk scrape/delete.
// - openHistoryEntry: şirket satırında depodan tam model çeker, showReview’a verir.
// - refreshHistoryDraftHint: sekme rozeti (kaydedilmemiş taslak sayısı).
// - hydrateHistorySelection / bindHistoryUi (main opts: toast, scrape, review).
//
// Storage history.js; HTTP api.js; URL profile-url.js; onaylar dialogs.js.
// main.js yalnızca bindHistoryUi ile bağlar — liste DOM’u burada yaşar.
// =============================================================================
// Popup Adaylar listesi: depo + yerel taslak birleşik görünüm.
// main.js bindHistoryUi ile toast/status/scrape/review geri çağrılarını bağlar.
let historyOpts = {
  hideAllViews: () => {},
  setHistoryLayoutMode: () => {},
  markLoggedInTab: () => {},
  onToast: () => {},
  onStatus: () => {},
  onAuthExpired: () => {},
  onOpenReview: async () => {},
  onRescan: async () => {},
  onBatchScrape: async () => {},
  onEnableSaveDb: () => {}
};

// AUTH_EXPIRED hatasında historyOpts.onAuthExpired’i çağırır; işlendiyse true.
// Kullanım: history-ui.js (renderHistoryList, openHistoryEntry hata yolları).
function handleHistoryAuthExpired(err) {
  if (!err || err.code !== "AUTH_EXPIRED") return false;
  historyOpts.onAuthExpired(err.message);
  return true;
}

let historyLoadSeq = 0;
let historyLoadAbort = null;
let historyEntriesCache = [];
let historyBackendUrlsCache = null;
let historyApplicationUrlsCache = null;
const historySelectedIds = new Set();

// Adaylar ekranı DOM referanslarını toplar (liste, filtreler, bulk bar, sekme rozeti).
// Kullanım: history-ui.js (hint, filtre, paint, show/render, bindHistoryUi).
function historyEls() {
  return {
    historyView: document.getElementById("historyView"),
    list: document.getElementById("historyList"),
    filters: document.getElementById("histFilters"),
    search: document.getElementById("histSearch"),
    filterStatus: document.getElementById("histFilterStatus"),
    filterDepot: document.getElementById("histFilterDepot"),
    refreshBtn: document.getElementById("historyRefreshBtn"),
    bulkBar: document.getElementById("historyBulkBar"),
    bulkScrapeBtn: document.getElementById("historyBulkScrapeBtn"),
    bulkDelBtn: document.getElementById("historyBulkDelBtn"),
    bulkDelWrap: document.getElementById("historyBulkDelWrap"),
    bulkClearBtn: document.getElementById("historyBulkClearBtn"),
    tabAdaylar: document.getElementById("tabAdaylar"),
    draftHint: document.getElementById("historyBtnDraftHint")
  };
}

// Durum satırını historyOpts.onStatus üzerinden günceller (info / error tonu).
// Kullanım: history-ui.js (historyDeleteNotice, paint, show/render, openHistoryEntry mesajları).
function historySetStatus(msg, tone) {
  historyOpts.onStatus(msg || "", tone || "info");
}

// Silme sonrası tek bilgi kapsülü. Liste yenilemesi kapsülü sildiği için yüklemeden sonra yazılır.
// Toast gösterilmez. Kullanım: history-ui.js satır silme ve toplu silme.
function historyDeleteNotice(count) {
  const n = count || 1;
  historySetStatus(n + " taslak silindi.", "info");
}

// Adaylar sekmesinde depoya gitmemiş yerel taslak varsa sayı rozeti / aria-label gösterir.
// Kullanım: main.js (inceleme dirty sync / oturum restore sonrası).
async function refreshHistoryDraftHint() {
  const { draftHint: hint, tabAdaylar: tabBtn } = historyEls();
  if (!hint || !tabBtn) return;
  const n = typeof countHistoryDrafts === "function" ? await countHistoryDrafts() : 0;
  if (n > 0) {
    const label = n === 1
      ? "Kaydedilmemiş taslak var"
      : n + " kaydedilmemiş taslak var";
    hint.textContent = n > 9 ? "9+" : String(n);
    hint.title = label;
    hint.classList.remove("hidden");
    tabBtn.setAttribute("aria-label", "Adaylar, " + label);
    return;
  }
  hint.textContent = "";
  hint.title = "";
  hint.classList.add("hidden");
  tabBtn.setAttribute("aria-label", "Adaylar");
}

// Bu yükleme seq’si hâlâ güncel mi ve historyView görünür mü; değilse sonucu çizme.
// Kullanım: history-ui.js (renderHistoryList — abort / race koruması).
function isHistoryLoadActive(seq) {
  const { historyView } = historyEls();
  return seq === historyLoadSeq && historyView && !historyView.classList.contains("hidden");
}

// Yükleme sırasında arama/filtreleri kilitler (!on → disabled); bitince tekrar açar.
// Kullanım: history-ui.js (showHistoryLoading, renderHistoryList başarı/hata).
function setHistoryFiltersEnabled(on) {
  const { filters } = historyEls();
  if (!filters) return;
  filters.classList.toggle("disabled", !on);
}

// Aday listesini arama metni, taslak/gönderildi ve depoda var/yok filtrelerine göre daraltır.
// Kullanım: history-ui.js (visibleHistoryEntries, paintHistoryList).
function filterHistoryEntries(list, backendUrls) {
  const els = historyEls();
  const q = ((els.search && els.search.value) || "").trim().toLowerCase();
  const statusFilter = (els.filterStatus && els.filterStatus.value) || "all";
  const depotFilter = (els.filterDepot && els.filterDepot.value) || "all";

  return list.filter((entry) => {
    const status = entry.status === "sent" ? "sent" : "draft";
    if (statusFilter !== "all" && status !== statusFilter) return false;

    const profileUrl = entryProfileUrl(entry) || "";
    let inBackend = false;
    if (backendUrls && profileUrl) {
      const norm = normalizeProfileUrl(profileUrl);
      if (norm && backendUrls.has(norm)) {
        inBackend = true;
      } else if (typeof profileHandleKey === "function") {
        const want = profileHandleKey(profileUrl, "");
        if (want) {
          for (const saved of backendUrls) {
            if (profileHandleKey(saved, "") === want) {
              inBackend = true;
              break;
            }
          }
        }
      }
    }
    if (depotFilter === "present" && !inBackend) return false;
    if (depotFilter === "absent") {
      if (backendUrls == null) return false;
      if (inBackend) return false;
    }

    if (!q) return true;
    const name = ((entry.model && entry.model.basics && entry.model.basics.name) || "").toLowerCase();
    const handle = (formatProfileHandle(profileUrl) || "").toLowerCase();
    const url = profileUrl.toLowerCase();
    return name.includes(q) || handle.includes(q) || url.includes(q);
  });
}

// Satır için yeniden tarama / toplu tara URL’sini döner; http(s) değilse boş string.
// Kullanım: history-ui.js (updateHistoryBulkBar — scrape butonu enabled).
function historyEntryScrapeUrl(entry) {
  const profileUrl = entryProfileUrl(entry) || "";
  const openUrl = (typeof normalizeProfileUrl === "function" && normalizeProfileUrl(profileUrl)) || profileUrl;
  return openUrl && /^https?:\/\//i.test(openUrl) ? openUrl : "";
}

// Önbellekteki listeyi güncel filtrelerle süzüp görünür satırları döner.
// Kullanım: history-ui.js (selectedHistoryEntries, buildHistoryRow checkbox change).
function visibleHistoryEntries() {
  return filterHistoryEntries(historyEntriesCache, historyBackendUrlsCache);
}

// Görünür satırlar içinde historySelectedIds’te olanları döner (bulk tara/sil).
// Kullanım: history-ui.js (bindHistoryUi bulk scrape / bulk delete).
function selectedHistoryEntries() {
  return visibleHistoryEntries().filter((entry) => entry && historySelectedIds.has(String(entry.id)));
}

// Seçili id set’ini persistHistorySelectedIds ile storage’a yazar (fire-and-forget).
// Kullanım: history-ui.js (prune, checkbox, clear, bind visibility/pagehide, toplu sil).
function persistHistorySelectionNow() {
  if (typeof persistHistorySelectedIds === "function") {
    persistHistorySelectedIds([...historySelectedIds]).catch(() => {});
  }
}

// Bilinen kayıtlarda olmayan seçimleri set’ten düşürür; değiştiyse persist eder.
// Kullanım: history-ui.js (paintHistoryList — boş / dolu liste).
function pruneHistorySelection(knownEntries) {
  const keep = new Set((knownEntries || []).map((entry) => String(entry.id)));
  let changed = false;
  for (const id of [...historySelectedIds]) {
    if (!keep.has(id)) {
      historySelectedIds.delete(id);
      changed = true;
    }
  }
  if (changed) persistHistorySelectionNow();
}

// Seçim yoksa bulk bar’ı gizler; varsa Tara/Toplu tara ve sil buton durumunu günceller
// (yalnızca tümü yerel taslaksa sil aktif).
// Kullanım: history-ui.js (seçim değişimi, paint, clearHistorySelection).
function updateHistoryBulkBar(visible) {
  const els = historyEls();
  if (!els.bulkBar) return;
  const selected = (visible || []).filter((entry) => entry && historySelectedIds.has(String(entry.id)));
  if (!selected.length) {
    els.bulkBar.classList.add("hidden");
    return;
  }
  els.bulkBar.classList.remove("hidden");
  if (els.bulkScrapeBtn) {
    els.bulkScrapeBtn.textContent = selected.length === 1 ? "Tara" : "Toplu tara";
    els.bulkScrapeBtn.disabled = !selected.some((entry) => historyEntryScrapeUrl(entry));
  }
  const canDelete = selected.every((entry) => isLocalHistoryDraft(entry));
  if (els.bulkDelBtn) {
    els.bulkDelBtn.disabled = !canDelete;
    els.bulkDelBtn.classList.toggle("is-disabled", !canDelete);
    els.bulkDelBtn.setAttribute("aria-disabled", canDelete ? "false" : "true");
  }
  if (els.bulkDelWrap) {
    if (canDelete) els.bulkDelWrap.removeAttribute("data-tip");
    else els.bulkDelWrap.setAttribute("data-tip", "Şirkette kayıtlı olan ve gönderilmiş kullanıcılar silinemez.");
  }
}

// Tüm seçimleri temizler, satır checkbox/seçim sınıfını sıfırlar, bulk bar’ı günceller.
// Kullanım: history-ui.js (bindHistoryUi — bulkClearBtn).
function clearHistorySelection() {
  historySelectedIds.clear();
  const { list } = historyEls();
  if (list) {
    list.querySelectorAll(".hist-check input").forEach((cb) => {
      cb.checked = false;
    });
    list.querySelectorAll(".hist-row.is-selected").forEach((row) => {
      row.classList.remove("is-selected");
    });
  }
  persistHistorySelectionNow();
  updateHistoryBulkBar([]);
}

// Tek aday satırını çizer: seçim kutusu, açma, durum/depo rozetleri, LinkedIn /
// yeniden tara; çöp kutusu yalnızca yerel taslakta.
// Kullanım: history-ui.js (paintHistoryList).
function buildHistoryRow(entry, backendUrls, applicationUrls) {
  const row = document.createElement("div");
  row.className = "hist-row";
  row.dataset.id = String(entry.id || "");

  const btn = document.createElement("div");
  btn.className = "hist-item";
  btn.dataset.id = entry.id;
  btn.setAttribute("role", "button");
  btn.tabIndex = 0;

  const name = (entry.model && entry.model.basics && entry.model.basics.name) || "İsimsiz aday";
  const profileUrl = entryProfileUrl(entry) || "";
  const handleLabel = formatProfileHandle(profileUrl) || "—";
  const status = entry.status === "sent" ? "sent" : "draft";

  const body = document.createElement("div");
  body.className = "hist-body";

  const main = document.createElement("div");
  main.className = "hist-main";

  const idEl = document.createElement("div");
  idEl.className = "hist-id";
  idEl.textContent = handleLabel;
  idEl.title = profileUrl || handleLabel;

  const nameEl = document.createElement("div");
  nameEl.className = "hist-name";
  nameEl.textContent = name;
  nameEl.title = name;

  const meta = document.createElement("div");
  meta.className = "hist-meta";
  const age = typeof historyAgeInfo === "function" ? historyAgeInfo(entry.savedAt) : null;
  if (age) {
    const pill = document.createElement("span");
    pill.className = "hist-age hist-age-" + age.tone;
    pill.textContent = age.label;
    const when = formatHistoryWhen(entry.savedAt);
    if (when) pill.title = when;
    meta.appendChild(pill);
  }

  main.append(idEl, nameEl, meta);

  const badges = document.createElement("div");
  badges.className = "hist-badges";

  const badge = document.createElement("span");
  badge.className = "hist-badge " + status;
  badge.textContent = historyStatusLabel(status);

  const backendEl = document.createElement("span");
  backendEl.className = "hist-badge hist-backend";
  if (backendUrls == null) {
    backendEl.classList.add("unknown");
    backendEl.textContent = "Şirket ?";
  } else {
    const inBackend = !!(profileUrl && backendUrls.has(normalizeProfileUrl(profileUrl)));
    backendEl.classList.add(inBackend ? "present" : "absent");
    backendEl.textContent = inBackend ? "Şirkette kayıtlı" : "Şirkette yok";
  }

  badges.append(badge, backendEl);
  body.append(main, badges);
  btn.addEventListener("click", () => openHistoryEntry(entry.id));
  btn.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openHistoryEntry(entry.id);
    }
  });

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
  const openUrl = (typeof normalizeProfileUrl === "function" && normalizeProfileUrl(profileUrl)) || profileUrl;
  if (openUrl && /^https?:\/\//i.test(openUrl)) {
    openBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      chrome.tabs.create({ url: openUrl, active: true });
    });
  } else {
    openBtn.disabled = true;
  }
  actions.append(openBtn);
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
  if (openUrl && /^https?:\/\//i.test(openUrl)) {
    rescanBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      await historyOpts.onRescan(openUrl, { skipRegisteredPrompt: true });
    });
  } else {
    rescanBtn.disabled = true;
  }
  actions.append(rescanBtn);
  if (isLocalHistoryDraft(entry)) {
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
    delBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const profileUrl = entryProfileUrl(entry);
      const hasApplications = !!(
        applicationUrls &&
        profileUrl &&
        applicationUrls.has(normalizeProfileUrl(profileUrl))
      );
      const inDepot = !!(
        backendUrls &&
        profileUrl &&
        backendUrls.has(normalizeProfileUrl(profileUrl))
      );
      const confirmed = await askDeleteHistoryEntry({
        name: entry.model?.basics?.name || "",
        profileUrl,
        statusLabel: entry.status === "sent" ? "Gönderildi" : "Taslak",
        hasApplications,
        inDepot
      });
      if (!confirmed) return;

      const ok = await removeHistoryEntry(entry.id);
      if (!ok) {
        historySetStatus("Kayıt silinemedi.", "error");
        return;
      }
      await renderHistoryList();
      historyDeleteNotice(1);
    });
    actions.append(delBtn);
  }
  btn.append(body, actions);
  const checkLabel = document.createElement("label");
  checkLabel.className = "hist-check";
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.setAttribute("aria-label", "Adayı seç");
  cb.checked = historySelectedIds.has(String(entry.id));
  if (cb.checked) row.classList.add("is-selected");
  checkLabel.addEventListener("click", (e) => e.stopPropagation());
  cb.addEventListener("change", () => {
    const id = String(entry.id);
    if (cb.checked) historySelectedIds.add(id);
    else historySelectedIds.delete(id);
    row.classList.toggle("is-selected", cb.checked);
    updateHistoryBulkBar(visibleHistoryEntries());
    persistHistorySelectionNow();
  });
  checkLabel.appendChild(cb);
  row.append(checkLabel, btn);
  return row;
}

// Önbellekteki listeyi filtreleyip DOM’a basar; boş, eşleşme yok ve depo alınamadı
// durumlarını yazar, seçim/bulk bar’ı senkronlar.
// Kullanım: history-ui.js (renderHistoryList, bindHistoryUi filtre input/change).
function paintHistoryList() {
  const list = historyEntriesCache;
  const backendUrls = historyBackendUrlsCache;
  const applicationUrls = historyApplicationUrlsCache;
  const listEl = historyEls().list;
  if (!listEl) return;
  listEl.innerHTML = "";

  if (!list.length) {
    pruneHistorySelection([]);
    updateHistoryBulkBar([]);
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu şirkette kayıtlı aday yok. Yeni tarama taslak olarak burada görünür.";
    listEl.appendChild(empty);
    historySetStatus("");
    return;
  }

  const filtered = filterHistoryEntries(list, backendUrls);
  pruneHistorySelection(list);
  if (!filtered.length) {
    updateHistoryBulkBar([]);
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Filtreyle eşleşen aday yok.";
    listEl.appendChild(empty);
    historySetStatus(list.length + " kayıttan 0 gösteriliyor.", "info");
    return;
  }

  for (const entry of filtered) {
    listEl.appendChild(buildHistoryRow(entry, backendUrls, applicationUrls));
  }
  updateHistoryBulkBar(filtered);

  if (filtered.length === list.length) {
    historySetStatus(backendUrls == null
      ? "Adaylar yüklendi (şirket deposu durumu alınamadı)."
      : "", "info");
  } else {
    historySetStatus(list.length + " kayıttan " + filtered.length + " gösteriliyor.", "info");
  }
}

// Adaylar ekranını açar, popup’ı genişletir, view’ı history yapar ve listeyi yükler.
// Kullanım: main.js (sekme / navigasyon / oturum restore / incelemeden dönüş; leaveScrapeReviewTo).
async function showHistory() {
  historyOpts.hideAllViews();
  const { historyView } = historyEls();
  if (historyView) historyView.classList.remove("hidden");
  document.body.dataset.page = "history";
  historyOpts.setHistoryLayoutMode(true);
  historyOpts.onEnableSaveDb();
  historySetStatus("Adaylar yükleniyor...", "info");
  await setPopupView("history");
  historyOpts.markLoggedInTab("adaylar");
  await renderHistoryList();
}

// Liste yerine yükleniyor göstergesi basar; Yenile ve filtreleri o sırada kilitler.
// Kullanım: history-ui.js (renderHistoryList başlangıcı).
function showHistoryLoading() {
  setHistoryFiltersEnabled(false);
  const els = historyEls();
  if (!els.list) return;
  els.list.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "hist-loading";
  const spin = document.createElement("div");
  spin.className = "hist-spinner";
  spin.setAttribute("aria-hidden", "true");
  const label = document.createElement("div");
  label.className = "hist-loading-text";
  label.textContent = "Yükleniyor...";
  wrap.append(spin, label);
  els.list.appendChild(wrap);
  if (els.bulkBar) els.bulkBar.classList.add("hidden");
  if (els.refreshBtn) els.refreshBtn.disabled = true;
}

// Şirket adaylarını ve yerel taslakları çeker; sent olup depoda olmayanları taslağa
// çevirir, birleştirir, sonra paintHistoryList ile çizer (abort/seq korumalı).
// Kullanım: history-ui.js (showHistory, satır silme, bindHistoryUi yenile / toplu sil).
async function renderHistoryList() {
  if (historyLoadAbort) {
    try { historyLoadAbort.abort(); } catch (_) { /* yoksay */ }
  }
  const abort = new AbortController();
  historyLoadAbort = abort;
  const seq = ++historyLoadSeq;
  const { signal } = abort;

  showHistoryLoading();
  historySetStatus("Adaylar yükleniyor...", "info");

  try {
    const depotIndex = await fetchSavedDepotIndex(signal);
    if (!isHistoryLoadActive(seq)) return;

    const backendUrls = depotIndex ? depotIndex.urls : null;
    const applicationUrls = depotIndex ? depotIndex.applicationUrls : null;

    await pruneLocalSentIfPresentInDepot(backendUrls);
    if (!isHistoryLoadActive(seq)) return;

    await syncHistoryDraftIfMissingInBackend(backendUrls);
    if (!isHistoryLoadActive(seq)) return;

    const list = mergeLocalAndCompanyHistory(
      await getHistoryList(),
      depotIndex ? depotIndex.candidates : []
    );
    if (!isHistoryLoadActive(seq)) return;

    historyEntriesCache = list;
    historyBackendUrlsCache = backendUrls;
    historyApplicationUrlsCache = applicationUrls;
    const elsOk = historyEls();
    if (elsOk.refreshBtn) elsOk.refreshBtn.disabled = false;
    setHistoryFiltersEnabled(true);
    paintHistoryList();
  } catch (err) {
    if (err && err.name === "AbortError") return;
    if (handleHistoryAuthExpired(err)) return;
    if (!isHistoryLoadActive(seq)) return;
    historyEntriesCache = [];
    historyBackendUrlsCache = null;
    historyApplicationUrlsCache = null;
    const elsErr = historyEls();
    if (elsErr.list) elsErr.list.innerHTML = "";
    if (elsErr.bulkBar) elsErr.bulkBar.classList.add("hidden");
    if (elsErr.refreshBtn) elsErr.refreshBtn.disabled = false;
    setHistoryFiltersEnabled(false);
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Adaylar yüklenemedi. Yenile’yi deneyin.";
    if (elsErr.list) elsErr.list.appendChild(empty);
    historySetStatus("Adaylar yüklenemedi.", "error");
  }
}

// Listedeki kaydı inceleme formuna açar. Şirket satırında tam form depodan alınır;
// storage’a kopyalanmaz; pendingReview + onOpenReview tetiklenir.
// Kullanım: history-ui.js (buildHistoryRow click / Enter-Space).
async function openHistoryEntry(id) {
  let entry = await getHistoryEntry(id);
  if (!entry) {
    const cached = historyEntriesCache.find((e) => e.id === id);
    if (cached && cached.fromCompany) {
      const url = entryProfileUrl(cached);
      historySetStatus("Aday şirket deposundan yükleniyor...", "info");
      try {
        const model = await fetchDepotReviewModel(url);
        if (model.scrapeId || model.candidateId) {
          delete model.scrapeId;
          delete model.candidateId;
        }
        entry = companyHistoryEntry(cached.id, {
          savedAt: cached.savedAt,
          model
        });
      } catch (err) {
        if (handleHistoryAuthExpired(err)) return;
        historySetStatus((err && err.message) || "Aday şirket deposundan alınamadı.", "error");
        return;
      }
    }
  }
  if (!entry || !entry.model) {
    historySetStatus("Kayıt bulunamadı.", "error");
    return;
  }
  if (entry.model.scrapeId || entry.model.candidateId) {
    delete entry.model.scrapeId;
    delete entry.model.candidateId;
    if (!entry.fromCompany && !isCompanyHistoryId(entry.id)) {
      await updateHistoryEntry(entry.id, { model: entry.model });
    }
  }
  await setActiveHistoryId(entry.id);
  await chrome.storage.local.set({ pendingReview: entry.model });
  await historyOpts.onOpenReview(entry.model, "history", { resetBaseline: true });
}

// Storage’daki historySelectedIds’i bellekteki Set’e yükler (oturum restore).
// Kullanım: main.js (restoreSession).
async function hydrateHistorySelection() {
  if (typeof loadHistorySelectedIds !== "function") return;
  const ids = await loadHistorySelectedIds();
  historySelectedIds.clear();
  ids.forEach((id) => historySelectedIds.add(id));
}

// main.js opts’unu bağlar; Yenile, filtre, bulk tara/sil/temizle ve seçim persist
// event listener’larını kurar.
// Kullanım: history-ui.js (banner notu), main.js (popup init).
function bindHistoryUi(opts) {
  historyOpts = Object.assign(historyOpts, opts || {});
  const els = historyEls();
  if (!els.historyView || !els.list) return;

  if (els.refreshBtn) {
    els.refreshBtn.addEventListener("click", () => {
      renderHistoryList();
    });
  }
  if (els.bulkScrapeBtn) {
    els.bulkScrapeBtn.addEventListener("click", async () => {
      const selected = selectedHistoryEntries();
      const urls = selected.map(historyEntryScrapeUrl).filter(Boolean);
      if (!urls.length) return;
      // Seçim çubuğu: şirkette olmayan taslak için “daha önce tarandı” paneli yok.
      // Kartın Tara düğmesi bu bayrağı göndermez.
      if (selected.length === 1) {
        await historyOpts.onRescan(urls[0], { ignoreDraftConflicts: true });
        return;
      }
      await historyOpts.onBatchScrape(urls, { ignoreDraftConflicts: true, returnTo: "history" });
    });
  }
  if (els.bulkClearBtn) {
    els.bulkClearBtn.addEventListener("click", () => {
      clearHistorySelection();
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") persistHistorySelectionNow();
  });
  window.addEventListener("pagehide", persistHistorySelectionNow);
  if (els.bulkDelBtn) {
    els.bulkDelBtn.addEventListener("click", async () => {
      const selected = selectedHistoryEntries();
      if (!selected.length || !selected.every((entry) => isLocalHistoryDraft(entry))) return;
      const hasApplications = selected.some((entry) => {
        const profileUrl = entryProfileUrl(entry);
        return !!(
          historyApplicationUrlsCache &&
          profileUrl &&
          historyApplicationUrlsCache.has(normalizeProfileUrl(profileUrl))
        );
      });
      const inDepot = selected.some((entry) => {
        const profileUrl = entryProfileUrl(entry);
        return !!(
          historyBackendUrlsCache &&
          profileUrl &&
          historyBackendUrlsCache.has(normalizeProfileUrl(profileUrl))
        );
      });
      const confirmed = await askDeleteHistoryDrafts(selected, { hasApplications, inDepot });
      if (!confirmed) return;
      let okCount = 0;
      for (const entry of selected) {
        const ok = await removeHistoryEntry(entry.id);
        if (ok) {
          okCount += 1;
          historySelectedIds.delete(String(entry.id));
        }
      }
      persistHistorySelectionNow();
      if (!okCount) {
        historySetStatus("Kayıt silinemedi.", "error");
        return;
      }
      await renderHistoryList();
      historyDeleteNotice(okCount);
    });
  }
  if (els.search) {
    els.search.addEventListener("input", () => {
      if (els.filters && els.filters.classList.contains("disabled")) return;
      paintHistoryList();
    });
  }
  if (els.filterStatus) {
    els.filterStatus.addEventListener("change", () => {
      if (els.filters && els.filters.classList.contains("disabled")) return;
      paintHistoryList();
    });
  }
  if (els.filterDepot) {
    els.filterDepot.addEventListener("change", () => {
      if (els.filters && els.filters.classList.contains("disabled")) return;
      paintHistoryList();
    });
  }
}
