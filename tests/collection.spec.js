// Collection: marking owned cookies, filtering by them, code export/import, persistence.
const { test, expect } = require('@playwright/test');
const { cookies, open, count } = require('./helpers');

test('mark cookies as owned, filter, export and import the code', async ({ page }) => {
  await open(page);
  const owns = page.locator('.card .own');
  for (let i = 0; i < 3; i++) await owns.nth(i).click();
  await expect(page.locator('.card .own[aria-pressed="true"]')).toHaveCount(3);

  await page.locator('[data-own="have"]').click();
  expect(await count(page)).toBe(3);
  await page.locator('[data-own="miss"]').click();
  expect(await count(page)).toBe(cookies.length - 3);
  await page.locator('[data-own="all"]').click();

  await page.locator('#copyCode').click();
  const code = await page.locator('#code').inputValue();
  expect(code).toMatch(/^CB1:[0-9a-z]+(\.[0-9a-z]+){2}$/);

  // survives a reload (stored in the browser)
  await page.evaluate(() => sessionStorage.setItem('keep', '1'));
  await page.reload();
  await page.locator('.card').first().waitFor();
  await expect(page.locator('.card .own[aria-pressed="true"]')).toHaveCount(3);

  // wipe and restore from the code
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload();
  await page.locator('.card').first().waitFor();
  await expect(page.locator('.card .own[aria-pressed="true"]')).toHaveCount(0);
  await page.locator('#code').fill(code);
  await page.locator('#impCode').click();
  await expect(page.locator('#collMsg')).toContainText('3');
  await expect(page.locator('.card .own[aria-pressed="true"]')).toHaveCount(3);
});

test('"mark shown as owned" only marks the filtered cookies', async ({ page }) => {
  await open(page, '/?r=Witch');
  await page.locator('#markAll').click();
  await page.locator('#resetAll').click();
  await page.locator('[data-own="have"]').click();
  expect(await count(page)).toBe(cookies.filter((c) => c.r === 'Witch').length);
});
