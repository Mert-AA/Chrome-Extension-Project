// =============================================================================
// processes-ui.js — Süreçteki adaylar listesi ve defter UI
// =============================================================================
// “Süreçler” sekmesi: iş akışı başlamış adayları listeler; detayda iş blokları,
// aktivite logları, güncelle ve son adımı geri al gösterir.
//
// İçerik / görev:
// - showProcesses / showProcessDetail(handle, returnTo).
// - Liste yükleme, arama, Yenile; processUpdatePanel overlay.
// - undoProcessApp / submitProcessUpdate.
// - bindProcessesUi: main geri çağrıları; returnTo review ise incelemeye dönüş.
//
// api.js fetchPipelineCandidates / ledger / update / undo kullanır.
// jobs-ui içindeki işe özel süreç paneliyle benzer ledger çizimi paylaşılabilir
// ama bu dosya sekme düzeyindeki süreç hub’ıdır.
// =============================================================================
// Popup süreç defteri: iş akışı başlamış adaylar + iş altında log + aktivite güncelle.
let processOpts = {
  hideAllViews: () => {},
  setHistoryLayoutMode: () => {},
  showMain: async () => {},
  markLoggedInTab: () => {},
  onToast: () => {},
  onStatus: () => {},
  onReturnToReview: null,
  onAuthExpired: () => {}
};

let processListCache = [];
let processListSeq = 0;
let processListAbort = null;
let processLedger = null;
let processUpdateApp = null;
let processChangeHook = null;

// setProcessChangeHook — Güncelle/geri al sonrası süreç sayfasına gitmeden özel yenileme bağlar (ör. iş süreç paneli).
// Kullanım: jobs-ui.js (job app process panel açılış/kapanış hook atama).
function setProcessChangeHook(fn) {
  processChangeHook = typeof fn === "function" ? fn : null;
}

// afterProcessLedgerChange — Değişiklik sonrası hook varsa onu çalıştırır; yoksa açık süreç defterini yeniler.
// Kullanım: processes-ui.js (submitProcessUpdate, undoProcessApp başarı yolları).
async function afterProcessLedgerChange() {
  if (processChangeHook) {
    await processChangeHook();
    return;
  }
  const handle = processLedger && processLedger.linkedin_handle;
  if (handle) await showProcessDetail(handle);
  else processOpts.onStatus("");
}

// processEls — Süreç listesi / detay / güncelle overlay DOM referanslarını tek nesnede toplar.
// Kullanım: processes-ui.js (liste, filtre, panel, paint, show*, bindProcessesUi).
function processEls() {
  return {
    listView: document.getElementById("processesView"),
    detailView: document.getElementById("processDetailView"),
    list: document.getElementById("processesList"),
    filters: document.getElementById("processesFilters"),
    search: document.getElementById("processesSearch"),
    refreshBtn: document.getElementById("processesRefreshBtn"),
    detailTitle: document.getElementById("processDetailTitle"),
    detailList: document.getElementById("processDetailList"),
    detailRefresh: document.getElementById("processDetailRefreshBtn"),
    detailBack: document.getElementById("processDetailBackBtn"),
    updatePanel: document.getElementById("processUpdatePanel"),
    updateTitle: document.getElementById("processUpdateTitle"),
    updateHint: document.getElementById("processUpdateHint"),
    updateActivity: document.getElementById("processUpdateActivity"),
    updateClose: document.getElementById("processUpdateClose"),
    updateCancel: document.getElementById("processUpdateCancel"),
    updateSubmit: document.getElementById("processUpdateSubmit")
  };
}

// hideProcessViews — Liste ve defter ekranlarını gizler; güncelle overlay’ini de kapatır.
// Kullanım: main.js (hideAllViews).
function hideProcessViews() {
  const { listView, detailView } = processEls();
  if (listView) listView.classList.add("hidden");
  if (detailView) detailView.classList.add("hidden");
  closeProcessUpdatePanel();
}

// setProcessFiltersEnabled — Yükleme sırasında arama filtresi bandını kilitler/açar (.disabled).
// Kullanım: processes-ui.js (showProcessLoading, renderProcessList başarı/hata).
function setProcessFiltersEnabled(on) {
  const { filters } = processEls();
  if (filters) filters.classList.toggle("disabled", !on);
}

// cancelProcessListLoad — Süren liste isteğini abort eder; eski yanıtı yok saysın diye sıra numarasını artırır.
// Kullanım: processes-ui.js (showProcesses başında).
function cancelProcessListLoad() {
  processListSeq += 1;
  if (processListAbort) {
    try { processListAbort.abort(); } catch (_) { /* yoksay */ }
    processListAbort = null;
  }
}

// isProcessListActive — Bu yükleme hâlâ güncel mi ve liste ekranı açık mı bakar (yarış koruması).
// Kullanım: processes-ui.js (renderProcessList yanıt/hata yolları).
function isProcessListActive(seq) {
  const { listView } = processEls();
  return seq === processListSeq && listView && !listView.classList.contains("hidden");
}

// filterProcessCandidates — Ada / LinkedIn handle’a göre süreç aday listesini arama kutusuna göre daraltır.
// Kullanım: processes-ui.js (paintProcessList).
function filterProcessCandidates(list) {
  const { search } = processEls();
  const q = ((search && search.value) || "").trim().toLowerCase();
  if (!q) return list;
  return list.filter((c) => {
    const hay = [c.name, c.linkedin_handle].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  });
}

// showProcessLoading — Hedef elemana spinner + “Yükleniyor...” basar; Yenile’yi ve filtreleri kilitler.
// Kullanım: processes-ui.js (renderProcessList, showProcessDetail).
function showProcessLoading(targetEl, refreshBtn) {
  setProcessFiltersEnabled(false);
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

// processListBadge — Liste rozetini başvuru (iş) sayısına çevirir (“N iş”); log satırını saymaz.
// Kullanım: processes-ui.js (buildProcessRow).
function processListBadge(cand) {
  const n = Number(cand && cand.application_count) || 0;
  return n + " iş";
}

// formatProcessWhen — Log zamanını kısa tr-TR metne çevirir (gün ay saat:dakika).
// Kullanım: processes-ui.js (paintProcessJobBlock log satırları).
function formatProcessWhen(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch (_) {
    return "";
  }
}

// buildProcessRow — Tek süreç adayı satırını çizer; tıklanınca showProcessDetail açar.
// Kullanım: processes-ui.js (paintProcessList).
function buildProcessRow(cand) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "hist-item";

  const body = document.createElement("div");
  body.className = "hist-body";
  const main = document.createElement("div");
  main.className = "hist-main";
  const nameEl = document.createElement("div");
  nameEl.className = "hist-name";
  nameEl.textContent = cand.name || cand.linkedin_handle || "İsimsiz aday";
  const handleEl = document.createElement("div");
  handleEl.className = "hist-id";
  handleEl.textContent = cand.linkedin_handle ? "/" + cand.linkedin_handle : "—";
  main.append(nameEl, handleEl);

  const badges = document.createElement("div");
  badges.className = "hist-badges";
  const badge = document.createElement("span");
  badge.className = "hist-badge sent";
  badge.textContent = processListBadge(cand);
  badges.append(badge);

  body.append(main, badges);
  btn.append(body);
  btn.addEventListener("click", () => showProcessDetail(cand.linkedin_handle, "processes"));
  return btn;
}

// paintProcessList — Önbellekteki süreç adaylarını filtreleyip listeye basar; boş/arama mesajları yazar.
// Kullanım: processes-ui.js (renderProcessList başarı, bindProcessesUi search input).
function paintProcessList() {
  const { list } = processEls();
  if (!list) return;
  list.innerHTML = "";
  if (!processListCache.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu şirkette iş akışı olan aday yok.";
    list.appendChild(empty);
    processOpts.onStatus("");
    return;
  }
  const filtered = filterProcessCandidates(processListCache);
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Aramayla eşleşen aday yok.";
    list.appendChild(empty);
    processOpts.onStatus(processListCache.length + " kayıttan 0 gösteriliyor.");
    return;
  }
  for (const cand of filtered) {
    list.appendChild(buildProcessRow(cand));
  }
  processOpts.onStatus(
    filtered.length === processListCache.length
      ? ""
      : processListCache.length + " kayıttan " + filtered.length + " gösteriliyor."
  );
}

// renderProcessList — Depodan fetchPipelineCandidates ile süreçteki adayları çeker ve paintProcessList ile çizer.
// AbortController + seq ile eski yanıtları yok sayar; AUTH_EXPIRED’te onAuthExpired.
// Kullanım: processes-ui.js (showProcesses, bindProcessesUi Yenile).
async function renderProcessList() {
  const { list, refreshBtn } = processEls();
  if (processListAbort) {
    try { processListAbort.abort(); } catch (_) { /* yoksay */ }
  }
  const abort = new AbortController();
  processListAbort = abort;
  const seq = ++processListSeq;
  showProcessLoading(list, refreshBtn);
  processOpts.onStatus("Süreçler yükleniyor...");
  try {
    const items = await fetchPipelineCandidates(abort.signal);
    if (!isProcessListActive(seq)) return;
    if (items == null) {
      processListCache = [];
      if (list) {
        list.innerHTML = "";
        const empty = document.createElement("div");
        empty.className = "hist-empty";
        empty.textContent = "Süreçler yüklenemedi. Yenile’yi deneyin.";
        list.appendChild(empty);
      }
      if (refreshBtn) refreshBtn.disabled = false;
      setProcessFiltersEnabled(true);
      processOpts.onStatus("Süreçler yüklenemedi.", "error");
      return;
    }
    processListCache = items;
    if (refreshBtn) refreshBtn.disabled = false;
    setProcessFiltersEnabled(true);
    paintProcessList();
  } catch (err) {
    if (err && err.name === "AbortError") return;
    if (handleAuthExpired(err, processOpts.onAuthExpired)) return;
    if (!isProcessListActive(seq)) return;
    processListCache = [];
    if (list) {
      list.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "hist-empty";
      empty.textContent = "Süreçler yüklenemedi. Yenile’yi deneyin.";
      list.appendChild(empty);
    }
    if (refreshBtn) refreshBtn.disabled = false;
    setProcessFiltersEnabled(true);
    processOpts.onStatus("Süreçler yüklenemedi.", "error");
  }
}

// closeProcessUpdatePanel — Aktivite güncelle overlay’ini kapatır, seçimi sıfırlar, panel draft zamanlar.
// Kullanım: jobs-ui.js (iş süreç paneli kapanışı), processes-ui.js (hide, submit, Geri, Escape, bind).
function closeProcessUpdatePanel() {
  const els = processEls();
  processUpdateApp = null;
  if (!els.updatePanel) return;
  els.updatePanel.classList.add("hidden");
  els.updatePanel.setAttribute("aria-hidden", "true");
  if (els.updateActivity) els.updateActivity.value = "";
  if (els.updateHint) els.updateHint.textContent = "";
  if (typeof schedulePersistOpenPanelDraft === "function") schedulePersistOpenPanelDraft();
}

// openProcessUpdatePanel — Bir iş başvurusu için aktivite seçim overlay’ini açar (geçilmiş adımlar usedActivityIds).
// Kullanım: jobs-ui.js (job assign draft), processes-ui.js (paintProcessJobBlock, restoreProcessPanelDraft).
function openProcessUpdatePanel(app) {
  const els = processEls();
  if (!els.updatePanel || !app) return;
  processUpdateApp = app;
  const activities = (processLedger && processLedger.activities) || [];
  if (els.updateTitle) els.updateTitle.textContent = "Aktivite güncelle";
  if (els.updateHint) {
    els.updateHint.textContent =
      (app.job_title || "") +
      (app.activity_name ? " · Şu an: " + app.activity_name : "");
  }
  fillSelect(els.updateActivity, activities, "Aktivite seç…", usedActivityIds(app));
  els.updatePanel.classList.remove("hidden");
  els.updatePanel.setAttribute("aria-hidden", "false");
  if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
}

// submitProcessUpdate — Seçilen aktiviteyi updateCandidatePipeline ile kaydeder; defteri afterProcessLedgerChange ile yeniler.
// Kullanım: processes-ui.js (yalnızca bindProcessesUi → updateSubmit click).
async function submitProcessUpdate() {
  const els = processEls();
  const app = processUpdateApp;
  const activityId = els.updateActivity && els.updateActivity.value
    ? Number(els.updateActivity.value)
    : 0;
  if (!app || !activityId || usedActivityIds(app).indexOf(Number(activityId)) !== -1) {
    processOpts.onToast("Geçilmiş bir aktivite seçilemez.", "error");
    return;
  }
  if (els.updateSubmit) els.updateSubmit.disabled = true;
  try {
    processOpts.onStatus("Aktivite güncelleniyor...");
    await updateCandidatePipeline(app.id, activityId);
    closeProcessUpdatePanel();
    processOpts.onToast("İş akışı güncellendi.", "success");
    await afterProcessLedgerChange();
  } catch (err) {
    processOpts.onStatus("");
    if (handleAuthExpired(err, processOpts.onAuthExpired)) return;
    processOpts.onToast((err && err.message) || "İş akışı güncellenemedi.", "error");
  } finally {
    if (els.updateSubmit) els.updateSubmit.disabled = false;
  }
}

// undoProcessApp — Defterdeki son aktiviteyi askUndoLastActivity onayıyla undoCandidatePipeline ile geri alır.
// Kullanım: processes-ui.js (paintProcessJobBlock son log satırı “Geri al”).
async function undoProcessApp(app) {
  if (!app || !app.id) return;
  const logCount = (app.logs && app.logs.length) || 1;
  const ok = await askUndoLastActivity(logCount);
  if (!ok) return;
  try {
    processOpts.onStatus("Son adım geri alınıyor...");
    await undoCandidatePipeline(app.id);
    processOpts.onToast("Son adım geri alındı.", "success");
    await afterProcessLedgerChange();
  } catch (err) {
    processOpts.onStatus("");
    if (handleAuthExpired(err, processOpts.onAuthExpired)) return;
    processOpts.onToast((err && err.message) || "Son adım geri alınamadı.", "error");
  }
}

// paintProcessJobBlock — Tek işin başlık + log satırları + “Aktivite güncelle” / “Geri al” bloğunu üretir.
// Kullanım: jobs-ui.js (iş süreç paneli gövdesi), processes-ui.js (paintProcessLedger).
function paintProcessJobBlock(app, canUpdate) {
  const block = document.createElement("div");
  block.className = "process-job";
  const head = document.createElement("div");
  head.className = "process-job-head";
  const title = document.createElement("div");
  title.className = "process-job-title";
  title.textContent = (app && app.job_title) || "İsimsiz pozisyon";
  const upd = document.createElement("button");
  upd.type = "button";
  upd.textContent = "Aktivite güncelle";
  if (canUpdate) {
    upd.addEventListener("click", () => openProcessUpdatePanel(app));
  } else {
    upd.disabled = true;
    upd.title = "Önce depoda aktivite tanımlayın.";
  }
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
    when.textContent = formatProcessWhen(log.changed_at) || "—";
    const name = document.createElement("span");
    name.className = "act";
    name.textContent = log.activity_name || "—";
    row.append(when, name);
    if (log.id === lastId) {
      const undo = document.createElement("button");
      undo.type = "button";
      undo.className = "undo-app-btn";
      undo.textContent = "Geri al";
      undo.addEventListener("click", () => undoProcessApp(app));
      row.append(undo);
    }
    block.append(row);
  }
  return block;
}

// paintProcessLedger — Adayın tüm iş bloklarını ve altlarındaki log satırlarını detay listesine çizer.
// Kullanım: processes-ui.js (showProcessDetail başarı).
function paintProcessLedger(state) {
  const { detailList, detailTitle } = processEls();
  if (detailTitle) {
    detailTitle.textContent = (state && (state.name || state.linkedin_handle)) || "Süreç";
  }
  if (!detailList) return;
  detailList.innerHTML = "";
  const apps = (state && state.applications) || [];
  const canUpdate = !!((state && state.activities) || []).length;
  if (!apps.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu adayın iş akışı yok.";
    detailList.appendChild(empty);
    return;
  }
  for (const app of apps) {
    detailList.appendChild(paintProcessJobBlock(app, canUpdate));
  }
}

// showProcesses — Süreçteki adaylar listesi görünümünü açar ve depodan renderProcessList ile yükler.
// Kullanım: main.js (sekme / restore), processes-ui.js (detay Geri, handle yoksa düşüş).
async function showProcesses() {
  cancelProcessListLoad();
  processOpts.hideAllViews();
  processOpts.setHistoryLayoutMode(true);
  const { listView } = processEls();
  if (listView) listView.classList.remove("hidden");
  document.body.dataset.page = "processes";
  await setActiveProcessHandle(null);
  await setPopupView("processes");
  processOpts.markLoggedInTab("surecler");
  await renderProcessList();
}

// showProcessDetail — Adayın süreç defterini LinkedIn handle ile açar: iş adı + log + güncelle.
// returnTo: "review" | "processes" — Geri hedefi; verilmezse saklı değer durur.
// Kullanım: main.js (restore), processes-ui.js (satır tıklama, afterChange, Yenile, banner).
async function showProcessDetail(handleOrUrl, returnTo) {
  const handle = profileHandleKey(handleOrUrl, handleOrUrl);
  if (!handle) {
    await showProcesses();
    return;
  }
  if (returnTo === "review" || returnTo === "processes") {
    await setProcessReturnTo(returnTo);
  }
  processOpts.hideAllViews();
  processOpts.setHistoryLayoutMode(true);
  const { detailView, detailList, detailRefresh } = processEls();
  if (detailView) detailView.classList.remove("hidden");
  document.body.dataset.page = "process-detail";
  await setActiveProcessHandle(handle);
  await setPopupView("processDetail");
  processOpts.markLoggedInTab("surecler");
  showProcessLoading(detailList, detailRefresh);
  processOpts.onStatus("Süreç yükleniyor...");
  try {
    processLedger = await fetchPipelineLedger(handle);
    paintProcessLedger(processLedger);
    if (detailRefresh) detailRefresh.disabled = false;
    processOpts.onStatus("");
  } catch (err) {
    if (handleAuthExpired(err, processOpts.onAuthExpired)) return;
    processLedger = null;
    if (detailList) {
      detailList.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "hist-empty";
      empty.textContent = "Süreç yüklenemedi.";
      detailList.appendChild(empty);
    }
    if (detailRefresh) detailRefresh.disabled = false;
    processOpts.onStatus((err && err.message) || "Süreç yüklenemedi.", "error");
  }
}

// snapshotProcessPanelDraft — Açık aktivite güncelle overlay taslağını döner; jobAppProcessPanel açıksa null.
// Kullanım: processes-ui.js (registerPanelDraftCollector ile; doğrudan çağrı yok).
function snapshotProcessPanelDraft() {
  const els = processEls();
  if (!els.updatePanel || els.updatePanel.classList.contains("hidden")) return null;
  const appPanel = document.getElementById("jobAppProcessPanel");
  if (appPanel && !appPanel.classList.contains("hidden")) return null;
  return {
    kind: "processUpdate",
    from: "processDetail",
    handle: processLedger && processLedger.linkedin_handle,
    applicationId: processUpdateApp && processUpdateApp.id,
    activityId: els.updateActivity && els.updateActivity.value
      ? Number(els.updateActivity.value)
      : 0
  };
}

// restoreProcessPanelDraft — Saklı kind:"processUpdate" taslağını paneli açıp aktivite değerini geri yükler.
// Kullanım: history.js (applyPopupPanelDraft processUpdate dalı).
async function restoreProcessPanelDraft(draft) {
  if (!draft || draft.kind !== "processUpdate" || draft.from === "jobAppProcess") return false;
  if (!processLedger) return true;
  const app = ((processLedger.applications) || []).find((a) => a.id === draft.applicationId);
  if (!app) return true;
  openProcessUpdatePanel(app);
  const els = processEls();
  if (els.updateActivity && draft.activityId) {
    els.updateActivity.value = String(draft.activityId);
    if (typeof syncSelectDisplay === "function") syncSelectDisplay(els.updateActivity);
  }
  return true;
}

// bindProcessesUi — Geri çağrıları ve liste / defter / overlay butonlarını (Yenile, arama, Geri, Escape) bağlar.
// Kullanım: main.js (popup init).
function bindProcessesUi(opts) {
  processOpts = Object.assign(processOpts, opts || {});
  const els = processEls();
  if (!els.listView || !els.detailView) return;

  if (els.refreshBtn) {
    els.refreshBtn.addEventListener("click", () => {
      renderProcessList();
    });
  }
  if (els.search) {
    els.search.addEventListener("input", () => {
      if (els.filters && els.filters.classList.contains("disabled")) return;
      paintProcessList();
    });
  }
  if (els.detailBack) {
    els.detailBack.addEventListener("click", async () => {
      closeProcessUpdatePanel();
      const dest = await getProcessReturnTo();
      if (dest === "review" && processOpts.onReturnToReview) {
        await processOpts.onReturnToReview();
        return;
      }
      await showProcesses();
    });
  }
  if (els.detailRefresh) {
    els.detailRefresh.addEventListener("click", () => {
      const handle = processLedger && processLedger.linkedin_handle;
      if (handle) showProcessDetail(handle);
    });
  }
  if (els.updateClose) els.updateClose.addEventListener("click", closeProcessUpdatePanel);
  if (els.updateCancel) els.updateCancel.addEventListener("click", closeProcessUpdatePanel);
  if (els.updateSubmit) els.updateSubmit.addEventListener("click", submitProcessUpdate);
  if (typeof ignoreOverlayBackdropClick === "function") {
    ignoreOverlayBackdropClick(els.updatePanel);
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && els.updatePanel && !els.updatePanel.classList.contains("hidden")) {
      closeProcessUpdatePanel();
    }
  });
  if (typeof registerPanelDraftCollector === "function") {
    registerPanelDraftCollector(snapshotProcessPanelDraft);
  }
}
