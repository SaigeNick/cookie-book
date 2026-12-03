// Playwright config: runs every spec against the static site served locally.
// External images (CookieRun Wiki) are blocked in tests (see tests/helpers.js),
// so results don't depend on the wiki being up.
const { defineConfig, devices } = require('@playwright/test');

const chrome = process.env.CHROME_PATH; // optional: use a locally installed Chrome
const launch = chrome ? { launchOptions: { executablePath: chrome } } : {};

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  fullyParallel: true,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4173', ...launch },
  webServer: {
    command: 'python3 -m http.server 4173',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'ignore',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 }, ...launch }, testIgnore: /mobile\.spec/ },
    { name: 'phone', use: { ...devices['Pixel 7'], ...launch }, testMatch: /(mobile|layout)\.spec/ },
  ],
});
