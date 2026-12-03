#!/usr/bin/env python3
"""Build modes.json: game modes with official data from the game files and community teams.

Official (from volkolucky/CookieRunKingdomData, refreshed weekly):
  - Guild Battle: the bosses of the current week and the game's own recommended teams per boss
    (GuildBattleSeasons, GuildBattleRecommendGroups -> CookieTeamPresets -> CookiePresets, Treasures)
  - Kingdom Arena: current/next season and its bonus cookies
    (PvpSeasons, PvpRecommendedCookieLists, BattleActionRules -> BattleActions / BattleDescriptions)
  - Arcade Arena: latest/current season name and dates, and the allowed cookie pool
    (ArcadePvpSeasons, ArcadePvpCookiePools)
Community: community.json (collected by hand / weekly task). A team is dropped when
  - any of its cookies is not in cookies.json (the script stops with an error instead), or
  - its newest source is older than MAX_AGE days.
Usage: python3 scripts/update_modes.py [local ExcelOutput dir] [--today YYYY-MM-DD]
"""
import json, sys, pathlib, urllib.request, datetime, re, unicodedata

REPO = 'volkolucky/CookieRunKingdomData'
RAW = f'https://raw.githubusercontent.com/{REPO}/main/ExcelOutput/'
ROOT = pathlib.Path(__file__).resolve().parent.parent
MAX_AGE = 56  # days (8 weeks)
args = [a for a in sys.argv[1:]]
TODAY = datetime.date.today()
if '--today' in args:
    i = args.index('--today'); TODAY = datetime.date.fromisoformat(args[i + 1]); del args[i:i + 2]
LOCAL = args[0] if args else None


def load(name):
    if LOCAL:
        return pathlib.Path(LOCAL, name).read_bytes()
    with urllib.request.urlopen(RAW + name, timeout=300) as r:
        return r.read()


def rows(name):
    d = json.loads(load(name))
    return d if isinstance(d, list) else list(d.values())


def ms(v):
    return int(v['millis_since_unix_epoch']) if isinstance(v, dict) and 'millis_since_unix_epoch' in v else None


def day(m):
    return datetime.datetime.fromtimestamp(m / 1000, datetime.timezone.utc).date().isoformat()


NOW = int(datetime.datetime.combine(TODAY, datetime.time(12), datetime.timezone.utc).timestamp() * 1000)

cookies = json.loads((ROOT / 'cookies.json').read_text(encoding='utf-8'))
treasures = json.loads((ROOT / 'treasures.json').read_text(encoding='utf-8'))
CID = {int(c['id'], 36): c['id'] for c in cookies}


def norm(s):
    s = unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '', s.replace('’', "'"))


BY_NAME = {norm(c['n']): c['id'] for c in cookies}
TR_NAME = {norm(t['n']): t['n'] for t in treasures}


def tname(name):
    """Canonical treasure name: the catalog spelling when the treasure is in treasures.json."""
    return TR_NAME.get(norm(name), name)


def official():
    out = {}
    # ---- Guild Battle
    tp = {r['team_id']: r for r in rows('CookieTeamPresets.json')}
    cp = {r['cookie_preset_id']: r for r in rows('CookiePresets.json')}
    trn = {r['id']: r.get('name__en') for r in rows('Treasures.json')}

    def team(tid):
        t = tp[tid]
        cs = [CID.get(cp[p]['cookie_id']) for p in t['cookie_preset_ids']]
        if None in cs:
            raise SystemExit(f'official team {tid} has a cookie missing from cookies.json')
        trs = [tname(trn[t[k]['int']]) for k in ('treasure1', 'treasure2', 'treasure3') if 'int' in t[k]]
        return {'c': cs, 'tr': trs}

    recs = {}
    for r in rows('GuildBattleRecommendGroups.json'):
        boss = r['char_id__ref']['name_en']
        if boss not in recs or r['boss_level'] > recs[boss][0]:
            recs[boss] = (r['boss_level'], [team(r['recommended_team_preset_id01']), team(r['recommended_team_preset_id02'])])
    seasons = rows('GuildBattleSeasons.json')
    cur = [s for s in seasons if ms(s['start_date']) <= NOW <= ms(s['end_date'])]
    active = [c['name_en'] for c in cur[0]['char_ids__ref']] if cur else []
    out['guild'] = {
        'week': {'start': day(ms(cur[0]['start_date'])), 'end': day(ms(cur[0]['end_date']))} if cur else None,
        'active': active,
        'bosses': {b: v[1] for b, v in sorted(recs.items())},
    }
    # ---- Kingdom Arena
    lists = {r['pvp_recommended_cookie_list_id']: r for r in rows('PvpRecommendedCookieLists.json')}
    rules = rows('BattleActionRules.json')
    acts = {r['id']: r for r in rows('BattleActions.json')}
    descs = {r['id']: r for r in rows('BattleDescriptions.json')}

    def boost(s):
        lst = lists.get(s['pvp_recommended_cookie_list_id'].get('int'))
        if not lst:
            return None
        cs = [CID.get(i) for i in lst['allowed_cookie_ids']]
        if None in cs:
            raise SystemExit('arena bonus cookie missing from cookies.json')
        rid = s['pvp_recommend_cookie_action_rule_id']
        eff = []
        for r in rules:
            if r['group_id'] != rid and r['id'] != rid:
                continue
            text = (descs.get(r['overridden_skill_description_id']) or {}).get('description__en') or ''
            def val(m):
                a = acts[m.group(1)]
                v = float(a[m.group(2).lower()])
                return f'{v * 100:.1f}%' if m.group(3).startswith('P') else f'{v:g}'
            eff.append(re.sub(r'\{Action\.(\w+)\.(Value\d+):(\w+)\}', val, text))
        return {'c': cs, 'effect': '; '.join(e for e in eff if e)}

    ps = sorted(rows('PvpSeasons.json'), key=lambda s: ms(s['start_date']))
    def season(s):
        name = re.split(r'\s*Top 500', s['pvp_season_top500_reward_ids__ref'][0]['name_en'])[0].strip()
        return {'name': name, 'start': day(ms(s['start_date'])), 'end': day(ms(s['end_date'])), 'boost': boost(s)}
    cur = [s for s in ps if ms(s['start_date']) <= NOW <= ms(s['end_date'])]
    nxt = [s for s in ps if ms(s['start_date']) > NOW]
    out['arena'] = {'season': season(cur[0]) if cur else None, 'next': season(nxt[0]) if nxt else None}
    # ---- Arcade Arena
    asn = sorted(rows('ArcadePvpSeasons.json'), key=lambda s: ms(s['start_date']))
    pools = {}
    for r in rows('ArcadePvpCookiePools.json'):
        pools.setdefault(r['season_id'], []).append(r['cookie_id'])
    def arcade(s):
        pool = [CID[i] for i in pools.get(s['id'], []) if i in CID]
        return {'name': s.get('sub_name__en') or s.get('season_name__en'), 'start': day(ms(s['start_date'])),
                'end': day(ms(s['end_date'])), 'pool': sorted(set(pool))}
    cur = [s for s in asn if ms(s['start_date']) <= NOW <= ms(s['end_date'])]
    nxt = [s for s in asn if ms(s['start_date']) > NOW]
    last = [s for s in asn if ms(s['end_date']) < NOW]
    out['arcade'] = {'season': arcade(cur[0]) if cur else None, 'next': arcade(nxt[0]) if nxt else None,
                     'last': arcade(last[-1]) if last else None}
    return out


def community():
    data = json.loads((ROOT / 'community.json').read_text(encoding='utf-8'))
    teams, hidden = [], 0
    for t in data['teams']:
        ids = []
        for n in t['c']:
            if norm(n) not in BY_NAME:
                raise SystemExit(f'community team "{t["title"]["en"]}": unknown cookie {n}')
            ids.append(BY_NAME[norm(n)])
        alt = {}
        for k, v in t.get('alt', {}).items():
            if norm(k) not in BY_NAME or any(norm(x) not in BY_NAME for x in v):
                raise SystemExit(f'community team "{t["title"]["en"]}": unknown cookie in alternatives')
            alt[BY_NAME[norm(k)]] = [BY_NAME[norm(x)] for x in v]
        newest = max(s['date'] for s in t['src'])
        if (TODAY - datetime.date.fromisoformat(newest)).days > MAX_AGE:
            hidden += 1
            continue
        teams.append({'mode': t['mode'], 'group': t['group'], 'title': t['title'], 'c': ids, 'alt': alt,
                      'tr': [tname(x) for x in t['tr']], 'note': t.get('note'), 'seen': t.get('seen', len(t['src'])),
                      'src': sorted(t['src'], key=lambda s: s['date'], reverse=True), 'date': newest})
    return teams, hidden, data.get('checked')


def main():
    try:
        with urllib.request.urlopen(f'https://api.github.com/repos/{REPO}/commits/main', timeout=60) as r:
            c = json.load(r)
        src = {'repo': REPO, 'commit': c['sha'][:10], 'date': c['commit']['committer']['date'][:10]}
    except Exception:
        src = {'repo': REPO}
    teams, hidden, checked = community()
    out = {'src': src, 'built': TODAY.isoformat(), 'checked': checked, 'game': official(), 'community': teams}
    path = ROOT / 'modes.json'
    if path.exists():
        old = json.loads(path.read_text(encoding='utf-8'))
        if {k: v for k, v in old.items() if k not in ('src', 'built')} == {k: v for k, v in out.items() if k not in ('src', 'built')}:
            print('modes.json unchanged')
            return
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'modes.json: {len(teams)} community teams ({hidden} hidden as too old)')


if __name__ == '__main__':
    main()
