const { test, expect } = require("../helpers/fixtures");
const {
  loginAs,
  sessionTokens,
  seedDraft,
  overlay,
  clickOverlayButton,
  openHistory,
  openJobs,
  waitToast,
  fillLogin,
  expectStatus
} = require("../helpers/ui");
const { storageSet, reloadPopup, storageGet } = require("../helpers/extension");
const seed = require("../helpers/seed");
const { creds } = require("../helpers/users");

test.describe("S192–S205 Oturum", () => {
  test("S192 401 akış ortası", async ({ page, mockApi }) => {
    await loginAs(page, "user1");
    mockApi.verifyMode = "expired";
    await openJobs(page);
    await expect(page.locator("#loginView")).toBeVisible();
    await expect(page.locator("body")).toContainText("Oturumunuzun süresi doldu");
  });

  test("S193 Django kapalı", async ({ page, mockApi }) => {
    mockApi.verifyMode = "offline";
    await sessionTokens(page);
    await expectStatus(page, "Sunucuya erişilemiyor.", "error");
    await expect(page.locator("#loginView")).toBeVisible();
  });

  test("S194 View restore scrape", async ({ page }) => {
    await sessionTokens(page, null, { popupView: "scrape" });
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
  });

  test("S195 View restore scrape paneli", async ({ page }) => {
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
        activeId: "restore-1",
        open: true,
        items: [{
          id: "restore-1",
          name: "Restore Panel",
          handle: "restore-panel",
          model: Object.assign({}, model, {
            profileUrl: "https://www.linkedin.com/in/restore-panel",
            basics: Object.assign({}, model.basics, { name: "Restore Panel" })
          })
        }]
      }
    });
    await reloadPopup(page);
    await expect(page.locator("#scrapeReviewPanel")).toBeVisible();
    await expect(page.locator("#srTitle")).toHaveText("Restore Panel");
    await expect(page.locator("#reviewView")).toBeVisible();
    await page.locator("#srCloseBtn").click();
    const closeBox = overlay(page, "Taranan aday silinsin mi?");
    await closeBox.getByRole("button", { name: "Sil ve kapat" }).click();
    await expect(page.locator("#scrapeReviewPanel")).toHaveClass(/hidden/);
  });

  test("S196 View restore Adaylar incelemesi", async ({ page }) => {
    const model = seed.osmanReview();
    await sessionTokens(page, null, {
      popupView: "review",
      pendingReview: model,
      pendingReviewBaseline: JSON.stringify({
        ...model,
        basics: { ...model.basics, name: "Eski" }
      }),
      reviewReturnTo: "history",
      scrapeInbox: { activeId: null, open: false, items: [] }
    });
    await expect(page.locator("#scrapeReviewPanel")).toHaveClass(/hidden/);
    await expect(page.locator("#reviewView")).toBeVisible();
    await expect(page.locator("#rvName")).toHaveValue("Osman SÖYLEMEZ");
  });

  test("S197 View restore history", async ({ page }) => {
    await sessionTokens(page, null, { popupView: "history" });
    await expect(page.locator("#historyView")).toBeVisible();
  });

  test("S198 Süreçler tab restore", async ({ page }) => {
    await sessionTokens(page, null, { popupView: "processes" });
    await expect(page.locator("#processesView")).toBeVisible();
    await expect(page.locator('#appTabs [data-tab="surecler"]')).toHaveClass(/is-active/);
    await expect(page.locator("#workflowBtn")).toHaveCount(0);
  });

  test("S199 processDetail restore", async ({ page }) => {
    await sessionTokens(page, null, {
      popupView: "processDetail",
      activeProcessHandle: "selcukakarin"
    });
    await expect(page.locator("#processDetailView")).toBeVisible();
    await expect(page.locator("#processDetailTitle")).toHaveText("Selcuk Akarin");
  });

  test("S200 401 taslak overlay", async ({ page, mockApi }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    mockApi.verifyMode = "expired";
    await page.evaluate(async () => {
      await chrome.storage.local.set({ accessToken: "x", refreshToken: "y" });
    });
    await openJobs(page);
    const box = overlay(page, "Oturumunuzun süresi doldu");
    await expect(box).toContainText("1 tarama taslağı depoya gönderilmedi");
    await expect(box.getByRole("button", { name: "Girişe dön" })).toBeVisible();
    await expect(box.getByRole("button", { name: "Vazgeç" })).toHaveCount(0);
  });

  test("S201 Tarama kesildi restore", async ({ page }) => {
    await sessionTokens(page, null, {
      popupView: "main",
      scrapeState: {
        status: "idle",
        message: "Tarama kesildi. Tekrar deneyebilirsiniz.",
        error: null,
        tabId: null,
        updatedAt: Date.now()
      }
    });
    await expect(page.locator("#mainView")).toBeVisible();
    await expectStatus(page, "");
  });

  test("S202 Taslak hesap ayrımı", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page, { userId: "1", name: "User1 Taslak" });
    await page.locator("#logoutBtn").click();
    const out = overlay(page, "Çıkış yapılsın mı?");
    if (await out.count()) {
      await out.getByRole("button", { name: "Çıkış Yap" }).click();
    }
    await fillLogin(page, "user2");
    await page.locator("#loginBtn").click();
    await expect(page.locator("#mainView")).toBeVisible();
    await openHistory(page);
    await expect(page.locator("#historyList")).not.toContainText("User1 Taslak");
    await page.locator('#appTabs [data-tab="tarama"]').click();
    await page.locator("#logoutBtn").click();
    await fillLogin(page, "user1");
    await page.locator("#loginBtn").click();
    await openHistory(page);
    await expect(page.locator("#historyList")).toContainText("User1 Taslak");
  });

  test("S203 Onay overlay Escape", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page);
    await page.locator("#logoutBtn").click();
    await expect(overlay(page, "Çıkış yapılsın mı?")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(overlay(page, "Çıkış yapılsın mı?")).toBeVisible();
  });

  test("S204 Legacy taslak göçü", async ({ page }) => {
    await storageSet(page, {
      candidateHistory: [
        {
          id: "legacy1",
          status: "draft",
          savedAt: Date.now(),
          model: Object.assign({}, seed.DRAFT_MODEL, {
            basics: Object.assign({}, seed.DRAFT_MODEL.basics, { name: "Legacy Kişi" })
          })
        }
      ]
    });
    await fillLogin(page, "user1");
    await page.locator("#loginBtn").click();
    await expect(page.locator("#mainView")).toBeVisible();
    const data = await storageGet(page, ["candidateHistory", "candidateHistory:1"]);
    expect(data.candidateHistory).toBeFalsy();
    expect((data["candidateHistory:1"] || []).some((e) => e.model.basics.name === "Legacy Kişi")).toBeTruthy();
  });

  test("S205 Kirli sent popup kapat-aç", async ({ page }) => {
    const model = seed.osmanReview();
    const dirty = JSON.parse(JSON.stringify(model));
    dirty.basics.name = "Osman Dirty";
    await sessionTokens(page, null, {
      popupView: "review",
      pendingReview: dirty,
      pendingReviewBaseline: JSON.stringify(model),
      reviewReturnTo: "history"
    });
    await expect(page.locator("#rvName")).toHaveValue("Osman Dirty");
    await expect(page.locator("#rvSaveBtn")).toBeEnabled();
  });
});
