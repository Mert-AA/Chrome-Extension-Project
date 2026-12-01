const { test, expect } = require("../helpers/fixtures");
const { creds } = require("../helpers/users");
const {
  fillLogin,
  loginAs,
  overlay,
  clickOverlayButton,
  sessionTokens,
  waitToast,
  seedDraft,
  openHistory,
  expectStatus
} = require("../helpers/ui");

test.describe("S01–S11 Giriş / Panel", () => {
  test("S01 Giriş ekranı kromu", async ({ page }) => {
    await expect(page.locator(".title")).toHaveText("Talent Trove");
    await expect(page.locator("#loginView h3")).toHaveText("Giriş Yap");
    await expect(page.locator("#loginEmail")).toHaveAttribute("placeholder", "E-posta");
    await expect(page.locator("#loginPass")).toHaveAttribute("placeholder", "Şifre");
    await expect(page.locator("#loginBtn")).toHaveText("Giriş");
  });

  test("S02 Boş form", async ({ page }) => {
    await page.locator("#loginBtn").click();
    await expectStatus(page, "Lütfen e-posta ve şifrenizi girin.", "error");
    await expect(page.locator("#loginView")).toBeVisible();
    await expect(page.locator("#mainView")).toBeHidden();
  });

  test("S03 Hatalı şifre", async ({ page, mockApi }) => {
    mockApi.loginMode = "fail";
    await fillLogin(page, "invalid");
    await page.locator("#loginBtn").click();
    await expectStatus(page, "Giriş başarısız. Lütfen bilgilerinizi kontrol edin.", "error");
    await expect(page.locator("#loginView")).toBeVisible();
    await expect(page.locator("#mainView")).toBeHidden();
  });

  test("S04 Şirketsiz hesap", async ({ page, mockApi }) => {
    mockApi.loginMode = "company";
    await fillLogin(page, "noCompany");
    await page.locator("#loginBtn").click();
    await expectStatus(page, "Hesabınız bir şirkete bağlı değil.", "error");
    await expect(page.locator("#loginView")).toBeVisible();
    const stored = await page.evaluate(() => chrome.storage.local.get(["accessToken", "refreshToken"]));
    expect(stored.accessToken).toBeFalsy();
    expect(stored.refreshToken).toBeFalsy();
  });

  test("S05 Sunucu yok", async ({ page, mockApi }) => {
    mockApi.loginMode = "drop";
    await fillLogin(page, "user1");
    await page.locator("#loginBtn").click();
    await expectStatus(page, "Bağlantı kurulamadı. Lütfen tekrar deneyin.", "error");
  });

  test("S06 Giriş başarılı", async ({ page, mockApi }) => {
    mockApi.loginDelayMs = 400;
    await fillLogin(page, "user1");
    const pending = expectStatus(page, "Giriş yapılıyor...", "busy");
    await page.locator("#loginBtn").click();
    await pending;
    await expect(page.locator("#mainView")).toBeVisible();
    await waitToast(page, "Giriş başarılı.");
  });

  test("S07 /api/me fail", async ({ page, mockApi }) => {
    mockApi.meMode = "fail";
    await fillLogin(page, "user1");
    await page.locator("#loginBtn").click();
    await expectStatus(page, "Oturum bilgisi alınamadı.", "error", { mode: "contain" });
    await expect(page.locator("#mainView")).toBeHidden();
  });

  test("S08 Panel kromu", async ({ page }) => {
    await loginAs(page, "user1");
    await expect(page.locator('#appTabs [data-tab="tarama"]')).toHaveText("Tarama");
    await expect(page.locator('#appTabs [data-tab="tarama"]')).toHaveClass(/is-active/);
    await expect(page.locator("#tabAdaylar")).toContainText("Adaylar");
    await expect(page.locator('#appTabs [data-tab="pozisyonlar"]')).toHaveText("Pozisyonlar");
    await expect(page.locator('#appTabs [data-tab="surecler"]')).toHaveText("Süreçler");
    await expect(page.locator("#logoutBtn")).toHaveText("Çıkış");
    await expect(page.locator("#saveDbBtn")).toHaveText("Adayı Getir & İncele");
    await expect(page.locator("#batchScrapeBtn")).toHaveText("Listeyi sırayla tara");
    await expect(page.locator("#historyBtn")).toHaveCount(0);
    await expect(page.locator("#workflowBtn")).toHaveCount(0);
  });

  test("S09 Çıkış taslaksız", async ({ page }) => {
    await loginAs(page, "user1");
    await page.locator("#logoutBtn").click();
    await expect(overlay(page, "Çıkış yapılsın mı?")).toHaveCount(0);
    await expect(page.locator("#loginView")).toBeVisible();
    await expectStatus(page, "Çıkış yapıldı.", "info");
  });

  test("S10 Çıkış taslaklı Vazgeç", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page, { userId: "1" });
    await page.locator("#logoutBtn").click();
    const box = overlay(page, "Çıkış yapılsın mı?");
    await expect(box).toContainText("1 tarama taslağı depoya gönderilmedi");
    await expect(box).toContainText("Çıkışta silinmez");
    await box.getByRole("button", { name: "Vazgeç" }).click();
    await expect(page.locator("#mainView")).toBeVisible();
  });

  test("S11 Çıkış taslaklı onay", async ({ page }) => {
    await loginAs(page, "user1");
    await seedDraft(page, { userId: "1" });
    await page.locator("#logoutBtn").click();
    await clickOverlayButton(page, "Çıkış yapılsın mı?", "Çıkış Yap");
    await expect(page.locator("#loginView")).toBeVisible();
    await expectStatus(page, "Çıkış yapıldı.", "info");
    const stored = await page.evaluate(() =>
      chrome.storage.local.get(["accessToken", "pendingReview", "candidateHistory:1"])
    );
    expect(stored.accessToken).toBeFalsy();
    expect(stored.pendingReview).toBeFalsy();
    expect(stored["candidateHistory:1"]).toHaveLength(1);
    await loginAs(page, "user1");
    await openHistory(page);
    await expect(page.locator("#historyList")).toContainText("Yerel Taslak");
  });
});
