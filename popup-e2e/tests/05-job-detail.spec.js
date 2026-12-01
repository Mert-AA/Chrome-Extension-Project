const { test, expect } = require("../helpers/fixtures");
const {
  loginAs,
  openJobs,
  overlay,
  waitToast,
  expectStatus
} = require("../helpers/ui");

async function openBackend(page) {
  await loginAs(page, "user1");
  await openJobs(page);
  await page.locator("#jobsList .hist-item", { hasText: "Backend Developer" }).click();
  await expect(page.locator("#jobDetailView")).toBeVisible();
}

test.describe("S100–S124 Pozisyon detay", () => {
  test("S100 Detay aç", async ({ page, mockApi }) => {
    mockApi.jobDetailDelayMs = 400;
    await loginAs(page, "user1");
    await openJobs(page);
    const pending = expectStatus(page, "Pozisyon yükleniyor...", "info");
    await page.locator("#jobsList .hist-item", { hasText: "Backend Developer" }).click();
    await pending;
    await expect(page.locator("#jobDetailTitle")).toHaveText("Backend Developer");
    await expect(page.locator("#jobDetailList")).toContainText("Selcuk Akarin");
    await expect(page.locator("#jobDetailList")).toContainText("/selcukakarin");
    await expect(page.locator("#jobDetailList")).toContainText("Teklif sunuldu");
    await expect(page.locator("#jobAssignOpenBtn")).toBeVisible();
  });

  test("S101 Boş atama", async ({ page }) => {
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsList .hist-item", { hasText: "QA" }).click();
    await expect(page.locator("#jobDetailList")).toContainText("Bu pozisyona henüz aday atanmadı.");
  });

  test("S102 Yenile detay", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobDetailRefreshBtn").click();
    await expect(page.locator("#jobDetailList")).toContainText("Selcuk Akarin");
  });

  test("S103 Yüklenemedi", async ({ page, mockApi }) => {
    mockApi.jobDetailMode = "404";
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsList .hist-item", { hasText: "Backend Developer" }).click();
    await expect(page.locator("#jobDetailList")).toContainText("Pozisyon yüklenemedi.");
    await expectStatus(page, "Pozisyon bulunamadı.", "error");
  });

  test("S104 Süreç paneli", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobDetailList .hist-item").click();
    await expect(page.locator("#jobAppProcessPanel")).toBeVisible();
    await expect(page.locator("#jobAppProcessBody")).toContainText("Backend Developer");
    await expect(page.locator("#jobAppProcessBody")).toContainText("Teklif sunuldu");
    await expect(page.locator("#jobAppProcessBody")).toContainText("Aktivite güncelle");
    await expect(page.locator("#jobAppProcessBody")).toContainText("Geri al");
  });

  test("S105 Panel kapat Escape", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobDetailList .hist-item").click();
    await expect(page.locator("#jobAppProcessPanel")).not.toHaveClass(/hidden/);
    await page.keyboard.press("Escape");
    await expect(page.locator("#jobAppProcessPanel")).toHaveClass(/hidden/);
    await expect(page.locator("#jobAssignOpenBtn")).toBeVisible();
  });

  test("S106 Ata paneli", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await expect(page.locator("#jobAssignTitle")).toHaveText("Pozisyona Aday Ata");
    await expect(page.locator("#jobAssignFilter")).toBeVisible();
    await expect(page.locator("#jobAssignNext")).toBeVisible();
    await expect(page.locator("#jobAssignCancel1")).toHaveText("İptal");
    await expect(page.locator("#jobAssignMatchWrap")).toHaveClass(/hidden/);
    const osman = page.locator("#jobAssignCheckList .check-row", { hasText: "Osman" });
    await expect(osman.locator(".hist-id")).toHaveText("/osman-soylemez");
    await expect(osman.locator(".check-row-name")).toHaveText("Osman SÖYLEMEZ");
    await expect(osman.locator(".hist-age")).toHaveText(/Bugün|\d+ gün|\d+ hafta|\d+ ay/);
    await expect(osman.locator(".job-cand-review")).toHaveText("İncele");
    await expect(osman.locator(".hist-open")).toBeVisible();
    await page.evaluate(() => {
      window.__openedTabs = [];
      chrome.tabs.create = (opts) => {
        window.__openedTabs.push(opts || {});
        return Promise.resolve({ id: 501, url: opts && opts.url });
      };
    });
    await osman.locator(".hist-open").click();
    await expect.poll(async () => page.evaluate(() => (window.__openedTabs[0] && window.__openedTabs[0].url) || "")).toMatch(/linkedin\.com\/in\/osman-soylemez/i);
    await osman.locator(".job-cand-review").click();
    await expect(page.locator("#jobCandidateReviewPanel")).toBeVisible();
    await expect(page.locator("#jobAssignPanel")).toBeVisible();
    await expect(page.locator("#jobDetailView")).toBeVisible();
    await expect(page.locator("#reviewView")).toBeVisible();
    await expect(page.locator("#rvName")).toHaveValue("Osman SÖYLEMEZ");
    await expect(page.locator("#jobCandidateReviewTitle")).toHaveText("Osman SÖYLEMEZ");
    await expect(page.locator("#jobCandidateReviewLinkedin")).toBeVisible();
    await expect(page.locator("#jobCandidateReviewLinkedin")).toBeEnabled();
    await page.evaluate(() => {
      window.__openedTabs = [];
      chrome.tabs.create = (opts) => {
        window.__openedTabs.push(opts || {});
        return Promise.resolve({ id: 502, url: opts && opts.url });
      };
    });
    await page.locator("#jobCandidateReviewLinkedin").click();
    await expect.poll(async () => page.evaluate(() => (window.__openedTabs[0] && window.__openedTabs[0].url) || "")).toMatch(/linkedin\.com\/in\/osman-soylemez/i);
    await expect(page.locator("#jobCandidateReviewPanel #rvSaveBtn")).toBeHidden();
    await expect(page.locator("#jobCandidateReviewPanel #startPipelineBtn")).toBeHidden();
    await expect(page.locator("#jobCandidateReviewPanel #pipelineBlock")).toBeVisible();
    await expect(page.locator("#jobCandidateReviewPanel .update-app-btn")).toBeHidden();
    await expect(page.locator("#jobCandidateReviewPanel #rvName")).toHaveAttribute("readonly", "");
  });

  test("S107 Ata arama", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await page.locator("#jobAssignFilter").fill("Osman");
    await expect(page.locator("#jobAssignCheckList .check-row", { hasText: "Osman" })).toBeVisible();
    await expect(page.locator("#jobAssignCheckList .check-row", { hasText: "Beyza" })).toHaveClass(/hidden/);
  });

  test("S108 İleri seçimsiz", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await page.locator("#jobAssignNext").click();
    await waitToast(page, "En az bir aday seçin.");
  });

  test("S109 Aktivite adımı", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await page.locator("#jobAssignCheckList .job-cand-check").first().check();
    await page.locator("#jobAssignNext").click();
    await expect(page.locator("#jobAssignTitle")).toHaveText("Aktivite seç");
    await expect(page.locator("#jobAssignSubmit")).toHaveText("Ata");
    await expect(page.locator("#jobAssignBack")).toHaveText("Geri");
  });

  test("S110 Toplu aktivite", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    const boxes = page.locator("#jobAssignCheckList .job-cand-check");
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await page.locator("#jobAssignNext").click();
    await page.locator("#jobAssignBulk").selectOption({ index: 1 });
    const vals = await page.locator(".job-row-activity").evaluateAll((els) => els.map((e) => e.value));
    expect(vals[0]).toBe(vals[1]);
    expect(vals[0]).not.toBe("");
  });

  test("S111 Ata aktivitesiz", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await page.locator("#jobAssignCheckList .job-cand-check").first().check();
    await page.locator("#jobAssignNext").click();
    await page.locator("#jobAssignSubmit").click();
    await waitToast(page, "Her aday için aktivite seçin.");
  });

  test("S112 Ata başarı tekil", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await page.locator("#jobAssignCheckList .job-cand-check").first().check();
    await page.locator("#jobAssignNext").click();
    await page.locator(".job-row-activity").selectOption({ index: 1 });
    await page.locator("#jobAssignSubmit").click();
    await waitToast(page, "Aday pozisyona atandı.");
    await expect(page.locator("#jobAssignPanel")).toHaveClass(/hidden/);
  });

  test("S113 Atanacak kimse yok", async ({ page, mockApi }) => {
    mockApi.availableCandidatesEmpty = true;
    await openBackend(page);
    await expect(page.locator("#jobAssignHint")).toHaveText("Bu şirkette atanacak aday kalmadı.");
    await expect(page.locator("#jobAssignOpenBtn")).toBeHidden();
  });

  test("S114 Aktivite tanımsız", async ({ page, mockApi }) => {
    mockApi.activitiesEmpty = true;
    await openBackend(page);
    await expect(page.locator("#jobAssignHint")).toHaveText("Önce depoda aktivite tanımlayın.");
    await expect(page.locator("#jobAssignOpenBtn")).toBeHidden();
  });

  test("S115 Geri listeye", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobDetailBackBtn").click();
    await expect(page.locator("#jobsView")).toBeVisible();
  });

  test("S116 Atama adım 2 Geri", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await page.locator("#jobAssignCheckList .job-cand-check").first().check();
    await page.locator("#jobAssignNext").click();
    await page.locator("#jobAssignBack").click();
    await expect(page.locator("#jobAssignTitle")).toHaveText("Pozisyona Aday Ata");
    await expect(page.locator("#jobAssignCheckList .job-cand-check").first()).toBeChecked();
  });

  test("S117 Çoklu atama başarı", async ({ page }) => {
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    const boxes = page.locator("#jobAssignCheckList .job-cand-check");
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    await page.locator("#jobAssignNext").click();
    await page.locator("#jobAssignBulk").selectOption({ index: 1 });
    await page.locator("#jobAssignSubmit").click();
    await waitToast(page, "2 aday pozisyona atandı.");
  });

  test("S118 Süreç paneli açılamadı", async ({ page, mockApi }) => {
    mockApi.ledgerMode = "fail";
    await openBackend(page);
    await page.locator("#jobDetailList .hist-item").click();
    await waitToast(page, "Süreç defteri alınamadı.");
  });

  test("S119 Ata API hata", async ({ page, mockApi }) => {
    mockApi.assignMode = "fail";
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await page.locator("#jobAssignCheckList .job-cand-check").first().check();
    await page.locator("#jobAssignNext").click();
    await page.locator(".job-row-activity").selectOption({ index: 1 });
    await page.locator("#jobAssignSubmit").click();
    await waitToast(page, "Aday atanamadı.");
  });

  test("S120 Atama paneli boş liste", async ({ page, mockApi }) => {
    mockApi.availableCandidatesEmpty = true;
    mockApi.activitiesEmpty = false;
    await openBackend(page);
    await page.evaluate(() => {
      if (typeof openJobAssignPanel === "function") openJobAssignPanel();
    });
    await expect(page.locator("#jobAssignEmpty")).toBeVisible();
    await expect(page.locator("#jobAssignEmpty")).toHaveText(
      "Bu şirketteki tüm kayıtlı adaylar bu pozisyona atanmış."
    );
    await expect(page.locator("#jobAssignNext")).toBeHidden();
    await expect(page.locator("#jobAssignCancel1")).toHaveText("Kapat");
  });

  test("S121 Ata 409", async ({ page, mockApi }) => {
    mockApi.assignMode = "already";
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await page.locator("#jobAssignCheckList .job-cand-check").first().check();
    await page.locator("#jobAssignNext").click();
    await page.locator(".job-row-activity").selectOption({ index: 1 });
    await page.locator("#jobAssignSubmit").click();
    await waitToast(page, "Bazı adaylar bu pozisyona zaten atanmış.");
  });

  test("S122 Gereklilik İncele", async ({ page, mockApi }) => {
    mockApi.jobs.find((j) => j.title === "QA").requirements = {
      skills_mode: "and",
      skills: ["Python"],
      education: [],
      work: [],
      location: "",
      languages: []
    };
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsList .hist-item", { hasText: "QA" }).click();
    await expect(page.locator("#jobReqSummary")).toHaveText("1 gereklilik");
    await page.locator("#jobReqViewBtn").click();
    await expect(page.locator("#jobReqViewPanel")).toBeVisible();
    await expect(page.locator("#jobReqViewBody")).toContainText("Python");
    await expect(page.locator("#jobReqViewClose")).toHaveText("Kapat");
    await page.locator("#jobReqViewEdit").click();
    await expect(page.locator("#jobReqPanel")).toBeVisible();
    await expect(page.locator("#jobReqPanelTitle")).toHaveText("Gereklilikleri düzenle");
    await expect(page.locator("#jobReqTitleWrap")).toHaveClass(/hidden/);
    await expect(page.locator("#jobReqSubmit")).toHaveText("Kaydet");
  });

  test("S123 Gereklilikleri kaydet", async ({ page, mockApi }) => {
    mockApi.jobs.find((j) => j.title === "QA").requirements = {
      skills_mode: "and",
      skills: ["Python"],
      education: [],
      work: [],
      location: "",
      languages: []
    };
    await loginAs(page, "user1");
    await openJobs(page);
    await page.locator("#jobsList .hist-item", { hasText: "QA" }).click();
    await page.locator("#jobReqEditBtn").click();
    await page.locator("#jobReqSkillInput").fill("Java");
    await page.locator("#jobReqAddSkill").click();
    await page.locator("#jobReqSubmit").click();
    await waitToast(page, "Gereklilikler kaydedildi.");
    await expect(page.locator("#jobReqSummary")).toHaveText("2 gereklilik");
  });

  test("S124 Ata eşleşen filtre", async ({ page, mockApi }) => {
    mockApi.jobs.find((j) => j.title === "Backend Developer").requirements = {
      skills_mode: "and",
      skills: ["Python"],
      education: [],
      work: [],
      location: "",
      languages: []
    };
    await openBackend(page);
    await page.locator("#jobAssignOpenBtn").click();
    await expect(page.locator("#jobAssignMatchWrap")).toBeVisible();
    await expect(page.locator("#jobAssignMatchOnly")).toBeChecked();
    await expect(page.locator("#jobAssignCheckList .check-row", { hasText: "Osman" })).toBeVisible();
    await expect(page.locator("#jobAssignCheckList .check-row", { hasText: "Beyza" })).toHaveCount(0);
    await page.locator("#jobAssignMatchOnly").uncheck();
    await expect(page.locator("#jobAssignCheckList .check-row", { hasText: "Osman" })).toBeVisible();
    await expect(page.locator("#jobAssignCheckList .check-row", { hasText: "Beyza" })).toBeVisible();
  });
});
