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

async function openOsman(page) {
  await loginAs(page, "user1");
  await openHistory(page);
  await page.locator("#historyList .hist-item", { hasText: "Osman SÖYLEMEZ" }).click();
  await expect(page.locator("#reviewView")).toBeVisible();
}

async function openDraftReview(page, extra) {
  await loginAs(page, "user1");
  await seedDraft(page, extra);
  await openHistory(page);
  await page.locator("#historyList .hist-item", { hasText: extra && extra.name ? extra.name : "Yerel Taslak" }).click();
  await expect(page.locator("#reviewView")).toBeVisible();
}

test.describe("S152–S191 İnceleme", () => {
  test("S152 Gönderilmiş form", async ({ page }) => {
    await openOsman(page);
    await expect(page.locator("#rvName")).toBeVisible();
    await expect(page.locator("#rvEmail")).toBeVisible();
    await expect(page.locator("#rvSaveBtn")).toHaveText("Değişiklikleri Kaydet");
    await expect(page.locator("#rvSaveBtn")).toBeDisabled();
    await expectStatus(page, "");
  });

  test("S153 Yetenek ekle/sil", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvSkillInput").fill("Go");
    await page.locator("#rvAddSkill").click();
    await expect(page.locator("#rvSkills")).toContainText("Go");
    await expect(page.locator("#rvSaveBtn")).toBeEnabled();
    await page.locator("#rvSkills button").last().click();
  });

  test("S154 Eğitim ekle", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvAddEdu").click();
    await expect(page.locator("#rvAddEdu")).toHaveText("+ Ekle");
    await expect(page.locator("#rvEducation input[placeholder='Okul']").last()).toBeVisible();
    await expect(page.locator("#rvEducation input[placeholder='Bölüm']").last()).toBeVisible();
    await expect(page.locator("#rvEducation input[placeholder='Eğitim düzeyi']").last()).toBeVisible();
  });

  test("S155 Deneyim + Halen", async ({ page }) => {
    await openOsman(page);
    const card = page.locator("#rvExperience .rv-card").first();
    await expect(card.getByText("Halen çalışıyor")).toBeVisible();
    await card.locator("label.switch").click();
    await expect(card.locator("input[type='date']").nth(1)).toHaveValue("");
  });

  test("S156 Dil ekle", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvAddLang").click();
    await expect(page.locator("#rvLanguages input[placeholder='Dil']").last()).toBeVisible();
    await expect(page.locator("#rvLanguages input[placeholder='Seviye']").last()).toBeVisible();
  });

  test("S157 Zorunlu alan", async ({ page }) => {
    await openDraftReview(page);
    await page.locator("#rvName").fill("");
    await page.locator("#rvSaveBtn").click();
    await expectStatus(page, "Ad ve e-posta zorunludur.", "error");
  });

  test("S158 Taslak kaydet scrape origin", async ({ page }) => {
    await sessionTokens(page);
    await seedDraft(page, { id: "d1" });
    await storageSet(page, {
      pendingReview: seed.DRAFT_MODEL,
      activeHistoryId: "d1",
      popupView: "review",
      reviewReturnTo: "main"
    });
    await reloadPopup(page);
    await expect(page.locator("#reviewView")).toBeVisible();
    await page.locator("#rvSaveBtn").click();
    await waitToast(page, "Aday şirket deposuna kaydedildi.");
    await expect(page.locator("#reviewView")).toBeVisible();
    await expect(page.locator("#rvSaveBtn")).toHaveText("Değişiklikleri Kaydet");
  });

  test("S159 Sent kaydet", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvSkillInput").fill("Rust");
    await page.locator("#rvAddSkill").click();
    await page.locator("#rvSaveBtn").click();
    await waitToast(page, "Değişiklikler şirket deposuna kaydedildi.");
  });

  test("S160 Üzerine yaz İptal", async ({ page, mockApi }) => {
    mockApi.saveMode = "exists";
    await openDraftReview(page);
    await page.locator("#rvSaveBtn").click();
    const box = overlay(page, "Bu kişi bu şirkette zaten kayıtlı.");
    await expect(box).toContainText("deneyim, eğitim, yetenek ve dil bilgileri silinip yeniden yazılır");
    await box.getByRole("button", { name: "İptal" }).click();
    await waitToast(page, "Kaydetme iptal edildi. Mevcut kayıt korundu.");
    await expectStatus(page, "");
  });

  test("S161 Üzerine yaz", async ({ page, mockApi }) => {
    mockApi.saveMode = "exists";
    await openDraftReview(page);
    await page.locator("#rvSaveBtn").click();
    await clickOverlayButton(page, "Bu kişi bu şirkette zaten kayıtlı.", "Üzerine yaz");
    await waitToast(page, "Aday şirket deposuna kaydedildi.");
  });

  test("S162 Kaydet 500", async ({ page, mockApi }) => {
    mockApi.saveMode = "fail";
    await openDraftReview(page);
    await page.locator("#rvSaveBtn").click();
    await expectStatus(page, "Kaydetme başarısız: Aday kaydedilemedi.", "error");
    await expect(page.locator(".toast-bubble")).toHaveCount(0);
  });

  test("S163 Kirli Geri", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvName").fill("Osman X");
    await page.locator("#rvBackBtn").click();
    const box = overlay(page, "Değişiklikler silinecek");
    await expect(box).toContainText("Kaydetmeden çıkarsanız yaptığınız düzenlemeler kaybolur.");
    await box.getByRole("button", { name: "Sil ve çık" }).click();
  });

  test("S164 Pipeline kilit", async ({ page }) => {
    await openDraftReview(page);
    await expect(page.locator("#startPipelineBtn")).toBeDisabled();
    await expect(page.locator("#pipelineHint")).toHaveText(
      "İşe alım süreci başlatmak için adayı önce kaydedin."
    );
  });

  test("S165 İş akış tablosu", async ({ page }) => {
    await openOsman(page);
    await expect(page.locator("#pipelineApps")).toContainText("Deneme2");
    await expect(page.locator("#pipelineApps")).toContainText("CV incelendi");
    await expect(page.locator("#pipelineApps")).toContainText("Güncelle");
  });

  test("S166 Süreç başlat adım 1", async ({ page }) => {
    await openOsman(page);
    await page.locator("#startPipelineBtn").click();
    await expect(page.locator("#pipelinePanelTitle")).toHaveText("İşe alım süreci başlat");
    await expect(page.locator("#pipelineStartJob")).toBeVisible();
  });

  test("S167 Tüm işler dolu", async ({ page, mockApi }) => {
    mockApi.availableJobsEmpty = true;
    await openOsman(page);
    await page.locator("#startPipelineBtn").click();
    await expect(page.locator("#pipelinePanel")).toContainText(
      "Şirketteki tüm açık pozisyonlarda bu aday var."
    );
    await expect(page.locator("#pipelinePanel button.btn-ghost").filter({ hasText: "Kapat" })).toBeVisible();
  });

  test("S168 Süreç adım 2", async ({ page }) => {
    await openOsman(page);
    await page.locator("#startPipelineBtn").click();
    await page.locator("#pipelineStartJob").selectOption({ index: 1 });
    await page.getByRole("button", { name: "İleri" }).click();
    await expect(page.locator("#pipelineStartJobHint")).toContainText("İş:");
    await expect(page.locator("#pipelineStartSubmit")).toHaveText("Başlat");
  });

  test("S169 Başlat", async ({ page }) => {
    await openOsman(page);
    await page.locator("#startPipelineBtn").click();
    await page.locator("#pipelineStartJob").selectOption({ index: 1 });
    await page.getByRole("button", { name: "İleri" }).click();
    await page.locator("#pipelineStartActivity").selectOption({ index: 1 });
    await page.locator("#pipelineStartSubmit").click();
    await waitToast(page, "İşe alım süreci başlatıldı.");
  });

  test("S170 Tablodan güncelle", async ({ page }) => {
    await openOsman(page);
    await page.locator("#pipelineApps").getByRole("button", { name: "Güncelle" }).click();
    await expect(page.locator("#jobAppProcessPanel")).not.toHaveClass(/hidden/);
    await expect(page.locator("#jobAppProcessBody")).toContainText("Deneme2");
  });

  test("S171 URL yok", async ({ page, mockApi }) => {
    mockApi.emptyProfileUrl = true;
    await openOsman(page);
    await page.evaluate(() => {
      setPipelineLocked(false);
      openStartPipelinePanel();
    });
    await expect(page.locator(".toast-bubble")).toContainText(/Profil URL/);
  });

  test("S172 Boş iş akış tablosu", async ({ page, mockApi }) => {
    mockApi.emptyLedgerApps = true;
    await openOsman(page);
    await expect(page.locator("#pipelineApps")).toContainText("Bu aday henüz bir iş akışında değil.");
    await expect(page.locator("#startPipelineBtn")).toBeEnabled();
  });

  test("S173 Süreç İleri işsiz", async ({ page }) => {
    await openOsman(page);
    await page.locator("#startPipelineBtn").click();
    await page.getByRole("button", { name: "İleri" }).click();
    await expect(page.locator("#pipelineStartStep2")).toHaveClass(/hidden/);
  });

  test("S174 Başlat aktivitesiz", async ({ page }) => {
    await openOsman(page);
    await page.locator("#startPipelineBtn").click();
    await page.locator("#pipelineStartJob").selectOption({ index: 1 });
    await page.getByRole("button", { name: "İleri" }).click();
    await page.locator("#pipelineStartSubmit").click();
    await expect(page.locator("#pipelinePanel")).not.toHaveClass(/hidden/);
    await expect(page.locator(".toast-bubble")).toHaveCount(0);
  });

  test("S175 Süreç paneli kapat", async ({ page }) => {
    await openOsman(page);
    await page.locator("#startPipelineBtn").click();
    await page.keyboard.press("Escape");
    await expect(page.locator("#pipelinePanel")).toHaveClass(/hidden/);
  });

  test("S176 İş akışları yüklenemedi", async ({ page, mockApi }) => {
    mockApi.pipelineGetMode = "fail";
    await openOsman(page);
    await expect(page.locator("#pipelineApps")).toContainText("İş akışları yüklenemedi.");
    await expect(page.locator("#pipelineHint")).toContainText("İş akışları yüklenemedi. Biraz sonra tekrar deneyin.");
  });

  test("S177 Temiz Geri main toast", async ({ page }) => {
    await sessionTokens(page);
    await storageSet(page, {
      pendingReview: seed.DRAFT_MODEL,
      activeHistoryId: "d1",
      popupView: "review",
      reviewReturnTo: "main",
      "candidateHistory:1": [{ id: "d1", status: "draft", savedAt: Date.now(), model: seed.DRAFT_MODEL }]
    });
    await reloadPopup(page);
    await expect(page.locator("#reviewView")).toBeVisible();
    await page.locator("#rvBackBtn").click();
    const discard = overlay(page, "Değişiklikler silinecek");
    if (await discard.count()) {
      await discard.getByRole("button", { name: "Sil ve çık" }).click();
    }
    await waitToast(page, "Aday kaydedildi. Adaylar’dan tekrar açabilirsiniz.");
    await expect(page.locator("#mainView")).toBeVisible();
  });

  test("S178 Düzenlemeye dön", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvName").fill("Osman Y");
    await page.locator("#rvBackBtn").click();
    await overlay(page, "Değişiklikler silinecek").getByRole("button", { name: "Düzenlemeye dön" }).click();
    await expect(page.locator("#reviewView")).toBeVisible();
    await expect(page.locator("#rvName")).toHaveValue("Osman Y");
  });

  test("S179 Geri Adaylar", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvBackBtn").click();
    await expect(page.locator("#historyView")).toBeVisible();
  });

  test("S180 Yetenek Enter ve boş", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvSkillInput").fill("Kafka");
    await page.locator("#rvSkillInput").press("Enter");
    await expect(page.locator("#rvSkills")).toContainText("Kafka");
    const before = await page.locator("#rvSkills .skill-chip, #rvSkills span").count();
    await page.locator("#rvAddSkill").click();
    const after = await page.locator("#rvSkills .skill-chip, #rvSkills span").count();
    expect(after).toBe(before);
  });

  test("S181 Kart sil", async ({ page }) => {
    await openOsman(page);
    await page.locator("#rvEducation .rv-card").first().locator("button").last().click();
    await expect(page.locator("#rvSaveBtn")).toBeEnabled();
  });

  test("S182 Foto yok", async ({ page }) => {
    await loginAs(page, "user1");
    await openHistory(page);
    await page.locator("#historyList .hist-item", { hasText: "Selcuk" }).click();
    await expect(page.locator("#rvImage")).toHaveClass(/hidden/);
    await expect(page.locator("#rvName")).toHaveValue("Selcuk Akarin");
  });

  test("S183 Sent ama depoda yok", async ({ page, mockApi }) => {
    mockApi.inDepot = false;
    await openOsman(page);
    await expect(page.locator("#pipelineHint")).toHaveText(
      "Bu aday şirket deposunda kayıtlı değil. Süreç için adayı kaydedin."
    );
  });

  test("S184 Taslak kaydet Adaylar origin", async ({ page }) => {
    await openDraftReview(page);
    await page.locator("#rvSaveBtn").click();
    await waitToast(page, "Aday şirket deposuna kaydedildi.");
    await expect(page.locator("#reviewView")).toBeVisible();
    await expect(page.locator("#rvSaveBtn")).toHaveText("Değişiklikleri Kaydet");
    await expect(page.locator(".toast-bubble")).not.toContainText("Adaylar’dan tekrar açabilirsiniz.");
  });

  test("S185 Scrape e-posta", async ({ page }) => {
    await sessionTokens(page);
    const model = {
      profileUrl: "https://www.linkedin.com/in/selcukakarin",
      basics: {
        name: "Selcuk Akarin",
        email: "selcukakarin@linkedin.local",
        location: "",
        summary: "",
        image: ""
      },
      skills: [],
      education: [],
      work: [],
      languages: []
    };
    // Inbox boş kalsın; aksi halde restore sonrası scrape paneli formu ezerdi.
    await storageSet(page, {
      pendingReview: model,
      popupView: "review",
      reviewReturnTo: "main",
      scrapeInbox: { activeId: null, open: false, items: [] },
      scrapeState: { status: "idle", message: "", error: null, tabId: null, updatedAt: Date.now() }
    });
    await reloadPopup(page);
    await expect(page.locator("#reviewView")).toBeVisible();
    await expect(page.locator("#rvName")).toHaveValue("Selcuk Akarin");
    await expect(page.locator("#rvEmail")).toHaveValue("selcukakarin@linkedin.local");
  });

  test("S186 Süreç başlat 404", async ({ page, mockApi }) => {
    mockApi.pipelineStartMode = "notInDepot";
    await openOsman(page);
    await page.locator("#startPipelineBtn").click();
    await page.locator("#pipelineStartJob").selectOption({ index: 1 });
    await page.getByRole("button", { name: "İleri" }).click();
    await page.locator("#pipelineStartActivity").selectOption({ index: 1 });
    await page.locator("#pipelineStartSubmit").click();
    await waitToast(page, "Aday şirket deposunda yok. Önce kaydedin.");
  });

  test("S187 Süreçten incelemeye Geri", async ({ page }) => {
    await openOsman(page);
    await page.evaluate(async () => {
      if (typeof showProcessDetail === "function") {
        await showProcessDetail("osman-soylemez", "review");
      }
    });
    await expect(page.locator("#processDetailView")).toBeVisible();
    await page.locator("#processDetailBackBtn").click();
    await expect(page.locator("#reviewView")).toBeVisible();
  });

  test("S188 Tokensiz kaydet", async ({ page }) => {
    await openDraftReview(page);
    await page.evaluate(async () => {
      await chrome.storage.local.remove(["accessToken", "refreshToken"]);
    });
    await page.locator("#rvSaveBtn").click();
    const expired = overlay(page, "Oturumunuzun süresi doldu");
    if (await expired.count()) {
      await expired.getByRole("button", { name: "Girişe dön" }).click();
    }
    await expect(page.locator("#loginView")).toBeVisible();
    // forceLogin oturum mesajlarını info kapsülüyle yazar (çıkış / tokensiz kaydet).
    await expectStatus(page, "Lütfen önce giriş yapın.", "info");
  });

  test("S189 Kayıtlı olanı Getir görünür", async ({ page }) => {
    await openOsman(page);
    await expect(page.locator("#rvFetchDepotBtn")).toBeHidden();
    await page.locator("#tabAdaylar").click();
    await seedDraft(page, {
      profileUrl: "https://www.linkedin.com/in/osman-soylemez",
      name: "Osman SÖYLEMEZ"
    });
    await page.locator("#historyRefreshBtn").click();
    await page.locator("#historyList .hist-item", { hasText: "Osman SÖYLEMEZ" }).click();
    await expect(page.locator("#rvSaveBtn")).toHaveText("Adayı Kaydet");
    await expect(page.locator("#rvFetchDepotBtn")).toBeVisible();
    await expect(page.locator("#rvFetchDepotBtn")).toHaveText("Kayıtlı olanı Getir");
  });

  test("S190 Getir Vazgeç", async ({ page }) => {
    await openDraftReview(page, {
      profileUrl: "https://www.linkedin.com/in/osman-soylemez",
      name: "Osman SÖYLEMEZ"
    });
    await page.locator("#rvFetchDepotBtn").click();
    const box = overlay(page, "Şirket deposundaki kaydı getir");
    await expect(box).toContainText("Taranan taslak silinir");
    await box.getByRole("button", { name: "Vazgeç" }).click();
    await expect(page.locator("#rvSaveBtn")).toHaveText("Adayı Kaydet");
    await expect(page.locator("#rvName")).toHaveValue("Osman SÖYLEMEZ");
    await expect(page.locator("#rvFetchDepotBtn")).toBeVisible();
  });

  test("S191 Getir onay", async ({ page, mockApi }) => {
    mockApi.savedCandidateDelayMs = 400;
    await openDraftReview(page, {
      profileUrl: "https://www.linkedin.com/in/osman-soylemez",
      name: "Osman SÖYLEMEZ"
    });
    await page.locator("#rvFetchDepotBtn").click();
    const pending = expectStatus(page, "Şirket kaydı getiriliyor...", "busy");
    await clickOverlayButton(page, "Şirket deposundaki kaydı getir", "Kayıtlı olanı getir");
    await pending;
    await waitToast(page, "Depodaki kayıt listenize alındı. Taslak silindi.");
    await expect(page.locator("#rvEmail")).toHaveValue("osman@example.com");
    await expect(page.locator("#rvSaveBtn")).toHaveText("Değişiklikleri Kaydet");
    await expect(page.locator("#rvFetchDepotBtn")).toBeHidden();
  });
});
