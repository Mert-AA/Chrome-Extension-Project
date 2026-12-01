// Popup ↔ content köprüsü: gelen chrome.runtime mesajlarını türüne göre işler.
// Desteklenen tipler: PING, GET_DETAILS, GET_DATA.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    // Content script’in ayakta olduğunu ve o anki sayfa URL’sini bildirir.
    // enrich gezinirken waitForTabUrl bu cevabı kullanır.
    if (msg?.type === "PING") {
        sendResponse({ ok: true, href: window.location.href });
        return true;
    }

    // /details/{kind}/ sayfasında junk yükler, scroll eder, tam listeyi döner.
    // kind: experience | education | skills | languages.
    if (msg?.type === "GET_DETAILS") {
        (async () => {
            try {
                await junkReady;
                if (!/linkedin\.com\/in\/[^/]+\/details\//.test(window.location.href)) {
                    throw new Error("Detay sayfasında değil.");
                }
                await autoScrollToLoad();
                sendResponse({ ok: true, data: nd_getDetails(msg.kind) });
            } catch (error) {
                console.error("LinkedIn Details Error:", error);
                sendResponse({ ok: false, error: error.message });
            }
        })();
        return true;
    }

    if (msg?.type !== "GET_DATA") return;

    // Ana /in/... profilinde scrap yapar; sonucu popup’a gönderir.
    (async () => {
        try {
            await junkReady;
            if (!window.location.href.includes("linkedin.com/in/")) {
                throw new Error("Lütfen bir LinkedIn kişi profili sayfasında (linkedin.com/in/...) olduğunuzdan emin olun.");
            }

            await autoScrollToLoad();
            const profileData = extractProfile();

            if (!profileData.basics.name || profileData.basics.name === "Unknown Profile") {
                throw new Error("Profil verileri okunamadı. Sayfanın tam yüklendiğinden emin olup tekrar deneyin.");
            }

            sendResponse({ ok: true, data: profileData });
        } catch (error) {
            console.error("LinkedIn Extraction Error:", error);
            sendResponse({ ok: false, error: error.message });
        }
    })();

    return true;
});
