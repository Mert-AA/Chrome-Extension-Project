const { test, expect } = require("../helpers/fixtures");
const {
  loginAs,
  sessionTokens,
  openJobs,
  openJobCreatePanel,
  overlay,
  clickOverlayButton,
  waitToast,
  openProcesses,
  expectStatus
} = require("../helpers/ui");
const { reloadPopup } = require("../helpers/extension");

test.describe("S78–S99 Pozisyonlar", () => {
  test("S78 Pozisyonlar kromu", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await expect(page.locator("#jobsView h3")).toHaveCount(0);
    await expect(page.locator("#jobsRefreshBtn")).toBeVisible();
    await expect(page.locator('#appTabs [data-tab="pozisyonlar"]')).toHaveClass(/is-active/);
    await expect(page.locator("#jobsSearch")).toHaveAttribute("placeholder", "Pozisyon ara...");
    await expect(page.locator("#jobsAddBtn")).toHaveText("Pozisyon Ekle");
    await expect(page.locator("#jobsAddTitle")).toHaveCount(0);
    await expect(page.locator("#jobsSwitchJobs")).toHaveCount(0);
  });

  test("S79 Kart rozetleri", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await expect(page.locator("#jobsList")).toContainText("Backend Developer");
    await expect(page.locator("#jobsList")).toContainText("1 başvuru");
    await expect(page.locator("#jobsList")).toContainText("Başvuru yok");
    await expect(page.locator("#jobsList")).toContainText("ID 1");
    await expect(page.locator("#jobsList .hist-del.is-disabled")).toHaveCount(2);
  });

  test("S80 Arama", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsSearch").fill("DevOps");
    await expect(page.locator("#jobsList")).toContainText("DevOps Engineer");
    await expect(page.locator("#jobsList")).not.toContainText("Backend Developer");
  });

  test("S81 Arama boş", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    const n = await page.locator("#jobsList .hist-item").count();
    await page.locator("#jobsSearch").fill("xyz");
    await expect(page.locator("#jobsList")).toContainText("Aramayla eşleşen pozisyon yok.");
    await expectStatus(page, n + " kayıttan 0 gösteriliyor.", "info");
  });

  test("S82 Pozisyon Ekle paneli", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await expect(page.locator("#jobReqJobTitle")).toBeFocused();
    await expect(page.locator("#jobReqSkillInput")).toBeVisible();
    await expect(page.locator("#jobReqSubmit")).toHaveText("Pozisyon ekle");
    await expect(page.locator("#jobReqCancel")).toHaveText("İptal");
  });

  test("S83 Yinelenen ekle", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await page.locator("#jobReqJobTitle").fill("Backend Developer");
    await page.locator("#jobReqSubmit").click();
    await waitToast(page, "Bu pozisyon zaten var: Backend Developer");
  });

  test("S84 Yeni ekle", async ({ page, mockApi }) => {
    mockApi.jobWriteDelayMs = 400;
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await page.locator("#jobReqJobTitle").fill("Yeni Rol");
    const pending = expectStatus(page, "Pozisyon ekleniyor...", "info");
    await page.locator("#jobReqSubmit").click();
    await pending;
    await waitToast(page, "Pozisyon eklendi.");
    await expect(page.locator("#jobReqPanel")).toHaveClass(/hidden/);
    await expect(page.locator("#jobDetailView")).toBeVisible();
    await expect(page.locator("#jobDetailTitle")).toHaveText("Yeni Rol");
  });

  test("S85 Sil Vazgeç", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsList .hist-row", { hasText: "QA" }).locator(".hist-del").click();
    const box = overlay(page, "Pozisyon silinsin mi?");
    await expect(box).toContainText("Yalnızca sizin eklediğiniz ve başvurusu olmayan pozisyonlar silinir.");
    await box.getByRole("button", { name: "Vazgeç" }).click();
    await expect(page.locator("#jobsList")).toContainText("QA");
  });

  test("S86 Sil onay", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsList .hist-row", { hasText: "QA" }).locator(".hist-del").click();
    await clickOverlayButton(page, "Pozisyon silinsin mi?", "Sil");
    await waitToast(page, "Pozisyon silindi.");
    await expect(page.locator("#jobsList")).not.toContainText("QA");
  });

  test("S87 Sil pasif", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    const del = page.locator("#jobsList .hist-row", { hasText: "Backend Developer" }).locator(".hist-del");
    await expect(del).toHaveClass(/is-disabled/);
    await expect(del).toHaveAttribute(
      "aria-label",
      "Bu pozisyonda başvuru var. Silmek için önce başvuruları kaldırın."
    );
  });

  test("S88 Yenile", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsRefreshBtn").click();
    await expect(page.locator("#jobsList")).toContainText("Backend Developer");
  });

  test("S89 Liste fail", async ({ page, mockApi }) => {
    mockApi.jobsGetMode = "fail";
    await loginAs(page, "user1");
    await openJobs(page);
    await expect(page.locator("#jobsList")).toContainText("Pozisyonlar yüklenemedi. Yenile’yi deneyin.");
  });

  test("S90 Şirkette iş yok", async ({ page, mockApi }) => {
    mockApi.emptyJobs = true;
    await loginAs(page, "user1");
    await openJobs(page);
    await expect(page.locator("#jobsList")).toContainText("Bu şirkette açık pozisyon yok. Aşağıdan ekleyin.");
  });

  test("S91 Süreçler sekmesi", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await openProcesses(page);
    await expect(page.locator("#processesSearch")).toHaveAttribute("placeholder", "Ad veya profil ara...");
    await expect(page.locator("#jobsSwitchProcesses")).toHaveCount(0);
  });

  test("S92 Boş ad kaydet", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await page.locator("#jobReqSubmit").click();
    await waitToast(page, "Pozisyon adı boş olamaz.");
    await expect(page.locator("#jobReqJobTitle")).toBeFocused();
    await expect(page.locator("#jobReqPanel")).toBeVisible();
  });

  test("S93 255 karakter kesme", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await page.locator("#jobReqJobTitle").click();
    await page.keyboard.type("a".repeat(256));
    const val = await page.locator("#jobReqJobTitle").inputValue();
    expect(val.length).toBe(255);
  });

  test("S94 Sahip değilsin sil", async ({ page, mockApi }) => {
    mockApi.jobs = [
      {
        id: 9,
        title: "Baska Is",
        application_count: 0,
        can_delete: false,
        delete_reason: "Bu pozisyonu siz eklemediniz. Yalnızca kendi eklediğiniz pozisyonlar silinir."
      }
    ];
    await loginAs(page, "user1");
    await openJobs(page);
    const del = page.locator("#jobsList .hist-del");
    await expect(del).toHaveClass(/is-disabled/);
    await expect(del).toHaveAttribute(
      "aria-label",
      "Bu pozisyonu siz eklemediniz. Yalnızca kendi eklediğiniz pozisyonlar silinir."
    );
  });

  test("S95 Ekle API hata", async ({ page, mockApi }) => {
    mockApi.createJobMode = "fail";
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await page.locator("#jobReqJobTitle").fill("Fail Rol");
    await page.locator("#jobReqSubmit").click();
    await waitToast(page, "Pozisyon eklenemedi.");
  });

  test("S96 Kısmi arama sayacı", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsSearch").fill("DevOps");
    await expect(page.locator("#jobsList .hist-item")).toHaveCount(1);
    await expectStatus(page, "4 kayıttan 1 gösteriliyor.", "info");
  });

  test("S97 Gereksinim doldurarak ekle", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await page.locator("#jobReqJobTitle").fill("Python Dev");
    await page.locator("#jobReqSkillInput").fill("Python");
    await page.locator("#jobReqAddSkill").click();
    await page.locator("#jobReqSubmit").click();
    await waitToast(page, "Pozisyon eklendi.");
    await expect(page.locator("#jobDetailView")).toBeVisible();
    await expect(page.locator("#jobReqBox")).toBeVisible();
    await expect(page.locator("#jobReqSummary")).toHaveText("1 gereklilik");
    await expect(page.locator("#jobReqViewBtn")).toHaveText("İncele");
    await expect(page.locator("#jobReqEditBtn")).toHaveText("Düzenle");
  });

  test("S98 Gereklilik yok özeti", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await page.locator("#jobReqJobTitle").fill("Bos Rol");
    await page.locator("#jobReqSubmit").click();
    await waitToast(page, "Pozisyon eklendi.");
    await expect(page.locator("#jobReqSummary")).toHaveText("Gereklilik yok");
    await expect(page.locator("#jobReqViewBtn")).toBeVisible();
    await expect(page.locator("#jobReqEditBtn")).toBeVisible();
    await page.locator("#jobReqViewBtn").click();
    await expect(page.locator("#jobReqViewPanel")).toBeVisible();
    await expect(page.locator("#jobReqViewBody")).toContainText(
      "Gereklilik yok. Atamada tüm atanmamış adaylar görünür."
    );
  });

  test("S99 Req panel persist", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await openJobCreatePanel(page);
    await page.locator("#jobReqJobTitle").fill("Taslak Rol");
    await page.locator("#jobReqSkillInput").fill("Go");
    await page.evaluate(() => {
      if (typeof persistOpenPanelDraft === "function") return persistOpenPanelDraft();
    });
    await reloadPopup(page);
    await expect(page.locator("#jobReqPanel")).toBeVisible();
    await expect(page.locator("#jobReqPanelTitle")).toHaveText("Pozisyon ekle");
    await expect(page.locator("#jobReqJobTitle")).toHaveValue("Taslak Rol");
    await expect(page.locator("#jobReqSkillInput")).toHaveValue("Go");
    await expect(page.locator("#jobsAddTitle")).toHaveCount(0);
  });
});
