// Layout: nothing may stick out sideways, at any screen width we support.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('no horizontal scrolling on the catalog, treasures and dialog', async ({ page }) => {
  await open(page);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.locator('.card').first().click();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');
  await page.locator('[data-tab="t"]:visible').first().click();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

for (const width of [360, 768, 1024]) {
  test(`no horizontal scrolling at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    // every mode page, including team cards with alternatives
    for (const m of ['arena', 'guild', 'arcade', 'tower', 'world']) {
      await open(page, `/?tab=m&mode=${m}`);
      expect(await overflow(page), m).toBeLessThanOrEqual(0);
    }
  });
}

test('interactive controls are big enough to tap', async ({ page }) => {
  await open(page);
  // chips, nav, pill, menu: at least 36px tall where visible
  const small = await page.locator('button:visible').evaluateAll((els) => els
    .filter((e) => !e.closest('.card') && !e.classList.contains('mini'))
    .map((e) => [e.id || e.className || e.textContent.trim().slice(0, 20), Math.round(e.getBoundingClientRect().height)])
    .filter(([, h]) => h > 0 && h < 36));
  expect(small).toEqual([]);
});
