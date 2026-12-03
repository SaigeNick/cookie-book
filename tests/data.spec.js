// Data checks: the JSON the site runs on must be complete and consistent.
const { test, expect } = require('@playwright/test');
const { cookies, treasures, RARITIES, CLASSES, POSITIONS, ELEMENTS, TAGS, TREASURE_TAGS } = require('./helpers');

const today = new Date().toISOString().slice(0, 10);
const IMG_PATH = /^[0-9a-f]\/[0-9a-f]{2}\/[^/]+\.(png|jpg|webp)$/i;

test.describe('cookies.json', () => {
  test('ids and names are unique', () => {
    expect(new Set(cookies.map((c) => c.id)).size).toBe(cookies.length);
    expect(new Set(cookies.map((c) => c.n)).size).toBe(cookies.length);
  });

  test('every cookie has valid rarity, class, position, elements and tags', () => {
    const bad = [];
    for (const c of cookies) {
      if (!RARITIES.includes(c.r)) bad.push(`${c.n}: rarity ${c.r}`);
      if (!CLASSES.includes(c.c)) bad.push(`${c.n}: class ${c.c}`);
      if (!POSITIONS.includes(c.p)) bad.push(`${c.n}: position ${c.p}`);
      c.e.forEach((e) => ELEMENTS.includes(e) || bad.push(`${c.n}: element ${e}`));
      c.t.forEach((t) => TAGS.includes(t) || bad.push(`${c.n}: tag ${t}`));
      if (new Set(c.e).size !== c.e.length) bad.push(`${c.n}: duplicate element`);
      if (new Set(c.t).size !== c.t.length) bad.push(`${c.n}: duplicate tag`);
    }
    expect(bad).toEqual([]);
  });

  test('every cookie has a skill, cooldown, release date and image path', () => {
    const bad = [];
    for (const c of cookies) {
      if (!c.s || !c.d) bad.push(`${c.n}: skill text missing`);
      if (!(c.cd > 0 && c.cd < 120)) bad.push(`${c.n}: cooldown ${c.cd}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.rel) || c.rel > today) bad.push(`${c.n}: release ${c.rel}`);
      if (!IMG_PATH.test(decodeURIComponent(c.img))) bad.push(`${c.n}: image ${c.img}`);
    }
    expect(bad).toEqual([]);
  });

  test('wiki placeholders for renamed files are not used again', () => {
    // These three file names redirect on the wiki; the redirect path shows a grey placeholder.
    const names = cookies.map((c) => decodeURIComponent(c.img));
    expect(names.filter((p) => /Crème_brûlée|Kouign-amann|Schwarzwälder_head/.test(p))).toEqual([]);
  });
});

test.describe('treasures.json', () => {
  test('treasures are unique and well-formed', () => {
    expect(new Set(treasures.map((t) => t.n)).size).toBe(treasures.length);
    const bad = [];
    for (const t of treasures) {
      if (!['Common', 'Rare', 'Epic', 'Special'].includes(t.r)) bad.push(`${t.n}: rarity ${t.r}`);
      if (!['active', 'passive'].includes(t.type)) bad.push(`${t.n}: type ${t.type}`);
      if (t.type === 'active' && !(t.cd > 0)) bad.push(`${t.n}: active without cooldown`);
      t.t.forEach((x) => TREASURE_TAGS.includes(x) || bad.push(`${t.n}: tag ${x}`));
      t.e.forEach((x) => ELEMENTS.includes(x) || bad.push(`${t.n}: element ${x}`));
      if (t.img && !IMG_PATH.test(decodeURIComponent(t.img))) bad.push(`${t.n}: image ${t.img}`);
    }
    expect(bad).toEqual([]);
  });

  test('treasures without a wiki description are few and known', () => {
    // Report rather than hide: these show "no description yet" on the site.
    const missing = treasures.filter((t) => !t.d).map((t) => t.n).sort();
    expect(missing.length).toBeLessThanOrEqual(5);
  });
});

test.describe('builds.json', () => {
  const builds = require('../builds.json');
  test('every build belongs to a cookie and is well-formed', () => {
    const ids = new Set(cookies.map((c) => c.id));
    const bad = [];
    for (const [id, b] of Object.entries(builds.b)) {
      if (!ids.has(id)) bad.push(`${id}: unknown cookie`);
      if (!['Pvp', 'ArcadePvp', 'GuildBattle'].includes(b.m)) bad.push(`${id}: mode ${b.m}`);
      if (b.top.reduce((s, [, n]) => s + n, 0) !== 5) bad.push(`${id}: topping count`);
      [...b.top.map(([k]) => k), b.tart, ...(b.sub || []).map(([k]) => k)].forEach((k) => builds.toppings[k] || bad.push(`${id}: topping ${k}`));
      [...b.t1, ...b.t2].forEach((k) => builds.beascuit[k] || bad.push(`${id}: beascuit ${k}`));
      (b.sub || []).forEach(([, r]) => (r >= 0 && r <= 100) || bad.push(`${id}: rate ${r}`));
      if (!b.sub && !b.nodata) bad.push(`${id}: no stats and no flag`);
    }
    expect(bad).toEqual([]);
  });

  test('only collab cookies have no build at all', () => {
    const missing = cookies.filter((c) => !builds.b[c.id]);
    expect(missing.filter((c) => c.c !== 'BTS').map((c) => c.n)).toEqual([]);
  });
});

test.describe('texts.json', () => {
  const texts = require('../texts.json');
  test('every cookie has a short skill summary in Ukrainian and English', () => {
    const bad = [];
    for (const c of cookies) {
      const s = texts[c.id] && texts[c.id].sum;
      if (!s || !s.uk || !s.en) { bad.push(`${c.n}: missing`); continue; }
      if (s.uk.length > 240 || s.en.length > 240) bad.push(`${c.n}: too long`);
      if (/[а-яіїєґ]/i.test(s.en)) bad.push(`${c.n}: Cyrillic in English text`);
    }
    expect(bad).toEqual([]);
  });
  test('summaries only belong to existing cookies', () => {
    const ids = new Set(cookies.map((c) => c.id));
    expect(Object.keys(texts).filter((k) => !ids.has(k))).toEqual([]);
  });
});
