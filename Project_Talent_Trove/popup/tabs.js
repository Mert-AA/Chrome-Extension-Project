// =============================================================================
// tabs.js — Chrome sekme mesajlaşma ve navigasyon yardımcıları
// =============================================================================
// LinkedIn sekmesiyle (content script) ve tarayıcı sekmesi URL’siyle konuşmak
// için düşük seviye Promise sarmalayıcıları sağlar.
//
// İçerik / görev:
// - delay(ms): kısa bekleme (PING denemeleri arasında).
// - sendMessagePromise(tabId, msg): chrome.tabs.sendMessage’ı Promise’e çevirir;
//   content script yoksa null döner (reject etmez).
// - navigateTab(tabId, url): sekmeyi verilen URL’ye yönlendirir.
// - waitForTabUrl(tabId, predicate): PING ile sekme URL’sinin beklenen hale
//   gelmesini yoklar.
//
// Hem popup (enrich / tarama başlangıcı) hem service-worker (scrape orkestrasyonu)
// importScripts / script tag ile paylaşır. DOM veya storage kullanmaz.
// =============================================================================
// delay — verilen milisaniye kadar Promise ile bekler.
// Kullanım: tabs.js (waitForTabUrl PING aralığı), service-worker.js (scrape bekleme döngüleri).
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// sendMessagePromise — chrome.tabs.sendMessage’ı Promise’e sarar.
// Content script yoksa veya hata olursa reject etmez, null döner; çağıran devam edebilir.
// Kullanım: tabs.js (waitForTabUrl PING), enrich.js (GET_DETAILS), service-worker.js (scrape mesajları).
function sendMessagePromise(tabId, msg) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, msg, (res) => {
      if (chrome.runtime.lastError) { resolve(null); return; }
      resolve(res);
    });
  });
}

// navigateTab — verilen sekmenin URL’sini günceller (details / profil gezintisi).
// Navigasyon tamamlanmasını beklemez; bekleme waitForTabUrl ile yapılır.
// Kullanım: enrich.js (details sayfaları + ana profile dönüş), service-worker.js (scrape navigasyonu).
function navigateTab(tabId, url) {
  return new Promise((resolve) => {
    chrome.tabs.update(tabId, { url }, () => resolve());
  });
}

// waitForTabUrl — content script ayakta ve href mustInclude içerene kadar PING atar.
// Eski sayfadaki content cevabını elemek için; max tries sonrası false. assertNotCancelled varsa her denemede kontrol.
// Kullanım: enrich.js (details hazır / ana profil), tabs.js içinde sendMessagePromise + delay ile.
async function waitForTabUrl(tabId, mustInclude, tries = 60, assertNotCancelled) {
  for (let i = 0; i < tries; i++) {
    if (assertNotCancelled) await assertNotCancelled();
    const r = await sendMessagePromise(tabId, { type: "PING" });
    if (r && r.ok && r.href && r.href.includes(mustInclude)) return true;
    await delay(500);
  }
  return false;
}
