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
  const lang = ['uk', 'en'];
  const all = (x) => [x.r, x.s].concat(x.f).join(' ');
  test('every cookie has a skill description (role, skill, features) in Ukrainian and English', () => {
    const bad = [];
    for (const c of cookies) {
      const k = texts[c.id] && texts[c.id].sk;
      if (!k) { bad.push(`${c.n}: missing`); continue; }
      for (const l of lang) {
        const x = k[l];
        if (!x || !x.r || !x.s || !Array.isArray(x.f)) { bad.push(`${c.n} ${l}: incomplete`); continue; }
        if (x.r.length > 120) bad.push(`${c.n} ${l}: role line too long`);
        if (all(x).length > 1100) bad.push(`${c.n} ${l}: too long`);
      }
      if (k.en && /[а-яіїєґ]/i.test(all(k.en))) bad.push(`${c.n}: Cyrillic in English text`);
      if (k.uk && k.en && k.uk.f.length !== k.en.f.length) bad.push(`${c.n}: UA and EN have a different number of points`);
    }
    expect(bad).toEqual([]);
  });
  test('every cookie has a short plain description (2-3 sentences, no numbers) in Ukrainian and English', () => {
    const bad = [];
    for (const c of cookies) {
      const a = texts[c.id] && texts[c.id].about;
      if (!a || !a.uk || !a.en) { bad.push(`${c.n}: missing`); continue; }
      for (const l of lang) {
        const n = (a[l].match(/[.!?](?=\s|$)/g) || []).length;
        if (n < 2 || n > 3) bad.push(`${c.n} ${l}: ${n} sentences`);
        if (/\d/.test(a[l])) bad.push(`${c.n} ${l}: has numbers`);
      }
      if (/[а-яіїєґ]/i.test(a.en)) bad.push(`${c.n}: Cyrillic in English text`);
    }
    expect(bad).toEqual([]);
  });
  test('texts only belong to existing cookies', () => {
    const ids = new Set(cookies.map((c) => c.id));
    expect(Object.keys(texts).filter((k) => !ids.has(k))).toEqual([]);
  });
});

test.describe('skills.json (numbers from game data)', () => {
  const skills = require('../skills.json');
  const texts = require('../texts.json');
  // percentages written in a text, as numbers ("1,670.9%" -> 1670.9)
  const pct = (t) => (t.match(/\d[\d,]*(?:\.\d+)?%/g) || []).map((x) => Number(x.slice(0, -1).replace(/,/g, '')));
  test('every cookie has its in-game numbers at max skill level', () => {
    expect(skills.lv).toBe(100);
    const missing = cookies.filter((c) => !(skills.c[c.id] && skills.c[c.id].length));
    expect(missing.map((c) => c.n)).toEqual([]);
  });
  test('no unresolved placeholders leaked into the numbers', () => {
    const bad = [];
    for (const [id, lines] of Object.entries(skills.c)) for (const l of lines) if (/[{}$]/.test(l)) bad.push(`${id}: ${l}`);
    expect(bad).toEqual([]);
  });
  test('every percentage in a skill description exists in that cookie\'s game numbers', () => {
    // Recounted independently: the description is written by hand, the numbers come from the game.
    // If a game patch changes a number, this fails until the description is updated.
    const bad = [];
    for (const c of cookies) {
      const have = new Set(pct((skills.c[c.id] || []).join(' ')).map((v) => v.toFixed(3)));
      for (const l of ['uk', 'en']) {
        const x = texts[c.id].sk[l];
        for (const v of pct([x.r, x.s].concat(x.f).join(' '))) if (!have.has(v.toFixed(3))) bad.push(`${c.n} ${l}: ${v}%`);
      }
    }
    expect(bad).toEqual([]);
  });
  test('Ukrainian and English descriptions use the same numbers', () => {
    const bad = [];
    for (const c of cookies) {
      const k = texts[c.id].sk;
      const a = pct([k.uk.r, k.uk.s].concat(k.uk.f).join(' ')).sort((x, y) => x - y);
      const b = pct([k.en.r, k.en.s].concat(k.en.f).join(' ')).sort((x, y) => x - y);
      if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(c.n);
    }
    expect(bad).toEqual([]);
  });
});

test.describe('modes.json (game modes and teams)', () => {
  const modes = require('../modes.json');
  const community = require('../community.json');
  const ids = new Set(cookies.map((c) => c.id));
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const byName = new Map(cookies.map((c) => [norm(c.n), c.id]));
  const days = (a, b) => (new Date(a) - new Date(b)) / 86400000;

  test('every hand-collected community team uses real cookies and has dated sources', () => {
    const bad = [];
    for (const t of community.teams) {
      const name = t.title.en;
      if (t.c.length !== 5) bad.push(`${name}: ${t.c.length} cookies`);
      if (new Set(t.c).size !== t.c.length) bad.push(`${name}: duplicate cookie`);
      for (const n of [...t.c, ...Object.keys(t.alt || {}), ...Object.values(t.alt || {}).flat()]) if (!byName.has(norm(n))) bad.push(`${name}: unknown cookie ${n}`);
      for (const k of Object.keys(t.alt || {})) if (!t.c.includes(k)) bad.push(`${name}: alternative for a cookie not in the team (${k})`);
      if (!t.src.length) bad.push(`${name}: no source`);
      for (const s of t.src) {
        if (!/^https:\/\//.test(s.url) || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) bad.push(`${name}: bad source`);
        if (/\.ru\b|vk\.com/.test(s.url)) bad.push(`${name}: Russian source`);
      }
      if (!t.title.uk || !t.title.en) bad.push(`${name}: title not in both languages`);
    }
    expect(bad).toEqual([]);
  });

  test('published community teams are recent and match community.json', () => {
    const bad = [];
    for (const t of modes.community) {
      if (days(modes.built, t.date) > 56) bad.push(`${t.title.en}: newest source ${t.date} is older than 8 weeks`);
      if (!t.c.every((id) => ids.has(id))) bad.push(`${t.title.en}: unknown cookie id`);
      const src = community.teams.find((x) => x.title.en === t.title.en && x.mode === t.mode);
      if (!src) { bad.push(`${t.title.en}: not in community.json`); continue; }
      const want = src.c.map((n) => byName.get(norm(n)));
      if (JSON.stringify(want) !== JSON.stringify(t.c)) bad.push(`${t.title.en}: cookies differ from community.json`);
    }
    // every fresh team from community.json is published
    for (const t of community.teams) {
      const newest = t.src.map((s) => s.date).sort().pop();
      if (days(modes.built, newest) <= 56 && !modes.community.some((x) => x.title.en === t.title.en)) bad.push(`${t.title.en}: missing from modes.json`);
    }
    expect(bad).toEqual([]);
  });

  test('game data: guild bosses have two official teams of 5 real cookies, arena season bonus cookies are real', () => {
    const g = modes.game;
    const bad = [];
    for (const [boss, teams] of Object.entries(g.guild.bosses)) {
      if (teams.length !== 2) bad.push(`${boss}: ${teams.length} teams`);
      for (const t of teams) if (t.c.length !== 5 || !t.c.every((id) => ids.has(id))) bad.push(`${boss}: bad team`);
    }
    for (const b of g.guild.active) if (!g.guild.bosses[b]) bad.push(`active boss without teams: ${b}`);
    for (const s of [g.arena.season, g.arena.next].filter(Boolean)) {
      if (!(s.start <= s.end)) bad.push(`${s.name}: dates`);
      if (s.boost && !s.boost.c.every((id) => ids.has(id))) bad.push(`${s.name}: unknown bonus cookie`);
      if (s.boost && !/\d+(\.\d+)?%/.test(s.boost.effect)) bad.push(`${s.name}: effect without a number`);
    }
    expect(bad).toEqual([]);
  });
});
