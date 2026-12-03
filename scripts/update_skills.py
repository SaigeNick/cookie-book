#!/usr/bin/env python3
"""Refresh skills.json: the in-game "Skill Info" numbers for every cookie at max skill level.

Source: game data extracted by volkolucky/CookieRunKingdomData (updated with every patch).
  - ExcelOutput/BattleDescriptions.json : the stat-sheet templates, e.g. "DMG: {Action.X.Value1:P1}"
  - ExcelOutput/BattleActions.json      : base values of every action
  - ExcelOutput/SkillLevelStats.json    : how values grow with skill level (linear segments)
  - ExcelOutput/Skills.json, Floors.json, BattleCharacterStats.json : skill parameters and links
A line whose placeholders can't all be resolved is dropped, never guessed.
Usage: python3 scripts/update_skills.py [local ExcelOutput dir]   (stdlib only)
"""
import json, re, sys, os, pathlib, urllib.request
from collections import defaultdict

REPO = 'volkolucky/CookieRunKingdomData'
RAW = f'https://raw.githubusercontent.com/{REPO}/main/ExcelOutput/'
ROOT = pathlib.Path(__file__).resolve().parent.parent
LOCAL = sys.argv[1] if len(sys.argv) > 1 else None
LEVEL = 100  # max cookie level = max skill level since v7.0


def load(name):
    if LOCAL:
        return pathlib.Path(LOCAL, name).read_bytes()
    with urllib.request.urlopen(RAW + name, timeout=300) as r:
        return r.read()


def rows(name):
    d = json.loads(load(name))
    return d if isinstance(d, list) else list(d.values())


BD = {r['id']: r for r in rows('BattleDescriptions.json')}
BA = {r['id']: r for r in rows('BattleActions.json')}
SK = {r['id']: r for r in rows('Skills.json')}
FL = {r['floor_id']: r for r in rows('Floors.json')}
STATS = rows('BattleCharacterStats.json')

# level curves: (kind, key, param) -> [(lmin, lmax, vmin, vmax)]
CURVE = defaultdict(list)
for r in rows('SkillLevelStats.json'):
    if r.get('level_type__enum') != 'Skill' or r.get('operator_type__enum') != 'Set':
        continue
    p = r.get('skill_stat_parameter_apply_type__enum')
    if not p or not r.get('min_values'):
        continue
    if 'string_value' in r['battle_action_id']:
        key = ('A', r['battle_action_id']['string_value'], p)
    elif 'int' in r.get('skill_id', {}):
        key = ('S', r['skill_id']['int'], p)
    else:
        continue
    CURVE[key].append((r['level_min'], r['level_max'], r['min_values'][0], r['max_values'][0]))


def at_level(key, base, lv):
    segs = sorted(CURVE.get(key, []))
    if not segs:
        return base
    for lmin, lmax, vmin, vmax in segs:
        if lmin <= lv <= lmax:
            return vmin if lmax == lmin else vmin + (vmax - vmin) * (lv - lmin) / (lmax - lmin)
    # beyond the last segment -> last max; before the first -> first min
    return segs[-1][3] if lv > segs[-1][1] else segs[0][2]


from decimal import Decimal, ROUND_HALF_UP


def rnd(v, dig):
    q = Decimal(1).scaleb(-dig)
    return Decimal(repr(round(v, 10))).quantize(q, rounding=ROUND_HALF_UP)


def fmt(v, f):
    if f is not None and f.isdigit():
        f = 'F0'
    if f is None:
        return ('%g' % round(v, 4))
    kind, dig = f[0], int(f[1:] or (2 if f[0] == 'P' else 0))
    if kind == 'P':
        return f'{rnd(v * 100, dig):,}%'
    if kind in 'FN':
        return f'{rnd(v, dig):,}'
    raise KeyError(f)


ELEM = {'Fire': 'Fire', 'Light': 'Light', 'Poison': 'Poison', 'Water': 'Water', 'Earth': 'Earth', 'Wind': 'Wind', 'Darkness': 'Darkness', 'Ice': 'Ice', 'Electricity': 'Electricity', 'Iron': 'Steel', 'Grass': 'Grass', 'Chaos': 'Chaos', 'Sweet': 'Sweet', 'Explosive': 'Explosive'}
MSTAT = {'Attack': 'AttackPointRate'}


def resolve(expr, lv):
    """expr like 'Action.X.Value1:P1' -> formatted string; raises KeyError if unknown."""
    parts = expr.split(':')
    path, f = parts[0], (parts[1] if len(parts) > 1 else None)
    suffix = parts[2] if len(parts) > 2 else None
    seg = path.split('.')
    if seg[0] == 'Action':
        aid, vn = seg[1], seg[2]
        if aid not in BA or not re.fullmatch(r'Value\d+', vn):
            raise KeyError(expr)
        base = BA[aid].get(vn.lower())
        if base is None:
            raise KeyError(expr)
        v = at_level(('A', aid, vn), float(base), lv)
        return fmt(v, f)
    if seg[0] == 'Skill':
        sid = int(seg[1])
        s = SK.get(sid)
        if not s:
            raise KeyError(expr)
        if seg[2] == 'Floor':
            fid = int(s.get('skill_class_parameter', [0])[0])
            fl = FL.get(fid)
            if not fl:
                raise KeyError(expr)
            if seg[3] == 'Duration':
                return fmt(float(fl['duration']), f)
            if seg[3] == 'Tick':
                return fmt(float(fl['tick']), f)
            if seg[3] == 'TickCount':
                return fmt(round(float(fl['duration']) / float(fl['tick'])), f or 'F0')
            raise KeyError(expr)
        m = re.fullmatch(r'SkillClassParameter\((\d+)\)', seg[2])
        if m:
            arr = s.get('skill_class_parameter') or []
            i = int(m.group(1))
            if i >= len(arr):
                raise KeyError(expr)
            return fmt(float(arr[i]), f)
        if seg[2] == 'MagicStat':
            want = 'Skill_' + MSTAT.get(seg[3], seg[3])
            for k in (1, 2, 3):
                if s.get(f'magic_stat_type{k}__enum') == want:
                    vals = s.get(f'value{k}') or []
                    if not vals:
                        raise KeyError(expr)
                    v = at_level(('S', sid, f'MagicStatValue{k}'), float(vals[0]), lv)
                    out = fmt(v, f)
                    if suffix in ELEM:
                        pass  # element shown on the card already
                    return out
            raise KeyError(expr)
    raise KeyError(expr)


PH = re.compile(r'\{([A-Za-z][^{}]*)\}')


def render(text, lv):
    out, bad = [], 0
    text = re.sub(r'</?color[^>]*>', '', text).replace("\\'", "'")
    for line in text.split('\n'):
        try:
            out.append(PH.sub(lambda m: resolve(m.group(1), lv), line).rstrip())
        except (KeyError, ValueError, TypeError, IndexError):
            bad += 1
    # collapse blank runs
    res = []
    for l in out:
        if l or (res and res[-1]):
            res.append(l)
    while res and not res[-1]:
        res.pop()
    return res, bad




def main():
    try:
        with urllib.request.urlopen(f'https://api.github.com/repos/{REPO}/commits/main', timeout=60) as r:
            c = json.load(r)
        src = {'repo': REPO, 'commit': c['sha'][:10], 'date': c['commit']['committer']['date'][:10]}
    except Exception:
        src = {'repo': REPO}
    cookies = json.loads((ROOT / 'cookies.json').read_text(encoding='utf-8'))
    by_char = defaultdict(list)
    for r in STATS:
        by_char[r['char_id']].append(r)
    out, dropped = {}, 0
    for c in cookies:
        cid = int(c['id'], 36)
        cand = []
        for st in by_char.get(cid, []):
            for s in st.get('skill_ids') or []:
                if s in BD and (BD[s].get('description__en') or '').strip():
                    cand.append(s)
        if not cand:  # description stored under a sub-skill id (e.g. 1051502 -> 105150201)
            for st in by_char.get(cid, []):
                for s in st.get('skill_ids') or []:
                    cand += sorted(i for i in BD if str(i).startswith(str(s)) and i != s
                                   and (BD[i].get('description__en') or '').strip())
        if not cand:
            print('no skill info for', c['n'])
            continue
        lines, bad = render(BD[cand[0]]['description__en'], LEVEL)
        dropped += bad
        out[c['id']] = lines
    path = ROOT / 'skills.json'
    new = {'src': src, 'lv': LEVEL, 'c': out}
    if path.exists():
        old = json.loads(path.read_text(encoding='utf-8'))
        if old.get('c') == out and old.get('lv') == LEVEL:
            print('skills.json unchanged')
            return
    path.write_text(json.dumps(new, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'skills.json: {len(out)} cookies, {sum(map(len, out.values()))} lines, {dropped} unresolved lines dropped')


if __name__ == '__main__':
    main()
