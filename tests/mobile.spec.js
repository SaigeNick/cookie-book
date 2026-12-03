// Phone layout: slim header, bottom nav, floating filter/sort pill and bottom sheets.
const { test, expect } = require('@playwright/test');
const { cookies, treasures, expectCookies, open, count, pickChip } = require('./helpers');

async function swipe(page, y0, y1) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: y0 }] });
  for (let k = 1; k <= 8; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: y0 + ((y1 - y0) * k) / 8 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(350);
}

test('cards are three per row', async ({ page }) => {
  await open(page);
  const tops = await page.locator('.card').evaluateAll((els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops[0]).toBe(tops[1]);
  expect(tops[1]).toBe(tops[2]);
  expect(tops[3]).toBeGreaterThan(tops[0]);
});

test('header hides when scrolling down and returns when scrolling up', async ({ page }) => {
  await open(page);
  const top = page.locator('.top');
  await page.mouse.wheel(0, 800);
  await expect(top).toHaveClass(/hide/);
  await page.mouse.wheel(0, -200);
  await expect(top).not.toHaveClass(/hide/);
});

test('filter pill stays on screen and opens the filter sheet', async ({ page }) => {
  await open(page);
  await page.mouse.wheel(0, 3000);
  await expect(page.locator('#pf')).toBeInViewport();
  await page.locator('#pf').click();
  await expect(page.locator('#side')).toHaveClass(/open/);
  await expect(page.locator('body')).toHaveClass(/locked/);
  await page.locator('.chip[data-g="r"][data-v="Epic"]').click();
  await expect(page.locator('#pf .cnt')).toHaveText('1');
  await page.locator('#showRes').click();
  await expect(page.locator('#side')).not.toHaveClass(/open/);
  expect(await count(page)).toBe(expectCookies({ r: ['Epic'] }).length);
});

test('page behind an open sheet does not scroll, and the position is kept', async ({ page }) => {
  await open(page);
  await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => scrollY);
  await page.locator('#pf').click();
  await page.mouse.wheel(0, 3000); // scroll inside the sheet, past its end
  await page.waitForTimeout(300);
  await page.locator('#showRes').click();
  expect(Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(5);
});

test('swiping down from the top of a sheet closes it, a short swipe does not', async ({ page }) => {
  await open(page);
  await page.locator('#pf').click();
  await page.waitForTimeout(350); // let the sheet finish sliding up
  const box = await page.locator('#side').boundingBox();
  await swipe(page, box.y + 40, box.y + 70);
  await expect(page.locator('#side')).toHaveClass(/open/);
  await swipe(page, box.y + 40, box.y + 260);
  await expect(page.locator('#side')).not.toHaveClass(/open/);
  await expect(page.locator('body')).not.toHaveClass(/locked/);
});

test('swiping down inside a scrolled sheet scrolls it instead of closing', async ({ page }) => {
  await open(page);
  await page.locator('#pf').click();
  await page.waitForTimeout(350);
  await page.locator('#side').evaluate((s) => { s.scrollTop = 300; });
  const box = await page.locator('#side').boundingBox();
  await swipe(page, box.y + 60, box.y + 260);
  await expect(page.locator('#side')).toHaveClass(/open/);
});

test('sort sheet changes the order', async ({ page }) => {
  await open(page);
  await page.locator('#ps').click();
  await page.locator('[data-sort="cd"]').click();
  await expect(page.locator('#sortSheet')).not.toHaveClass(/open/);
  const fastest = [...cookies].sort((a, b) => a.cd - b.cd)[0].cd;
  const firstId = await page.locator('.card').first().getAttribute('data-id');
  expect(cookies.find((c) => c.id === firstId).cd).toBe(fastest);
});

test('menu switches language and opens the collection', async ({ page }) => {
  await open(page);
  await page.locator('#burger').click();
  await page.locator('#menu [data-lang="en"]').click();
  await expect(page.locator('#count')).toContainText('cookies');
  await page.locator('#goColl').click();
  await expect(page.locator('#side')).toHaveClass(/open/);
  await expect(page.locator('#side .coll')).toBeInViewport();
});

test('bottom nav switches between cookies and treasures', async ({ page }) => {
  await open(page);
  await page.locator('#bnav [data-tab="t"]').click();
  expect(await count(page)).toBe(treasures.length);
  await expect(page.locator('#bnav [data-tab="t"]')).toHaveAttribute('aria-selected', 'true');
  await page.locator('#bnav [data-tab="c"]').click();
  expect(await count(page)).toBe(cookies.length);
});

test('skill effects group is folded until opened', async ({ page }) => {
  await open(page);
  await page.locator('#pf').click();
  await expect(page.locator('.chip[data-g="t"][data-v="heal"]')).toBeHidden();
  await pickChip(page, 't', 'heal');
  await expect(page.locator('#tagdet')).toHaveAttribute('open', '');
});
