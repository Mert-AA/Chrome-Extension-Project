// =============================================================================
// main.js — Popup orchestrator (DOMContentLoaded giriş noktası)
// =============================================================================
// popup.html yüklendiğinde çalışır: ekran geçişleri, oturum, tarama başlatma,
// batch URL paneli, inceleme kaydetme ve diğer modülleri birbirine bağlar.
//
// İçerik / görev:
// - Login / logout / forceLogin / restoreSession / ensureValidSession akışı.
// - showMain / showScrape / showReview / leaveReviewToOrigin / goAppTab.
// - Adayı Getir & İncele (tek profil), beginProfileScrape / START_SCRAPE mesajları.
// - Batch URL listesi + CSV yükleme + startBatchScrapeWithConflicts.
// - İnceleme: dirty baseline, autosave, Kaydet / Kayıtlı olanı Getir, toast.
// - bindJobsUi / bindProcessesUi / bindHistoryUi / bindPipelineUi / bindScrapeReviewPanel.
// - scrapeState storage dinleyicisi (running / idle / error → UI).
//
// Liste UI’leri history-ui / jobs-ui / processes-ui’dedir; bu dosya yapıştırıcı
// ve tarama/oturum/ana panel sorumluluğunu taşır. En sonda yüklenir.
// =============================================================================
// Popup HTML yüklününce çalışır: view/buton referanslarını alır.
// Token kontrolü, login/logout, Adayı Getir & İncele, geçmiş ve kaydet akışlarını bağlar.
document.addEventListener('DOMContentLoaded', function () {
  const loginView = document.getElementById('loginView');
  const mainView = document.getElementById('mainView');
  const historyView = document.getElementById('historyView');
  const statusEl = document.getElementById('status');
  const CAPSULE_MS = 2000;
  let statusHideTimer = null;

  // Alt durum satırını (#status) kapsül olarak günceller; boşsa gizler.
  // tone: error | info | ok | busy (varsayılan info). Inline renk yerine sınıf kullanır.
  // Uyarı / bilgi / ok CAPSULE_MS sonra silinir; busy işlem bitene (sonraki setStatus) kadar kalır.
  // Kapsül akışta yer kaplamaz; .capsule-dock pencerenin dibine sabitlenir.
  // Kullanım: main.js boyunca; bindJobsUi / bindHistoryUi / bindProcessesUi / bindPipelineUi onStatus; showMain; scrape-review-panel.js setStatus (window.setPopupCapsule).
  function setStatus(msg, tone) {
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

  window.setPopupCapsule = setStatus;

  const loginBtn = document.getElementById('loginBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const loginEmail = document.getElementById('loginEmail');
  const loginPass = document.getElementById('loginPass');

  const saveDbBtn = document.getElementById('saveDbBtn');
  const saveDbHint = document.getElementById('saveDbHint');
  let saveDbHintTimer = null;

  // İpucu / toast balonuna 'show' sınıfını ekleyerek kapsul giriş animasyonunu başlatır.
  // Kullanım: yalnızca main.js içinde (showSaveDbHint, showBatchAddHint).
  function playCapsuleIn(bubble) {
    void bubble.offsetWidth;
    requestAnimationFrame(() => bubble.classList.add("show"));
  }

  // 'Adayı Getir & İncele' için kısa ipucu balonu gösterir; önceki balonu siler, CAPSULE_MS sonra kaybolur.
  // Kullanım: yalnızca main.js içinde (saveDbBtn tıklanınca LinkedIn /in/ dışı sekme uyarısı).
  function showSaveDbHint(message) {
    if (!saveDbHint || !message) return;
    saveDbHint.innerHTML = "";
    if (saveDbHintTimer) {
      clearTimeout(saveDbHintTimer);
      saveDbHintTimer = null;
    }
    const bubble = document.createElement("div");
    bubble.className = "batch-add-hint-bubble";
    bubble.textContent = message;
    saveDbHint.appendChild(bubble);
    playCapsuleIn(bubble);
    saveDbHintTimer = setTimeout(() => {
      bubble.classList.remove("show");
      bubble.classList.add("hide");
      setTimeout(() => {
        if (bubble.parentNode === saveDbHint) bubble.remove();
      }, 220);
      saveDbHintTimer = null;
    }, CAPSULE_MS);
  }
  const appTabs = document.getElementById('appTabs');

  const scrapeView = document.getElementById('scrapeView');
  const scrapeProgressMsg = document.getElementById('scrapeProgressMsg');
  const scrapeCancelBtn = document.getElementById('scrapeCancelBtn');

  const reviewView = document.getElementById('reviewView');
  const rvSaveBtn = document.getElementById('rvSaveBtn');
  const rvFetchDepotBtn = document.getElementById('rvFetchDepotBtn');
  const rvBackBtns = document.querySelectorAll('.rv-back');
  const rvAddSkill = document.getElementById('rvAddSkill');
  const rvSkillInput = document.getElementById('rvSkillInput');
  const rvAddEdu = document.getElementById('rvAddEdu');
  const rvAddExp = document.getElementById('rvAddExp');
  const rvAddLang = document.getElementById('rvAddLang');
  const toastDock = document.getElementById('toastDock');

  // review → geri: 'main' | 'history'
  let reviewReturnTo = "main";
  // draft: Adayı Kaydet (aktif) | sent: Değişiklikleri Kaydet (yalnızca dirty iken aktif)
  let reviewSaveMode = "draft";
  let reviewBaselineJson = "";
  let reviewBackendDirty = false; // önceki oturumdan autosave edilmiş, backend’e gitmemiş sent düzeni
  let reviewSaveBusy = false;
  let reviewBaselineLocked = false; // storage’dan gelen baseline; microtask ezmesin
  let fetchDepotBtnSeq = 0;

  const PENDING_REVIEW_BASELINE_KEY = "pendingReviewBaseline";

  // pendingReviewBaseline anahtarını storage’dan siler; popup yeniden açılınca eski snapshot baseline sayılmasın.
  // Kullanım: şu an çağrılmıyor (tanım mevcut; çıkışta baseline chrome.storage.local.remove ile temizleniyor).
  async function clearPendingReviewBaseline() {
    await chrome.storage.local.remove([PENDING_REVIEW_BASELINE_KEY]);
  }

  // İnceleme formunun dirty karşılaştırması için açılış JSON snapshot’ını chrome.storage.local’a yazar.
  // Kullanım: yalnızca main.js içinde (applyReviewSaveMode — reset / ilk açılış / sent microtask; sent kaydet sonrası).
  async function persistPendingReviewBaseline(json) {
    if (!json) return;
    await chrome.storage.local.set({ [PENDING_REVIEW_BASELINE_KEY]: json });
  }

  let toastHideTimer = null;

  // Kısa bildirim balonu gösterir; önceki toast’ı siler ve CAPSULE_MS sonra kaybolur.
  // tone: success | info | error (varsayılan success).
  // Kullanım: main.js (kaydet / giriş / batch / leaveReview); scrape-review-panel.js (kaydet / taslak toast’ları).
  function showToast(message, tone) {
    if (!toastDock || !message) return;
    const kind = tone || "success";
    toastDock.innerHTML = "";
    if (toastHideTimer) {
      clearTimeout(toastHideTimer);
      toastHideTimer = null;
    }

    const bubble = document.createElement("div");
    bubble.className = "toast-bubble " + kind;
    bubble.textContent = message;
    toastDock.appendChild(bubble);
    requestAnimationFrame(() => bubble.classList.add("show"));

    toastHideTimer = setTimeout(() => {
      bubble.classList.remove("show");
      bubble.classList.add("hide");
      setTimeout(() => {
        if (bubble.parentNode === toastDock) bubble.remove();
      }, 280);
      toastHideTimer = null;
    }, CAPSULE_MS);
  }

  bindPipelineUi({
    getProfileUrl: () => (reviewModel && reviewModel.profileUrl) || "",
    onToast: showToast,
    onStatus: (msg) => {
      setStatus(msg || "", "info");
    },
    onAuthExpired: (msg) => {
      forceLogin(msg || "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
    }
  });

  bindJobsUi({
    hideAllViews,
    setHistoryLayoutMode,
    showMain,
    markLoggedInTab,
    onToast: showToast,
    onStatus: (msg, tone) => {
      setStatus(msg || "", tone === "error" ? "error" : "info");
    },
    onAuthExpired: (msg) => {
      forceLogin(msg || "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
    },
    onOpenCandidateReview: async ({ handle, url }) => {
      setStatus("Aday şirket deposundan yükleniyor...", "info");
      const model = await fetchDepotReviewModel(url);
      if (model.scrapeId || model.candidateId) {
        delete model.scrapeId;
        delete model.candidateId;
      }
      await setActiveHistoryId(companyHistoryId(handle));
      await chrome.storage.local.set({ pendingReview: model });
      renderReview(model);
      const name = (model.basics && model.basics.name) || handle || "Aday İnceleme";
      if (typeof openJobCandidateReviewPanel === "function") {
        await openJobCandidateReviewPanel({ handle, url, name });
      }
      if (typeof setReviewFormReadonly === "function") setReviewFormReadonly(true);
      const historyId = await getActiveHistoryId();
      let entry = historyId ? await getHistoryEntry(historyId) : null;
      if (!entry && isCompanyHistoryId(historyId)) {
        entry = companyHistoryEntry(historyId);
      }
      await applyReviewSaveMode(entry, { resetBaseline: true });
      await refreshReviewPipeline({ sent: reviewSaveMode === "sent" });
      setStatus("");
    },
    onRequestCloseCandidateReview: async () => {
      if (!(await discardReviewIfLeaving())) return;
      if (typeof closeJobCandidateReviewPanel === "function") closeJobCandidateReviewPanel();
    }
  });

  bindProcessesUi({
    hideAllViews,
    setHistoryLayoutMode,
    showMain,
    markLoggedInTab,
    onToast: showToast,
    onStatus: (msg, tone) => {
      setStatus(msg || "", tone === "error" ? "error" : "info");
    },
    onAuthExpired: (msg) => {
      forceLogin(msg || "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
    },
    onReturnToReview: async () => {
      const data = await chrome.storage.local.get(["pendingReview"]);
      const model = data.pendingReview || snapshotFormToModel() || reviewModel;
      if (!model) {
        await showProcesses();
        return;
      }
      await showReview(model, await getReviewReturnTo());
    }
  });

  if (typeof bindPanelDraftPersistence === "function") bindPanelDraftPersistence();
  if (typeof bindPopupInputCursorFix === "function") bindPopupInputCursorFix();
  if (typeof bindScrapeReviewPanel === "function") bindScrapeReviewPanel();

  let forceLoginBusy = false;

  // Token’ları ve açık ekranı siler; giriş ekranına döner. Kullanıcı taslakları storage’da kalır.
  // opts.warnDrafts !== false: süre dolumunda kaydedilmemiş taslak varsa önce askSessionExpiredDrafts.
  // Çıkış yolu kendi onayını gösterir; warnDrafts: false geçer.
  // “Oturumunuzun süresi doldu…” kapsülü hata (kırmızı) tonundadır; çıkış ve diğer metinler bilgi kalır.
  // Kullanım: yalnızca main.js içinde (restoreSession, logout, auth expired, kaydet hataları,
  // noteScrapeLookupAuth, syncReviewFetchDepotBtn; window.forcePopupLogin sarmalayıcısı).
  async function forceLogin(statusText, opts) {
    if (forceLoginBusy) return;
    forceLoginBusy = true;
    try {
      const warnDrafts = !(opts && opts.warnDrafts === false);
      if (warnDrafts && typeof countHistoryDrafts === "function") {
        const n = await countHistoryDrafts();
        if (n > 0 && typeof askSessionExpiredDrafts === "function") {
          await askSessionExpiredDrafts(n);
        }
      }
      try {
        chrome.runtime.sendMessage({ type: "CANCEL_SCRAPE" }, () => {
          void chrome.runtime.lastError;
        });
      } catch (_) { /* yoksay */ }
      if (typeof clearPopupSessionStorage === "function") {
        await clearPopupSessionStorage();
      } else {
        await chrome.storage.local.remove([
          "accessToken",
          "refreshToken",
          "pendingReview",
          "scrapeState",
          ACTIVE_HISTORY_ID_KEY,
          POPUP_VIEW_KEY,
          REVIEW_RETURN_KEY,
          PENDING_REVIEW_BASELINE_KEY,
          STORAGE_USER_ID_KEY
        ]);
      }
      hideAllViews();
      loginView.classList.remove("hidden");
      loginEmail.value = "";
      loginPass.value = "";
      const sessionExpired = String(statusText || "").indexOf("Oturumunuzun süresi doldu") !== -1;
      setStatus(statusText || "", sessionExpired ? "error" : "info");
      saveDbBtn.disabled = false;
    } finally {
      forceLoginBusy = false;
    }
  }

  window.forcePopupLogin = (msg) => {
    void forceLogin(msg || "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
  };

  // Aday listesi / geniş panel görünümünde popup genişliğini büyütür veya normale döner (history-layout sınıfı).
  // Kullanım: main.js (hideAllViews, showMain, showScrape); history-ui.js, jobs-ui.js, processes-ui.js (bind*Ui ile geçirilir).
  function setHistoryLayoutMode(on) {
    document.documentElement.classList.toggle("history-layout", !!on);
    document.body.classList.toggle("history-layout", !!on);
  }

  // Tüm popup ekranlarını gizler; liste genişliğini kapatır, appTabs’ı gizler, süreç/pipeline panellerini kapatır.
  // Kullanım: main.js (forceLogin, show*, restoreSession offline); history-ui.js, jobs-ui.js, processes-ui.js (bind*Ui ile geçirilir).
  function hideAllViews() {
    setHistoryLayoutMode(false);
    document.body.removeAttribute("data-page");
    loginView.classList.add('hidden');
    mainView.classList.add('hidden');
    historyView.classList.add('hidden');
    scrapeView.classList.add('hidden');
    reviewView.classList.add('hidden');
    if (appTabs) appTabs.classList.add("hidden");
    if (typeof hideJobsViews === "function") hideJobsViews();
    if (typeof hideProcessViews === "function") hideProcessViews();
    if (typeof closePipelinePanel === "function") closePipelinePanel();
  }

  // Üst appTabs çubuğunu gösterir ve verilen sekmeyi (tarama / adaylar / pozisyonlar / surecler) aktif işaretler.
  // Çıkış sekmesini atlar; refreshHistoryDraftHint’i tetikler.
  // Kullanım: main.js (showReview / showMain / showScrape); history-ui.js, jobs-ui.js, processes-ui.js (bind*Ui ile geçirilir).
  function markLoggedInTab(tab) {
    if (appTabs) appTabs.classList.remove("hidden");
    if (!appTabs) return;
    appTabs.querySelectorAll("[data-tab]").forEach((btn) => {
      if (btn.dataset.tab === "cikis") return;
      const on = btn.dataset.tab === tab;
      btn.classList.toggle("is-active", on);
      if (on) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    if (typeof refreshHistoryDraftHint === "function") void refreshHistoryDraftHint();
  }

  // Formun anlık hali, inceleme açılırken alınan reviewBaselineJson snapshot’ından farklı mı bakar.
  // Kullanım: yalnızca main.js içinde (shouldWarnOnReviewLeave, applyReviewSaveMode sent dalı).
  function isReviewFormDirty() {
    if (!reviewBaselineJson) return false;
    return JSON.stringify(snapshotFormToModel()) !== reviewBaselineJson;
  }

  // İncelemeden geri çıkarken kaybolacak taslak veya gönderilmemiş sent değişikliği varsa true döner.
  // Kullanım: yalnızca main.js içinde (discardReviewIfLeaving).
  function shouldWarnOnReviewLeave() {
    return isReviewFormDirty() || (reviewSaveMode === "sent" && reviewBackendDirty);
  }

  // Gönderilmiş (sent) kayıtta Kaydet düğmesini yalnızca gerçek değişiklik (veya reviewBackendDirty) varken açar.
  // Kullanım: yalnızca main.js içinde (applyReviewSaveMode microtask; form input/change/click; yetenek/eğitim ekleme; kaydet sonrası).
  function syncReviewDirtyState() {
    if (reviewSaveMode !== "sent" || reviewSaveBusy) return;
    const dirtySinceOpen = JSON.stringify(snapshotFormToModel()) !== reviewBaselineJson;
    rvSaveBtn.disabled = !(reviewBackendDirty || dirtySinceOpen);
  }

  // Draft / sent kaydetme metnini, buton durumunu ve dirty baseline’ını ayarlar.
  // opts.resetBaseline: geçmiş kartından / yeni taramadan taze açılışta snapshot’ı sıfırlar.
  // Sent’te “Değişiklikleri Kaydet”; draft’ta “Adayı Kaydet” + syncReviewFetchDepotBtn.
  // Kullanım: yalnızca main.js içinde (showReview; jobs-ui onOpenCandidateReview callback’i).
  async function applyReviewSaveMode(entry, opts) {
    const resetBaseline = !!(opts && opts.resetBaseline);
    const isSent = !!(entry && entry.status === "sent");
    reviewSaveMode = isSent ? "sent" : "draft";
    reviewSaveBusy = false;
    reviewBaselineLocked = false;

    const currentJson = JSON.stringify(snapshotFormToModel());

    if (resetBaseline) {
      reviewBaselineJson = currentJson;
      await persistPendingReviewBaseline(currentJson);
    } else {
      const data = await chrome.storage.local.get(PENDING_REVIEW_BASELINE_KEY);
      if (data[PENDING_REVIEW_BASELINE_KEY]) {
        // Popup kapanıp açılınca autosave’li form baseline olmasın; ilk açılış kopyası kalsın.
        reviewBaselineJson = data[PENDING_REVIEW_BASELINE_KEY];
        reviewBaselineLocked = true;
      } else {
        reviewBaselineJson = currentJson;
        await persistPendingReviewBaseline(currentJson);
      }
    }

    if (isSent) {
      reviewBackendDirty = !!entry.sentLocalDirty;
      rvSaveBtn.textContent = "Değişiklikleri Kaydet";
      rvSaveBtn.disabled = !(reviewBackendDirty || isReviewFormDirty());
      if (rvFetchDepotBtn) {
        fetchDepotBtnSeq += 1;
        rvFetchDepotBtn.classList.add("hidden");
      }
      setStatus("");
      queueMicrotask(() => {
        if (reviewSaveMode !== "sent" || reviewSaveBusy) return;
        if (!reviewBaselineLocked) {
          reviewBaselineJson = JSON.stringify(snapshotFormToModel());
          void persistPendingReviewBaseline(reviewBaselineJson);
        }
        syncReviewDirtyState();
      });
      return;
    }

    reviewBackendDirty = false;
    rvSaveBtn.textContent = "Adayı Kaydet";
    rvSaveBtn.disabled = false;
    setStatus("");
    await syncReviewFetchDepotBtn(entry);
  }

  // Taslak incelemede profil şirket deposunda kayıtlıysa yeşil “Kayıtlı olanı Getir” düğmesini gösterir.
  // Sent modunda her zaman gizler; yarış koşulları için fetchDepotBtnSeq kullanır.
  // AUTH_EXPIRED Giriş açar. Ağ ve diğer hatalarda düğme gizli kalır.
  // Kullanım: yalnızca main.js içinde (applyReviewSaveMode draft dalı).
  async function syncReviewFetchDepotBtn(entry) {
    if (!rvFetchDepotBtn) return;
    const seq = ++fetchDepotBtnSeq;
    rvFetchDepotBtn.classList.add("hidden");
    if (reviewSaveMode === "sent") return;
    const snap = typeof snapshotFormToModel === "function" ? snapshotFormToModel() : null;
    const url = (snap && snap.profileUrl) || (entry && entryProfileUrl(entry)) || "";
    if (!url) return;
    try {
      const inDepot = await isProfileInCompanyDepot(url);
      if (seq !== fetchDepotBtnSeq) return;
      if (inDepot && reviewSaveMode !== "sent") rvFetchDepotBtn.classList.remove("hidden");
    } catch (err) {
      if (err && err.code === "AUTH_EXPIRED") {
        void forceLogin(err.message || "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
      }
    }
  }

  // Verilen profilin depoda olup olmadığını tek URL lookup ile sorar.
  // Tüm depo listesini çekmez. Kullanım: yalnızca main.js içinde (syncReviewFetchDepotBtn).
  async function isProfileInCompanyDepot(profileUrl) {
    if (!profileUrl || typeof lookupDepotProfiles !== "function") return false;
    const results = await lookupDepotProfiles([profileUrl]);
    if (!results) return false;
    const norm = normalizeProfileUrl(profileUrl);
    const hit = results.find((row) => {
      const rowUrl = row && (row.url || row.profile_url || "");
      return rowUrl && normalizeProfileUrl(rowUrl) === norm;
    }) || (results.length === 1 ? results[0] : null);
    return !!(hit && hit.in_depot);
  }

  // İnceleme ekranını modelle açar; returnTo’yu saklar, kaydetme modunu ve pipeline’ı ayarlar.
  // opts.resetBaseline: geçmiş kartından / yeni taramadan taze açılış.
  // Kullanım: yalnızca main.js içinde (restoreSession; bindHistoryUi onOpenReview; processes onReturnToReview; depo getir).
  async function showReview(model, returnTo, opts) {
    reviewReturnTo = await setReviewReturnTo(returnTo || "main");
    renderReview(model);
    if (typeof setReviewFormReadonly === "function") setReviewFormReadonly(false);
    hideAllViews();
    reviewView.classList.remove('hidden');
    saveDbBtn.disabled = false;

    const historyId = await getActiveHistoryId();
    let entry = historyId ? await getHistoryEntry(historyId) : null;
    if (!entry && isCompanyHistoryId(historyId)) {
      entry = companyHistoryEntry(historyId);
    }
    await applyReviewSaveMode(entry, opts);

    await setPopupView("review");
    await refreshReviewPipeline({ sent: reviewSaveMode === "sent" });
    const tab =
      reviewReturnTo === "history" ? "adaylar" :
      reviewReturnTo === "jobDetail" ? "pozisyonlar" :
      "tarama";
    markLoggedInTab(tab);
  }

  // Ana tarama panelini açar; isteğe bağlı durum metnini alt kapsüle yazar (tone) ve popupView’ı main yapar.
  // Kullanım: yalnızca main.js içinde (restoreSession, goAppTab, leaveReview, login, tarama hataları; bindJobsUi / bindProcessesUi’ye callback olarak geçirilir; leaveScrapeReviewTo).
  async function showMain(statusText, tone) {
    hideAllViews();
    setHistoryLayoutMode(true);
    mainView.classList.remove('hidden');
    saveDbBtn.disabled = false;
    if (statusText !== undefined) {
      setStatus(statusText, tone || "info");
    }
    await setPopupView("main");
    markLoggedInTab("tarama");
  }

  // leaveScrapeReviewTo — İnceleme kuyruğu bitince veya X onayında hedef ekranı açar.
  // kept true ise Adaylar listesi, değilse Tarama. Tekli ve çoklu tarama aynıdır.
  // Kullanım: scrape-review-panel.js (routeAfterScrapeReview).
  window.leaveScrapeReviewTo = async function (kept) {
    if (kept) await showHistory();
    else await showMain("");
  };

  // Tarama ilerleme ekranını gösterir; iptal metni varsa İptal butonunu kilitler.
  // Açık scrape-review paneli varsa önce kapatır.
  // Kullanım: yalnızca main.js içinde (begin*Scrape, applyScrapeState, restoreSession, storage.onChanged, goAppTab, saveDbBtn).
  async function showScrape(message) {
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) {
      await closeScrapeReviewPanel({ discard: false });
    }
    hideAllViews();
    setHistoryLayoutMode(true);
    scrapeView.classList.remove('hidden');
    scrapeProgressMsg.textContent = message || "Veriler çekiliyor...";
    const cancelling = /iptal/i.test(message || "");
    scrapeCancelBtn.disabled = cancelling;
    scrapeCancelBtn.textContent = cancelling ? "İptal ediliyor..." : "Taramayı İptal Et";
    setStatus("");
    await setPopupView("scrape");
    markLoggedInTab("tarama");
  }

  // Lookup AUTH_EXPIRED olunca Giriş açar. Tarama başlamaz.
  // true: hata bu yoldan işlendi.
  // Kullanım: beginSingleProfileScrape, startBatchScrapeWithConflicts, saveDbBtn.
  function noteScrapeLookupAuth(err) {
    if (!err || err.code !== "AUTH_EXPIRED") return false;
    void forceLogin(err.message || "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
    return true;
  }

  // lookupDepotProfiles satırında bu URL için in_depot mi (handle eşleşmesi).
  // Kullanım: confirmSingleScrapeConflicts, startBatchScrapeWithConflicts.
  function depotResultInDepot(rows, url) {
    if (!rows || !rows.length) return false;
    const want = typeof profileHandleKey === "function" ? profileHandleKey(url, "") : "";
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;
      const rowHandle = typeof profileHandleKey === "function"
        ? profileHandleKey(row.url || "", "")
        : "";
      if (want && rowHandle && rowHandle === want) return !!row.in_depot;
    }
    if (rows.length === 1) return !!rows[0].in_depot;
    return false;
  }

  // Tekil tarama: URL’yi lookup eder. Kartın Tara düğmesi (skipRegisteredPrompt) depo/taslak uyarısı açmaz.
  // Seçim çubuğu ve Adayı Getir depo/taslak varsa askBeforeScrape sorar. false → dur.
  // opts.ignoreDraftConflicts: seçim çubuğundan tek adayda, şirkette olmayan taslak uyarısını atlar.
  // Kullanım: beginSingleProfileScrape, saveDbBtn.
  async function confirmSingleScrapeConflicts(url, existing, opts) {
    const ignoreDraftConflicts = !!(opts && opts.ignoreDraftConflicts);
    const inHistory = !ignoreDraftConflicts && !!(existing && typeof isStoredDraft === "function" && isStoredDraft(existing));
    const rows = typeof lookupDepotProfiles === "function"
      ? await lookupDepotProfiles([url])
      : null;
    let inBackend = false;
    if (rows == null) {
      if (typeof askDepotUnreachable === "function") {
        const proceedOffline = await askDepotUnreachable();
        if (!proceedOffline) {
          setStatus("Tarama yapılmadı. Sunucu bağlantısı kurulamadı.", "info");
          return false;
        }
      }
    } else {
      inBackend = depotResultInDepot(rows, url);
    }
    if (opts && opts.skipRegisteredPrompt) return true;
    if ((inHistory || inBackend) && typeof askBeforeScrape === "function") {
      const existingName = (existing && existing.model && existing.model.basics && existing.model.basics.name) || "";
      const existingUrl = (existing && typeof entryProfileUrl === "function" && entryProfileUrl(existing)) || url;
      const proceed = await askBeforeScrape({
        name: existingName,
        profileUrl: existingUrl,
        inHistory,
        inBackend
      });
      if (!proceed) {
        setStatus("");
        return false;
      }
    }
    return true;
  }

  // Adaylar’dan tek profil: kartın Tara düğmesi depo/taslak uyarısı açmaz; seçim çubuğu açabilir.
  // Hedef /in/ sekmesini bulur veya açar; START_SCRAPE + url ile arka plan taramasını başlatır (returnTo: history).
  // Lookup AUTH_EXPIRED olursa Giriş açılır; tarama başlamaz.
  // opts.ignoreDraftConflicts: history-ui seçim çubuğu, tek seçim.
  // opts.skipRegisteredPrompt: kartın Profili tara düğmesi.
  // Kullanım: yalnızca main.js içinde (bindHistoryUi onRescan callback’i).
  async function beginSingleProfileScrape(url, opts) {
    const target = String(url || "").trim();
    if (!target) return;

    const existing = typeof findHistoryByProfileUrl === "function"
      ? await findHistoryByProfileUrl(target)
      : null;
    try {
      if (!(await confirmSingleScrapeConflicts(target, existing, opts))) return;
    } catch (err) {
      if (noteScrapeLookupAuth(err)) return;
      throw err;
    }

    const want = typeof profileHandleKey === "function" ? profileHandleKey(target, "") : "";
    let tabId = 0;

    try {
      const liTabs = await chrome.tabs.query({
        url: ["*://www.linkedin.com/*", "*://linkedin.com/*"]
      });
      const match = want
        ? liTabs.find((t) => profileHandleKey(t.url || "", "") === want)
        : null;
      if (match && match.id) {
        tabId = match.id;
        try { await chrome.tabs.update(tabId, { active: true }); } catch (_) { /* yoksay */ }
      } else {
        const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (active && active.id && /linkedin\.com\/in\//i.test(active.url || "")) {
          tabId = active.id;
        }
      }
    } catch (_) {
      tabId = 0;
    }

    if (!tabId) {
      try {
        const created = await chrome.tabs.create({ url: target, active: true });
        tabId = created && created.id;
      } catch (_) {
        tabId = 0;
      }
    }
    if (!tabId) {
      setStatus("Tarama için bir tarayıcı sekmesi açılamadı.", "error");
      return;
    }
    await setReviewReturnTo("history");
    await showScrape("Profil açılıyor...");
    chrome.runtime.sendMessage(
      { type: "START_SCRAPE", tabId, url: target, returnTo: "history" },
      async (res) => {
        if (chrome.runtime.lastError) {
          await showHistory();
          setStatus("Arka plan taraması başlatılamadı. Eklentiyi yeniden yükleyin.", "error");
          return;
        }
        if (res && res.ok === false) {
          await showHistory();
          setStatus(res.error || "Tarama başarısız.", "error");
        }
      }
    );
  }

  // Verilen profil URL listesini LinkedIn sekmesinde toplu tarar; sekme yoksa ilk URL ile açar.
  // START_BATCH_SCRAPE mesajını service worker’a gönderir; hata olursa returnTo origin’e döner.
  // Kullanım: yalnızca main.js içinde (startBatchScrapeWithConflicts).
  async function beginProfileScrape(urls, opts) {
    const list = (urls || []).filter(Boolean);
    if (!list.length) return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let tabId = tab && tab.id && /linkedin\.com/i.test(tab.url || "") ? tab.id : 0;
    if (!tabId) {
      try {
        const created = await chrome.tabs.create({ url: list[0], active: true });
        tabId = created && created.id;
      } catch (_) {
        tabId = 0;
      }
    }
    if (!tabId) {
      setStatus("Tarama için bir tarayıcı sekmesi açılamadı.", "error");
      return;
    }
    const returnTo = (opts && opts.returnTo) === "history" ? "history" : "main";
    await showScrape(list.length === 1 ? "Profil verileri çekiliyor..." : ("1 / " + list.length + " taranıyor..."));
    chrome.runtime.sendMessage(
      { type: "START_BATCH_SCRAPE", tabId, urls: list, returnTo },
      async (res) => {
        const failToOrigin = async (msg) => {
          if (returnTo === "history") await showHistory();
          else await showMain("");
          setStatus(msg, "error");
        };
        if (chrome.runtime.lastError) {
          await failToOrigin("Arka plan taraması başlatılamadı. Eklentiyi yeniden yükleyin.");
          return;
        }
        if (res && res.ok === false) {
          await failToOrigin(res.error || "Tarama başarısız.");
        }
      }
    );
  }

  // Toplu tarama: lookupDepotProfiles + taslak; çakışma varsa askBatchRegisteredProfiles, sonra beginProfileScrape.
  // Lookup AUTH_EXPIRED olursa Giriş açılır; tarama başlamaz.
  // opts.ignoreDraftConflicts: Adaylar listesinden seçimde “Adaylar’da taslak” panelini atlar.
  // Kullanım: yalnızca main.js içinde (bindHistoryUi onBatchScrape; batchScrapeBtn tıklaması).
  async function startBatchScrapeWithConflicts(urls, opts) {
    const list = (urls || []).filter(Boolean);
    if (!list.length) {
      setStatus("Listeye en az bir profil linki ekleyin.", "error");
      return;
    }
    const ignoreDraftConflicts = !!(opts && opts.ignoreDraftConflicts);
    let rows = null;
    try {
      rows = typeof lookupDepotProfiles === "function"
        ? await lookupDepotProfiles(list)
        : null;
    } catch (err) {
      if (noteScrapeLookupAuth(err)) return;
      throw err;
    }
    if (rows == null) {
      const proceedOffline = await askDepotUnreachable();
      if (!proceedOffline) {
        setStatus("Tarama yapılmadı. Sunucu bağlantısı kurulamadı.", "info");
        return;
      }
    }

    const localList = typeof getHistoryList === "function" ? await getHistoryList() : [];
    const conflicts = [];
    for (const url of list) {
      const handle = profileHandleKey(url, "");
      const inBackend = rows != null && depotResultInDepot(rows, url);
      const draft = localList.find((entry) =>
        isStoredDraft(entry) && profileHandleKey(entryProfileUrl(entry), "") === handle
      );
      let inHistory = !!draft;
      if (ignoreDraftConflicts) inHistory = false;
      if (!inBackend && !inHistory) continue;
      const draftName = draft && draft.model && draft.model.basics && draft.model.basics.name;
      conflicts.push({
        url,
        handle,
        name: draftName || "",
        inHistory,
        inBackend
      });
    }
    if (conflicts.length) {
      const proceed = await askBatchRegisteredProfiles(conflicts);
      if (!proceed) {
        setStatus("");
        return;
      }
    }

    await beginProfileScrape(list, { returnTo: (opts && opts.returnTo) || "main" });
  }

  bindHistoryUi({
    hideAllViews,
    setHistoryLayoutMode,
    markLoggedInTab,
    onToast: showToast,
    onStatus: (msg, tone) => {
      setStatus(msg || "", tone === "error" ? "error" : "info");
    },
    onAuthExpired: (msg) => {
      forceLogin(msg || "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
    },
    onOpenReview: async (model, returnTo, opts) => {
      await showReview(model, returnTo, opts);
    },
    onRescan: async (url, opts) => {
      await beginSingleProfileScrape(url, opts);
    },
    onBatchScrape: async (urls, opts) => {
      await startBatchScrapeWithConflicts(urls, opts);
    },
    onEnableSaveDb: () => {
      saveDbBtn.disabled = false;
    }
  });

  // İncelemeden Geri sonrası history, pozisyon detayı veya ana panele döner.
  // Kayıt ve Getir formu kapatmaz.
  // İş adayı inceleme paneli açıksa yalnızca paneli kapatır.
  // Kullanım: yalnızca main.js içinde (rvBackBtns).
  async function leaveReviewToOrigin() {
    if (typeof isJobCandidateReviewPanelOpen === "function" && isJobCandidateReviewPanelOpen()) {
      if (typeof closeJobCandidateReviewPanel === "function") closeJobCandidateReviewPanel();
      return;
    }
    if (reviewReturnTo === "history") {
      await showHistory();
      return;
    }
    if (reviewReturnTo === "jobDetail") {
      const jobId = await getActiveJobId();
      if (jobId) await showJobDetail(jobId);
      else await showJobs();
      return;
    }
    showToast("Aday kaydedildi. Adaylar’dan tekrar açabilirsiniz.", "info");
    await showMain("");
  }

  // Storage’daki scrape durumuna göre progress ekranı gösterir veya error’da origin’e dönüp kırmızı mesaj yazar.
  // Kullanım: yalnızca main.js içinde (chrome.storage.onChanged — scrapeState error geçişi).
  async function applyScrapeState(state) {
    if (!state) return;

    if (state.status === "running") {
      await showScrape(state.message || "Veriler çekiliyor...");
      return;
    }

    saveDbBtn.disabled = false;

    if (state.status === "error") {
      const msg = state.error || state.message || "Tarama başarısız.";
      const returnTo = await getReviewReturnTo();
      if (returnTo === "history") {
        await showHistory();
        setStatus(msg, "error");
      } else {
        await showMain(msg, "error");
      }
    }
  }

  // Popup yeniden açılınca oturumu doğrular ve son kaldığı ekranı (popupView) geri yükler.
  // ENSURE_SCRAPE_HEALTH, batch URL taslağı, history seçimi ve panel draft’ı da restore eder.
  // pendingReview+review açıksa scrape-inbox paneli bilinçli atlanır (form ezilmesin).
  // Kullanım: yalnızca main.js içinde (DOMContentLoaded sonunda bir kez çağrılır).
  async function restoreSession() {
    // Bayat scrapeState.running (SW öldü) varsa background temizlesin.
    await new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "ENSURE_SCRAPE_HEALTH" }, () => {
          void chrome.runtime.lastError;
          resolve();
        });
      } catch (_) {
        resolve();
      }
    });

    const data = await chrome.storage.local.get([
      "accessToken", "refreshToken", "scrapeState", "pendingReview",
      POPUP_VIEW_KEY, REVIEW_RETURN_KEY
    ]);

    if (!data.accessToken) return;

    const sessionState = await ensureValidSession();
    if (sessionState === "expired") {
      forceLogin("Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.");
      return;
    }
    if (sessionState === "offline") {
      hideAllViews();
      loginView.classList.remove("hidden");
      setStatus("Sunucuya erişilemiyor.", "error");
      return;
    }
    if (sessionState === "ok") {
      try {
        await fetchSessionCompany();
      } catch (err) {
        if (handleAuthExpired(err, (msg) => { forceLogin(msg); })) return;
        if (err && err.code === "COMPANY_REQUIRED") {
          forceLogin(err.message);
          return;
        }
        // /api/me/ başarısız → storageUserId yok; sessiz taslak kaybını önle.
        forceLogin(err && err.message
          ? err.message
          : "Oturum bilgisi alınamadı. Lütfen tekrar giriş yapın.");
        return;
      }
    } else {
      const uid = typeof getStorageUserId === "function" ? await getStorageUserId() : null;
      if (!uid) {
        forceLogin("Oturum bilgisi eksik. Lütfen tekrar giriş yapın.");
        return;
      }
    }

    if (typeof restoreBatchUrlDraft === "function") {
      await restoreBatchUrlDraft();
    }
    if (typeof hydrateHistorySelection === "function") {
      await hydrateHistorySelection();
    }

    const state = data.scrapeState;
    if (state?.status === "running") {
      await showScrape(state.message || "Veriler çekiliyor...");
      return;
    }

    saveDbBtn.disabled = false;
    const view = data[POPUP_VIEW_KEY] || "main";
    const stickyError = state?.status === "error"
      ? (state.error || state.message || "Tarama başarısız.")
      : "";
    if (stickyError) {
      await chrome.storage.local.set({
        scrapeState: {
          status: "idle",
          message: "",
          error: null,
          tabId: null,
          updatedAt: Date.now()
        }
      });
    }
    panelDraftRestoreLock = true;
    try {
      const panelDraft = (typeof loadPopupPanelDraft === "function")
        ? await loadPopupPanelDraft()
        : null;

      // Adaylar kartı / popup incelemesi: scrape ready artık ayrı panele gider.
      // pendingReview + view=review açıldıysa scrape-inbox paneli formu ezmesin.
      let openedPendingReview = false;
      if (data.pendingReview && view === "review" && state?.status !== "ready") {
        await showReview(data.pendingReview, await getReviewReturnTo());
        openedPendingReview = true;
      } else if (view === "history") {
        await showHistory();
      } else if (view === "jobs") {
        await showJobs();
      } else if (view === "processes") {
        await showProcesses();
      } else if (view === "processDetail") {
        const handle = await getActiveProcessHandle();
        if (handle) await showProcessDetail(handle);
        else await showProcesses();
      } else if (view === "jobDetail") {
        const jobId = await getActiveJobId();
        if (jobId) await showJobDetail(jobId);
        else await showJobs();
      } else if (view === "scrape") {
        await showMain(stickyError || state?.message || "");
      } else {
        await showMain(stickyError ? stickyError : "");
      }

      if (stickyError) {
        setStatus(stickyError, "error");
      }

      if (typeof applyPopupPanelDraft === "function") {
        await applyPopupPanelDraft(panelDraft);
      }
      // İnceleme (pendingReview) zaten açıksa inbox paneli açma — renderReview’ı ezer.
      if (!openedPendingReview && typeof maybeOpenScrapeReviewPanel === "function") {
        await maybeOpenScrapeReviewPanel();
      }
    } finally {
      panelDraftRestoreLock = false;
    }
  }

  // Background tarama ilerledikçe / bitince popup açıksa anında yansıtılır.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (!changes.scrapeState && !changes.pendingReview && !changes[POPUP_VIEW_KEY]) return;

    chrome.storage.local.get(["accessToken", "scrapeState", "pendingReview"], async (data) => {
      if (!data.accessToken) return;
      if (!loginView.classList.contains("hidden")) return;

      const prev = changes.scrapeState?.oldValue;
      const next = data.scrapeState;

      if (next?.status === "running") {
        await showScrape(next.message || "Veriler çekiliyor...");
        return;
      }

      if (changes.scrapeState && prev?.status === "running" && next?.status === "idle") {
        const msg = next.message || "Tarama iptal edildi.";
        const cancelled = /iptal|kesildi/i.test(msg);
        const returnTo = await getReviewReturnTo();
        showToast(msg, cancelled ? "info" : "success");
        if (returnTo === "history") await showHistory();
        else await showMain("");
        if (typeof maybeOpenScrapeReviewPanel === "function") {
          await maybeOpenScrapeReviewPanel();
        }
        return;
      }

      // Yalnız scrapeState error’a geçince uygula; POPUP_VIEW değişince tekrar showMain yapma.
      if (changes.scrapeState && next?.status === "error") {
        await applyScrapeState(next);
      }
    });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const historyChanged = Object.keys(changes).some((key) =>
      key === HISTORY_KEY || key.indexOf(HISTORY_KEY + ":") === 0
    );
    if (historyChanged) void refreshHistoryDraftHint();
  });

  restoreSession();

  // İncelemeden / sekme değişiminden önce dirty uyarısı sorar; onaylanırsa baseline’a geri alır ve pendingReview temizler.
  // Scrape-review paneli açıksa paneli kapatır ve Adaylar dirty yoluna girmez. false → kullanıcı iptal etti.
  // Kullanım: yalnızca main.js içinde (goAppTab; rvBackBtns; jobs-ui onRequestCloseCandidateReview).
  async function discardReviewIfLeaving() {
    // Scrape paneli teleported #reviewView kullanır; Adaylar dirty yoluna girme.
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) {
      await closeScrapeReviewPanel({ discard: false });
      return true;
    }
    if (reviewView.classList.contains("hidden")) return true;
    if (reviewAutosaveTimer) {
      clearTimeout(reviewAutosaveTimer);
      reviewAutosaveTimer = null;
    }
    const historyId = await getActiveHistoryId();
    if (shouldWarnOnReviewLeave()) {
      const discard = await askDiscardChanges();
      if (!discard) return false;
      if (historyId && reviewBaselineJson) {
        try {
          const baselineModel = JSON.parse(reviewBaselineJson);
          await updateHistoryEntry(historyId, {
            model: baselineModel,
            sentLocalDirty: false
          });
          reviewBackendDirty = false;
        } catch (_) { /* baseline bozuksa dokunma */ }
      }
    }
    await chrome.storage.local.remove(["pendingReview", PENDING_REVIEW_BASELINE_KEY]);
    await chrome.storage.local.set({
      scrapeState: {
        status: "idle",
        message: "",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      }
    });
    return true;
  }

  // Üst appTabs tıklamasında hedef sekmeye geçer; önce discardReviewIfLeaving ile dirty inceleme uyarısı verir.
  // Aynı sekmedeyse no-op; tarama sekmesinde running scrape varsa showScrape açar.
  // Kullanım: yalnızca main.js içinde (appTabs click event handler).
  async function goAppTab(tab) {
    if (tab === "cikis") return;
    if (tab === "tarama" && !mainView.classList.contains("hidden")) return;
    if (tab === "tarama" && !scrapeView.classList.contains("hidden")) return;
    if (tab === "adaylar" && !historyView.classList.contains("hidden")) return;
    const jobsView = document.getElementById("jobsView");
    const processesView = document.getElementById("processesView");
    if (tab === "pozisyonlar" && jobsView && !jobsView.classList.contains("hidden")) return;
    if (tab === "surecler" && processesView && !processesView.classList.contains("hidden")) return;
    if (!(await discardReviewIfLeaving())) return;
    if (tab === "tarama") {
      const data = await chrome.storage.local.get("scrapeState");
      if (data.scrapeState && data.scrapeState.status === "running") {
        await showScrape(data.scrapeState.message || "Veriler çekiliyor...");
        return;
      }
      await showMain("");
      return;
    }
    if (tab === "adaylar") {
      await showHistory();
      return;
    }
    if (tab === "pozisyonlar") {
      await showJobs();
      return;
    }
    if (tab === "surecler") {
      await showProcesses();
    }
  }

  if (appTabs) {
    appTabs.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tab]");
      if (!btn || !appTabs.contains(btn)) return;
      const tab = btn.dataset.tab;
      if (tab === "cikis") return;
      goAppTab(tab);
    });
  }

  loginBtn.addEventListener('click', async () => {
    const email = loginEmail.value.trim();
    const password = loginPass.value.trim();

    if (!email || !password) {
      setStatus("Lütfen e-posta ve şifrenizi girin.", "error");
      return;
    }

    setStatus("Giriş yapılıyor...", "busy");

    try {
      const response = await fetch(apiUrl("/api/jwt/create/"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      if (!response.ok) {
        throw new Error("Giriş başarısız. Lütfen bilgilerinizi kontrol edin.");
      }

      const data = await response.json();

      if (typeof clearPopupSessionStorage === "function") {
        await clearPopupSessionStorage();
      }
      await chrome.storage.local.set({
        accessToken: data.access,
        refreshToken: data.refresh,
        [POPUP_VIEW_KEY]: "main"
      });
      await fetchSessionCompany();
      setStatus("");
      showToast("Giriş başarılı.", "success");
      await showMain("");

    } catch (error) {
      if (error && error.code === "COMPANY_REQUIRED") {
        await chrome.storage.local.remove(["accessToken", "refreshToken", STORAGE_USER_ID_KEY]);
        hideAllViews();
        loginView.classList.remove("hidden");
        setStatus(error.message, "error");
        return;
      }
      // Token yazıldıktan sonra /me/ düşerse yarım oturum bırakma.
      await chrome.storage.local.remove(["accessToken", "refreshToken", STORAGE_USER_ID_KEY]);
      if (error.message.includes('fetch')) {
        setStatus("Bağlantı kurulamadı. Lütfen tekrar deneyin.", "error");
      } else {
        setStatus(error.message, "error");
      }
    }
  });

  logoutBtn.addEventListener('click', async () => {
    const n = typeof countHistoryDrafts === "function" ? await countHistoryDrafts() : 0;
    if (n > 0) {
      const ok = typeof askLogoutDrafts === "function" ? await askLogoutDrafts(n) : true;
      if (!ok) return;
    }
    await forceLogin("Çıkış yapıldı.", { warnDrafts: false });
  });

  // Taramayı background’a devreder; popup kapansa bile GET_DATA + enrich sürer.
  // Geçmişte veya backend deposunda aynı profil varsa önce uyarı / onay sorulur.
  // Lookup AUTH_EXPIRED fırlatırsa Giriş açılır; tarama başlamaz.
  // Kullanım: popup.html #saveDbBtn.
  saveDbBtn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id) {
      setStatus("Aktif sekme bulunamadı.", "error");
      return;
    }

    if (!tab.url || !tab.url.includes("linkedin.com/in/")) {
      setStatus("");
      showSaveDbHint("Lütfen bir LinkedIn kişi profili sekmesinde olun.");
      return;
    }

    const existing = await findHistoryByProfileUrl(tab.url);
    try {
      if (!(await confirmSingleScrapeConflicts(tab.url, existing))) return;
    } catch (err) {
      if (noteScrapeLookupAuth(err)) return;
      throw err;
    }

    await showScrape("Profil verileri çekiliyor...");

    chrome.runtime.sendMessage({ type: "START_SCRAPE", tabId: tab.id }, async (res) => {
      if (chrome.runtime.lastError) {
        await showMain("Arka plan taraması başlatılamadı. Eklentiyi yeniden yükleyin.", "error");
        return;
      }
      if (res && res.ok === false) {
        await showMain(res.error || "Tarama başarısız.", "error");
      }
      // Başarı / iptal: storage.onChanged popup’ı origin’e taşır; form inceleme panelindedir.
    });
  });

  // Profil URL’sinin depo URL kümesinde veya candidates listesinde (handle eşleşmesiyle) olup olmadığını bakar.
  // Kullanım: şu an çağrılmıyor; depo listesi eldeyken handle eşlemesi için durur.
  function urlInDepotSet(url, backendUrls, candidates) {
    const handle = profileHandleKey(url, "");
    if (!handle) return false;
    if (backendUrls) {
      const norm = normalizeProfileUrl(url);
      if (norm && backendUrls.has(norm)) return true;
      for (const saved of backendUrls) {
        if (profileHandleKey(saved, "") === handle) return true;
      }
    }
    if (Array.isArray(candidates)) {
      for (const c of candidates) {
        if (profileHandleKey(c.profile_url, c.linkedin_handle) === handle) return true;
      }
    }
    return false;
  }

  const batchUrlInput = document.getElementById("batchUrlInput");
  const batchAddBtn = document.getElementById("batchAddBtn");
  const batchAddHint = document.getElementById("batchAddHint");
  let batchHintTimer = null;

  // Batch URL ekleme alanında kısa ipucu balonu gösterir; önceki balonu siler, CAPSULE_MS sonra kaybolur.
  // Kullanım: yalnızca main.js içinde (addParsedUrlsToBatch — zaten listede / atlanan link mesajları).
  function showBatchAddHint(message) {
    if (!batchAddHint || !message) return;
    batchAddHint.innerHTML = "";
    if (batchHintTimer) {
      clearTimeout(batchHintTimer);
      batchHintTimer = null;
    }
    const bubble = document.createElement("div");
    bubble.className = "batch-add-hint-bubble";
    bubble.textContent = message;
    batchAddHint.appendChild(bubble);
    playCapsuleIn(bubble);
    batchHintTimer = setTimeout(() => {
      bubble.classList.remove("show");
      bubble.classList.add("hide");
      setTimeout(() => {
        if (bubble.parentNode === batchAddHint) bubble.remove();
      }, 220);
      batchHintTimer = null;
    }, CAPSULE_MS);
  }
  const batchUrlListEl = document.getElementById("batchUrlList");
  const batchUrlEmptyEl = document.getElementById("batchUrlEmpty");
  const batchClearBtn = document.getElementById("batchClearBtn");
  const batchScrapeBtn = document.getElementById("batchScrapeBtn");
  let batchUrls = [];

  // Anlık batch URL listesi + input değerini chrome.storage’a yazar (batchUrlDraftReady değilse no-op).
  // Kullanım: yalnızca main.js içinde (renderBatchUrlList silme; addParsedUrlsToBatch; input; clear; CSV).
  function persistBatchUrlsNow() {
    if (typeof batchUrlDraftReady !== "undefined" && !batchUrlDraftReady) return;
    if (typeof persistBatchUrlDraftState === "function") {
      persistBatchUrlDraftState(batchUrls, batchUrlInput ? batchUrlInput.value : "").catch(() => {});
    }
  }

  // batchUrls dizisinden liste satırlarını çizer; boş uyarı / Temizle / Tara buton durumlarını günceller.
  // Satır silme tıklamasında kendini ve persistBatchUrlsNow’u çağırır.
  // Kullanım: yalnızca main.js içinde (applyBatchUrlDraft, restore fallback, addParsedUrlsToBatch, clear, satır silme).
  function renderBatchUrlList() {
    if (!batchUrlListEl) return;
    batchUrlListEl.innerHTML = "";
    batchUrls.forEach((url, idx) => {
      const row = document.createElement("div");
      row.className = "batch-url-row";
      row.dataset.url = url;
      const text = document.createElement("div");
      text.className = "batch-url-text";
      text.textContent = typeof formatProfileHandle === "function"
        ? (formatProfileHandle(url) || url)
        : url;
      text.title = url;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "hist-del";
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
        renderBatchUrlList();
        persistBatchUrlsNow();
      });
      row.append(text, removeBtn);
      batchUrlListEl.appendChild(row);
    });
    if (batchUrlEmptyEl) {
      batchUrlEmptyEl.classList.toggle("hidden", batchUrls.length > 0);
    }
    if (batchClearBtn) batchClearBtn.classList.toggle("hidden", batchUrls.length < 1);
    if (batchScrapeBtn) batchScrapeBtn.disabled = !batchUrls.length;
  }

  // Storage’dan gelen batch URL taslağını (urls + input) DOM / batchUrls belleğine uygular ve listeyi çizer.
  // Kullanım: registerBatchUrlDraftUi’ye callback olarak verilir (history.js restoreBatchUrlDraft yolu); doğrudan çağrı yok.
  function applyBatchUrlDraft(state) {
    const next = state && typeof state === "object" && !Array.isArray(state)
      ? state
      : { urls: Array.isArray(state) ? state : [], input: "" };
    batchUrls = (Array.isArray(next.urls) ? next.urls : []).filter(Boolean);
    if (batchUrlInput && typeof next.input === "string") {
      batchUrlInput.value = next.input;
    }
    renderBatchUrlList();
  }

  // Mevcut batch URL listesi ve input değerinin anlık kopyasını döner (storage’a yazmak için).
  // Kullanım: registerBatchUrlDraftUi’ye callback olarak verilir (history.js persist yolu); doğrudan çağrı yok.
  function snapshotBatchUrlDraft() {
    return {
      urls: batchUrls.slice(),
      input: batchUrlInput ? batchUrlInput.value : ""
    };
  }

  if (typeof registerBatchUrlDraftUi === "function") {
    registerBatchUrlDraftUi(applyBatchUrlDraft, snapshotBatchUrlDraft);
  }
  if (typeof restoreBatchUrlDraft === "function") {
    void restoreBatchUrlDraft();
  } else {
    renderBatchUrlList();
  }

  // parseLinkedIn* çıktısındaki geçerli URL’leri batch listesine ekler; handle tekrarı varsa atlar ve ipucu gösterir.
  // opts.fromCsv: CSV yolu mesaj metinlerini değiştirir. { added, skipped } döner.
  // Kullanım: yalnızca main.js içinde (addBatchUrlFromInput; addBatchUrlsFromCsvFile).
  function addParsedUrlsToBatch(parsed, opts) {
    const fromCsv = !!(opts && opts.fromCsv);
    if (!parsed.urls.length) {
      setStatus(fromCsv
        ? (parsed.invalid.length
          ? "CSV’de geçerli LinkedIn profil linki bulunamadı."
          : "CSV boş veya okunamadı.")
        : (parsed.invalid.length
          ? "Geçerli LinkedIn profil linki yazın."
          : "Eklemek için bir profil linki yazın."), "error");
      return { added: 0, skipped: 0 };
    }
    let added = 0;
    let skipped = 0;
    const seen = new Set(batchUrls.map((u) => profileHandleKey(u, "")));
    parsed.urls.forEach((url) => {
      const key = profileHandleKey(url, "");
      if (!key || seen.has(key)) {
        skipped += 1;
        return;
      }
      seen.add(key);
      batchUrls.push(url);
      added += 1;
    });
    if (added) {
      if (!fromCsv && batchUrlInput) batchUrlInput.value = "";
      renderBatchUrlList();
      persistBatchUrlsNow();
      setStatus(added === 1
        ? (fromCsv ? "CSV’den 1 link eklendi." : "Link listeye eklendi.")
        : (fromCsv ? ("CSV’den " + added + " link eklendi.") : (added + " link listeye eklendi.")), "info");
      if (skipped) {
        showBatchAddHint(skipped === 1
          ? "1 link zaten listede, atlandı."
          : skipped + " link zaten listede, atlandı.");
      }
    } else {
      showBatchAddHint(fromCsv
        ? "CSV’deki profiller zaten listede."
        : "Bu profil zaten listede.");
    }
    if (parsed.invalid.length && added) {
      showToast(parsed.invalid.length + " satır geçersiz, atlandı.", "info");
    }
    return { added, skipped };
  }

  // batchUrlInput metnini parse edip addParsedUrlsToBatch ile listeye ekler.
  // Kullanım: yalnızca main.js içinde (batchAddBtn click; Enter tuşu).
  function addBatchUrlFromInput() {
    if (!batchUrlInput) return;
    const parsed = typeof parseLinkedInProfileInputs === "function"
      ? parseLinkedInProfileInputs(batchUrlInput.value)
      : { urls: [], invalid: [] };
    addParsedUrlsToBatch(parsed, { fromCsv: false });
  }

  // .csv / .txt dosyasını okuyup LinkedIn profil linklerini parse eder ve batch listesine ekler.
  // Kullanım: yalnızca main.js içinde (batchCsvInput change handler).
  async function addBatchUrlsFromCsvFile(file) {
    if (!file) return;
    const name = String(file.name || "").toLowerCase();
    if (name && !/\.(csv|txt)$/i.test(name) && file.type && !/csv|text\/plain|text\/csv/i.test(file.type)) {
      setStatus("Yalnızca .csv veya .txt dosyası yükleyin.", "error");
      return;
    }
    let text = "";
    try {
      text = await file.text();
    } catch (_) {
      setStatus("CSV okunamadı.", "error");
      return;
    }
    const parsed = typeof parseLinkedInCsvText === "function"
      ? parseLinkedInCsvText(text)
      : (typeof parseLinkedInProfileInputs === "function"
        ? parseLinkedInProfileInputs(text)
        : { urls: [], invalid: [] });
    addParsedUrlsToBatch(parsed, { fromCsv: true });
  }

  if (batchAddBtn) {
    batchAddBtn.addEventListener("click", addBatchUrlFromInput);
  }
  const batchCsvInput = document.getElementById("batchCsvInput");
  const batchCsvBtn = document.getElementById("batchCsvBtn");
  if (batchCsvBtn && batchCsvInput) {
    batchCsvBtn.addEventListener("click", () => batchCsvInput.click());
    batchCsvInput.addEventListener("change", async () => {
      const file = batchCsvInput.files && batchCsvInput.files[0];
      batchCsvInput.value = "";
      await addBatchUrlsFromCsvFile(file);
    });
  }
  if (batchUrlInput) {
    batchUrlInput.addEventListener("input", () => {
      persistBatchUrlsNow();
    });
    batchUrlInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addBatchUrlFromInput();
      }
    });
  }
  if (batchClearBtn) {
    batchClearBtn.addEventListener("click", () => {
      if (!batchUrls.length) return;
      batchUrls = [];
      renderBatchUrlList();
      persistBatchUrlsNow();
      setStatus("Liste temizlendi.", "info");
    });
  }
  if (batchScrapeBtn) {
    batchScrapeBtn.addEventListener("click", async () => {
      await startBatchScrapeWithConflicts(batchUrls.slice(), { returnTo: "main" });
    });
  }

  scrapeCancelBtn.addEventListener('click', () => {
    scrapeCancelBtn.disabled = true;
    scrapeCancelBtn.textContent = "İptal ediliyor...";
    scrapeProgressMsg.textContent = "İptal ediliyor...";
    chrome.runtime.sendMessage({ type: "CANCEL_SCRAPE" }, () => {
      if (chrome.runtime.lastError) {
        scrapeCancelBtn.disabled = false;
        scrapeCancelBtn.textContent = "Taramayı İptal Et";
        setStatus("İptal isteği gönderilemedi.", "error");
      }
    });
  });

  // ---- Review form controls ----
  let reviewAutosaveTimer = null;

  // Formun anlık halini pendingReview ve aktif geçmiş kaydına yazar.
  // Gönderilmiş kayıtta sentLocalDirty bayrağını da (oturum dirty veya baseline farkı) günceller.
  // Kullanım: yalnızca main.js içinde (scheduleReviewAutosave; visibilitychange flush).
  async function persistReviewDraft() {
    if (reviewView.classList.contains("hidden") || reviewSaveBusy) return;
    const model = snapshotFormToModel();
    const historyId = await getActiveHistoryId();
    await chrome.storage.local.set({ pendingReview: model });
    if (historyId) {
      const patch = { model };
      if (reviewSaveMode === "sent") {
        // Form↔lastSent stringify değil; oturum dirty veya önceki bayrak.
        patch.sentLocalDirty =
          reviewBackendDirty ||
          JSON.stringify(model) !== reviewBaselineJson;
      }
      await updateHistoryEntry(historyId, patch);
    }
  }

  // Yazarken her tuşta storage’a gitmesin diye 250 ms debounce ile persistReviewDraft zamanlar.
  // Kullanım: yalnızca main.js içinde (reviewView input/change/click; yetenek/eğitim/deneyim/dil ekleme).
  function scheduleReviewAutosave() {
    if (reviewAutosaveTimer) clearTimeout(reviewAutosaveTimer);
    reviewAutosaveTimer = setTimeout(() => {
      persistReviewDraft().catch((err) => console.warn("review autosave", err));
    }, 250);
  }

  // Popup kapanırken bekleyen debounce kaçmasın.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return;
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) return;
    if (reviewView.classList.contains("hidden")) return;
    if (reviewAutosaveTimer) {
      clearTimeout(reviewAutosaveTimer);
      reviewAutosaveTimer = null;
    }
    void persistReviewDraft();
  });

  // Input’taki yetenek adını rozet olarak ekler, alanı temizler ve taslağı/dirty durumunu günceller.
  const addSkillFromInput = () => {
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) return;
    addSkillBadge(rvSkillInput.value);
    rvSkillInput.value = "";
    rvSkillInput.focus();
    scheduleReviewAutosave();
    syncReviewDirtyState();
  };
  rvAddSkill.addEventListener('click', addSkillFromInput);
  rvSkillInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addSkillFromInput(); }
  });
  rvAddEdu.addEventListener('click', () => {
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) return;
    addEducationCard();
    scheduleReviewAutosave();
    syncReviewDirtyState();
  });
  rvAddExp.addEventListener('click', () => {
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) return;
    addExperienceCard();
    scheduleReviewAutosave();
    syncReviewDirtyState();
  });
  rvAddLang.addEventListener('click', () => {
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) return;
    addLanguageCard();
    scheduleReviewAutosave();
    syncReviewDirtyState();
  });

  // Gönderilmiş kayıtta form değişince “Değişiklikleri Kaydet” aktif olur.
  // Popup kapanınca kayıp olmasın diye pendingReview + history model debounce yazılır.
  reviewView.addEventListener("input", () => {
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) return;
    syncReviewDirtyState();
    scheduleReviewAutosave();
  });
  reviewView.addEventListener("change", () => {
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) return;
    syncReviewDirtyState();
    scheduleReviewAutosave();
  });
  reviewView.addEventListener("click", () => {
    if (typeof isScrapeReviewPanelOpen === "function" && isScrapeReviewPanelOpen()) return;
    queueMicrotask(() => {
      syncReviewDirtyState();
      scheduleReviewAutosave();
    });
  });

  rvBackBtns.forEach((rvBackBtn) => {
    rvBackBtn.addEventListener('click', async () => {
      if (!(await discardReviewIfLeaving())) return;
      await leaveReviewToOrigin();
    });
  });

  if (rvFetchDepotBtn) {
    rvFetchDepotBtn.addEventListener("click", async () => {
      if (reviewSaveMode === "sent" || rvFetchDepotBtn.classList.contains("hidden")) return;
      if (reviewSaveBusy) return;

      const snap = snapshotFormToModel();
      const profileUrl = (snap && snap.profileUrl) || "";
      const name = (snap && snap.basics && snap.basics.name) || "";
      if (!profileUrl) {
        setStatus("Profil URL’si yok; kayıt getirilemedi.", "error");
        return;
      }
      const proceed = await askFetchDepotRecord(name, profileUrl);
      if (!proceed) return;

      if (reviewAutosaveTimer) {
        clearTimeout(reviewAutosaveTimer);
        reviewAutosaveTimer = null;
      }

      setStatus("Şirket kaydı getiriliyor...", "busy");
      reviewSaveBusy = true;
      rvSaveBtn.disabled = true;
      rvFetchDepotBtn.disabled = true;

      try {
        const model = await fetchDepotReviewModel(profileUrl);
        if (model.scrapeId || model.candidateId) {
          delete model.scrapeId;
          delete model.candidateId;
        }
        const historyId = await getActiveHistoryId();
        if (historyId && !isCompanyHistoryId(historyId)) {
          await removeHistoryEntry(historyId);
        }
        const handle = profileHandleKey(profileUrl || model.profileUrl, "");
        const companyId = companyHistoryId(handle);
        await setActiveHistoryId(companyId);
        await chrome.storage.local.set({ pendingReview: model });
        await showReview(model, "history", { resetBaseline: true });
        showToast("Depodaki kayıt listenize alındı. Taslak silindi.", "success");
        setStatus("");
      } catch (error) {
        if (handleAuthExpired(error, (msg) => { forceLogin(msg); })) return;
        setStatus("Kayıt getirilemedi: " + (error.message || error), "error");
      } finally {
        reviewSaveBusy = false;
        rvFetchDepotBtn.disabled = false;
        if (reviewSaveMode === "sent") syncReviewDirtyState();
        else rvSaveBtn.disabled = false;
      }
    });
  }

  // Formdan payload toplar, saveCandidate ile backend’e kaydeder.
  // Taslakta önce URL check_only; EMPLOYEE_EXISTS overlay, üzerine yazınca override:true.
  // Taslak başarıda yerel taslak silinir; form açık kalır ve gönderilmiş kayda döner.
  // Gönderilmiş başarıda form açık kalır; baseline ve pendingReview yenilenir, Kaydet kapanır.
  // Başarısızlıkta yalnızca “Kaydetme başarısız: …” kapsülü çıkar.
  rvSaveBtn.addEventListener('click', async () => {
    if (reviewSaveMode === "sent" && rvSaveBtn.disabled) return;

    if (reviewAutosaveTimer) {
      clearTimeout(reviewAutosaveTimer);
      reviewAutosaveTimer = null;
    }

    const payload = collectPayloadFromForm();

    if (!payload.basics.name || !payload.basics.email) {
      setStatus("Ad ve e-posta zorunludur.", "error");
      return;
    }

    setStatus("Kaydediliyor...", "busy");
    reviewSaveBusy = true;
    rvSaveBtn.disabled = true;

    try {
      const result = await saveCandidate(
        payload,
        (msg) => {
          setStatus(msg, "busy");
        },
        { override: reviewSaveMode === "sent" }
      );

      if (result.cancelled) {
        setStatus("");
        showToast("Kaydetme iptal edildi. Mevcut kayıt korundu.", "info");
        return;
      }

      const historyId = await getActiveHistoryId();
      const modelSnap = snapshotFormToModel();
      const stayOnForm = reviewSaveMode === "sent";

      reviewBackendDirty = false;
      reviewBaselineJson = JSON.stringify(modelSnap);
      reviewBaselineLocked = false;

      if (stayOnForm) {
        await persistPendingReviewBaseline(reviewBaselineJson);
        await chrome.storage.local.set({ pendingReview: modelSnap });
        if (historyId) {
          await updateHistoryEntry(historyId, {
            model: modelSnap,
            sentLocalDirty: false
          });
        }
        showToast("Değişiklikler şirket deposuna kaydedildi.", "success");
        setStatus("");
        return;
      }

      if (historyId && !isCompanyHistoryId(historyId)) {
        await removeHistoryEntry(historyId);
      }
      const handle = profileHandleKey((modelSnap && modelSnap.profileUrl) || "", "");
      await setActiveHistoryId(companyHistoryId(handle));
      await chrome.storage.local.set({ pendingReview: modelSnap });
      await chrome.storage.local.set({
        scrapeState: {
          status: "idle",
          message: "",
          error: null,
          tabId: null,
          updatedAt: Date.now()
        }
      });
      await showReview(modelSnap, reviewReturnTo || "history", { resetBaseline: true });
      showToast("Aday şirket deposuna kaydedildi.", "success");
      setStatus("");
      return;
    } catch (error) {
      console.error(error);
      if (error.message.includes("Oturumunuzun süresi doldu") || error.message.includes("giriş yapın")) {
        forceLogin(error.message);
        return;
      }
      setStatus("Kaydetme başarısız: " + error.message, "error");
    } finally {
      reviewSaveBusy = false;
      if (reviewSaveMode === "sent") syncReviewDirtyState();
      else rvSaveBtn.disabled = false;
    }
  });
});
