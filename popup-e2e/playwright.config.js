const path = require("path");

/** @type {import('@playwright/test').PlaywrightTestConfig} */
module.exports = {
  testDir: path.join(__dirname, "tests"),
  testMatch: [
    "01-login-panel.spec.js",
    "02-scrape.spec.js",
    "03-history.spec.js",
    "04-jobs.spec.js",
    "05-job-detail.spec.js",
    "06-processes.spec.js",
    "07-review.spec.js",
    "08-session.spec.js"
  ],
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  expect: { timeout: 8000 },
  retries: 0,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    [path.join(__dirname, "helpers", "sequential-report.js")]
  ],
  use: {
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "off"
  }
};
