// =============================================================================
// profile-url.js — LinkedIn profil URL / handle yardımcıları
// =============================================================================
// Profil kimliğini URL veya handle üzerinden karşılaştırmak ve parse etmek
// için saf yardımcılar. chrome.storage kullanmaz; popup + service-worker ortak.
//
// İçerik / görev:
// - normalizeProfileUrl: query/hash temiz, https://www.linkedin.com/in/{handle}.
// - entryProfileUrl: history kaydından profil URL’si.
// - formatProfileHandle: UI’da kısa “/handle” gösterimi.
// - profileHandleKey: decode + küçük harf karşılaştırma anahtarı.
// - parseLinkedInProfileInputs: metinden tekilleştirilmiş profil URL listesi.
// - parseLinkedInCsvText: CSV / düz metinden URL veya handle çıkarma.
//
// Depo eşlemesi, batch ekleme, scrape hedefi ve Adaylar rozetleri buna dayanır.
// =============================================================================
// normalizeProfileUrl — profil linkini karşılaştırma için sadeleştirir (query/hash yok, https://www.linkedin.com/in/{handle}).
// Encode’lu handle korunur; eşleşme için küçük harfe çevrilir. Geçersizse boş string.
// Kullanım: api.js, history.js, history-ui.js, jobs-ui.js, main.js, profile-url.js (formatProfileHandle / profileHandleKey / parse*),
//   scrape-inbox.js ve diğer depo / batch / scrape eşleşmeleri (çok sayıda çağrı).
function normalizeProfileUrl(url) {
  if (!url) return "";
  try {
    const u = new URL(url);
    const m = u.pathname.match(/\/in\/([^/]+)/i);
    if (!m) return "";
    const raw = m[1].replace(/\/+$/, "");
    return ("https://www.linkedin.com/in/" + raw).toLowerCase();
  } catch (_) {
    let s = String(url).split("?")[0].split("#")[0];
    const m = s.match(/linkedin\.com\/in\/([^/?#]+)/i);
    if (!m) return "";
    return ("https://www.linkedin.com/in/" + m[1].replace(/\/+$/, "")).toLowerCase();
  }
}

// entryProfileUrl — geçmiş / inceleme kaydındaki model.profileUrl’i okur; yoksa boş string.
// Kullanım: dialogs.js, history-ui.js, history.js, main.js (satır eşleştirme, silme, scrape çakışması).
function entryProfileUrl(entry) {
  return (entry && entry.model && entry.model.profileUrl) || "";
}

// formatProfileHandle — UI’da kısa gösterim: "/handle" (prefix yok); title’da tam URL kalır.
// decodeURIComponent ile okunabilir handle; encode bozuksa ham bırakır.
// Kullanım: dialogs.js, history-ui.js, jobs-ui.js, main.js (batch liste), scrape-inbox.js (etiket).
function formatProfileHandle(url) {
  const norm = normalizeProfileUrl(url) || String(url || "");
  const m = norm.match(/\/in\/([^/?#]+)/i);
  if (!m) return "";
  let handle = m[1].replace(/\/+$/, "");
  try {
    handle = decodeURIComponent(handle);
  } catch (_) { /* encode bozuksa ham bırak */ }
  return "/" + handle;
}

// profileHandleKey — URL veya handle’dan karşılaştırma anahtarı (decode + küçük harf).
// Kullanım: service-worker.js, api.js, history-ui.js, history.js, jobs-ui.js, main.js,
//   profile-url.js (parse*), nav-state.js (setActiveProcessHandle), scrape / depo anahtarları.
function profileHandleKey(url, handle) {
  let raw = "";
  const norm = normalizeProfileUrl(url || "");
  if (norm) {
    const m = norm.match(/\/in\/([^/?#]+)/i);
    if (m) raw = m[1];
  }
  if (!raw && handle) raw = String(handle).replace(/^\/+/, "");
  if (!raw) return "";
  try {
    raw = decodeURIComponent(raw);
  } catch (_) { /* encode bozuksa ham bırak */ }
  return raw.toLowerCase();
}

// parseLinkedInProfileInputs — metindeki LinkedIn /in/ linklerini (veya çıplak handle’ları) tekilleştirir.
// { urls, invalid } döner; boşluk / virgül / noktalı virgülle ayrılmış girdiler.
// Kullanım: history.js (batch URL taslağı), main.js (batch ekleme), profile-url.js (parseLinkedInCsvText hücreleri).
function parseLinkedInProfileInputs(text) {
  const chunks = String(text || "").split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  const urls = [];
  const invalid = [];
  const seen = new Set();
  for (const raw of chunks) {
    let candidate = raw;
    if (!/^https?:\/\//i.test(candidate)) {
      if (/linkedin\.com\/in\//i.test(candidate)) {
        candidate = "https://" + candidate.replace(/^\/+/, "");
      } else {
        candidate = "https://www.linkedin.com/in/" + candidate.replace(/^\/+/, "");
      }
    }
    const norm = normalizeProfileUrl(candidate);
    const key = profileHandleKey(norm, "");
    if (!norm || !key) {
      invalid.push(raw);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    urls.push(norm);
  }
  return { urls, invalid };
}

// parseLinkedInCsvText — CSV / düz metinden LinkedIn profil URL’lerini (veya handle’ları) çıkarır.
// Regex ile açık URL’ler + satır/hücre handle’ları birleştirilir; header hücreleri atlanır.
// Kullanım: main.js (CSV dosyasından batch URL ekleme).
function parseLinkedInCsvText(text) {
  const raw = String(text || "").replace(/^\uFEFF/, "");
  const urls = [];
  const invalid = [];
  const seen = new Set();

  // pushNorm — adayı normalize eder, tekilleştirir; geçersizse invalid’e ekler.
  // Kullanım: profile-url.js (yalnızca parseLinkedInCsvText içinde).
  function pushNorm(candidate, rawToken) {
    let cand = String(candidate || "").trim();
    if (!cand) return;
    if (!/^https?:\/\//i.test(cand) && /(?:^|\.)linkedin\.com\/in\//i.test(cand)) {
      cand = "https://" + cand.replace(/^\/+/, "");
    }
    const norm = normalizeProfileUrl(cand);
    const key = profileHandleKey(norm, "");
    if (!norm || !key) {
      if (rawToken) invalid.push(rawToken);
      return;
    }
    if (seen.has(key)) return;
    seen.add(key);
    urls.push(norm);
  }

  // splitCsvLine — bir CSV satırını hücrelere böler (tırnak / kaçış / , ; tab destekli).
  // Kullanım: profile-url.js (yalnızca parseLinkedInCsvText satır döngüsü).
  function splitCsvLine(line) {
    const cells = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
        continue;
      }
      if (!inQuotes && (ch === "," || ch === ";" || ch === "\t")) {
        cells.push(cur.trim());
        cur = "";
        continue;
      }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells.map((c) => c.replace(/^["']+|["']+$/g, "")).filter(Boolean);
  }

  const urlRe = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)?linkedin\.com\/in\/[^\s"'<>]+/gi;
  let m;
  while ((m = urlRe.exec(raw)) !== null) {
    const cleaned = m[0].replace(/[),.;]+$/g, "");
    pushNorm(cleaned, m[0]);
  }

  const headerSkip = /^(url|profile|link|linkedin|handle|name|ad|soyad|email|e-?posta|id)$/i;
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim()) continue;
    const cells = splitCsvLine(line);
    for (const cell of cells) {
      if (headerSkip.test(cell)) continue;
      if (/\s/.test(cell) && !/linkedin\.com\/in\//i.test(cell)) continue;
      if (/linkedin\.com\/in\//i.test(cell)) {
        pushNorm(cell, cell);
        continue;
      }
      const parsed = parseLinkedInProfileInputs(cell);
      parsed.urls.forEach((u) => pushNorm(u, cell));
      parsed.invalid.forEach((tok) => invalid.push(tok));
    }
  }
  return { urls, invalid };
}
