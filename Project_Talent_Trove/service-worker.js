// Popup kapansa bile tarama sürsün diye scrape orkestrasyonu burada çalışır.
// İlerleme ve sonuç chrome.storage.local’a yazılır; popup açılınca oradan okur.
importScripts(
  "popup/tabs.js",
  "popup/enrich.js",
  "popup/form-model.js",
  "popup/profile-url.js",
  "popup/nav-state.js",
  "popup/history.js",
  "popup/scrape-inbox.js"
);

const SCRAPE_STATE_KEY = "scrapeState";
const PENDING_REVIEW_KEY = "pendingReview";

let scrapeInFlight = false;
let scrapeCancelRequested = false;

// Kullanıcı taramayı iptal ettiğinde fırlatılan özel hata. runScrape bunu “iptal” olarak ayırır, error saymaz.
function ScrapeCancelledError() {
  const err = new Error("SCRAPE_CANCELLED");
  err.name = "ScrapeCancelledError";
  return err;
}

// İptal bayrağı kalkmışsa ScrapeCancelledError fırlatır. Enrich adımları arasında çağrılır.
async function assertNotCancelled() {
  if (scrapeCancelRequested) throw ScrapeCancelledError();
}

// Storage’a tarama durumu yazar (running / ready / error / idle).
async function setScrapeState(partial) {
  const cur = (await chrome.storage.local.get(SCRAPE_STATE_KEY))[SCRAPE_STATE_KEY] || {};
  const next = {
    status: "idle",
    message: "",
    error: null,
    tabId: null,
    ...cur,
    ...partial,
    updatedAt: Date.now()
  };
  await chrome.storage.local.set({ [SCRAPE_STATE_KEY]: next });
  return next;
}

// İptal / hata sonrası yarım veriyi storage’dan temizler (geçmişe yazılmamış olmalı).
async function clearScrapeArtifacts() {
  await chrome.storage.local.remove([PENDING_REVIEW_KEY, ACTIVE_HISTORY_ID_KEY]);
}

async function returnViewAfterScrape(returnTo) {
  return returnTo === "history" ? "history" : "main";
}

// Tarama bitince inceleme yalnızca popup içi panelde açılır (chrome.windows yok).
async function finishScrapeIntoReviewPanel(opts) {
  const returnTo = await returnViewAfterScrape(opts && opts.returnTo);
  const inbox = await getScrapeInbox();
  const n = inbox.items.length;
  const message = (opts && opts.message)
    || (n ? "Aday inceleme paneli hazır." : ((opts && opts.emptyMessage) || "Tarama bitti."));
  const next = await setScrapeState({
    status: "idle",
    mode: (opts && opts.mode) || "single",
    message,
    error: null,
    tabId: null
  });
  await chrome.storage.local.remove([PENDING_REVIEW_KEY, ACTIVE_HISTORY_ID_KEY]);
  await chrome.storage.local.set({
    [POPUP_VIEW_KEY]: returnTo,
    [REVIEW_RETURN_KEY]: returnTo
  });
  if (n) await markScrapeReviewPanelOpen(true);
  return { state: next };
}

// Eski ready + pendingReview (popup inceleme) kuyruğa taşınır.
async function migrateLegacyReadyReviewToInbox() {
  const data = await chrome.storage.local.get([SCRAPE_STATE_KEY, PENDING_REVIEW_KEY, REVIEW_RETURN_KEY]);
  const state = data[SCRAPE_STATE_KEY];
  if (!state || state.status !== "ready" || !data[PENDING_REVIEW_KEY]) return false;
  const inbox = await getScrapeInbox();
  if (!inbox.items.length) {
    await pushScrapeInboxItem(data[PENDING_REVIEW_KEY]);
  }
  await finishScrapeIntoReviewPanel({
    returnTo: data[REVIEW_RETURN_KEY] || "main",
    mode: state.mode || "single",
    message: "Aday inceleme paneli hazır."
  });
  return true;
}

// SW yeniden doğunca scrapeInFlight kaybolur; storage’da "running" kalırsa popup kilitlenir.
// Yarım kalan kuyruk varsa inceleme paneli bayrağı açılır; yoksa idle.
async function recoverStaleScrapeIfNeeded(opts) {
  const quiet = !!(opts && opts.quiet);
  if (scrapeInFlight) return { recovered: false, state: null };

  await migrateLegacyReadyReviewToInbox().catch(() => { /* yoksay */ });

  const data = await chrome.storage.local.get([
    SCRAPE_STATE_KEY,
    POPUP_VIEW_KEY,
    REVIEW_RETURN_KEY
  ]);
  const state = data[SCRAPE_STATE_KEY];
  if (!state || state.status !== "running") {
    return { recovered: false, state: state || null };
  }

  scrapeCancelRequested = false;

  const isBatch = state.mode === "batch";
  const returnTo = await returnViewAfterScrape(data[REVIEW_RETURN_KEY]);
  const inbox = await getScrapeInbox();
  if (inbox.items.length) {
    const finished = await finishScrapeIntoReviewPanel({
      returnTo,
      mode: isBatch ? "batch" : (state.mode || "single"),
      message: quiet
        ? "Tarama iptal edildi. İnceleme paneli açık."
        : "Tarama kesildi. Taranan adaylar inceleme panelinde."
    });
    return { recovered: true, state: finished.state };
  }

  const message = quiet
    ? "Tarama iptal edildi."
    : "Tarama kesildi. Tekrar deneyebilirsiniz.";
  const next = await setScrapeState({
    status: "idle",
    mode: isBatch ? "batch" : (state.mode || "single"),
    message,
    error: null,
    tabId: null
  });
  await chrome.storage.local.set({ [POPUP_VIEW_KEY]: returnTo });
  return { recovered: true, state: next };
}

// SW uyanır uyanmaz bayat "running" varsa temizle.
recoverStaleScrapeIfNeeded().catch(() => { /* yoksay */ });

function profilePathHandle(url) {
  const m = String(url || "").match(/\/in\/([^/?#]+)/i);
  return m ? m[1].replace(/\/+$/, "") : "";
}

function decodeHandleLabel(handle) {
  try {
    return decodeURIComponent(handle || "");
  } catch (_) {
    return handle || "";
  }
}

// Açık profil sekmesinde GET_DATA + details enrich; sonucu inceleme kuyruğuna ekler (taslak yazılmaz).
async function scrapeLoadedProfile(tabId, onStatus, opts) {
  await assertNotCancelled();
  let res = null;
  // Navigasyon / SPA geçişinde content script kısa süre yok olabilir; birkaç kez dene.
  for (let i = 0; i < 12; i++) {
    await assertNotCancelled();
    res = await sendMessagePromise(tabId, { type: "GET_DATA" });
    if (res) break;
    await delay(500);
  }
  await assertNotCancelled();

  if (!res) {
    throw new Error("Bu sayfada çalışmıyor. LinkedIn profil sayfasında mısın?");
  }
  if (!res.ok) {
    throw new Error(res.error || "Veri çekilirken bir hata oldu.");
  }

  let profileData = res.data;
  const profileUrl = profileData.profileUrl || null;

  profileData = await enrichFromDetailPages(
    tabId,
    profileData,
    async (msg) => {
      if (onStatus) await onStatus(msg);
    },
    assertNotCancelled
  );

  await assertNotCancelled();
  const model = buildFormModel(profileData);
  const inboxItem = await pushScrapeInboxItem(model, {
    activate: !!(opts && opts.activate)
  });
  return { model, inboxItem, profileUrl };
}

async function statusForTab(tabId, message, extra) {
  await setScrapeState(Object.assign({
    status: "running",
    message,
    error: null,
    tabId
  }, extra || {}));
}

// Hedef /in/{handle} sayfası ve content script hazır olana kadar bekler.
// Tek PING yetmez (SPA geçişinde eski sayfa yanıltabilir); iki ardışık eşleşme ister.
async function waitForHandleOnTab(tabId, handle) {
  const want = profileHandleKey(
    handle ? ("https://www.linkedin.com/in/" + handle) : "",
    handle || ""
  );
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    await assertNotCancelled();
    const r = await sendMessagePromise(tabId, { type: "PING" });
    const href = r && r.href;
    if (r && r.ok && href) {
      const got = profileHandleKey(href, "");
      if (want ? got === want : !!got) {
        streak += 1;
        if (streak >= 2) return true;
      } else {
        streak = 0;
      }
    } else {
      streak = 0;
    }
    await delay(500);
  }
  return false;
}

// LinkedIn sekmesinde GET_DATA + details enrich çalıştırır; formu storage’a koyar.
// url verilirse önce o profile gider, handle yüklenene kadar bekler, sonra tarar.
async function runScrape(tabId, opts) {
  if (scrapeInFlight) {
    throw new Error("Zaten bir tarama sürüyor.");
  }
  scrapeInFlight = true;
  scrapeCancelRequested = false;
  let profileUrl = null;
  const targetUrl = opts && opts.url;
  const returnTo = (opts && opts.returnTo) === "history" ? "history" : "main";

  try {
    await chrome.storage.local.set({
      [POPUP_VIEW_KEY]: "scrape",
      [REVIEW_RETURN_KEY]: returnTo
    });

    if (targetUrl) {
      await statusForTab(tabId, "Profil açılıyor...", { mode: "single" });
      let sameHandle = false;
      try {
        const tab = await chrome.tabs.get(tabId);
        sameHandle = profileHandleKey(tab.url || "", "") === profileHandleKey(targetUrl, "");
      } catch (_) { /* yoksay */ }
      if (sameHandle) {
        await new Promise((resolve) => {
          try { chrome.tabs.reload(tabId, () => resolve()); }
          catch (_) { resolve(); }
        });
      } else {
        await navigateTab(tabId, targetUrl);
      }
      const handle = profilePathHandle(targetUrl);
      const ready = await waitForHandleOnTab(tabId, handle);
      if (!ready) throw new Error("Profil yüklenemedi.");
    }

    await statusForTab(tabId, "Profil verileri çekiliyor...", { mode: "single" });

    const result = await scrapeLoadedProfile(tabId, async (msg) => {
      await statusForTab(tabId, msg, { mode: "single" });
    }, { activate: true });
    profileUrl = result.profileUrl;

    await chrome.storage.local.set({ [REVIEW_RETURN_KEY]: returnTo });
    await finishScrapeIntoReviewPanel({
      returnTo,
      mode: "single",
      message: "Aday inceleme paneli hazır."
    });
  } catch (err) {
    const cancelled = err?.name === "ScrapeCancelledError" || err?.message === "SCRAPE_CANCELLED";

    if (profileUrl && tabId) {
      try {
        await navigateTab(tabId, profileUrl);
      } catch (_) { /* yoksay */ }
    }

    await clearScrapeArtifacts();

    if (cancelled) {
      await setScrapeState({
        status: "idle",
        mode: "single",
        message: "Tarama iptal edildi.",
        error: null,
        tabId: null
      });
      await chrome.storage.local.set({ [POPUP_VIEW_KEY]: returnTo });
      return { cancelled: true };
    }

    const message = err?.message || String(err);
    await setScrapeState({
      status: "error",
      mode: "single",
      message,
      error: message,
      tabId
    });
    await chrome.storage.local.set({ [POPUP_VIEW_KEY]: returnTo });
    throw err;
  } finally {
    scrapeInFlight = false;
    scrapeCancelRequested = false;
  }
}

// URL listesini tek sekmede sırayla tarar; başarılı profiller inceleme paneline düşer.
async function runBatchScrape(tabId, urls, opts) {
  if (scrapeInFlight) {
    throw new Error("Zaten bir tarama sürüyor.");
  }
  const list = (urls || []).filter(Boolean);
  if (!list.length) {
    throw new Error("Taranacak profil yok.");
  }
  scrapeInFlight = true;
  scrapeCancelRequested = false;
  let ok = 0;
  let fail = 0;
  let lastFailMsg = "";
  const returnTo = await returnViewAfterScrape(opts && opts.returnTo);

  try {
    await chrome.storage.local.remove([PENDING_REVIEW_KEY, ACTIVE_HISTORY_ID_KEY]);
    await chrome.storage.local.set({
      [POPUP_VIEW_KEY]: "scrape",
      [REVIEW_RETURN_KEY]: returnTo
    });
    for (let i = 0; i < list.length; i++) {
      await assertNotCancelled();
      const url = list[i];
      const handle = profilePathHandle(url);
      const label = decodeHandleLabel(handle);
      const prefix = (i + 1) + " / " + list.length;
      await statusForTab(tabId, prefix + " taranıyor: /" + label, { mode: "batch" });
      try {
        await navigateTab(tabId, url);
        const ready = await waitForHandleOnTab(tabId, handle);
        if (!ready) throw new Error("Profil yüklenemedi.");
        await scrapeLoadedProfile(tabId, async (msg) => {
          await statusForTab(tabId, prefix + " — " + msg, { mode: "batch" });
        });
        ok += 1;
      } catch (err) {
        const cancelled = err?.name === "ScrapeCancelledError" || err?.message === "SCRAPE_CANCELLED";
        if (cancelled) throw err;
        fail += 1;
        lastFailMsg = err?.message || String(err);
      }
      if (i < list.length - 1) {
        await assertNotCancelled();
        await delay(1000);
      }
    }

    const parts = [];
    if (ok === 1) parts.push("1 aday inceleme paneline eklendi");
    else if (ok > 1) parts.push(ok + " aday inceleme paneline eklendi");
    else parts.push("Taranan aday olmadı");
    if (fail) {
      parts.push(fail === 1 ? "1 profil alınamadı" : fail + " profil alınamadı");
      if (lastFailMsg) parts.push("Son hata: " + lastFailMsg);
    }
    const message = parts.join(". ") + ".";
    await finishScrapeIntoReviewPanel({
      returnTo,
      mode: "batch",
      message,
      emptyMessage: message
    });
    return { cancelled: false, ok, fail, message };
  } catch (err) {
    const cancelled = err?.name === "ScrapeCancelledError" || err?.message === "SCRAPE_CANCELLED";
    if (cancelled) {
      const inbox = await getScrapeInbox();
      const n = inbox.items.length;
      const message = n
        ? ("Tarama iptal edildi. " + n + (n === 1 ? " aday inceleme panelinde." : " aday inceleme panelinde."))
        : "Tarama iptal edildi.";
      await finishScrapeIntoReviewPanel({
        returnTo,
        mode: "batch",
        message,
        emptyMessage: message
      });
      return { cancelled: true, ok, fail, message };
    }
    const message = err?.message || String(err);
    await setScrapeState({
      status: "error",
      mode: "batch",
      message,
      error: message,
      tabId
    });
    await chrome.storage.local.set({ [POPUP_VIEW_KEY]: returnTo });
    throw err;
  } finally {
    scrapeInFlight = false;
    scrapeCancelRequested = false;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  // Popup açılınca / restore öncesi: bayat running varsa temizle.
  if (msg?.type === "ENSURE_SCRAPE_HEALTH") {
    recoverStaleScrapeIfNeeded()
      .then((result) => {
        try {
          sendResponse({ ok: true, recovered: !!result.recovered, scrapeState: result.state });
        } catch (_) { /* port kapalı */ }
      })
      .catch((err) => {
        try {
          sendResponse({ ok: false, error: err?.message || String(err) });
        } catch (_) { /* port kapalı */ }
      });
    return true;
  }

  // Popup: aktif sekmede taramayı başlat (popup kapanınca da devam eder).
  if (msg?.type === "START_SCRAPE") {
    const tabId = msg.tabId;
    if (!tabId) {
      sendResponse({ ok: false, error: "Aktif sekme bulunamadı." });
      return false;
    }
    recoverStaleScrapeIfNeeded()
      .then(() => runScrape(tabId, { url: msg.url, returnTo: msg.returnTo }))
      .then((result) => {
        try {
          sendResponse({ ok: true, cancelled: !!(result && result.cancelled) });
        } catch (_) { /* port kapalı */ }
      })
      .catch((err) => {
        try { sendResponse({ ok: false, error: err?.message || String(err) }); } catch (_) { /* port kapalı */ }
      });
    return true;
  }

  if (msg?.type === "START_BATCH_SCRAPE") {
    const tabId = msg.tabId;
    const urls = Array.isArray(msg.urls) ? msg.urls : [];
    if (!tabId) {
      sendResponse({ ok: false, error: "Aktif sekme bulunamadı." });
      return false;
    }
    recoverStaleScrapeIfNeeded()
      .then(() => runBatchScrape(tabId, urls, { returnTo: msg.returnTo }))
      .then((result) => {
        try {
          sendResponse({
            ok: true,
            cancelled: !!(result && result.cancelled),
            message: (result && result.message) || ""
          });
        } catch (_) { /* port kapalı */ }
      })
      .catch((err) => {
        try { sendResponse({ ok: false, error: err?.message || String(err) }); } catch (_) { /* port kapalı */ }
      });
    return true;
  }

  // Popup: süren taramayı iptal et; runScrape checkpoint’lerde durur, veri yazılmaz.
  // Canlı iş yoksa (SW öldü) hemen idle’a çek — “İptal ediliyor...” kilidi olmasın.
  if (msg?.type === "CANCEL_SCRAPE") {
    if (!scrapeInFlight) {
      recoverStaleScrapeIfNeeded({ quiet: true })
        .then(async (result) => {
          if (!result.recovered) {
            const data = await chrome.storage.local.get(REVIEW_RETURN_KEY);
            const returnTo = data[REVIEW_RETURN_KEY] === "history" ? "history" : "main";
            await setScrapeState({
              status: "idle",
              message: "Tarama iptal edildi.",
              error: null,
              tabId: null
            });
            await chrome.storage.local.set({ [POPUP_VIEW_KEY]: returnTo });
          }
          try { sendResponse({ ok: true, recovered: true }); } catch (_) { /* port kapalı */ }
        })
        .catch(() => {
          try { sendResponse({ ok: false }); } catch (_) { /* port kapalı */ }
        });
      return true;
    }

    scrapeCancelRequested = true;
    setScrapeState({
      status: "running",
      message: "İptal ediliyor..."
    }).then(() => {
      try { sendResponse({ ok: true }); } catch (_) { /* port kapalı */ }
    });
    return true;
  }

  return false;
});
