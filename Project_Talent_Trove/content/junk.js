let JUNK_EXACT = new Set();
let junkPatterns = [];
let NOISE_SECTION_STARTS = [];
let EDU_NON_INSTITUTION = new Set();

// content/junk.json dosyasını eklenti paketinden fetch eder.
// exact, patterns, noiseSectionStarts ve eduNonInstitution listelerini belleğe yükler.
async function loadJunkSettings() {
    const url = chrome.runtime.getURL("content/junk.json");
    const res = await fetch(url);
    const data = await res.json();
    JUNK_EXACT = new Set(data.exact || []);
    junkPatterns = (data.patterns || []).map((p) => new RegExp(p));
    NOISE_SECTION_STARTS = data.noiseSectionStarts || [];
    EDU_NON_INSTITUTION = new Set(data.eduNonInstitution || []);
}

// Script yüklenir yüklenmez junk ayarlarını arka planda başlatır.
// Hata olursa konsola yazar; await eden kod yine devam edebilir (liste boş kalabilir).
const junkReady = loadJunkSettings().catch((err) => {
    console.error("content/junk.json yüklenemedi:", err);
});

// Details sayfasında reklam / “More profiles” / footer bölgesinin başlangıç satırı mı diye bakar.
// Bu satırdan sonrası profil verisi değildir; nd_mainLines burada okumayı keser.
const isNoiseSectionStart = (t) => {
    const n = ndNorm(t);
    return NOISE_SECTION_STARTS.some(m => n.startsWith(m));
};

// Normalize edilmiş metnin junk exact listesinde veya pattern’lerden birine uyup uymadığına bakar.
// Skill, dil ve entity filtrelerinde LinkedIn UI metinlerini ayıklamak için kullanılır.
function isJunkText(t) {
    const n = ndNorm(t);
    if (!n) return false;
    if (JUNK_EXACT.has(n)) return true;
    for (const re of junkPatterns) {
        if (re.test(n)) return true;
    }
    return false;
}

// Experience / education kaydının company, name, position veya institution alanlarından
// en az biri junk metin içeriyorsa true döner; böylece tüm kayıt elenir.
const isJunkEntity = (e) => e && (
    isJunkText(e.company) || isJunkText(e.name) ||
    isJunkText(e.position) || isJunkText(e.institution)
);

// Eğitim kaydının gerçek bir okul/kurum olup olmadığını kontrol eder.
// Boş kurum, “Skills:” etiketi veya dil adı sızıntısı (turkce, english…) true döner.
// Yalnızca education parse’ta kullanılır; languages bölümüne uygulanmaz.
function isNonEducation(e) {
    const inst = (e.institution || "").trim();
    if (!inst) return true;
    if (/^(skills?|yetenekler)\s*[:：]/i.test(inst) || /^(skills?|yetenekler)$/i.test(inst)) return true;
    if (EDU_NON_INSTITUTION.has(ndNorm(inst))) return true;
    return false;
}
