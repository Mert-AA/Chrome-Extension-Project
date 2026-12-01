// Verilen milisaniye kadar Promise ile bekler.
// Scroll döngüsü ve sayfa yükleme aralarında kullanılır.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Metni trim eder, fazla boşlukları teke indirir.
// Premium / Top Voice / “daha fazla gör” gibi LinkedIn UI etiketlerini siler.
const cleanText = (s) => {
    if (!s) return "";
    let cleaned = s.trim().replace(/\s+/g, " ");
    cleaned = cleaned.replace(/LinkedIn Premium/gi, '')
        .replace(/Premium üyesi/gi, '')
        .replace(/Premium member/gi, '')
        .replace(/Top Voice/gi, '')
        .replace(/Verify/gi, '')
        .replace(/Onaylı/gi, '')
        .replace(/…daha fazla gör|…see more|… more|…more/gi, '');
    return cleaned.trim();
};

// Satırın tarih veya süre satırı olup olmadığını kontrol eder.
// Yıl (19xx/20xx) veya present / halen / mevcut / devam ediyor ifadelerine bakar.
const isDateLine = (t) => /\b(19|20)\d{2}\b/.test(t) || /\b(present|halen|mevcut|devam ediyor)\b/i.test(t);

// Deneyim kartının altındaki “ilişkili yetenekler” chip satırı mı diye bakar.
// Örn. “+5 skills”, “and +3 skills”, “yetenekler +2” — bunlar ayrı kayıt sayılmaz.
const isSkillsLine = (t) => /(\+\s*\d+\s*skills?)|(and\s+\+?\d+\s+skills?)|(\byetenek(ler)?\b.*\+\d+)/i.test(t);

// İş / çalışma tipi ifadeleri (tam zamanlı, stajyer, freelance vb.).
// Şirket satırını tarih/lokasyondan ayırt etmek için kullanılır.
const JOB_TYPES = /(full-time|part-time|intern(ship)?|freelance|contract|self-employed|tam zamanlı|yarı zamanlı|stajyer|serbest|sözleşmeli|geçici)/i;

// Junk ve liste karşılaştırması için metni tek forma getirir.
// Küçük harf, Türkçe karakter → ASCII, noktalama temizliği, tek boşluk.
function ndNorm(t) {
    return (t || "").toLowerCase()
        .replace(/i̇/g, "i").replace(/ı/g, "i").replace(/İ/g, "i")
        .replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u")
        .replace(/ö/g, "o").replace(/ç/g, "c")
        .replace(/[?!.·]/g, " ").replace(/\s+/g, " ").trim();
}

// Elementin computed font-weight değerine göre kalın (bold) olup olmadığına bakar.
// Kayıt başlıkları (ünvan, şirket, okul) genelde bold olduğu için parse’ta kritik sinyaldir.
function isBold(el) {
    try {
        const fw = getComputedStyle(el).fontWeight;
        return fw === 'bold' || parseInt(fw, 10) >= 600;
    } catch (_) { return false; }
}

// Satırın lokasyon veya çalışma şekli (remote / hibrit / işyerinde) olup olmadığını tahmin eder.
// Tarih ve iş tipi satırlarını eleyip virgüllü kısa şehir satırlarını da lokasyon sayar.
function isLocationLine(t) {
    if (JOB_TYPES.test(t) || isDateLine(t)) return false;
    if (/(remote|hybrid|on-site|on site|uzaktan|hibrit|iş ?yerinde)/i.test(t)) return true;
    return t.includes(',') && t.length < 60;
}

// Yeni bir deneyim/eğitim kaydının başlık satırı mı diye bakar.
// Bold olmalı ve “+N skills” chip satırı olmamalıdır.
const isEntryStart = (l) => l.bold && !isSkillsLine(l.text);
