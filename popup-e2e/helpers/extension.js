const fs = require("fs");
const os = require("os");
const path = require("path");
const { chromium } = require("@playwright/test");

const EXT_PATH = path.resolve(__dirname, "../../Project_Talent_Trove");

async function launchExtensionContext(playwright) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-e2e-"));
  const ext = EXT_PATH.replace(/\\/g, "/");
  if (!fs.existsSync(path.join(EXT_PATH, "manifest.json"))) {
    throw new Error("Eklenti klasörü bulunamadı: " + EXT_PATH);
  }
  try {
    const context = await playwright.chromium.launchPersistentContext(userDataDir, {
      headless: false,
      ignoreDefaultArgs: ["--disable-extensions"],
      args: [
        `--disable-extensions-except=${ext}`,
        `--load-extension=${ext}`,
        "--disable-features=DisableLoadExtensionCommandLineSwitch",
        "--no-first-run",
        "--no-default-browser-check"
      ],
      viewport: { width: 460, height: 620 }
    });
    context._e2eUserDataDir = userDataDir;
    return context;
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    throw new Error(
      "Chromium eklentiyle açılamadı. popup-e2e içinde şunu çalıştırın: npx playwright install chromium\n" + msg
    );
  }
}

async function extensionId(context) {
  let sw = context.serviceWorkers()[0];
  if (!sw) {
    sw = await context.waitForEvent("serviceworker", { timeout: 20000 });
  }
  return new URL(sw.url()).host;
}

async function openPopup(context) {
  const id = await extensionId(context);
  const page = await context.newPage();
  await page.goto(`chrome-extension://${id}/popup.html`);
  await waitForPopupReady(page);
  return page;
}

async function storageSet(page, data) {
  await page.evaluate(async (payload) => {
    await chrome.storage.local.set(payload);
  }, data);
}

async function storageGet(page, keys) {
  return page.evaluate(async (k) => chrome.storage.local.get(k), keys);
}

async function storageClear(page) {
  await page.evaluate(async () => {
    await chrome.storage.local.clear();
  });
}

async function waitForPopupReady(page) {
  await page.waitForFunction(() => {
    const ids = [
      "loginView", "mainView", "historyView", "jobsView", "reviewView",
      "scrapeView", "processesView", "jobDetailView", "processDetailView"
    ];
    return ids.some((id) => {
      const el = document.getElementById(id);
      return el && !el.classList.contains("hidden");
    });
  }, { timeout: 15000 });
}

async function reloadPopup(page) {
  await page.reload();
  await waitForPopupReady(page);
}

module.exports = {
  EXT_PATH,
  launchExtensionContext,
  extensionId,
  openPopup,
  storageSet,
  storageGet,
  storageClear,
  waitForPopupReady,
  reloadPopup
};
