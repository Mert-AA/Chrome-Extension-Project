// =============================================================================
// scrape-inbox.js — Tarama sonrası inceleme kuyruğu (storage)
// =============================================================================
// Başarılı taranan profilleri chrome.storage.local scrapeInbox içinde tutar.
// İnceleme chrome.windows ile ayrı pencere değil; popup içi scrape-review-panel
// bu kuyruğu okur. Service-worker tarama bitince push eder.
//
// İçerik / görev:
// - normalize / get / set scrapeInbox; emptyScrapeInbox.
// - mutateScrapeInbox: aynı bağlamda RMW sırası + çapraz yazımda yeniden dene.
// - pushScrapeInboxItem: aynı URL varsa üzerine yazar (sessiz replace).
// - update / remove / setActive / discard / markScrapeReviewPanelOpen.
// - scrapeReviewKeptAny: bu kuyrukta en az bir taslak veya depo kaydı oldu mu.
// - scrapeInboxItemFromModel / scrapeInboxItemLabel / scrapeInboxSnapshot.
//
// history.js (newHistoryId, normalizeProfileUrl, formatProfileHandle, cloneModel)
// yüklendikten sonra gelmelidir. UI buradadır değil (scrape-review-panel.js).
// =============================================================================
// Tarama sonrası inceleme kuyruğu. Popup içi geniş panelde tutulur; chrome.windows kullanılmaz.
const SCRAPE_INBOX_KEY = "scrapeInbox";
const SCRAPE_REVIEW_KEPT_KEY = "scrapeReviewKeptAny";

// Aynı JS bağlamında (popup veya SW) eşzamanlı RMW’yi sıraya alır.
let scrapeInboxChain = Promise.resolve();

// Boş / sıfırlanmış scrapeInbox yapısını döner (activeId, open, items).
// Kullanım: scrape-inbox.js (normalize, mutate boşaltma, discard, remove son öğe).
function emptyScrapeInbox() {
  return {
    activeId: null,
    open: false,
    items: []
  };
}

// Storage’dan gelen ham scrapeInbox’ı güvenli şekle çevirir.
// Geçersiz activeId’yi düzeltir; open yalnızca öğe varken true kalır.
// Kullanım: scrape-inbox.js (get/set/mutate/snapshot), scrape-review-panel.js.
function normalizeScrapeInbox(raw) {
  const base = emptyScrapeInbox();
  if (!raw || typeof raw !== "object") return base;
  const items = Array.isArray(raw.items) ? raw.items.filter((it) => it && it.id && it.model) : [];
  const activeId = items.some((it) => it.id === raw.activeId) ? raw.activeId : (items[0] ? items[0].id : null);
  return {
    activeId,
    open: !!raw.open && items.length > 0,
    items
  };
}

// Inbox içeriğinin karşılaştırılabilir JSON anlık görüntüsünü üretir.
// mutateScrapeInbox’ta ara yazım (race) tespiti için kullanılır.
// Kullanım: scrape-inbox.js (mutateScrapeInbox).
function scrapeInboxSnapshot(inbox) {
  const norm = normalizeScrapeInbox(inbox);
  return JSON.stringify({
    activeId: norm.activeId,
    open: norm.open,
    items: (norm.items || []).map((it) => ({
      id: it.id,
      updatedAt: it.updatedAt || 0,
      name: it.name || "",
      handle: it.handle || "",
      model: it.model || null
    }))
  });
}

// Verilen milisaniye kadar bekleyen Promise üretir.
// Kullanım: scrape-inbox.js (mutateScrapeInbox yeniden deneme gecikmesi).
function delayMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// mutator(inbox) inbox’ı yerinde değiştirir; dönüş değeri caller’a gider.
// Okuma–değiştir–yaz: ara yazım varsa birkaç kez yeniden dener; zincirleme sıraya alır.
// Kullanım: scrape-inbox.js (push/update/setActive/markOpen/remove/discard).
async function mutateScrapeInbox(mutator) {
  const run = async () => {
    let lastOut = null;
    for (let attempt = 0; attempt < 8; attempt++) {
      const before = await getScrapeInbox();
      const snap = scrapeInboxSnapshot(before);
      const inbox = normalizeScrapeInbox(JSON.parse(snap));
      lastOut = mutator(inbox);
      const mid = await getScrapeInbox();
      if (scrapeInboxSnapshot(mid) !== snap) {
        await delayMs(12 + attempt * 18);
        continue;
      }
      if (!inbox.items.length) {
        await chrome.storage.local.remove(SCRAPE_INBOX_KEY);
        return lastOut;
      }
      await setScrapeInbox(inbox);
      return lastOut;
    }
    const inbox = await getScrapeInbox();
    lastOut = mutator(inbox);
    if (!inbox.items.length) {
      await chrome.storage.local.remove(SCRAPE_INBOX_KEY);
      return lastOut;
    }
    await setScrapeInbox(inbox);
    return lastOut;
  };

  const queued = scrapeInboxChain.then(run, run);
  scrapeInboxChain = queued.then(() => {}, () => {});
  return queued;
}

// Inbox öğesi için sekme / liste etiketi: isim, yoksa handle, yoksa “Aday”.
// Kullanım: scrape-review-panel.js (sekme başlıkları / aktif aday etiketi).
function scrapeInboxItemLabel(item) {
  if (!item) return "Aday";
  const name = item.name && String(item.name).trim();
  if (name) return name;
  if (item.handle) return String(item.handle);
  return "Aday";
}

// Form modelinden yeni inbox öğesi üretir (id, model, name, handle, updatedAt).
// Kullanım: scrape-inbox.js (pushScrapeInboxItem).
function scrapeInboxItemFromModel(model) {
  const next = typeof cloneModel === "function" ? cloneModel(model) : JSON.parse(JSON.stringify(model || {}));
  if (!next.basics || typeof next.basics !== "object") next.basics = {};
  const name = (next.basics && next.basics.name) || "";
  let handle = "";
  if (typeof formatProfileHandle === "function") {
    handle = formatProfileHandle(next.profileUrl) || "";
  }
  return {
    id: typeof newHistoryId === "function" ? newHistoryId() : String(Date.now()),
    model: next,
    name,
    handle,
    updatedAt: Date.now()
  };
}

// chrome.storage.local’dan scrapeInbox’ı okur ve normalize eder.
// Kullanım: service-worker.js, scrape-review-panel.js, jobs-ui.js, scrape-inbox.js içi.
async function getScrapeInbox() {
  const data = await chrome.storage.local.get(SCRAPE_INBOX_KEY);
  return normalizeScrapeInbox(data[SCRAPE_INBOX_KEY]);
}

// Normalize edilmiş scrapeInbox’ı storage’a yazar ve döner.
// Kullanım: scrape-inbox.js (mutateScrapeInbox yazma yolları).
async function setScrapeInbox(next) {
  const inbox = normalizeScrapeInbox(next);
  await chrome.storage.local.set({ [SCRAPE_INBOX_KEY]: inbox });
  return inbox;
}

// Bu inceleme kuyruğunda en az bir aday taslak veya depoya yazıldıysa true saklar.
// Popup kapanınca da durur; yeni boş kuyruğa ilk eklemede silinir.
// Kullanım: scrape-review-panel.js (kaydet / taslak başarı).
async function markScrapeReviewKept() {
  await chrome.storage.local.set({ [SCRAPE_REVIEW_KEPT_KEY]: true });
}

// Kayıt işaretini siler.
// Kullanım: scrape-review-panel.js (kuyruk bitişi / X); scrape-inbox.js (boş kuyruğa ilk ekleme).
async function clearScrapeReviewKept() {
  await chrome.storage.local.remove(SCRAPE_REVIEW_KEPT_KEY);
}

// Bu kuyrukta taslak veya depo kaydı olup olmadığını döner.
// Kullanım: scrape-review-panel.js (routeAfterScrapeReview).
async function scrapeReviewKeptAny() {
  const data = await chrome.storage.local.get(SCRAPE_REVIEW_KEPT_KEY);
  return !!data[SCRAPE_REVIEW_KEPT_KEY];
}

// Taranan modeli kuyruğa ekler; aynı profil URL’si varsa sessizce üzerine yazar.
// opts.activate veya boş activeId ise yeni öğeyi aktif yapar.
// Kuyruk boşken ilk ekleme önceki kayıt işaretini siler (yeni tarama).
// Kullanım: service-worker.js (tarama tamamlanınca).
async function pushScrapeInboxItem(model, opts) {
  const before = await getScrapeInbox();
  if (!before.items.length) await clearScrapeReviewKept();
  return mutateScrapeInbox((inbox) => {
    const incoming = scrapeInboxItemFromModel(model);
    const norm = typeof normalizeProfileUrl === "function"
      ? normalizeProfileUrl(incoming.model && incoming.model.profileUrl)
      : "";
    const idx = norm
      ? inbox.items.findIndex((it) => normalizeProfileUrl(it.model && it.model.profileUrl) === norm)
      : -1;
    if (idx >= 0) {
      incoming.id = inbox.items[idx].id;
      incoming.updatedAt = Date.now();
      inbox.items[idx] = incoming;
    } else {
      inbox.items.push(incoming);
    }
    if ((opts && opts.activate) || !inbox.activeId) inbox.activeId = incoming.id;
    return incoming;
  });
}

// Belirli id’li inbox öğesini patch ile günceller (model/name/handle).
// Kullanım: scrape-review-panel.js (form persist).
async function updateScrapeInboxItem(id, patch) {
  if (!id) return null;
  return mutateScrapeInbox((inbox) => {
    const idx = inbox.items.findIndex((it) => it.id === id);
    if (idx < 0) return null;
    const cur = inbox.items[idx];
    const nextModel = patch && patch.model
      ? (typeof cloneModel === "function" ? cloneModel(patch.model) : patch.model)
      : cur.model;
    const nextName = patch && Object.prototype.hasOwnProperty.call(patch, "name")
      ? (patch.name || "")
      : ((nextModel && nextModel.basics && nextModel.basics.name) || cur.name);
    const nextHandle = patch && Object.prototype.hasOwnProperty.call(patch, "handle")
      ? (patch.handle || "")
      : cur.handle;
    const next = {
      ...cur,
      ...patch,
      id: cur.id,
      model: nextModel,
      name: nextName,
      handle: nextHandle,
      updatedAt: Date.now()
    };
    inbox.items[idx] = next;
    return next;
  });
}

// Inbox’ta aktif (görüntülenen) öğeyi id ile seçer.
// Kullanım: scrape-review-panel.js (sekme değişimi / aktif gösterim).
async function setScrapeInboxActive(id) {
  return mutateScrapeInbox((inbox) => {
    if (!inbox.items.some((it) => it.id === id)) return inbox;
    inbox.activeId = id;
    return inbox;
  });
}

// İnceleme panelinin açık olup olmadığını storage’da işaretler.
// Öğe yoksa kuyruğu boş yapıya sıfırlar.
// Kullanım: service-worker.js, scrape-review-panel.js (aç/kapa).
async function markScrapeReviewPanelOpen(open) {
  return mutateScrapeInbox((inbox) => {
    if (!inbox.items.length) {
      inbox.activeId = null;
      inbox.open = false;
      inbox.items = [];
      return emptyScrapeInbox();
    }
    inbox.open = !!open;
    return inbox;
  });
}

// Belirli id’li öğeyi kuyruktan çıkarır; aktifse sonrakine geçer.
// Son öğe silinirse open kapanır ve emptyScrapeInbox döner.
// Kullanım: scrape-review-panel.js (kaydet / atla sonrası).
async function removeScrapeInboxItem(id) {
  return mutateScrapeInbox((inbox) => {
    inbox.items = inbox.items.filter((it) => it.id !== id);
    if (inbox.activeId === id) {
      inbox.activeId = inbox.items[0] ? inbox.items[0].id : null;
    }
    if (!inbox.items.length) {
      inbox.open = false;
      return emptyScrapeInbox();
    }
    return inbox;
  });
}

// Tüm scrape inceleme kuyruğunu temizler (items, activeId, open).
// Kullanım: scrape-review-panel.js (discard onayı sonrası / kapatma).
async function discardScrapeInbox() {
  return mutateScrapeInbox((inbox) => {
    inbox.items = [];
    inbox.activeId = null;
    inbox.open = false;
    return emptyScrapeInbox();
  });
}
