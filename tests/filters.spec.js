// Filters: compare what the page shows with an independent recount from the JSON.
const { test, expect } = require('@playwright/test');
const { cookies, RARITIES, CLASSES, ELEMENTS, expectCookies, open, count, shownNames, pickChip } = require('./helpers');

const sortNames = (a) => [...a].sort();

test('all cookies are shown with no filters', async ({ page }) => {
  await open(page);
  expect(await count(page)).toBe(cookies.length);
  expect(await page.locator('.card').count()).toBe(cookies.length);
});

test('chip counters match the JSON for rarity, class and element', async ({ page }) => {
  await open(page);
  for (const [g, list, field] of [['r', RARITIES, 'r'], ['c', CLASSES, 'c'], ['e', ELEMENTS, 'e']]) {
    for (const v of list) {
      const expected = cookies.filter((c) => [].concat(c[field]).includes(v)).length;
      const chip = page.locator(`.chip[data-g="${g}"][data-v="${v}"] .n`);
      await expect(chip, `${g}=${v}`).toHaveText(String(expected));
    }
  }
});

const combos = [
  { r: ['Epic'], c: ['Ambush'], e: ['Electricity'] },
  { r: ['Legendary', 'Ancient'] },
  { p: ['Rear'], t: ['heal', 'shield'] },
  { e: ['Fire', 'Water'], c: ['Charge'] },
  { c: ['Support'], t: ['atkbuff'] },
];

for (const f of combos) {
  test(`combination ${JSON.stringify(f)} matches the recount`, async ({ page }) => {
    await open(page);
    for (const [g, vals] of Object.entries(f)) for (const v of vals) await pickChip(page, g, v);
    const expected = expectCookies(f).map((c) => c.n);
    expect(await count(page)).toBe(expected.length);
    expect(sortNames(await shownNames(page))).toEqual(sortNames(expected));
  });
}

test('skill effects: "match all" vs "match any"', async ({ page }) => {
  await open(page);
  await pickChip(page, 't', 'stun');
  await pickChip(page, 't', 'heal');
  expect(await count(page)).toBe(expectCookies({ t: ['stun', 'heal'] }, 'all').length);
  await page.locator('[data-mode="any"]').click();
  expect(await count(page)).toBe(expectCookies({ t: ['stun', 'heal'] }, 'any').length);
});

test('chips that would give zero results are disabled', async ({ page }) => {
  await open(page);
  await pickChip(page, 'r', 'Witch');
  for (const v of ELEMENTS) {
    const n = expectCookies({ r: ['Witch'], e: [v] }).length;
    const chip = page.locator(`.chip[data-g="e"][data-v="${v}"]`);
    if (n === 0) await expect(chip, v).toBeDisabled(); else await expect(chip, v).toBeEnabled();
  }
});

test('removing an active filter tag and "reset all" work', async ({ page }) => {
  await open(page);
  await pickChip(page, 'r', 'Epic');
  await pickChip(page, 'c', 'Ambush');
  await page.locator('#active button', { hasText: /Засідка|Ambush/ }).click();
  expect(await count(page)).toBe(expectCookies({ r: ['Epic'] }).length);
  await page.locator('#resetAll').click();
  expect(await count(page)).toBe(cookies.length);
});

test('empty result shows a helpful message', async ({ page }) => {
  await open(page);
  await page.locator('#q').fill('zzzz-no-such-cookie');
  await expect(page.locator('.empty')).toBeVisible();
  expect(await count(page)).toBe(0);
});

test('search understands slang and Ukrainian names', async ({ page }) => {
  await open(page);
  await page.locator('#q').fill('сандер засідка');
  const expected = expectCookies({ e: ['Electricity'], c: ['Ambush'] }).map((c) => c.n);
  await expect.poll(() => count(page)).toBe(expected.length);
  expect(sortNames(await shownNames(page))).toEqual(sortNames(expected));
});

test('filters are kept in the address and restored from it', async ({ page }) => {
  await open(page, '/?r=Epic&c=Ambush&e=Electricity');
  expect(await count(page)).toBe(expectCookies({ r: ['Epic'], c: ['Ambush'], e: ['Electricity'] }).length);
  await pickChip(page, 'e', 'Electricity');
  await expect(page).toHaveURL(/r=Epic&c=Ambush$/);
});
