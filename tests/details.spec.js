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

test('overview shows the skill description first, game text and all numbers folded', async ({ page }) => {
  const texts = require('../texts.json');
  const skills = require('../skills.json');
  await open(page, '/?cookie=shadow-milk');
  const sm = cookies.find((c) => c.n === 'Shadow Milk Cookie');
  const k = texts[sm.id].sk;
  const dlg = page.locator('#dlg');
  // the plain description comes first, before the detailed one with numbers
  await expect(dlg.locator('#dbody > *').first()).toHaveText(texts[sm.id].about.uk);
  await expect(dlg.locator('#dbody > .about + .sk')).toBeVisible();
  await expect(dlg.locator('.sk .skr')).toHaveText(k.uk.r);
  await expect(dlg.locator('.sk .sks')).toHaveText(k.uk.s);
  await expect(dlg.locator('.sk li')).toHaveText(k.uk.f);
  await expect(dlg).toContainText('рівня скіла (100)');
  await expect(dlg).toContainText(sm.s);
  await expect(dlg.locator('details.full').first()).not.toHaveAttribute('open', '');
  const st = dlg.locator('details.stats');
  await expect(st).not.toHaveAttribute('open', '');
  await st.locator('summary').click();
  // a line straight from the game numbers is shown
  const line = skills.c[sm.id].find((l) => l.startsWith('Grand Finale Area DMG'));
  await expect(st).toContainText(line);
  await page.locator('.top [data-lang="en"]').evaluate((b) => b.click());
  await page.locator('[data-dtab="ov"]').click();
  await expect(dlg.locator('.sk .skr')).toHaveText(k.en.r);
  await expect(dlg.locator('.about')).toHaveText(texts[sm.id].about.en);
});

test('search finds cookies by words from the new descriptions', async ({ page }) => {
  await open(page, '/?q=%D0%BB%D1%8F%D0%BB%D1%8C%D0%BA%D0%BE%D0%B2%D0%B0');
  await expect(page.locator('.card', { hasText: 'Shadow Milk Cookie' })).toBeVisible();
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
