// =============================================================================
// form-model.js — Ham LinkedIn verisinden inceleme formu modeli
// =============================================================================
// Content script / enrich çıktısını popup inceleme formunun beklediği
// yapılandırılmış modele (basics, experience, education, skills, languages,
// profileUrl, image, summary) dönüştürür.
//
// İçerik / görev:
// - removeEmojis / formatDate: metin ve tarih temizleme.
// - buildFormModel(profileData): tarama sonucundan form model üretir.
//
// Kayıt (API payload) ve storage taslağı bu model şeklini kullanır.
// DOM veya chrome.storage dokunmaz; saf dönüşüm katmanıdır.
// =============================================================================
// removeEmojis — metinden emoji ve benzeri sembolleri temizler.
// Harf, rakam, noktalama ve boşluk bırakır; isim / özet / unvan alanları için.
// Kullanım: form-model.js (yalnızca buildFormModel içinde).
const removeEmojis = (str) => (str || "").replace(/[^\p{L}\p{N}\p{P}\p{Z}\n\r+]/gu, '');

// formatDate — LinkedIn süre metnini <input type="date"> için YYYY-MM-DD’ye çevirir.
// “halen / present / devam” → boş string (açık uçlu bitiş); yalnız yıl → YYYY-01-01.
// Kullanım: form-model.js (buildFormModel içindeki splitDates; start/end ayrımı).
function formatDate(dateStr) {
  if (!dateStr) return "";
  dateStr = dateStr.trim().toLowerCase();

  if (dateStr === "halen" || dateStr === "present" || dateStr === "bugün" || dateStr.includes("mevcut") || dateStr.includes("devam")) {
    return "";
  }

  const months = {
    'oca': '01', 'şub': '02', 'sub': '02', 'mar': '03', 'nis': '04', 'may': '05',
    'haz': '06', 'tem': '07', 'ağu': '08', 'agu': '08', 'eyl': '09', 'eki': '10',
    'kas': '11', 'ara': '12',
    'jan': '01', 'feb': '02', 'apr': '04', 'jun': '06', 'jul': '07', 'aug': '08',
    'sep': '09', 'oct': '10', 'nov': '11', 'dec': '12'
  };

  const match = dateStr.match(/([a-zçğıöşü]+)\s+(\d{4})/i);
  if (match) {
    const monthText = match[1].substring(0, 3);
    const month = months[monthText] || '01';
    const year = match[2];
    return `${year}-${month}-01`;
  }

  const yearMatch = dateStr.match(/(\d{4})/);
  if (yearMatch) return `${yearMatch[1]}-01-01`;
  return "";
}

// İnceleme formu açıkken saklanan model.
// Formda düzenlenmeyen summary, image, profileUrl kaydetme anında buradan alınır.
let reviewModel = null;

// buildFormModel — ham scrape (content / enrich) çıktısını inceleme formu modeline çevirir.
// basics, skills, education, work, languages + profileUrl; tarihleri date input formatına getirir;
// LinkedIn handle’dan geçici e-posta üretir. API kayıt ve storage taslağı bu şekli kullanır.
// Kullanım: service-worker.js (tarama bitince form modeli üretimi).
function buildFormModel(profileData) {
  const b = profileData.basics || {};
  let email = "";
  if (profileData.profileUrl) {
    const handle = profileData.profileUrl.split('/in/')[1]?.replace(/\/.*/, "") || "";
    if (handle) email = `${handle}@linkedin.local`;
  }

  // splitDates — "Başlangıç – Bitiş" süresini start/end alanlarına böler;
  // bitişteki “· süre” ekini atıp formatDate uygular.
  // Kullanım: form-model.js (yalnızca buildFormModel education/work map’leri).
  const splitDates = (duration) => {
    const parts = duration ? duration.split(/[-–—]/) : [];
    return {
      start: formatDate(parts[0] ? parts[0].trim() : ""),
      end: formatDate(parts[1] ? parts[1].replace(/·.*/, '').trim() : "")
    };
  };

  return {
    profileUrl: profileData.profileUrl || "",
    basics: {
      name: removeEmojis(b.name).substring(0, 100),
      email,
      location: removeEmojis(b.location),
      summary: removeEmojis(b.summary),
      image: b.image || ""
    },
    skills: (profileData.skills || []).map(s => removeEmojis(s.name)).filter(Boolean),
    education: (profileData.education || []).map(e => {
      const d = splitDates(e.duration);
      return {
        institution: removeEmojis(e.institution),
        area: removeEmojis(e.degree),
        studyType: removeEmojis(e.degree),
        startDate: d.start,
        endDate: d.end
      };
    }),
    work: (profileData.experience || []).map(w => {
      const d = splitDates(w.duration);
      return {
        position: removeEmojis((w.position || "").split('·')[0].trim()),
        company: removeEmojis((w.company || "").split('·')[0].trim()),
        startDate: d.start,
        endDate: d.end,
        summary: removeEmojis(w.description)
      };
    }),
    languages: (profileData.languages || []).map(l => ({
      language: removeEmojis(l.name),
      fluency: removeEmojis(l.proficiency)
    }))
  };
}
