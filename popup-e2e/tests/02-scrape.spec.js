const { test, expect } = require("../helpers/fixtures");
const {
  loginAs,
  overlay,
  clickOverlayButton,
  stubTabs,
  stubStartScrape,
  stubStartBatchScrape,
  seedDraft,
  sessionTokens,
  waitToast,
  waitBatchHint,
  waitSaveDbHint,
  addBatchUrl,
  openHistory,
  expectStatus
} = require("../helpers/ui");
const { storageSet, reloadPopup } = require("../helpers/extension");
const seed = require("../helpers/seed");

const LI_TAB = {
  id: 99,
  url: "https://www.linkedin.com/in/selcukakarin",
  active: true
};

test.describe("S12–S42 Tarama", () => {
  test("S12 LinkedIn değil", async ({ page }) => {
    await loginAs(page, "user1");
    await stubTabs(page, [{ id: 1, url: "https://example.com", active: true }]);
    await page.locator("#saveDbBtn").click();
    await waitSaveDbHint(page, "Lütfen bir LinkedIn kişi profili sekmesinde olun.");
    await expectStatus(page, "");
  });

  test("S13 Sekme yok", async ({ page }) => {
    await loginAs(page, "user1");
    await stubTabs(page, []);
    await page.locator("#saveDbBtn").click();
    await expectStatus(page, "Aktif sekme bulunamadı.", "error");
  });

  test("S14 Depo ulaşılamaz İptal", async ({ page, mockApi }) => {
    await loginAs(page, "user1");
    mockApi.depotIndexMode = "drop";
    await stubTabs(page, [LI_TAB]);
    await page.locator("#saveDbBtn").click();
    const box = overlay(page, "Sunucuyla bağlantı kurulamadı");
    await expect(box).toContainText("Şirket deposunda bu profilin kayıtlı olup olmadığını kontrol edemedik");
    await box.getByRole("button", { name: "İptal" }).click();
    await expectStatus(page, "Tarama yapılmadı. Sunucu bağlantısı kurulamadı.", "info");
  });

  test("S15 Depo ulaşılamaz yine de", async ({ page, mockApi }) => {
    await loginAs(page, "user1");
    mockApi.depotIndexMode = "drop";
    await stubTabs(page, [LI_TAB]);
    await stubStartScrape(page);
    await page.locator("#saveDbBtn").click();
    await clickOverlayButton(page, "Sunucuyla bağlantı kurulamadı", "Yine de tara");
    await expect(page.locator("#scrapeView")).toBeVisible();
  });

  test("S16 Kayıtlı profil Vazgeç", async ({ page }) => {
    await loginAs(page, "user1");
    await stubTabs(page, [LI_TAB]);
    await page.locator("#saveDbBtn").click();
    const box = overlay(page, "Bu profil bu şirkette kayıtlı.");
    await expect(box).toContainText("1 profil şirket deposunda");
    await box.getByRole("button", { name: "Vazgeç" }).click();
    await expectStatus(page, "");
  });

  test("S17 Kayıtlı profil Devam et", async ({ page }) => {
    await loginAs(page, "user1");
    await stubTabs(page, [LI_TAB]);
    await stubStartScrape(page);
    await page.locator("#saveDbBtn").click();
    await clickOverlayButton(page, "Bu profil bu şirkette kayıtlı.", "Devam et");
    await expect(page.locator("#scrapeView")).toBeVisible();
    await expect(page.locator("#scrapeProgressMsg")).toHaveText("Profil verileri çekiliyor...");
    await expect(page.locator("#scrapeCancelBtn")).toHaveText("Taramayı İptal Et");
  });

  test("S18 Yerel taslak yeniden tarat Vazgeç", async ({ page, mockApi }) => {
    await loginAs(page, "user1");
    mockApi.candidates = [];
    await seedDraft(page, {
      profileUrl: "https://www.linkedin.com/in/local-only",
      name: "Taslak Kişi"
    });
    await stubTabs(page, [{ id: 2, url: "https://www.linkedin.com/in/local-only", active: true }]);
    await page.locator("#saveDbBtn").click();
    const box = overlay(page, "Bu profil daha önce tarandı.");
    await expect(box).toContainText("1 profil Adaylar’da taslak");
    await box.getByRole("button", { name: "Vazgeç" }).click();
    await expectStatus(page, "");
  });

  test("S19 İlerleme metinleri", async ({ page }) => {
    await sessionTokens(page);
    const msgs = [
      "Profil verileri çekiliyor...",
      "Deneyimler çekiliyor...",
      "Eğitim bilgileri çekiliyor...",
      "Yetenekler çekiliyor...",
      "Diller çekiliyor...",
      "Ana profile dönülüyor..."
    ];
    for (const message of msgs) {
      await storageSet(page, {
        popupView: "scrape",
        scrapeState: { status: "running", message, error: null, tabId: 1, updatedAt: Date.now() }
      });
      await expect(page.locator("#scrapeView")).toBeVisible();
      await expect(page.locator("#scrapeProgressMsg")).toHaveText(message);
    }
  });

  test("S20 İptal", async ({ page }) => {
    await sessionTokens(page);
    await storageSet(page, {
      popupView: "scrape",
      scrapeState: {
        status: "running",
        message: "Profil verileri çekiliyor...",
        error: null,
        tabId: 1,
        updatedAt: Date.now()
      }
    });
    await expect(page.locator("#scrapeView")).toBeVisible();
    await page.evaluate(() => {
      chrome.runtime.sendMessage = (msg, cb) => {
        if (typeof cb === "function") cb({ ok: true });
      };
    });
    await page.locator("#scrapeCancelBtn").click();
    await expect(page.locator("#scrapeCancelBtn")).toHaveText("İptal ediliyor...");
    await storageSet(page, {
      scrapeState: {
        status: "idle",
        message: "Tarama iptal edildi.",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      }
    });
    await waitToast(page, "Tarama iptal edildi.");
    await expect(page.locator("#mainView")).toBeVisible();
    await expectStatus(page, "");
  });

  test("S21 İptal isteği fail", async ({ page }) => {
    await sessionTokens(page);
    await storageSet(page, {
      popupView: "scrape",
      scrapeState: {
        status: "running",
        message: "Profil verileri çekiliyor...",
        error: null,
        tabId: 1,
        updatedAt: Date.now()
      }
    });
    await page.evaluate(() => {
      chrome.runtime.sendMessage = (msg, cb) => {
        chrome.runtime.lastError = { message: "fail" };
        if (typeof cb === "function") cb();
      };
    });
    await page.locator("#scrapeCancelBtn").click();
    await expectStatus(page, "İptal isteği gönderilemedi.", "error");
    await expect(page.locator("#scrapeCancelBtn")).toHaveText("Taramayı İptal Et");
  });

  test("S22 Tarama biter", async ({ page }) => {
    await sessionTokens(page);
    const model = seed.DRAFT_MODEL;
    await storageSet(page, {
      popupView: "main",
      reviewReturnTo: "main",
      scrapeState: {
        status: "idle",
        message: "Aday inceleme paneli hazır.",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      },
      scrapeInbox: {
        activeId: "inbox-1",
        open: true,
        items: [{
          id: "inbox-1",
          name: (model.basics && model.basics.name) || "Aday",
          handle: "draft-user",
          model
        }]
      }
    });
    await reloadPopup(page);
    await expect(page.locator("#scrapeReviewPanel")).toBeVisible();
    await expect(page.locator("#scrapeReviewPanel")).toHaveAttribute("aria-hidden", "false");
    await expect(page.locator("#srSaveBtn")).toHaveText("Adayı Kaydet");
    await expect(page.locator("#srDraftBtn")).toHaveText("Adayı Taslak olarak bırak");
    await expect(page.locator("#srDeleteBtn")).toHaveText("Tarama Verisini Sil");
    await expect(page.locator("#reviewView")).toBeVisible();
  });

  test("S23 Tarama hatası", async ({ page }) => {
    await sessionTokens(page);
    await storageSet(page, {
      popupView: "main",
      scrapeState: {
        status: "error",
        message: "",
        error: "Bu sayfada çalışmıyor. LinkedIn profil sayfasında mısın?",
        tabId: 1,
        updatedAt: Date.now()
      }
    });
    await reloadPopup(page);
    await expectStatus(page, "Bu sayfada çalışmıyor. LinkedIn profil sayfasında mısın?", "error");
  });

  test("S24 SW başlatılamadı", async ({ page }) => {
    await loginAs(page, "user1");
    await stubTabs(page, [{ id: 3, url: "https://www.linkedin.com/in/nobody", active: true }]);
    await page.evaluate(() => {
      chrome.runtime.sendMessage = (msg, cb) => {
        chrome.runtime.lastError = { message: "SW" };
        if (typeof cb === "function") cb();
      };
    });
    await page.locator("#saveDbBtn").click();
    await expectStatus(page, "Arka plan taraması başlatılamadı. Eklentiyi yeniden yükleyin.", "error");
  });

  test("S25 Hem taslak hem depo", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page, {
      profileUrl: "https://www.linkedin.com/in/selcukakarin",
      name: "Selcuk Akarin"
    });
    await stubTabs(page, [LI_TAB]);
    await page.locator("#saveDbBtn").click();
    const box = overlay(page, "Bu profil bu şirkette kayıtlı.");
    await expect(box).toContainText("1 profil şirket deposunda, 1 profil Adaylar’da taslak");
    await expect(box.getByRole("button", { name: "Yeniden tarat" })).toBeVisible();
  });

  test("S26 Kayıtlı profil Devam gövde", async ({ page }) => {
    await loginAs(page, "user1");
    await stubTabs(page, [LI_TAB]);
    await page.locator("#saveDbBtn").click();
    const box = overlay(page, "Bu profil bu şirkette kayıtlı.");
    await expect(box.getByRole("button", { name: "Devam et" })).toBeVisible();
    await expect(box).not.toContainText("kendiliğinden değişmez");
  });

  test("S27 İkinci tarama", async ({ page }) => {
    await loginAs(page, "user1");
    await stubTabs(page, [{ id: 4, url: "https://www.linkedin.com/in/nobody", active: true }]);
    await page.evaluate(() => {
      chrome.runtime.sendMessage = (msg, cb) => {
        if (msg && msg.type === "START_SCRAPE") {
          if (typeof cb === "function") cb({ ok: false, error: "Zaten bir tarama sürüyor." });
          return;
        }
        if (typeof cb === "function") cb();
      };
    });
    await page.locator("#saveDbBtn").click();
    await expectStatus(page, "Zaten bir tarama sürüyor.", "error");
  });

  test("S28 Çoklu tarama kromu", async ({ page }) => {
    await loginAs(page, "user1");
    await expect(page.locator("label[for='batchUrlInput']")).toHaveText("LinkedIn profil URL’si");
    await expect(page.locator("#batchUrlInput")).toHaveAttribute(
      "placeholder",
      "https://www.linkedin.com/in/..."
    );
    await expect(page.locator("#batchAddBtn")).toHaveText("Ekle");
    await expect(page.locator("#batchCsvBtn")).toHaveText("CSV yükle");
    await expect(page.locator("#batchUrlEmpty")).toHaveText("Henüz link eklenmedi.");
    await expect(page.locator("#batchScrapeBtn")).toHaveText("Listeyi sırayla tara");
    await expect(page.locator("#batchScrapeBtn")).toBeDisabled();
    await expect(page.locator("#batchClearBtn")).toHaveClass(/hidden/);
  });

  test("S29 Boş Ekle", async ({ page }) => {
    await loginAs(page, "user1");
    await page.locator("#batchAddBtn").click();
    await expectStatus(page, "Eklemek için bir profil linki yazın.", "error");
    await expect(page.locator("#batchUrlList .batch-url-row")).toHaveCount(0);
  });

  test("S30 Geçersiz URL", async ({ page }) => {
    await loginAs(page, "user1");
    await addBatchUrl(page, "https://example.com/not-a-profile");
    await expectStatus(page, "Geçerli LinkedIn profil linki yazın.", "error");
    await expect(page.locator("#batchUrlList .batch-url-row")).toHaveCount(0);
  });

  test("S31 Link ekle", async ({ page }) => {
    await loginAs(page, "user1");
    await addBatchUrl(page, "https://www.linkedin.com/in/fresh-person");
    await expect(page.locator("#batchUrlInput")).toHaveValue("");
    await expect(page.locator("#batchUrlList .batch-url-row")).toHaveCount(1);
    await expect(page.locator("#batchUrlList .hist-del")).toHaveCount(1);
    await expect(page.locator("#batchUrlEmpty")).toHaveClass(/hidden/);
    await expectStatus(page, "Link listeye eklendi.", "info");
    await expect(page.locator("#batchClearBtn")).toBeVisible();
    await expect(page.locator("#batchScrapeBtn")).toBeEnabled();
  });

  test("S32 Çift URL sarı kapsül", async ({ page }) => {
    await loginAs(page, "user1");
    await addBatchUrl(page, "https://www.linkedin.com/in/fresh-person");
    await addBatchUrl(page, "https://www.linkedin.com/in/fresh-person");
    await waitBatchHint(page, "Bu profil zaten listede.");
    await expect(page.locator("#batchUrlList .batch-url-row")).toHaveCount(1);
    await expect(page.locator(".toast-bubble").filter({ hasText: "Bu profil zaten listede." })).toHaveCount(0);
  });

  test("S33 Çöp ile kaldır", async ({ page }) => {
    await loginAs(page, "user1");
    await addBatchUrl(page, "https://www.linkedin.com/in/fresh-person");
    await page.locator("#batchUrlList .hist-del").click();
    await expect(page.locator("#batchUrlList .batch-url-row")).toHaveCount(0);
    await expect(page.locator("#batchUrlEmpty")).toHaveText("Henüz link eklenmedi.");
    await expect(page.locator("#batchScrapeBtn")).toBeDisabled();
  });

  test("S34 Temizle 2+", async ({ page }) => {
    await loginAs(page, "user1");
    await addBatchUrl(page, "https://www.linkedin.com/in/fresh-person");
    await addBatchUrl(page, "https://www.linkedin.com/in/second-person");
    await expect(page.locator("#batchClearBtn")).toBeVisible();
    await expect(page.locator("#batchClearBtn")).toHaveText("Listeyi temizle");
    await page.locator("#batchClearBtn").click();
    await expect(page.locator("#batchUrlList .batch-url-row")).toHaveCount(0);
    await expectStatus(page, "Liste temizlendi.", "info");
    await expect(page.locator("#batchClearBtn")).toHaveClass(/hidden/);
  });

  test("S35 Boş liste tara", async ({ page }) => {
    await loginAs(page, "user1");
    let started = false;
    await page.evaluate(() => {
      window.__batchStarted = false;
      chrome.runtime.sendMessage = (msg, cb) => {
        if (msg && msg.type === "START_BATCH_SCRAPE") window.__batchStarted = true;
        if (typeof cb === "function") cb();
      };
    });
    await page.locator("#batchScrapeBtn").evaluate((el) => { el.disabled = false; });
    await page.locator("#batchScrapeBtn").click();
    await expectStatus(page, "Listeye en az bir profil linki ekleyin.", "error");
    started = await page.evaluate(() => !!window.__batchStarted);
    expect(started).toBeFalsy();
  });

  test("S36 Batch URL persist", async ({ page }) => {
    await loginAs(page, "user1");
    await addBatchUrl(page, "https://www.linkedin.com/in/fresh-person");
    await page.locator("#batchUrlInput").fill("https://www.linkedin.com/in/half-typed");
    await page.evaluate(() => {
      if (typeof persistOpenPanelDraft === "function") return persistOpenPanelDraft();
    });
    await reloadPopup(page);
    await expect(page.locator("#mainView")).toBeVisible();
    await expect(page.locator("#batchUrlList .batch-url-row")).toHaveCount(1);
    await expect(page.locator("#batchUrlInput")).toHaveValue("https://www.linkedin.com/in/half-typed");
  });

  test("S37 Batch kayıtlı overlay", async ({ page }) => {
    await loginAs(page, "user1");
    await addBatchUrl(page, "https://www.linkedin.com/in/osman-soylemez");
    await page.locator("#batchScrapeBtn").click();
    const box = overlay(page, "1 profil şirkette kayıtlı");
    await expect(box).toContainText("1 profil şirket deposunda");
    await expect(box).toContainText("Depo");
    await expect(box.getByRole("button", { name: "Taramaya devam" })).toBeVisible();
    await box.getByRole("button", { name: "Vazgeç" }).click();
    await expectStatus(page, "");
  });

  test("S38 Batch başlar", async ({ page }) => {
    await loginAs(page, "user1");
    await stubStartBatchScrape(page);
    await addBatchUrl(page, "https://www.linkedin.com/in/brand-new-handle");
    await page.locator("#batchScrapeBtn").click();
    await expect(page.locator("#scrapeView")).toBeVisible();
    await expect(page.locator("#scrapeProgressMsg")).toHaveText("Profil verileri çekiliyor...");
    const model = seed.DRAFT_MODEL;
    await storageSet(page, {
      popupView: "main",
      scrapeState: {
        status: "idle",
        message: "1 aday inceleme paneline eklendi.",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      },
      scrapeInbox: {
        activeId: "batch-1",
        open: true,
        items: [{
          id: "batch-1",
          name: "Brand New",
          handle: "brand-new-handle",
          model: Object.assign({}, model, {
            profileUrl: "https://www.linkedin.com/in/brand-new-handle",
            basics: Object.assign({}, model.basics, { name: "Brand New" })
          })
        }]
      }
    });
    await reloadPopup(page);
    await expect(page.locator("#scrapeReviewPanel")).toBeVisible();
    await expect(page.locator("#srTitle")).toHaveText("Brand New");
  });

  test("S39 Scrape inceleme paneli", async ({ page }) => {
    await sessionTokens(page);
    const model = seed.DRAFT_MODEL;
    await storageSet(page, {
      popupView: "main",
      scrapeState: {
        status: "idle",
        message: "Aday inceleme paneli hazır.",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      },
      scrapeInbox: {
        activeId: "p1",
        open: true,
        items: [
          { id: "p1", name: "Panel Aday 1", handle: "panel-1", model },
          { id: "p2", name: "Panel Aday 2", handle: "panel-2", model: Object.assign({}, model, {
            profileUrl: "https://www.linkedin.com/in/panel-2",
            basics: Object.assign({}, model.basics, { name: "Panel Aday 2" })
          }) }
        ]
      }
    });
    await reloadPopup(page);
    await expect(page.locator("#scrapeReviewPanel")).toBeVisible();
    await expect(page.locator("#srTabs")).toBeVisible();
    await expect(page.locator("#srTabs .rw-tab")).toHaveCount(2);
    await expect(page.locator("#srTitle")).toHaveText("Panel Aday 1");
    await page.locator("#srTabs .rw-tab", { hasText: "Panel Aday 2" }).click();
    await expect(page.locator("#srTitle")).toHaveText("Panel Aday 2");
    await page.locator("#srCloseBtn").click();
    const closeBox = overlay(page, "taranan aday silinsin mi?");
    await closeBox.getByRole("button", { name: "Sil ve kapat" }).click();
    await expect(page.locator("#scrapeReviewPanel")).toHaveClass(/hidden/);
    const inbox = await page.evaluate(() => new Promise((resolve) => {
      chrome.storage.local.get("scrapeInbox", (data) => resolve(data.scrapeInbox || null));
    }));
    expect(inbox).toBeNull();
  });

  test("S40 Panel Sil sekmeyi düşür", async ({ page }) => {
    await sessionTokens(page);
    const model = seed.DRAFT_MODEL;
    await storageSet(page, {
      popupView: "main",
      scrapeState: {
        status: "idle",
        message: "Aday inceleme paneli hazır.",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      },
      scrapeInbox: {
        activeId: "p1",
        open: true,
        items: [
          { id: "p1", name: "Silinecek 1", handle: "del-1", model },
          { id: "p2", name: "Kalan 2", handle: "keep-2", model: Object.assign({}, model, {
            profileUrl: "https://www.linkedin.com/in/keep-2",
            basics: Object.assign({}, model.basics, { name: "Kalan 2" })
          }) }
        ]
      }
    });
    await reloadPopup(page);
    await expect(page.locator("#scrapeReviewPanel")).toBeVisible();
    await page.locator("#srDeleteBtn").click();
    await expect(page.locator("#scrapeReviewPanel")).toBeVisible();
    await expect(page.locator("#srTabs")).toHaveClass(/hidden/);
    await expect(page.locator("#srTitle")).toHaveText("Kalan 2");
    const inbox = await page.evaluate(() => new Promise((resolve) => {
      chrome.storage.local.get("scrapeInbox", (data) => resolve(data.scrapeInbox || null));
    }));
    expect(inbox && inbox.items && inbox.items.length).toBe(1);
  });

  test("S41 Panel Taslak bırak", async ({ page }) => {
    await sessionTokens(page);
    const model = Object.assign({}, seed.DRAFT_MODEL, {
      profileUrl: "https://www.linkedin.com/in/panel-draft-one",
      basics: Object.assign({}, seed.DRAFT_MODEL.basics, { name: "Panel Draft One" })
    });
    await storageSet(page, {
      popupView: "main",
      storageUserId: "1",
      "candidateHistory:1": [],
      scrapeState: {
        status: "idle",
        message: "Aday inceleme paneli hazır.",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      },
      scrapeInbox: {
        activeId: "d1",
        open: true,
        items: [{ id: "d1", name: "Panel Draft One", handle: "panel-draft-one", model }]
      }
    });
    await reloadPopup(page);
    await expect(page.locator("#scrapeReviewPanel")).toBeVisible();
    await page.locator("#srDraftBtn").click();
    await waitToast(page, "Panel Draft One taslak olarak kaydedildi");
    await expect(page.locator("#scrapeReviewPanel")).toHaveClass(/hidden/);
    await openHistory(page);
    await expect(page.locator("#historyList")).toContainText("Panel Draft One");
    await expect(page.locator("#historyList")).toContainText("Taslak");
  });

  test("S42 Panel Kaydet", async ({ page }) => {
    await sessionTokens(page);
    const model = Object.assign({}, seed.DRAFT_MODEL, {
      profileUrl: "https://www.linkedin.com/in/panel-save-one",
      basics: Object.assign({}, seed.DRAFT_MODEL.basics, {
        name: "Panel Save One",
        email: "panel-save-one@linkedin.local"
      })
    });
    await storageSet(page, {
      popupView: "main",
      scrapeState: {
        status: "idle",
        message: "Aday inceleme paneli hazır.",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      },
      scrapeInbox: {
        activeId: "s1",
        open: true,
        items: [{ id: "s1", name: "Panel Save One", handle: "panel-save-one", model }]
      }
    });
    await reloadPopup(page);
    await expect(page.locator("#scrapeReviewPanel")).toBeVisible();
    await page.locator("#srSaveBtn").click();
    await waitToast(page, "Aday şirket deposuna kaydedildi.");
    await expect(page.locator("#scrapeReviewPanel")).toHaveClass(/hidden/);
    await expect(page.locator("#historyView")).toBeVisible();
    const inbox = await page.evaluate(() => new Promise((resolve) => {
      chrome.storage.local.get("scrapeInbox", (data) => resolve(data.scrapeInbox || null));
    }));
    expect(inbox).toBeNull();
  });
});
