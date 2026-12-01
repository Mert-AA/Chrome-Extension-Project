const { test, expect } = require("../helpers/fixtures");
const {
  loginAs,
  sessionTokens,
  openHistory,
  seedDraft,
  overlay,
  clickOverlayButton,
  waitToast,
  expectStatus
} = require("../helpers/ui");
const { storageSet, reloadPopup } = require("../helpers/extension");
const seed = require("../helpers/seed");

test.describe("S43–S77 Adaylar", () => {
  test("S43 Adaylar kromu", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await expect(page.locator("#historyView h3")).toHaveCount(0);
    await expect(page.locator("#historyRefreshBtn")).toBeVisible();
    await expect(page.locator("#tabAdaylar")).toHaveClass(/is-active/);
    await expect(page.locator("#historyBackBtn")).toHaveCount(0);
    await expect(page.locator("#appTabs")).toBeVisible();
    await expect(page.locator("#histSearch")).toHaveAttribute("placeholder", "Ad veya profil ara...");
    await expect(page.locator("#histFilterStatus option").first()).toHaveText("Tümü (durum)");
    await expect(page.locator("#histFilterDepot option").first()).toHaveText("Tümü (kayıt)");
    await expect(page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-check input")).toBeVisible();
    await expect(page.locator("#historyBulkBar")).toHaveClass(/hidden/);
  });

  test("S44 Yükleniyor", async ({ page, mockApi }) => {
    mockApi.depotDelayMs = 800;
    await loginAs(page, "user1");
    await page.locator("#tabAdaylar").click();
    await expect(page.locator("#historyList")).toContainText("Yükleniyor...");
  });

  test("S45 Kart içeriği", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await expect(page.locator("#historyList")).toContainText("Osman SÖYLEMEZ");
    await expect(page.locator("#historyList")).toContainText("Beyza Zehra Olgunsoy");
    await expect(page.locator("#historyList")).toContainText("Gönderildi");
    await expect(page.locator("#historyList")).toContainText("Şirkette kayıtlı");
    await expect(page.locator("#historyList .hist-age").first()).toBeVisible();
    await expect(page.locator("#historyList .hist-age").first()).toHaveText(/Bugün|\d+ gün|\d+ hafta|\d+ ay/);
    const openBtn = page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-open");
    await expect(openBtn).toBeVisible();
    await page.evaluate(() => {
      window.__openedTabs = [];
      chrome.tabs.create = (opts) => {
        window.__openedTabs.push(opts || {});
        return Promise.resolve({ id: 501, url: opts && opts.url });
      };
    });
    await openBtn.click();
    await expect.poll(async () => page.evaluate(() => (window.__openedTabs[0] && window.__openedTabs[0].url) || "")).toMatch(/linkedin\.com\/in\/osman-soylemez/i);
    const rescanBtn = page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-rescan");
    await expect(rescanBtn).toBeVisible();
    await page.evaluate(() => {
      window.__scrapeMsgs = [];
      chrome.tabs.query = (q, cb) => {
        const result = Promise.resolve([]);
        if (typeof cb === "function") result.then(cb);
        return result;
      };
      chrome.tabs.create = (opts) => Promise.resolve({ id: 77, url: opts && opts.url });
      chrome.runtime.sendMessage = (msg, cb) => {
        window.__scrapeMsgs.push(msg || {});
        if (typeof cb === "function") cb({ ok: true });
      };
    });
    await rescanBtn.click();
    await expect(page.locator("#scrapeView")).toBeVisible();
    await expect.poll(async () => page.evaluate(() => {
      const msg = (window.__scrapeMsgs || []).find((m) => m && m.type === "START_SCRAPE");
      return msg ? (msg.tabId + " " + (msg.url || "")) : "";
    })).toMatch(/77 .*osman-soylemez/i);
  });

  test("S46 Ada göre arama", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#histSearch").fill("Osman");
    await expect(page.locator("#historyList")).toContainText("Osman SÖYLEMEZ");
    await expect(page.locator("#historyList")).not.toContainText("Beyza Zehra Olgunsoy");
  });

  test("S47 Handle arama", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#histSearch").fill("beyzazehra");
    await expect(page.locator("#historyList")).toContainText("Beyza Zehra Olgunsoy");
  });

  test("S48 Durum Taslak", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.locator("#histFilterStatus").selectOption("draft");
    await expect(page.locator("#historyList")).toContainText("Taslak");
    await expect(page.locator("#historyList")).not.toContainText("Gönderildi");
  });

  test("S49 Durum Gönderildi", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.locator("#histFilterStatus").selectOption("sent");
    await expect(page.locator("#historyList")).not.toContainText("Yerel Taslak");
    await expect(page.locator("#historyList")).toContainText("Gönderildi");
  });

  test("S50 Kayıt şirkette", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.locator("#histFilterDepot").selectOption("present");
    await expect(page.locator("#historyList")).not.toContainText("Şirkette yok");
  });

  test("S51 Yalnızca taslak", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.locator("#histFilterDepot").selectOption("absent");
    await expect(page.locator("#historyList")).toContainText("Yerel Taslak");
    await expect(page.locator("#historyList")).not.toContainText("Osman SÖYLEMEZ");
  });

  test("S52 Filtre boş", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#histSearch").fill("xyz");
    await expect(page.locator("#historyList")).toContainText("Filtreyle eşleşen aday yok.");
    await expectStatus(page, "kayıttan 0 gösteriliyor.", "info", { mode: "contain" });
  });

  test("S53 Yenile", async ({ page, mockApi }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    mockApi.candidates.push({
      name: "Yeni Aday",
      linkedin_handle: "yeni-aday",
      profile_url: "https://www.linkedin.com/in/yeni-aday",
      updated_at: "2026-03-01T10:00:00Z"
    });
    await page.locator("#historyRefreshBtn").click();
    await expect(page.locator("#historyList")).toContainText("Yeni Aday");
  });

  test("S54 Tarama sekmesine dönüş", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator('#appTabs [data-tab="tarama"]').click();
    await expect(page.locator("#mainView")).toBeVisible();
    await expect(page.locator("#historyView")).toBeHidden();
    await expect(page.locator("#batchUrlInput")).toBeVisible();
  });

  test("S55 Gönderileni aç", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#historyList .hist-item", { hasText: "Osman SÖYLEMEZ" }).click();
    await expect(page.locator("#reviewView")).toBeVisible();
    await expect(page.locator("#rvName")).toHaveValue("Osman SÖYLEMEZ");
    await expect(page.locator("#rvEmail")).toHaveValue("osman@example.com");
    await expect(page.locator("#rvSaveBtn")).toHaveText("Değişiklikleri Kaydet");
    await expect(page.locator("#rvSaveBtn")).toBeDisabled();
    await expectStatus(page, "");
  });

  test("S56 Taslağı aç", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.locator("#historyList .hist-item", { hasText: "Yerel Taslak" }).click();
    await expect(page.locator("#rvSaveBtn")).toHaveText("Adayı Kaydet");
    await expect(page.locator("#startPipelineBtn")).toBeDisabled();
    await expect(page.locator("#pipelineHint")).toHaveText(
      "İşe alım süreci başlatmak için adayı önce kaydedin."
    );
    await expect(page.locator("#pipelineApps")).toContainText(
      "Kayıt sonrası iş akışları burada listelenir."
    );
  });

  test("S57 Taslak sil Vazgeç", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.locator("#historyList .hist-del").click();
    const box = overlay(page, "Taslak silinsin mi?");
    await expect(box).toContainText("Bu taslak yalnızca eklentide duruyor");
    await box.getByRole("button", { name: "Vazgeç" }).click();
    await expect(page.locator("#historyList")).toContainText("Yerel Taslak");
  });

  test("S58 Taslak sil onay", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.locator("#historyList .hist-del").click();
    await clickOverlayButton(page, "Taslak silinsin mi?", "Sil");
    await expectStatus(page, "1 taslak silindi.", "info");
    await expect(page.locator("#historyList")).not.toContainText("Yerel Taslak");
  });

  test("S59 Boş depo", async ({ page, mockApi }) => {
    mockApi.candidates = [];
    await loginAs(page, "user1");
    await openHistory(page);
    await expect(page.locator("#historyList")).toContainText(
      "Bu şirkette kayıtlı aday yok. Yeni tarama taslak olarak burada görünür."
    );
  });

  test("S60 Liste fail", async ({ page }) => {
    await loginAs(page, "user1");
    await page.evaluate(() => {
      window.getHistoryList = async () => {
        throw new Error("boom");
      };
    });
    await page.locator("#tabAdaylar").click();
    await expect(page.locator("#historyList")).toContainText("Adaylar yüklenemedi. Yenile’yi deneyin.");
    await expectStatus(page, "Adaylar yüklenemedi.", "error");
  });

  test("S61 Depo doğrulanamadı", async ({ page, mockApi }) => {
    mockApi.depotIndexMode = "fail";
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await expect(page.locator("#historyList")).toContainText("Şirket ?");
    await expectStatus(page, "Adaylar yüklendi (şirket deposu durumu alınamadı).", "info");
  });

  test("S62 Kısmi filtre sayacı", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    const n = await page.locator("#historyList .hist-item").count();
    await page.locator("#histSearch").fill("Osman");
    await expect(page.locator("#historyList .hist-item")).toHaveCount(1);
    await expectStatus(page, n + " kayıttan 1 gösteriliyor.", "info");
  });

  test("S63 Taslak sil başvuru uyarısı", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page, {
      profileUrl: "https://www.linkedin.com/in/selcukakarin",
      name: "Selcuk Akarin"
    });
    await openHistory(page);
    await page.locator("#historyList .hist-del").click();
    await expect(overlay(page, "Taslak silinsin mi?")).toContainText(
      "Bu kişi şirket deposunda kayıtlı ve bir işe atanmış"
    );
  });

  test("S64 Taslak sil hata", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.evaluate(() => {
      window.removeHistoryEntry = async () => false;
    });
    await page.locator("#historyList .hist-del").click();
    await clickOverlayButton(page, "Taslak silinsin mi?", "Sil");
    await expectStatus(page, "Kayıt silinemedi.", "error");
    await expect(page.locator("#historyList")).toContainText("Yerel Taslak");
  });

  test("S65 Şirket kartı 404", async ({ page, mockApi }) => {
    mockApi.savedCandidateMode = "404";
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#historyList .hist-item", { hasText: "Osman SÖYLEMEZ" }).click();
    await expectStatus(page, "Aday şirket deposunda bulunamadı.", "error");
  });

  test("S66 Kaydet sonrası yerel taslak düşer", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page, {
      profileUrl: "https://www.linkedin.com/in/osman-soylemez",
      name: "Osman SÖYLEMEZ"
    });
    await openHistory(page);
    await page.locator("#historyList .hist-item", { hasText: "Osman SÖYLEMEZ" }).first().click();
    await expect(page.locator("#rvSaveBtn")).toHaveText("Adayı Kaydet");
    await page.locator("#rvSaveBtn").click();
    await waitToast(page, "Aday şirket deposuna kaydedildi.");
    await expect(page.locator("#reviewView")).toBeVisible();
    await page.locator("#rvBackBtn").click();
    await expect(page.locator("#historyView")).toBeVisible();
    await expect(page.locator("#historyList .hist-del")).toHaveCount(0);
    await expect(page.locator("#historyList")).toContainText("Gönderildi");
  });

  test("S67 Yerel sent → taslak", async ({ page }) => {
    await sessionTokens(page);
    await storageSet(page, {
      "candidateHistory:1": [
        {
          id: "sentlocal1",
          status: "sent",
          savedAt: Date.now(),
          model: {
            profileUrl: "https://www.linkedin.com/in/ghost-person",
            basics: { name: "Hayalet", email: "a@b.c", location: "", summary: "", image: "" }
          }
        }
      ]
    });
    await openHistory(page);
    await expect(page.locator("#historyList")).toContainText("Hayalet");
    await expect(page.locator("#historyList")).toContainText("Taslak");
    await expect(page.locator("#historyList .hist-del")).toHaveCount(1);
  });

  test("S68 Yalnızca taslak + depo fail", async ({ page, mockApi }) => {
    mockApi.depotIndexMode = "fail";
    await loginAs(page, "user1");
    await seedDraft(page);
    await openHistory(page);
    await page.locator("#histFilterDepot").selectOption("absent");
    await expect(page.locator("#historyList")).toContainText("Filtreyle eşleşen aday yok.");
    await expectStatus(page, "kayıttan 0 gösteriliyor.", "info", { mode: "contain" });
  });

  test("S69 Taslak depo satırını ezer", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page, {
      profileUrl: "https://www.linkedin.com/in/osman-soylemez",
      name: "Osman SÖYLEMEZ"
    });
    await openHistory(page);
    const cards = page.locator("#historyList .hist-item", { hasText: "Osman SÖYLEMEZ" });
    await expect(cards).toHaveCount(1);
    await expect(page.locator("#historyList")).toContainText("Taslak");
    await expect(page.locator("#historyList")).toContainText("Şirkette kayıtlı");
    await cards.click();
    await expect(page.locator("#rvSaveBtn")).toHaveText("Adayı Kaydet");
  });

  test("S70 Adaylar taslak rozeti", async ({ page }) => {
    await loginAs(page, "user1");
    await expect(page.locator("#historyBtnDraftHint")).toHaveClass(/hidden/);
    await seedDraft(page);
    const hint = page.locator("#historyBtnDraftHint");
    await expect(hint).toHaveText("1");
    await expect(hint).not.toHaveClass(/hidden/);
    const colors = await hint.evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, color: s.color };
    });
    expect(colors.bg).toBe("rgb(255, 243, 224)");
    expect(colors.color).toBe("rgb(230, 81, 0)");
    const drafts = [];
    for (let i = 0; i < 10; i++) {
      drafts.push({
        id: "draft10-" + i,
        status: "draft",
        savedAt: Date.now(),
        model: Object.assign({}, seed.DRAFT_MODEL, {
          profileUrl: "https://www.linkedin.com/in/draft-" + i,
          basics: Object.assign({}, seed.DRAFT_MODEL.basics, { name: "Taslak " + i })
        })
      });
    }
    await storageSet(page, { "candidateHistory:1": drafts });
    await expect(hint).toHaveText("9+");
  });

  test("S71 Checkbox ve alt çubuk", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await expect(page.locator("#historyBulkBar")).toHaveClass(/hidden/);
    await page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-check input").check();
    await expect(page.locator("#historyBulkBar")).toBeVisible();
    await expect(page.locator("#historyBulkScrapeBtn")).toHaveText("Tara");
    await expect(page.locator("#historyBulkDelBtn")).toBeDisabled();
    await expect(page.locator("#historyBulkDelWrap")).toHaveAttribute(
      "data-tip",
      "Şirkette kayıtlı olan ve gönderilmiş kullanıcılar silinemez."
    );
    await expect(page.locator("#historyBulkClearBtn")).toHaveText("Seçimleri kaldır");
    await page.locator("#historyBulkClearBtn").click();
    await expect(page.locator("#historyBulkBar")).toHaveClass(/hidden/);
    await expect(page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-check input")).not.toBeChecked();
  });

  test("S72 Tek seçim Tara", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-check input").check();
    await page.evaluate(() => {
      window.__scrapeMsgs = [];
      chrome.tabs.query = (q, cb) => {
        const result = Promise.resolve([]);
        if (typeof cb === "function") result.then(cb);
        return result;
      };
      chrome.tabs.create = (opts) => Promise.resolve({ id: 77, url: opts && opts.url });
      chrome.runtime.sendMessage = (msg, cb) => {
        window.__scrapeMsgs.push(msg || {});
        if (typeof cb === "function") cb({ ok: true });
      };
    });
    await page.locator("#historyBulkScrapeBtn").click();
    await clickOverlayButton(page, "Bu profil bu şirkette kayıtlı.", "Devam et");
    await expect(page.locator("#scrapeView")).toBeVisible();
    await expect.poll(async () => page.evaluate(() => {
      const msg = (window.__scrapeMsgs || []).find((m) => m && m.type === "START_SCRAPE");
      return msg ? (msg.tabId + " " + (msg.url || "")) : "";
    })).toMatch(/77 .*osman-soylemez/i);
  });

  test("S73 Toplu tara taslak çakışması yok", async ({ page }) => {
    await loginAs(page, "user1");
    const modelA = Object.assign({}, seed.DRAFT_MODEL, {
      profileUrl: "https://www.linkedin.com/in/local-draft-a",
      basics: Object.assign({}, seed.DRAFT_MODEL.basics, { name: "Yerel Taslak A" })
    });
    const modelB = Object.assign({}, seed.DRAFT_MODEL, {
      profileUrl: "https://www.linkedin.com/in/local-draft-b",
      basics: Object.assign({}, seed.DRAFT_MODEL.basics, { name: "Yerel Taslak B" })
    });
    await storageSet(page, {
      storageUserId: "1",
      "candidateHistory:1": [
        { id: "draft-a", status: "draft", savedAt: Date.now(), model: modelA },
        { id: "draft-b", status: "draft", savedAt: Date.now(), model: modelB }
      ]
    });
    await openHistory(page);
    await page.locator("#historyList .hist-row", { hasText: "Yerel Taslak A" }).locator(".hist-check input").check();
    await page.locator("#historyList .hist-row", { hasText: "Yerel Taslak B" }).locator(".hist-check input").check();
    await expect(page.locator("#historyBulkScrapeBtn")).toHaveText("Toplu tara");
    await page.evaluate(() => {
      window.__scrapeMsgs = [];
      chrome.tabs.query = (q, cb) => {
        const result = Promise.resolve([{ id: 88, url: "https://www.linkedin.com/in/x", active: true }]);
        if (typeof cb === "function") result.then(cb);
        return result;
      };
      chrome.runtime.sendMessage = (msg, cb) => {
        window.__scrapeMsgs.push(msg || {});
        if (typeof cb === "function") cb({ ok: true });
      };
    });
    await page.locator("#historyBulkScrapeBtn").click();
    await expect(page.locator("body > div").filter({ hasText: "Adaylar’da taslak" })).toHaveCount(0);
    await expect.poll(async () => page.evaluate(() => {
      const msg = (window.__scrapeMsgs || []).find((m) => m && m.type === "START_BATCH_SCRAPE");
      return msg ? ((msg.urls || []).length + " " + (msg.returnTo || "")) : "";
    })).toBe("2 history");
  });

  test("S74 Toplu tara depo çakışması", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-check input").check();
    await page.locator("#historyList .hist-row", { hasText: "Beyza Zehra Olgunsoy" }).locator(".hist-check input").check();
    await expect(page.locator("#historyBulkScrapeBtn")).toHaveText("Toplu tara");
    await page.evaluate(() => {
      window.__scrapeMsgs = [];
      chrome.tabs.query = (q, cb) => {
        const result = Promise.resolve([{ id: 88, url: "https://www.linkedin.com/in/x", active: true }]);
        if (typeof cb === "function") result.then(cb);
        return result;
      };
      chrome.runtime.sendMessage = (msg, cb) => {
        window.__scrapeMsgs.push(msg || {});
        if (typeof cb === "function") cb({ ok: true });
      };
    });
    await page.locator("#historyBulkScrapeBtn").click();
    const box = overlay(page, "2 profil şirkette kayıtlı");
    await expect(box).toContainText("2 profil şirket deposunda");
    await expect(box).toContainText("Depo");
    await expect(box.getByRole("button", { name: "Taramaya devam" })).toBeVisible();
    await box.getByRole("button", { name: "Vazgeç" }).click();
    const cancelled = await page.evaluate(() =>
      (window.__scrapeMsgs || []).some((m) => m && m.type === "START_BATCH_SCRAPE")
    );
    expect(cancelled).toBeFalsy();
    await page.evaluate(() => { window.__scrapeMsgs = []; });
    await page.locator("#historyBulkScrapeBtn").click();
    const box2 = overlay(page, "2 profil şirkette kayıtlı");
    await box2.getByRole("button", { name: "Taramaya devam" }).click();
    await expect.poll(async () => page.evaluate(() => {
      const msg = (window.__scrapeMsgs || []).find((m) => m && m.type === "START_BATCH_SCRAPE");
      return msg ? ((msg.urls || []).length + " " + (msg.returnTo || "")) : "";
    })).toBe("2 history");
  });

  test("S75 Seçim persist", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-check input").check();
    await reloadPopup(page);
    await openHistory(page);
    await expect(page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-check input")).toBeChecked();
    await expect(page.locator("#historyBulkBar")).toBeVisible();
  });

  test("S76 Toplu Sil disabled (şirket)", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#historyList .hist-row", { hasText: "Osman SÖYLEMEZ" }).locator(".hist-check input").check();
    await page.locator("#historyList .hist-row", { hasText: "Beyza Zehra Olgunsoy" }).locator(".hist-check input").check();
    await expect(page.locator("#historyBulkDelBtn")).toBeDisabled();
    await expect(page.locator("#historyBulkDelWrap")).toHaveAttribute(
      "data-tip",
      "Şirkette kayıtlı olan ve gönderilmiş kullanıcılar silinemez."
    );
  });

  test("S77 Toplu taslak Sil", async ({ page }) => {
    await loginAs(page, "user1");
    const modelA = Object.assign({}, seed.DRAFT_MODEL, {
      profileUrl: "https://www.linkedin.com/in/bulk-del-a",
      basics: Object.assign({}, seed.DRAFT_MODEL.basics, { name: "Silinecek A" })
    });
    const modelB = Object.assign({}, seed.DRAFT_MODEL, {
      profileUrl: "https://www.linkedin.com/in/bulk-del-b",
      basics: Object.assign({}, seed.DRAFT_MODEL.basics, { name: "Silinecek B" })
    });
    await storageSet(page, {
      storageUserId: "1",
      "candidateHistory:1": [
        { id: "bulk-del-a", status: "draft", savedAt: Date.now(), model: modelA },
        { id: "bulk-del-b", status: "draft", savedAt: Date.now(), model: modelB }
      ]
    });
    await openHistory(page);
    await page.locator("#historyList .hist-row", { hasText: "Silinecek A" }).locator(".hist-check input").check();
    await page.locator("#historyList .hist-row", { hasText: "Silinecek B" }).locator(".hist-check input").check();
    await expect(page.locator("#historyBulkDelBtn")).toBeEnabled();
    await page.locator("#historyBulkDelBtn").click();
    const box = overlay(page, "2 taslak silinsin mi?");
    await expect(box).toContainText("henüz şirket deposuna gönderilmedi");
    await clickOverlayButton(page, "2 taslak silinsin mi?", "Sil");
    await expectStatus(page, "2 taslak silindi.", "info");
    await expect(page.locator("#historyList")).not.toContainText("Silinecek A");
    await expect(page.locator("#historyList")).not.toContainText("Silinecek B");
  });

});
