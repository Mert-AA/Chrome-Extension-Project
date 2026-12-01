// =============================================================================
// dialogs.js — Onay ve uyarı overlay diyalogları
// =============================================================================
// MV3 action popup’ta window.confirm odak çalarak popup’ı kapatabilir.
// Bu yüzden tüm kritik onaylar özel sabit overlay (Promise) ile sorulur.
//
// İçerik / görev (ask* ailesi):
// - askOverwrite: depoda kayıt varken üzerine yazma onayı.
// - askFetchDepotRecord: tarananı bırakıp şirket kaydını getirme.
// - askBeforeScrape / askBatchRegisteredProfiles: tarama öncesi depo/taslak
//   çakışma uyarısı (sayı özeti + isteğe bağlı aday listesi).
// - askDepotUnreachable: tarama lookup alınamadığında yine de tara / iptal.
// - askDeleteHistoryEntry / askDeleteHistoryDrafts: yerel taslak silme.
// - askLogoutDrafts / askSessionExpiredDrafts: çıkış / oturum dolumu bildirimi.
// - askDeleteJob: pozisyon silme.
// - askDiscardChanges / askDiscardScrapeInbox: incelemeden çık / kuyruk sil.
// - askUndoLastActivity: süreç son adımını geri alma.
// - scrapeConflictCountSummary: depo/taslak sayı metni üretici.
//
// Global fonksiyonlar; çağrı anında profile-url / history yardımcıları hazır
// olmalıdır. Form render burada değildir (form-ui.js).
// =============================================================================

// Depoda kayıt varken üzerine yazma onayı overlay’i.
// “Üzerine yaz” → true, “İptal” → false Promise olarak döner.
// Kullanım: api.js (saveCandidate, check_only EMPLOYEE_EXISTS yolu).
function askOverwrite(name, profileUrl) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement('div');
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement('div');
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Bu kişi bu şirkette zaten kayıtlı.";

    const info = document.createElement('div');
    info.style.cssText = "margin:6px 0;color:#555;word-break:break-word;";
    info.textContent = [name, profileUrl].filter(Boolean).join(" — ");

    const warn = document.createElement('div');
    warn.style.cssText = "margin:8px 0;color:#b00020;";
    warn.textContent = "Devam ederseniz bu şirketteki kaydın deneyim, eğitim, yetenek ve dil bilgileri silinip yeniden yazılır.";

    const btns = document.createElement('div');
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement('button');
    no.type = "button";
    no.textContent = "İptal";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement('button');
    yes.type = "button";
    yes.textContent = "Üzerine yaz";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener('click', () => finish(false));
    yes.addEventListener('click', () => finish(true));

    btns.append(no, yes);
    box.append(title, info, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Taslak varken şirket deposundaki kaydı getirmek için onay overlay’i.
// true → tarananı bırakıp depo kaydını getir; false → vazgeç.
// Kullanım: main.js (depo kaydı getirme akışı).
function askFetchDepotRecord(name, profileUrl) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement("div");
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Şirket deposundaki kaydı getir";

    const info = document.createElement("div");
    info.style.cssText = "margin:6px 0;color:#555;word-break:break-word;";
    const handle = typeof formatProfileHandle === "function"
      ? formatProfileHandle(profileUrl)
      : profileUrl;
    info.textContent = [name, handle || profileUrl].filter(Boolean).join(" — ");

    const warn = document.createElement("div");
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = "Taranan taslak silinir. Aday listenizde gönderildi ve şirkette kayıtlı görünür. Depodaki bilgiler değişmez.";

    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement("button");
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement("button");
    yes.type = "button";
    yes.textContent = "Kayıtlı olanı getir";
    yes.style.cssText = "flex:1;padding:8px;background:#2e7d32;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener("click", () => finish(false));
    yes.addEventListener("click", () => finish(true));

    btns.append(no, yes);
    box.append(title, info, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Depo / taslak çakışma özeti metni üretir (yalnızca sayılar; isim yok).
// Kullanım: dialogs.js (askBeforeScrape, askBatchRegisteredProfiles).
function scrapeConflictCountSummary(nDepot, nDraft) {
  const parts = [];
  if (nDepot) {
    parts.push(nDepot === 1
      ? "1 profil şirket deposunda"
      : nDepot + " profil şirket deposunda");
  }
  if (nDraft) {
    parts.push(nDraft === 1
      ? "1 profil Adaylar’da taslak"
      : nDraft + " profil Adaylar’da taslak");
  }
  return parts.length ? parts.join(", ") + "." : "";
}

// Tek profil tarama öncesi uyarı: yerel taslak ve/veya şirket deposunda varsa onay ister.
// true → yeniden tara / devam; false → vazgeç.
// Kullanım: main.js (beginSingleProfileScrape, tekli tarama çakışma kontrolü).
function askBeforeScrape({ name, profileUrl, inHistory, inBackend }) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement('div');
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement('div');
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    if (inBackend) {
      title.textContent = "Bu profil bu şirkette kayıtlı.";
    } else {
      title.textContent = "Bu profil daha önce tarandı.";
    }

    const info = document.createElement('div');
    info.style.cssText = "margin:6px 0;color:#555;word-break:break-word;";
    const handle = typeof formatProfileHandle === "function"
      ? formatProfileHandle(profileUrl)
      : profileUrl;
    info.textContent = [name, handle || profileUrl].filter(Boolean).join(" — ");

    const warns = document.createElement('div');
    warns.style.cssText = "margin:8px 0;color:#555;";
    warns.textContent = scrapeConflictCountSummary(inBackend ? 1 : 0, inHistory ? 1 : 0);

    const btns = document.createElement('div');
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement('button');
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement('button');
    yes.type = "button";
    yes.textContent = inHistory ? "Yeniden tarat" : "Devam et";
    yes.style.cssText = "flex:1;padding:8px;background:#4f67d8;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener('click', () => finish(false));
    yes.addEventListener('click', () => finish(true));

    btns.append(no, yes);
    box.append(title, info, warns, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Çoklu tarama öncesi: depoda ve/veya Adaylar’da taslak olan profilleri listeler.
// true → taramaya devam; false → vazgeç.
// Kullanım: main.js (startBatchScrapeWithConflicts).
function askBatchRegisteredProfiles(items) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:320px;width:100%;max-height:calc(100vh - 24px);display:flex;flex-direction:column;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const nDepot = items.filter((item) => item.inBackend).length;
    const nDraft = items.filter((item) => item.inHistory).length;

    const title = document.createElement("div");
    title.style.cssText = "font-weight:bold;margin-bottom:6px;flex-shrink:0;";
    if (nDepot && nDraft) {
      title.textContent = items.length === 1
        ? "1 profil zaten kayıtlı"
        : items.length + " profil zaten kayıtlı";
    } else if (nDraft) {
      title.textContent = nDraft === 1
        ? "1 profil Adaylar’da taslak"
        : nDraft + " profil Adaylar’da taslak";
    } else {
      title.textContent = nDepot === 1
        ? "1 profil şirkette kayıtlı"
        : nDepot + " profil şirkette kayıtlı";
    }

    const warn = document.createElement("div");
    warn.style.cssText = "margin:6px 0 8px;color:#555;flex-shrink:0;";
    warn.textContent = scrapeConflictCountSummary(nDepot, nDraft);

    const list = document.createElement("div");
    list.style.cssText = "flex:1 1 auto;min-height:0;max-height:200px;overflow-y:auto;-webkit-overflow-scrolling:touch;border:1px solid #e5e7eb;border-radius:6px;padding:6px 8px;margin-bottom:10px;background:#fafafa;";
    items.forEach((item) => {
      const row = document.createElement("div");
      row.style.cssText = "padding:4px 0;border-bottom:1px solid #eee;word-break:break-word;";
      const handle = item.handle
        ? "/" + item.handle
        : (typeof formatProfileHandle === "function" ? formatProfileHandle(item.url) : item.url);
      const nameLine = document.createElement("div");
      nameLine.textContent = [item.name, handle].filter(Boolean).join(" — ");
      const where = [];
      if (item.inHistory) where.push("Taslak");
      if (item.inBackend) where.push("Depo");
      const tagLine = document.createElement("div");
      tagLine.style.cssText = "font-size:11px;color:#6b7280;margin-top:1px;";
      tagLine.textContent = where.join(" · ");
      row.append(nameLine, tagLine);
      list.appendChild(row);
    });
    if (list.lastChild) list.lastChild.style.borderBottom = "none";

    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:8px;margin-top:4px;flex-shrink:0;";

    const no = document.createElement("button");
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement("button");
    yes.type = "button";
    yes.textContent = "Taramaya devam";
    yes.style.cssText = "flex:1;padding:8px;background:#4f67d8;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener("click", () => finish(false));
    yes.addEventListener("click", () => finish(true));

    btns.append(no, yes);
    box.append(title, warn, list, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Depo lookup alınamadığında “yok” varsaymaz; iptal / yine de tara sorar.
// true → taramaya devam; false → vazgeç.
// Kullanım: main.js (tekli / toplu tarama lookup başarısız olduğunda).
function askDepotUnreachable() {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement('div');
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement('div');
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Sunucuyla bağlantı kurulamadı";

    const warn = document.createElement('div');
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = "Şirket deposunda bu profilin kayıtlı olup olmadığını kontrol edemedik. Yine de tarayabilirsiniz; kaydederken çakışma çıkabilir.";

    const btns = document.createElement('div');
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement('button');
    no.type = "button";
    no.textContent = "İptal";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement('button');
    yes.type = "button";
    yes.textContent = "Yine de tara";
    yes.style.cssText = "flex:1;padding:8px;background:#4f67d8;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener('click', () => finish(false));
    yes.addEventListener('click', () => finish(true));

    btns.append(no, yes);
    box.append(title, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Depoda kayıtlı taslakta “henüz gönderilmedi” denmez; depo kaydının durduğu yazılır.
// İş süreci (başvuru) varsa sarı ek uyarı da gelir. true → sil; false → vazgeç.
// Kullanım: dialogs.js (askDeleteHistoryDrafts tek kayıt), history-ui.js (satır silme).
function askDeleteHistoryEntry({ name, profileUrl, statusLabel, hasApplications, inDepot }) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement('div');
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement('div');
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Taslak silinsin mi?";

    const info = document.createElement('div');
    info.style.cssText = "margin:6px 0;color:#555;word-break:break-word;";
    const handle = typeof formatProfileHandle === "function"
      ? formatProfileHandle(profileUrl)
      : profileUrl;
    info.textContent = [name, handle || profileUrl, statusLabel].filter(Boolean).join(" — ");

    const warn = document.createElement('div');
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = inDepot
      ? "Bu kişi şirket deposunda kayıtlı. Silinen yalnızca eklentideki taslaktır; depo kaydı durur. Tekrar taratınca bilgiler LinkedIn’den gelir."
      : "Bu taslak yalnızca eklentide duruyor; henüz şirket deposuna gönderilmedi. Silince listeden kalkar. Tekrar taratınca bilgiler LinkedIn’den gelir.";

    const extra = document.createElement('div');
    extra.style.cssText = "margin:8px 0 0;padding:8px 10px;background:#fff8e1;color:#6d4c00;border-radius:8px;font-size:12px;line-height:1.4;";
    extra.textContent = "Bu kişi şirket deposunda kayıtlı ve bir işe atanmış. Taslağı silmek depo kaydını ve başvuruları silmez.";

    const btns = document.createElement('div');
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement('button');
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement('button');
    yes.type = "button";
    yes.textContent = "Sil";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener('click', () => finish(false));
    yes.addEventListener('click', () => finish(true));

    btns.append(no, yes);
    box.append(title, info, warn);
    if (hasApplications) box.append(extra);
    box.append(btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Birden fazla yerel taslağı silme onayı; tek kayıtta askDeleteHistoryEntry’ye düşer.
// inDepot: seçilenlerden biri şirkette kayıtlıysa depo cümlesi. Başvuru varsa sarı ek.
// true → sil; false → vazgeç.
// Kullanım: history-ui.js (toplu taslak silme).
function askDeleteHistoryDrafts(entries, opts) {
  const list = Array.isArray(entries) ? entries.filter(Boolean) : [];
  if (!list.length) return Promise.resolve(false);
  if (list.length === 1) {
    const entry = list[0];
    return askDeleteHistoryEntry({
      name: (entry.model && entry.model.basics && entry.model.basics.name) || "",
      profileUrl: typeof entryProfileUrl === "function" ? entryProfileUrl(entry) : "",
      statusLabel: entry.status === "sent" ? "Gönderildi" : "Taslak",
      hasApplications: !!(opts && opts.hasApplications),
      inDepot: !!(opts && opts.inDepot)
    });
  }
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement("div");
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = list.length + " taslak silinsin mi?";

    const info = document.createElement("div");
    info.style.cssText = "margin:6px 0;color:#555;word-break:break-word;max-height:120px;overflow:auto;white-space:pre-line;";
    info.textContent = list.map((entry) => {
      const name = (entry.model && entry.model.basics && entry.model.basics.name) || "İsimsiz aday";
      const url = typeof entryProfileUrl === "function" ? entryProfileUrl(entry) : "";
      const handle = typeof formatProfileHandle === "function" ? formatProfileHandle(url) : url;
      return [name, handle].filter(Boolean).join(" — ");
    }).join("\n");

    const warn = document.createElement("div");
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = opts && opts.inDepot
      ? "Seçilenlerden biri şirket deposunda kayıtlı. Silinen yalnızca eklentideki taslaklardır; depo kaydı durur."
      : "Bu taslaklar yalnızca eklentide duruyor; henüz şirket deposuna gönderilmedi. Silince listeden kalkar.";

    const extra = document.createElement("div");
    extra.style.cssText = "margin:8px 0 0;padding:8px 10px;background:#fff8e1;color:#6d4c00;border-radius:8px;font-size:12px;line-height:1.4;";
    extra.textContent = "Seçilenlerden biri şirket deposunda kayıtlı ve bir işe atanmış. Taslağı silmek depo kaydını ve başvuruları silmez.";

    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement("button");
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement("button");
    yes.type = "button";
    yes.textContent = "Sil";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener("click", () => finish(false));
    yes.addEventListener("click", () => finish(true));

    btns.append(no, yes);
    box.append(title, info, warn);
    if (opts && opts.hasApplications) box.append(extra);
    box.append(btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Çıkışta kaydedilmemiş tarama taslağı varken onay. true → çık; false → vazgeç.
// Kullanım: main.js (çıkış / forceLogin öncesi).
function askLogoutDrafts(draftCount) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement('div');
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement('div');
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Çıkış yapılsın mı?";

    const warn = document.createElement('div');
    warn.style.cssText = "margin:8px 0;color:#555;";
    const n = Number(draftCount) || 0;
    warn.textContent =
      n === 1
        ? "1 tarama taslağı depoya gönderilmedi. Çıkışta silinmez; bu cihazda senin hesabında kalır. Tekrar girişte Adaylar’da görünür."
        : n + " tarama taslağı depoya gönderilmedi. Çıkışta silinmez; bu cihazda senin hesabında kalır. Tekrar girişte Adaylar’da görünür.";

    const btns = document.createElement('div');
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement('button');
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement('button');
    yes.type = "button";
    yes.textContent = "Çıkış Yap";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener('click', () => finish(false));
    yes.addEventListener('click', () => finish(true));

    btns.append(no, yes);
    box.append(title, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Oturum süresi dolduğunda kaydedilmemiş taslak bilgisini gösterir.
// Oturum zaten bittiği için vazgeç yok; “Girişe dön” ile kapanır.
// Kullanım: main.js (forceLogin / oturum dolumu).
function askSessionExpiredDrafts(draftCount) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement('div');
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement('div');
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Oturumunuzun süresi doldu";

    const warn = document.createElement('div');
    warn.style.cssText = "margin:8px 0;color:#555;";
    const n = Number(draftCount) || 0;
    warn.textContent =
      n === 1
        ? "1 tarama taslağı depoya gönderilmedi. Bu cihazda senin hesabında durur; tekrar girişte Adaylar’da görünür."
        : n + " tarama taslağı depoya gönderilmedi. Bu cihazda senin hesabında durur; tekrar girişte Adaylar’da görünür.";

    const btns = document.createElement('div');
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const yes = document.createElement('button');
    yes.type = "button";
    yes.textContent = "Girişe dön";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";
    yes.addEventListener("click", () => {
      overlay.remove();
      resolve();
    });

    btns.append(yes);
    box.append(title, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Kullanıcının eklediği, başvurusu olmayan pozisyonu silme onayı.
// true → sil; false → vazgeç.
// Kullanım: jobs-ui.js (pozisyon silme).
function askDeleteJob({ title }) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement('div');
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const heading = document.createElement('div');
    heading.style.cssText = "font-weight:bold;margin-bottom:6px;";
    heading.textContent = "Pozisyon silinsin mi?";

    const info = document.createElement('div');
    info.style.cssText = "margin:6px 0;color:#555;word-break:break-word;";
    info.textContent = title || "İsimsiz pozisyon";

    const warn = document.createElement('div');
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = "Yalnızca sizin eklediğiniz ve başvurusu olmayan pozisyonlar silinir. Şirketin pozisyon listesinden kalkar.";

    const btns = document.createElement('div');
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement('button');
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement('button');
    yes.type = "button";
    yes.textContent = "Sil";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener('click', () => finish(false));
    yes.addEventListener('click', () => finish(true));

    btns.append(no, yes);
    box.append(heading, info, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// İnceleme kartında kaydetmeden çıkarken kaydedilmemiş değişiklik uyarısı.
// true → değişiklikler silinsin ve çık; false → kartta kal.
// Kullanım: main.js (discardReviewIfLeaving / shouldWarnOnReviewLeave).
function askDiscardChanges() {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";

    const box = document.createElement('div');
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const title = document.createElement('div');
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Değişiklikler silinecek";

    const warn = document.createElement('div');
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = "Kaydetmeden çıkarsanız yaptığınız düzenlemeler kaybolur.";

    const btns = document.createElement('div');
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement('button');
    no.type = "button";
    no.textContent = "Düzenlemeye dön";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement('button');
    yes.type = "button";
    yes.textContent = "Sil ve çık";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener('click', () => finish(false));
    yes.addEventListener('click', () => finish(true));

    btns.append(no, yes);
    box.append(title, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Scrape inceleme paneli kapatılırken tüm kuyruk silinsin mi diye sorar.
// true → discardScrapeInbox; false → panelde kal.
// Kullanım: scrape-review-panel.js (close / X onayı).
function askDiscardScrapeInbox(count) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:10000;padding:12px;";

    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:300px;width:100%;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";

    const n = Math.max(1, Number(count) || 1);
    const title = document.createElement("div");
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = n === 1
      ? "Taranan aday silinsin mi?"
      : (n + " taranan aday silinsin mi?");

    const warn = document.createElement("div");
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = n === 1
      ? "Kapatınca bu aday inceleme kuyruğundan kalkar. Taslak olarak kaydedilmez."
      : "Kapatınca tüm sekmeler kuyruktan silinir. Taslak olarak kaydedilmez.";

    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";

    const no = document.createElement("button");
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";

    const yes = document.createElement("button");
    yes.type = "button";
    yes.textContent = "Sil ve kapat";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";

    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener("click", () => finish(false));
    yes.addEventListener("click", () => finish(true));

    btns.append(no, yes);
    box.append(title, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}

// Süreç defterinde son aktiviteyi geri alma onayı.
// Tek adımsa başvurunun kalkacağını uyarır. true → geri al; false → iptal.
// Kullanım: processes-ui.js (undoProcessApp).
function askUndoLastActivity(logCount) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";
    const title = document.createElement("div");
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Son adımı geri al";
    const warn = document.createElement("div");
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = Number(logCount) > 1
      ? "Son aktivite logdan silinecek ve bir önceki adım yüklenecek."
      : "Bu başvurunun tek adımı var. Geri alınca başvuru kalkar.";
    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";
    const no = document.createElement("button");
    no.type = "button";
    no.textContent = "İptal";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";
    const yes = document.createElement("button");
    yes.type = "button";
    yes.textContent = "Geri al";
    yes.style.cssText = "flex:1;padding:8px;background:#8a6d00;color:#fff;border:none;border-radius:6px;cursor:pointer;";
    const finish = (val) => { overlay.remove(); resolve(val); };
    no.addEventListener("click", () => finish(false));
    yes.addEventListener("click", () => finish(true));
    btns.append(no, yes);
    box.append(title, warn, btns);
    overlay.append(box);
    document.body.append(overlay);
  });
}
