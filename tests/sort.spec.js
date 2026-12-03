// Sorting: check the order property of every option over the full list.
const { test, expect } = require('@playwright/test');
const { cookies, treasures, RARITIES, POSITIONS, open } = require('./helpers');

const byId = Object.fromEntries(cookies.map((c) => [c.id, c]));
const ri = (c) => RARITIES.indexOf(c.r);
const nonDecreasing = (a) => a.every((x, i) => i === 0 || a[i - 1] <= x);

async function order(page, value) {
  await page.selectOption('#sort', value);
  const ids = await page.locator('.card[data-id]').evaluateAll((els) => els.map((e) => e.dataset.id));
  expect(ids.length).toBe(cookies.length);
  return ids.map((id) => byId[id]);
}

test('every sort option orders cookies correctly', async ({ page }) => {
  await open(page);
  expect(nonDecreasing((await order(page, 'rarity')).map((c) => -ri(c)))).toBe(true);
  expect(nonDecreasing((await order(page, 'rarity-asc')).map(ri))).toBe(true);
  const names = (await order(page, 'name')).map((c) => c.n);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  expect(nonDecreasing((await order(page, 'old')).map((c) => c.rel))).toBe(true);
  expect(nonDecreasing((await order(page, 'new')).map((c) => c.rel).reverse())).toBe(true);
  expect(nonDecreasing((await order(page, 'pos')).map((c) => POSITIONS.indexOf(c.p)))).toBe(true);
  expect(nonDecreasing((await order(page, 'cd')).map((c) => c.cd))).toBe(true);
  const byCls = await order(page, 'cls');
  expect(byCls.at(-1).c).toBe('BTS'); // collab class goes last
});

test('treasure sorting offers its own options', async ({ page }) => {
  await open(page);
  await page.locator('#tab-t').click();
  const opts = await page.locator('#sort option').evaluateAll((o) => o.map((x) => x.value));
  expect(opts).toContain('type');
  expect(opts).not.toContain('pos');
  await page.selectOption('#sort', 'type');
  const names = await page.locator('.card .name').allInnerTexts();
  const firstPassive = names.findIndex((n) => treasures.find((t) => t.n === n).type === 'passive');
  const types = names.map((n) => treasures.find((t) => t.n === n).type);
  expect(types.slice(firstPassive).every((t) => t === 'passive')).toBe(true);
});
