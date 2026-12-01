// Profildeki kişi adını okur: önce görünür h1, yoksa document.title / eşleşen h2.
// Başlıkta “İsim | LinkedIn” formatından sol tarafı kullanır.
function getName(mainRegion) {
    const h1 = mainRegion.querySelector("h1");
    let name = cleanText(h1?.textContent);
    if (name) return name;

    const titleName = cleanText((document.title || "").split("|")[0]);
    if (titleName) {
        const h2 = Array.from(mainRegion.querySelectorAll("h2")).find(h => cleanText(h.textContent) === titleName);
        if (h2) return cleanText(h2.textContent);
        return titleName;
    }
    return "";
}

// İsim elemanından yukarı çıkarak üst kartı bulur.
// Kart metninden headline (unvan özeti) ve location satırlarını ayıklar.
function nd_topCard(name) {
    const nameEl = Array.from(document.querySelectorAll("main h1, main h2"))
        .find(h => cleanText(h.textContent) === name);
    if (!nameEl) return {};

    let card = nameEl;
    for (let i = 0; i < 10 && card.parentElement; i++) {
        card = card.parentElement;
        if (/contact info|iletişim bilgi/i.test(card.textContent)) break;
    }
    const lines = card.innerText.split('\n').map(s => s.trim()).filter(Boolean);
    const nameIdx = lines.findIndex(l => l === name);
    const after = nameIdx >= 0 ? lines.slice(nameIdx + 1) : lines;

    const headline = after.find(l => l !== '·' && !/contact info|iletişim/i.test(l)) || "";
    const location = after.find(l =>
        l !== headline && l !== '·' && !/contact info|iletişim/i.test(l) &&
        (l.includes(',') || /türkiye|turkey|istanbul|ankara/i.test(l))
    ) || "";
    return { headline: cleanText(headline), location: cleanText(location) };
}

// Profil fotoğrafının http(s) URL’sini bulur.
// Önce topcard hook / aria-label, sonra isim yakını, en sonda main içindeki displayphoto.
function getProfileImage(mainRegion, name) {
    // img elemanından geçerli http src döndürür; data URI / boş src’leri yok sayar.
    const httpSrc = (el) => {
        const s = el?.currentSrc || el?.src || "";
        return s.startsWith('http') ? s : "";
    };

    const photoBox = document.querySelector('[componentkey*="topcard-logo-image"]')
        || document.querySelector('[aria-label="Profile photo"]')
        || document.querySelector('[aria-label="Profil fotoğrafı"]');
    if (photoBox) {
        const img = photoBox.querySelector('img[src*="profile-displayphoto"]') || photoBox.querySelector('img');
        if (httpSrc(img)) return httpSrc(img);
    }

    const nameEl = Array.from(mainRegion.querySelectorAll('h1, h2'))
        .find(h => cleanText(h.textContent) === name);
    if (nameEl) {
        let card = nameEl;
        for (let i = 0; i < 8 && card && card !== mainRegion; i++) {
            const img = card.querySelector('img[src*="profile-displayphoto"]');
            if (httpSrc(img)) return httpSrc(img);
            card = card.parentElement;
        }
    }

    return httpSrc(mainRegion.querySelector('img[src*="profile-displayphoto"]'));
}
