// Modes tab: official teams from the game files, community teams, links back to cookies.
const { test, expect } = require('@playwright/test');
const { cookies, open } = require('./helpers');
const modes = require('../modes.json');

const name = (id) => cookies.find((c) => c.id === id).n;
const guild = modes.game.guild;

test('modes tab lists the five modes and opens Kingdom Arena by default', async ({ page }) => {
  await open(page, '/');
  await page.locator('.top .tab[data-tab="m"], .bnav [data-tab="m"]').locator('visible=true').first().click();
  await expect(page).toHaveURL(/tab=m/);
  await expect(page.locator('#modes .mchips').first().locator('button')).toHaveCount(5);
  await expect(page.locator('#modes h2')).toHaveText('Арена королівства');
  // the cookie grid and filters are hidden in this tab
  await expect(page.locator('#grid')).toBeHidden();
});

test('arena shows the current season and its bonus cookies from game data', async ({ page }) => {
  await open(page, '/?tab=m&mode=arena');
  const s = modes.game.arena.season;
  test.skip(!s, 'no arena season in the data');
  const now = page.locator('#modes .now');
  await expect(now).toContainText(s.name);
  if (s.boost) {
    await expect(now).toContainText(s.boost.effect);
    for (const id of s.boost.c) await expect(now.locator(`[data-id="${id}"]`).first()).toBeVisible();
  }
});

test('guild battle: active bosses are marked, each boss shows the game\'s two teams first', async ({ page }) => {
  await open(page, '/?tab=m&mode=guild');
  const chips = page.locator('#modes .mchips.sub button');
  await expect(chips).toHaveCount(4);
  for (const b of guild.active) await expect(chips.filter({ hasText: b }).locator('.dot')).toHaveCount(1);
  const boss = guild.active[0];
  await chips.filter({ hasText: boss }).click();
  const teams = page.locator('#modes .team');
  await expect(teams.nth(0).locator('.badge')).toHaveText('Рекомендація гри');
  await expect(teams.nth(1).locator('.badge')).toHaveText('Рекомендація гри');
  // the cookies of the first official team are exactly the game's
  const shown = await teams.nth(0).locator('.tc > button').evaluateAll((b) => b.map((x) => x.dataset.id));
  expect(shown.sort()).toEqual(guild.bosses[boss][0].c.slice().sort());
  await expect(page).toHaveURL(/g=/);
});

test('community teams show their source and date', async ({ page }) => {
  const t = modes.community.find((x) => x.mode === 'arena');
  await open(page, '/?tab=m&mode=arena');
  const card = page.locator('#modes .team', { hasText: t.title.uk });
  await expect(card.locator('.badge')).toHaveText('Спільнота');
  await expect(card.locator('.tmeta a').first()).toHaveAttribute('href', t.src[0].url);
});

test('a cookie in a team opens its details, and its build tab links back to the team', async ({ page }) => {
  const t = modes.community.find((x) => x.mode === 'guild' && x.group === 'machine-god');
  const id = t.c.find((x) => name(x) === 'Menthol Cookie');
  await open(page, '/?tab=m&mode=guild&g=machine-god');
  await page.locator(`#modes .team .tc > button[data-id="${id}"]`).first().click();
  await expect(page.locator('#dlg h2')).toHaveText('Menthol Cookie');
  await page.locator('[data-dtab="build"]').click();
  const link = page.locator('#dbody .plays button', { hasText: 'Machine-God' }).first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.locator('#dlg')).toBeHidden();
  await expect(page.locator('#modes .mchips.sub button[aria-pressed="true"]')).toContainText('Machine-God');
});

test('arcade arena explains why there are no teams between seasons', async ({ page }) => {
  await open(page, '/?tab=m&mode=arcade');
  const a = modes.game.arcade;
  if (a.season) await expect(page.locator('#modes .now')).toContainText(a.season.name);
  else if (a.last) await expect(page.locator('#modes .now')).toContainText(a.last.name);
});

test('every cookie and treasure shown in the modes tab opens its details without errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [m, groups] of [['arena', ['arena']], ['guild', ['machine-god', 'avatar', 'abyss', 'rvd']], ['tower', ['choco']], ['world', ['world']]]) {
    for (const g of groups) {
      await open(page, `/?tab=m&mode=${m}&g=${g}`);
      const ids = [...new Set(await page.locator('#modes button[data-id]').evaluateAll((b) => b.map((x) => x.dataset.id)))];
      for (const id of ids) {
        await page.locator(`#modes button[data-id="${id}"]`).first().click();
        await expect(page.locator('#dlg h2'), `${m}/${g}: ${id}`).toHaveText(name(id));
        await page.locator('#dx').click();
      }
      const trs = [...new Set(await page.locator('#modes .trs button[data-tn]').evaluateAll((b) => b.map((x) => x.dataset.tn)))];
      for (const n of trs) {
        await page.locator(`#modes .trs button[data-tn="${n.replace(/"/g, '\\"')}"]`).first().click();
        await expect(page.locator('#dlg h2')).toHaveText(n);
        await page.locator('#dx').click();
      }
    }
  }
  expect(errors).toEqual([]);
});
