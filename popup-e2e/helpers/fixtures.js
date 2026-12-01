const { test: base, expect } = require("@playwright/test");
const { launchExtensionContext, openPopup, storageClear, waitForPopupReady } = require("./extension");
const { MockApi } = require("./mock-api");

const test = base.extend({
  extContext: [async ({ playwright }, use) => {
    const context = await launchExtensionContext(playwright);
    await use(context);
    await context.close();
  }, { scope: "worker" }],

  mockApi: [async ({ extContext }, use) => {
    const mockApi = new MockApi();
    await mockApi.attach(extContext);
    await use(mockApi);
  }, { scope: "worker" }],

  page: async ({ extContext, mockApi }, use) => {
    mockApi.reset();
    const page = await openPopup(extContext);
    await storageClear(page);
    await page.reload();
    await waitForPopupReady(page);
    await use(page);
    await page.close().catch(() => {});
  }
});

module.exports = { test, expect };
