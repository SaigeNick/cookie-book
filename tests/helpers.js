// Shared helpers. The expected results are computed here straight from the JSON
// files, independently of the site's own filtering code, so a bug in index.html
// can't hide itself by being "checked" with the same logic.
const cookies = require('../cookies.json');
const treasures = require('../treasures.json');

const RARITIES = ['Common', 'Rare', 'Epic', 'Super Epic', 'Special', 'Legendary', 'Dragon', 'Ancient', 'Beast', 'Witch'];
const CLASSES = ['Charge', 'Defense', 'Magic', 'Ambush', 'Healing', 'Ranged', 'Bomber', 'Support', 'BTS'];
const POSITIONS = ['Front', 'Middle', 'Rear'];
const ELEMENTS = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Darkness', 'Electricity', 'Ice', 'Poison', 'Grass', 'Steel', 'Chaos'];
const TAGS = ['heal', 'shield', 'purify', 'immune', 'revive', 'summon', 'dmgres', 'debres', 'hpbuff', 'atkbuff', 'elembuff', 'critbuff',
  'atkspd', 'cdr', 'healbuff', 'stun', 'freeze', 'silence', 'sleep', 'charm', 'shackles', 'taunt', 'atkdown', 'defdown', 'healdown',
  'spddown', 'cdup', 'amp', 'dot', 'truedmg', 'dispel'];
const TREASURE_TAGS = ['heal', 'shield', 'purify', 'revive', 'invuln', 'atk', 'crit', 'atkspd', 'cdr', 'def', 'hp', 'debuff', 'cc', 'dmg', 'dispel', 'coins', 'summon'];

// group key in the UI -> field in cookies.json
const FIELD = { r: 'r', c: 'c', p: 'p', e: 'e', t: 't' };

/** Expected cookies for a filter set: OR inside a group, AND between groups.
 *  Skill effects (t) use "match all" unless tagMode === 'any'. */
function expectCookies(f = {}, tagMode = 'all') {
  return cookies.filter((c) => Object.entries(f).every(([g, vals]) => {
    if (!vals.length) return true;
    const v = [].concat(c[FIELD[g]] ?? []);
    if (g === 't' && tagMode === 'all') return vals.every((x) => v.includes(x));
    return vals.some((x) => v.includes(x));
  }));
}

async function blockExternal(page) {
  // Wiki images and Google Fonts are not needed for behaviour tests.
  await page.route(/static\.wikia\.nocookie\.net|fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
}

async function open(page, path = '/') {
  await blockExternal(page);
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('keep')) localStorage.clear(); } catch (e) {} });
  await page.goto(path);
  if (/[?&]tab=m\b/.test(path)) {
    // modes tab: wait until modes.json has arrived (the loading note disappears)
    await page.locator('#modes .mchips').first().waitFor();
    await page.waitForFunction(() => !/Завантаження|Loading/.test(document.querySelector('#modes').textContent));
  } else {
    await page.locator('.card').first().waitFor();
  }
}

async function count(page) {
  return parseInt(await page.locator('#count').innerText(), 10);
}

async function shownNames(page) {
  return page.locator('.card .name').allInnerTexts();
}

/** Click a filter chip. On phones the filter panel is a sheet, so open it first. */
async function pickChip(page, g, v) {
  const chip = page.locator(`.chip[data-g="${g}"][data-v="${v}"]`);
  if (g === 't') {
    const det = page.locator('#tagdet');
    if (!(await det.evaluate((d) => d.open))) await det.locator('summary').click();
  }
  await chip.click();
}

module.exports = { cookies, treasures, RARITIES, CLASSES, POSITIONS, ELEMENTS, TAGS, TREASURE_TAGS, expectCookies, open, count, shownNames, pickChip, blockExternal };
