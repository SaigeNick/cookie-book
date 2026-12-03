#!/usr/bin/env python3
"""Refresh builds.json from the game's own "Setting Guide" statistics.

Source: game data extracted by volkolucky/CookieRunKingdomData (updated with every patch).
  - ExcelOutput/CookieGuideStatisticss.json : per cookie, the mode, topping set, tart,
    top-3 topping bonus effects with usage rate, and Beascuit Tier 1 / Tier 2 bonus tips.
  - MappedTextMap/MappedEN.json.xz          : English names of toppings and Beascuit bonuses.
Only the standard library is used, so it runs anywhere (locally or in GitHub Actions).
"""
import json, lzma, re, sys, urllib.request, pathlib, datetime

REPO = 'volkolucky/CookieRunKingdomData'
RAW = f'https://raw.githubusercontent.com/{REPO}/main/'
ROOT = pathlib.Path(__file__).resolve().parent.parent

def get(path):
    with urllib.request.urlopen(RAW + path, timeout=120) as r:
        return r.read()

def key(name):
    return re.sub(r'[^a-z0-9]+', '', name.lower())

def main():
    stats = json.loads(get('ExcelOutput/CookieGuideStatisticss.json'))
    text = {e['key']: e['text'] for e in json.loads(lzma.decompress(get('MappedTextMap/MappedEN.json.xz')))}
    try:
        with urllib.request.urlopen(f'https://api.github.com/repos/{REPO}/commits/main', timeout=60) as r:
            c = json.load(r)
        src = {'repo': REPO, 'commit': c['sha'][:10], 'date': c['commit']['committer']['date'][:10]}
    except Exception:
        src = {'repo': REPO}

    cookies = json.loads((ROOT / 'cookies.json').read_text(encoding='utf-8'))
    ids = {int(c['id'], 36): c['id'] for c in cookies}

    toppings, beascuit, builds = {}, {}, {}
    def topping(i):
        name = text.get(f'ToppingGroup.GroupName.{i}')
        if not name:
            raise SystemExit(f'unknown topping group {i}')
        k = key(name)
        toppings[k] = {'n': name, 'o': text.get(f'ToppingGroup.OptionName.{i}', '')}
        return k
    def bonus(i):
        name = text.get(f'BeascuitPassive.Name.{i}')
        if not name:
            raise SystemExit(f'unknown beascuit bonus {i}')
        k = key(name)
        beascuit[k] = name
        return k
    def uniq(seq):
        out = []
        for x in seq:
            if x not in out:
                out.append(x)
        return out

    for r in stats:
        cid = ids.get(r['id'])
        if not cid:
            continue  # not a released, playable cookie on the site
        tops = [topping(i) for i in r['topping_groupids']]
        rates = r['topping_sub_option_use_rate']
        b = {
            'm': r['contents_type__enum'],
            'top': [[k, tops.count(k)] for k in uniq(tops)],
            'tart': topping(r['tart_group_id']),
            't1': uniq(bonus(i) for i in r['beascuit_sub_option_passiveids01']),
            't2': uniq(bonus(i) for i in r['beascuit_sub_option_passiveids02']),
        }
        if sum(rates) > 0:
            b['sub'] = [[topping(i), round(x * 100)] for i, x in zip(r['topping_sub_option_groupids'], rates)]
        else:
            b['nodata'] = True  # new cookie: the game has no usage statistics yet
        builds[cid] = b

    out = {'src': src, 'checked': datetime.date.today().isoformat(), 'toppings': dict(sorted(toppings.items())),
           'beascuit': dict(sorted(beascuit.items())), 'b': dict(sorted(builds.items()))}
    path = ROOT / 'builds.json'
    old = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    if {k: v for k, v in old.items() if k != 'checked'} == {k: v for k, v in out.items() if k != 'checked'}:
        print('builds.json is already up to date')
        return
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'builds.json updated: {len(builds)} cookies, source {src}')

if __name__ == '__main__':
    main()
