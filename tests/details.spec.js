// Cookie details: tabs, shareable link, build tab built from builds.json.
const { test, expect } = require('@playwright/test');
const { cookies, open } = require('./helpers');
const builds = require('../builds.json');

const slug = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ cookie\b/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const pv = cookies.find((c) => c.n === 'Pure Vanilla Cookie');

test('a cookie link opens its details, closing removes it from the address', async ({ page }) => {
  await open(page, '/?cookie=pure-vanilla');
  const dlg = page.locator('#dlg');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('h2')).toHaveText(pv.n);
  await page.locator('#dx').click();
  await expect(dlg).toBeHidden();
  await expect(page).not.toHaveURL(/cookie=/);
});

test('opening a card puts its link in the address', async ({ page }) => {
  await open(page, '/?q=Lemon');
  await page.locator('.card', { hasText: 'Lemon Cookie' }).click();
  await expect(page).toHaveURL(/cookie=lemon/);
});

test('every cookie has a unique link name', () => {
  const s = cookies.map((c) => slug(c.n));
  expect(new Set(s).size).toBe(s.length);
});

test('overview shows the short summary first, the full game text folded', async ({ page }) => {
  const texts = require('../texts.json');
  await open(page, '/?cookie=pure-vanilla');
  const dlg = page.locator('#dlg');
  await expect(dlg.locator('.sum')).toHaveText(texts[pv.id].sum.uk);
  await expect(dlg).toContainText(pv.s);
  await expect(dlg.locator('details.full')).not.toHaveAttribute('open', '');
  await page.locator('.top [data-lang="en"]').evaluate((b) => b.click());
  await page.locator('[data-dtab="ov"]').click();
  await expect(dlg.locator('.sum')).toHaveText(texts[pv.id].sum.en);
});

test('build tab matches builds.json', async ({ page }) => {
  await open(page, '/?cookie=pure-vanilla');
  await page.locator('[data-dtab="build"]').click();
  const b = builds.b[pv.id];
  const body = page.locator('#dbody');
  await expect(body).toContainText('Арена королівства');
  for (const [k, n] of b.top) await expect(body).toContainText(`×${n}`);
  const shown = await body.locator('.bar2 b').allInnerTexts();
  expect(shown).toEqual(b.sub.map(([, r]) => `${r}%`));
});

test('cookies without game tips say so instead of showing an empty build', async ({ page }) => {
  await open(page, '/?cookie=rm');
  await page.locator('[data-dtab="build"]').click();
  await expect(page.locator('#dbody')).toContainText('не дає рекомендацій');
});

test('lore tab links to the wiki', async ({ page }) => {
  await open(page, '/?cookie=pure-vanilla');
  await page.locator('[data-dtab="lore"]').click();
  await expect(page.locator('#dbody a')).toHaveAttribute('href', /fandom\.com\/wiki\/Pure_Vanilla_Cookie/);
});
