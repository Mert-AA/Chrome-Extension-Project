const { test, expect } = require("../helpers/fixtures");
const {
  loginAs,
  openProcesses,
  overlay,
  clickOverlayButton,
  waitToast,
  expectStatus
} = require("../helpers/ui");

async function showProcesses(page) {
  await loginAs(page, "user1");
  await openProcesses(page);
}

async function openSelcukLedger(page) {
  await showProcesses(page);
  await page.locator("#processesList .hist-item", { hasText: "Selcuk" }).click();
  await expect(page.locator("#processDetailView")).toBeVisible();
}

test.describe("S125–S151 Süreçler", () => {
  test("S125 Süreç listesi", async ({ page }) => {
    await showProcesses(page);
    await expect(page.locator("#processesView h3")).toHaveCount(0);
    await expect(page.locator("#processesRefreshBtn")).toBeVisible();
    await expect(page.locator("#processesList")).toContainText("Selcuk Akarin");
    await expect(page.locator("#processesList")).toContainText("8 iş");
    await expect(page.locator("#processesList")).toContainText("Osman SÖYLEMEZ");
    await expect(page.locator("#processesList")).toContainText("1 iş");
    await expect(page.locator("#processesList")).toContainText("/selcukakarin");
  });

  test("S126 Arama", async ({ page }) => {
    await showProcesses(page);
    const n = await page.locator("#processesList .hist-item").count();
    await page.locator("#processesSearch").fill("Selcuk");
    await expect(page.locator("#processesList .hist-item")).toHaveCount(1);
    await expectStatus(page, n + " kayıttan 1 gösteriliyor.", "info");
  });

  test("S127 Arama boş", async ({ page }) => {
    await showProcesses(page);
    const n = await page.locator("#processesList .hist-item").count();
    await page.locator("#processesSearch").fill("zzz");
    await expect(page.locator("#processesList")).toContainText("Aramayla eşleşen aday yok.");
    await expectStatus(page, n + " kayıttan 0 gösteriliyor.", "info");
  });

  test("S128 Boş şirket", async ({ page, mockApi }) => {
    mockApi.emptyPipelineCandidates = true;
    await showProcesses(page);
    await expect(page.locator("#processesList")).toContainText("Bu şirkette iş akışı olan aday yok.");
  });

  test("S129 Liste fail", async ({ page, mockApi }) => {
    mockApi.pipelineCandidatesMode = "fail";
    await showProcesses(page);
    await expect(page.locator("#processesList")).toContainText("Süreçler yüklenemedi. Yenile’yi deneyin.");
  });

  test("S130 Yenile", async ({ page }) => {
    await showProcesses(page);
    await page.locator("#processesRefreshBtn").click();
    await expect(page.locator("#processesList")).toContainText("Selcuk Akarin");
  });

  test("S131 Defter aç", async ({ page }) => {
    await openSelcukLedger(page);
    await expect(page.locator("#processDetailTitle")).toHaveText("Selcuk Akarin");
    await expect(page.locator("#processDetailList")).toContainText("Backend Developer");
    await expect(page.locator("#processDetailList")).toContainText("Data Engineer");
    await expect(page.locator("#processDetailList")).toContainText("Deneme2");
  });

  test("S132 Defter yenile", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailRefreshBtn").click();
    await expect(page.locator("#processDetailList")).toContainText("Teklif sunuldu");
  });

  test("S133 Defter fail", async ({ page, mockApi }) => {
    mockApi.ledgerMode = "fail";
    await showProcesses(page);
    await page.locator("#processesList .hist-item", { hasText: "Selcuk" }).click();
    await expect(page.locator("#processDetailList")).toContainText("Süreç yüklenemedi.");
  });

  test("S134 Aktivite güncelle paneli", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Backend Developer" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await expect(page.locator("#processUpdateTitle")).toHaveText("Aktivite güncelle");
    await expect(page.locator("#processUpdateHint")).toContainText("Backend Developer");
    await expect(page.locator("#processUpdateHint")).toContainText("Şu an: Teklif sunuldu");
  });

  test("S135 Geçilmiş seçenek", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Backend Developer" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await expect(page.locator("#processUpdateActivity option").filter({ hasText: "Geçildi" })).not.toHaveCount(0);
  });

  test("S136 Geçilmiş tık", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Backend Developer" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await page.locator(".act-pick-btn").click();
    await expect(page.locator(".act-pick-item.is-used").first()).toBeVisible();
    await page.locator(".act-pick-item.is-used").first().click();
    await page.locator(".act-pick-btn").click();
    await page.locator("#processUpdateSubmit").click();
    await waitToast(page, "Geçilmiş bir aktivite seçilemez.");
  });

  test("S137 Güncelle Kaydet", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Deneme2" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await page.locator("#processUpdateActivity").selectOption({ index: 2 });
    await page.locator("#processUpdateSubmit").click();
    await waitToast(page, "İş akışı güncellendi.");
  });

  test("S138 Güncelle İptal", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Backend Developer" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await page.locator("#processUpdateCancel").click();
    await expect(page.locator("#processUpdatePanel")).toHaveClass(/hidden/);
  });

  test("S139 Geri al onay çok log", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Backend Developer" })
      .getByRole("button", { name: "Geri al" }).click();
    const box = overlay(page, "Son adımı geri al");
    await expect(box).toContainText("Son aktivite logdan silinecek ve bir önceki adım yüklenecek.");
    await box.getByRole("button", { name: "İptal" }).click();
  });

  test("S140 Geri al tek adım", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Deneme2" })
      .getByRole("button", { name: "Geri al" }).click();
    await expect(overlay(page, "Son adımı geri al")).toContainText(
      "Bu başvurunun tek adımı var. Geri alınca başvuru kalkar."
    );
  });

  test("S141 Geri al onayla", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Deneme2" })
      .getByRole("button", { name: "Geri al" }).click();
    await clickOverlayButton(page, "Son adımı geri al", "Geri al");
    await waitToast(page, "Son adım geri alındı.");
  });

  test("S142 Pozisyonlar sekmesi", async ({ page }) => {
    await showProcesses(page);
    await page.locator('#appTabs [data-tab="pozisyonlar"]').click();
    await expect(page.locator("#jobsView")).toBeVisible();
    await expect(page.locator('#appTabs [data-tab="pozisyonlar"]')).toHaveClass(/is-active/);
  });

  test("S143 Tarama sekmesine", async ({ page }) => {
    await showProcesses(page);
    await page.locator('#appTabs [data-tab="tarama"]').click();
    await expect(page.locator("#mainView")).toBeVisible();
    await expect(page.locator("#processesBackBtn")).toHaveCount(0);
  });

  test("S144 Kısmi arama sayacı", async ({ page }) => {
    await showProcesses(page);
    await page.locator("#processesSearch").fill("Selcuk");
    await expect(page.locator("#processesList .hist-item")).toHaveCount(1);
    await expectStatus(page, "2 kayıttan 1 gösteriliyor.", "info");
  });

  test("S145 Boş defter", async ({ page, mockApi }) => {
    mockApi.emptyLedgerApps = true;
    await showProcesses(page);
    await page.locator("#processesList .hist-item", { hasText: "Selcuk" }).click();
    await expect(page.locator("#processDetailList")).toContainText("Bu adayın iş akışı yok.");
  });

  test("S146 Geri al Vazgeç", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Backend Developer" })
      .getByRole("button", { name: "Geri al" }).click();
    await overlay(page, "Son adımı geri al").getByRole("button", { name: "İptal" }).click();
    await expect(page.locator("#processDetailList")).toContainText("Teklif sunuldu");
  });

  test("S147 Güncelle hata", async ({ page, mockApi }) => {
    mockApi.updateMode = "fail";
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Deneme2" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await page.locator("#processUpdateActivity").selectOption({ index: 2 });
    await page.locator("#processUpdateSubmit").click();
    await waitToast(page, "İş akışı güncellenemedi.");
  });

  test("S148 Boş aktivite Kaydet", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Deneme2" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await page.locator("#processUpdateSubmit").click();
    await waitToast(page, "Geçilmiş bir aktivite seçilemez.");
    await expect(page.locator("#processUpdatePanel")).not.toHaveClass(/hidden/);
  });

  test("S149 Güncelle Escape", async ({ page }) => {
    await openSelcukLedger(page);
    await page.locator("#processDetailList .process-job", { hasText: "Backend Developer" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("#processUpdatePanel")).toHaveClass(/hidden/);
  });

  test("S150 İş rozeti", async ({ page }) => {
    await showProcesses(page);
    await expect(page.locator("#processesList")).toContainText("8 iş");
    await expect(page.locator("#processesList")).toContainText("1 iş");
  });

  test("S151 Aktivite API used", async ({ page, mockApi }) => {
    mockApi.updateMode = "used";
    await openSelcukLedger(page);
    await page.evaluate(() => {
      window.usedActivityIds = () => [];
    });
    await page.locator("#processDetailList .process-job", { hasText: "Deneme2" })
      .getByRole("button", { name: "Aktivite güncelle" }).click();
    await page.locator("#processUpdateActivity").selectOption({ index: 1 });
    await page.locator("#processUpdateSubmit").click();
    await waitToast(page, "Bu aktivite bu başvuruda zaten geçildi. Yeni bir adım seçin.");
  });
});
