// Section başlığına (main içindeki h2) göre ilgili kart DOM’unu bulur.
// Yukarı çıkarken komşu section’ın h2’sini de kapsayan parent’ta durur; sızıntıyı önler.
function nd_cardFor(keywordRegex) {
    const allHeaders = Array.from(document.querySelectorAll('main h2'));
    const header = allHeaders.find(h => keywordRegex.test(h.textContent.trim().split('\n')[0].trim()));
    if (!header) return null;

    let card = header;
    while (card.parentElement && card.parentElement.tagName !== 'MAIN') {
        const parent = card.parentElement;
        const pullsInOtherSection = allHeaders.some(h => h !== header && parent.contains(h));
        if (pullsInOtherSection) break;
        card = parent;
    }
    return card;
}

// Ana profilde başlık metni regex’e uyan section elemanını döndürür.
// Önce closest('section') dener; yoksa nd_cardFor yedeğine düşer.
function nd_section(keywordRegex) {
    const header = Array.from(document.querySelectorAll('main h2'))
        .find(h => keywordRegex.test(h.textContent.trim().split('\n')[0].trim()));
    if (!header) return null;
    return header.closest('section') || nd_cardFor(keywordRegex);
}

// Section içindeki leaf <p> satırlarını { text, bold, depth } listesine çevirir.
// depth = section içindeki iç içe <ul> sayısı; şirket altında rol ayrımı için kullanılır.
function nd_flatLines(section) {
    const ps = Array.from(section.querySelectorAll('p')).filter(p => !p.querySelector('p'));
    const lines = [];
    for (const p of ps) {
        const text = cleanText(p.textContent);
        if (!text) continue;
        if (lines.length && lines[lines.length - 1].text === text) continue;
        let depth = 0, e = p;
        while (e && e !== section) { if (e.tagName === 'UL') depth++; e = e.parentElement; }
        lines.push({ text, bold: isBold(p), depth });
    }
    return lines;
}

// /details/ sayfasında <main> altındaki leaf metinleri sırayla okur.
// İlk noiseSectionStarts eşleşmesinde durur; reklam ve footer satırlarını almaz.
function nd_mainLines() {
    const main = document.querySelector('main') || document.body;
    const out = [];
    for (const el of main.querySelectorAll('*')) {
        if (Array.from(el.children).some(c => (c.textContent || '').trim())) continue;
        const text = cleanText(el.textContent);
        if (!text) continue;
        if (isNoiseSectionStart(text)) break;
        if (out.length && out[out.length - 1].text === text) continue;
        let depth = 0, e = el;
        while (e && e !== main) { if (e.tagName === 'UL') depth++; e = e.parentElement; }
        out.push({ text, bold: isBold(el), depth });
    }
    return out;
}
