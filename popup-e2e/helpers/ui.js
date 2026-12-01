const { expect } = require("@playwright/test");
const { creds } = require("./users");
const { storageSet, reloadPopup } = require("./extension");
const seed = require("./seed");

function overlay(page, title) {
  return page.locator("body > div").filter({ hasText: title }).filter({
    has: page.getByRole("button")
  }).last();
}

async function clickOverlayButton(page, title, name) {
  const box = overlay(page, title);
  await expect(box).toBeVisible();
  await box.getByRole("button", { name, exact: true }).click();
}

async function fillLogin(page, key) {
  const c = creds(key);
  await page.locator("#loginEmail").fill(c.email);
  await page.locator("#loginPass").fill(c.password);
}

async function loginAs(page, key) {
  await expect(page.locator("#loginView")).toBeVisible();
  await fillLogin(page, key);
  await page.locator("#loginBtn").click();
  await expect(page.locator("#mainView")).toBeVisible({ timeout: 10000 });
}

async function sessionTokens(page, mock, extra) {
  if (mock) mock.sessionEmail = creds("user1").email;
  await storageSet(page, Object.assign({
    accessToken: "access-token",
    refreshToken: "refresh-token",
    popupView: "main",
    storageUserId: "1"
  }, extra || {}));
  await reloadPopup(page);
}

async function waitToast(page, text) {
  await expect(page.locator(".toast-bubble").filter({ hasText: text })).toBeVisible({ timeout: 8000 });
}

async function waitBatchHint(page, text) {
  await expect(page.locator(".batch-add-hint-bubble").filter({ hasText: text })).toBeVisible({ timeout: 8000 });
}

async function waitSaveDbHint(page, text) {
  await expect(page.locator("#saveDbHint .batch-add-hint-bubble").filter({ hasText: text })).toBeVisible({ timeout: 8000 });
}

async function stubStartScrape(page, result) {
  await page.evaluate((res) => {
    chrome.runtime.sendMessage = (msg, cb) => {
      if (msg && msg.type === "START_SCRAPE") {
        if (typeof cb === "function") cb(res);
        return;
      }
      if (typeof cb === "function") cb();
    };
  }, result || { ok: true });
}

async function stubStartBatchScrape(page, result) {
  await stubTabs(page, [{
    id: 99,
    url: "https://www.linkedin.com/in/batch-tab",
    active: true
  }]);
  await page.evaluate((res) => {
    chrome.runtime.sendMessage = (msg, cb) => {
      if (msg && msg.type === "START_BATCH_SCRAPE") {
        if (typeof cb === "function") cb(res);
        return;
      }
      if (typeof cb === "function") cb();
    };
  }, result || { ok: true });
}

async function expectView(page, id) {
  await expect(page.locator("#" + id)).toBeVisible();
}

async function stubTabs(page, tabs) {
  await page.evaluate((list) => {
    chrome.tabs.query = (q, cb) => {
      const result = Promise.resolve(list);
      if (typeof cb === "function") result.then(cb);
      return result;
    };
  }, tabs);
}

async function seedDraft(page, opts) {
  const model = Object.assign({}, seed.DRAFT_MODEL, (opts && opts.model) || {});
  if (opts && opts.profileUrl) model.profileUrl = opts.profileUrl;
  if (opts && opts.name) {
    model.basics = Object.assign({}, model.basics, { name: opts.name });
  }
  const userId = (opts && opts.userId) || "1";
  const entry = {
    id: (opts && opts.id) || "draft00001",
    status: (opts && opts.status) || "draft",
    savedAt: Date.now(),
    model
  };
  await storageSet(page, {
    ["candidateHistory:" + userId]: [entry],
    storageUserId: String(userId)
  });
  return entry;
}

async function openAppTab(page, tab) {
  await page.locator('#appTabs [data-tab="' + tab + '"]').click();
}

async function openHistory(page) {
  await page.locator("#tabAdaylar").click();
  await expect(page.locator("#historyView")).toBeVisible();
}

async function openJobs(page) {
  await page.locator('#appTabs [data-tab="pozisyonlar"]').click();
  await expect(page.locator("#jobsView")).toBeVisible();
}

async function openProcesses(page) {
  await page.locator('#appTabs [data-tab="surecler"]').click();
  await expect(page.locator("#processesView")).toBeVisible();
}

async function openJobCreatePanel(page) {
  await page.locator("#jobsAddBtn").click();
  await expect(page.locator("#jobReqPanel")).toBeVisible();
  await expect(page.locator("#jobReqPanelTitle")).toHaveText("Pozisyon ekle");
}

async function addBatchUrl(page, url) {
  await page.locator("#batchUrlInput").fill(url);
  await page.locator("#batchAddBtn").click();
}

function status(page) {
  return page.locator("#status");
}

/**
 * #status kapsülünü metin + ton sınıfıyla doğrular.
 * tone: "error" | "info" | "ok" | "busy" — boş metinde sınıf olmamalı.
 * opts.mode: "exact" (varsayılan) | "contain"
 */
async function expectStatus(page, text, tone, opts) {
  const el = status(page);
  const mode = (opts && opts.mode) || "exact";
  if (text === "" || text == null) {
    await expect(el).toHaveText("");
    await expect(el).not.toHaveClass(/is-(error|info|ok|busy)/);
    return;
  }
  if (mode === "contain") {
    await expect(el).toContainText(text);
  } else {
    await expect(el).toHaveText(text);
  }
  const kind = tone || "info";
  await expect(el).toHaveClass(new RegExp(`(?:^|\\s)is-${kind}(?:\\s|$)`));
}

module.exports = {
  overlay,
  clickOverlayButton,
  fillLogin,
  loginAs,
  sessionTokens,
  waitToast,
  waitBatchHint,
  waitSaveDbHint,
  stubStartScrape,
  stubStartBatchScrape,
  expectView,
  stubTabs,
  seedDraft,
  openAppTab,
  openHistory,
  openJobs,
  openProcesses,
  openJobCreatePanel,
  addBatchUrl,
  status,
  expectStatus
};
