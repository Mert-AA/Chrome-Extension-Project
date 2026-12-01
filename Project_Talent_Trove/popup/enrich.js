// =============================================================================
// enrich.js — LinkedIn details sayfalarından profil zenginleştirme
// =============================================================================
// Ana /in/... profili kısaltılmış listeler gösterir. Bu modül deneyim, eğitim,
// yetenek ve dil için /details/{kind}/ sayfalarına gidip tam listeleri çeker.
//
// İçerik / görev:
// - enrichFromDetailPages(tabId, profileData, onStatus, assertNotCancelled):
//   her kind için GET_DETAILS mesajı gönderir, başarılıysa profileData’yı
//   günceller, bitince ana profile döner.
// - assertNotCancelled verilirse adımlar arasında iptal bayrağı kontrol edilir
//   (kullanıcı “Taramayı İptal Et” dediyse yarıda kesilir).
//
// tabs.js gönderim yardımcılarına bağımlıdır. Popup ve service-worker ortak
// kullanır; UI çizmez, yalnızca veri nesnesini doldurur.
// =============================================================================
// enrichFromDetailPages — ana /in/ profildeki kısaltılmış listeleri details sayfalarından tamamlar.
// experience / education / skills / languages için navigateTab + waitForTabUrl + GET_DETAILS;
// başarılıysa profileData alanlarını günceller, bitince ana profile döner.
// assertNotCancelled verilirse adımlar arasında iptal bayrağı kontrol edilir.
// Kullanım: service-worker.js (scrape sonrası zenginleştirme); tabs.js yardımcılarına bağımlı.
async function enrichFromDetailPages(tabId, profileData, onStatus, assertNotCancelled) {
  const url = profileData.profileUrl || "";
  const m = url.match(/linkedin\.com\/in\/([^/?#]+)/i);
  if (!m) return profileData;

  const handle = m[1];
  const base = `https://www.linkedin.com/in/${handle}/details/`;
  const kinds = [
    ["experience", "experience", "Deneyimler çekiliyor..."],
    ["education", "education", "Eğitim bilgileri çekiliyor..."],
    ["skills", "skills", "Yetenekler çekiliyor..."],
    ["languages", "languages", "Diller çekiliyor..."],
  ];

  for (const [kind, key, label] of kinds) {
    if (assertNotCancelled) await assertNotCancelled();
    try {
      if (onStatus) await onStatus(label);
      await navigateTab(tabId, base + kind + "/");
      const ready = await waitForTabUrl(tabId, `/details/${kind}/`, 60, assertNotCancelled);
      if (assertNotCancelled) await assertNotCancelled();
      if (!ready) continue;
      const res = await sendMessagePromise(tabId, { type: "GET_DETAILS", kind });
      if (assertNotCancelled) await assertNotCancelled();
      if (res && res.ok && Array.isArray(res.data) && res.data.length) {
        profileData[key] = res.data;
      }
    } catch (e) {
      if (e?.name === "ScrapeCancelledError" || e?.message === "SCRAPE_CANCELLED") throw e;
      console.warn("Detay çekilemedi:", kind, e);
    }
  }

  if (assertNotCancelled) await assertNotCancelled();
  if (onStatus) await onStatus("Ana profile dönülüyor...");
  // Tur bitti; orijinal profil URL’sine geri dön.
  await navigateTab(tabId, url);
  await waitForTabUrl(tabId, "/in/" + handle, 60, assertNotCancelled);
  return profileData;
}
