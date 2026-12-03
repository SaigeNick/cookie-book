// Details dialog, treasures tab and language switch.
const { test, expect } = require('@playwright/test');
const { cookies, treasures, expectCookies, open, count } = require('./helpers');

test('cookie dialog shows skill info and links an effect to the filter', async ({ page }) => {
  await open(page, '/?q=Pure%20Vanilla');
  await page.locator('.card', { hasText: 'Pure Vanilla Cookie' }).click();
  const dlg = page.locator('#dlg');
  await expect(dlg).toBeVisible();
  const pv = cookies.find((c) => c.n === 'Pure Vanilla Cookie');
  await expect(dlg.locator('h2')).toHaveText(pv.n);
  await expect(dlg).toContainText(pv.s);
  await dlg.locator('[data-tagjump="heal"]').click();
  await expect(dlg).toBeHidden();
  expect(await count(page)).toBe(expectCookies({ t: ['heal'] }).length);
});

test('treasures tab lists every treasure and filters by kind', async ({ page }) => {
  await open(page);
  await page.locator('#tab-t').click();
  expect(await count(page)).toBe(treasures.length);
  await page.locator('.chip[data-g="type"][data-v="passive"]').click();
  expect(await count(page)).toBe(treasures.filter((t) => t.type === 'passive').length);
  await page.locator('.card').first().click();
  await expect(page.locator('#dlg')).toBeVisible();
});

test('language switch translates labels and is remembered', async ({ page }) => {
  await open(page);
  await expect(page.locator('.chip[data-g="c"][data-v="Ambush"]')).toContainText('Засідка');
  await page.locator('.top [data-lang="en"]').click();
  await expect(page.locator('.chip[data-g="c"][data-v="Ambush"]')).toContainText('Ambush');
  await expect(page.locator('#count')).toContainText('cookies');
  await page.evaluate(() => sessionStorage.setItem('keep', '1'));
  await page.reload();
  await expect(page.locator('#count')).toContainText('cookies');
});
