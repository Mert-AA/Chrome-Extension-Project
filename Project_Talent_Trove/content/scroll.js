// LinkedIn profilinin gerçekten kaydırıldığı iç container’ı bulur (çoğu zaman main).
// window.scrollTo yetmez; overflow-y: auto/scroll olan en uygun eleman seçilir.
function findScrollContainer() {
    let best = null;
    document.querySelectorAll('main, main *').forEach(el => {
        let oy;
        try { oy = getComputedStyle(el).overflowY; } catch (_) { return; }
        if (/auto|scroll|overlay/.test(oy) && el.scrollHeight > el.clientHeight + 300 && el.clientHeight > 150) {
            if (!best || el.scrollHeight > best.scrollHeight) best = el;
        }
    });
    return best;
}

// Lazy yüklenen Experience / Education / Skills vb. section’ların DOM’a gelmesi için aşağı kaydırır.
// Alta ulaşınca bir süre bekler, sonra en üste döner (top-card fotoğrafı için).
async function autoScrollToLoad() {
    let stagnant = 0;
    for (let pass = 0; pass < 80; pass++) {
        const target = findScrollContainer();
        if (!target) {
            window.scrollBy(0, window.innerHeight * 0.8);
            await sleep(400);
            if (pass > 12) break;
            continue;
        }
        const before = target.scrollTop;
        target.scrollTop = before + Math.max(target.clientHeight * 0.8, 400);
        window.scrollBy(0, window.innerHeight * 0.8);
        await sleep(450);
        if (target.scrollTop <= before + 2) {
            stagnant++;
            if (stagnant >= 2) break;
        } else {
            stagnant = 0;
        }
    }

    await sleep(600);
    const target = findScrollContainer();
    if (target) target.scrollTop = 0;
    window.scrollTo(0, 0);
    await sleep(500);
}
