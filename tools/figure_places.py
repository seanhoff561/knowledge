#!/usr/bin/env python3
"""Adds to every person in data/time-media.json where they mainly lived: l (place), s (the state there in their best-known year,
as data/terr draws it) and ll (longitude, latitude); m is the year of the map that has the state, k its name there. Reads tools/figure-places.txt. Run after build_time_media.py.

  python tools/figure_places.py      (run from the repository folder)
"""
import json, re, sys
sys.stdout.reconfigure(encoding='utf-8')
FILE = 'data/time-media.json'
IX = json.load(open('data/terr/index.json', encoding='utf-8'))
MAPS = {}


def states(y):
    if y not in MAPS: MAPS[y] = json.load(open(f'data/terr/{y}.json', encoding='utf-8'))['t']
    return MAPS[y]


def ring(d):
    x = y = 0; out = []
    for k in range(0, len(d), 2):
        x += d[k]; y += d[k + 1]; out.append((x / IX['unit'], y / IX['unit']))
    return out


def inside(r, x, y):
    c = False; j = len(r) - 1
    for i in range(len(r)):
        if (r[i][1] > y) != (r[j][1] > y) and x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]: c = not c
        j = i
    return c


# clearer or shorter names than the map's
SHOW = {'Early Dynastic Period of Egypt': 'Early Egypt', 'Sumerian City-States': 'Sumer', 'Greek City-States': 'Ancient Greece', 'Greek Colonies': 'Ancient Greece', 'Peloponnesian League': 'Ancient Greece',
        'Magadha - Haryanka Dynasty': 'Magadha', 'Lu': 'State of Lu', 'Qin': 'Qin Dynasty', 'Mayan City-States': 'Maya city-states', 'Lodi Dynasty': 'Delhi Sultanate', 'House of Jagiellon': 'Kingdom of Poland',
        'Holy Roman Empire Minor States': 'Holy Roman Empire', 'British Colonial Empire': 'British America', 'Zululand': 'Zulu Kingdom', 'United States of America': 'United States',
        'Union of Soviet Socialist Republics': 'Soviet Union', 'Russian Federation': 'Russia', "People's Republic of China": 'China', 'Republic of India': 'India', 'Federated Republic of Germany': 'Germany',
        'Islamic Republic of Pakistan': 'Pakistan', 'State of Israel': 'Israel', 'Communist Cuba': 'Cuba', 'Democratic Republic of Vietnam': 'North Vietnam', 'Islamic Republic of Iran': 'Iran', 'Swiss Confederation': 'Switzerland',
        'Republic of Poland': 'Poland', 'Republic of Kenya': 'Kenya', 'Kingdom of Sweden': 'Sweden', 'Taliban': 'Afghanistan'}
OFF = [[(0, 0)]] + [[(f, 0), (-f, 0), (0, f), (0, -f), (f, f), (-f, f), (f, -f), (-f, -f)] for f in (.35, .8)]   # towns on a coast can lie just outside a simplified border


def at(y, ll, name=None):
    """(state, year of the map): the state at a point that existed in year y, or the named one, from the nearest map that has it; the smallest one first."""
    for m in sorted(IX['years'], key=lambda v: (abs(v - y), v > y))[:9]:
        if name and abs(m - y) > (200 if y < 0 else 60): continue
        for off in OFF:
            for dx, dy in off:
                q = (ll[0] + dx, ll[1] + dy)
                for t in reversed(states(m)):
                    n = IX['n'][t[0]]
                    if n[0] != name if name else not (n[2] <= y <= n[3]): continue
                    if any(inside(ring(p[0]), *q) and not any(inside(ring(h), *q) for h in p[1:]) for p in t[6]): return n[0], m
    return '', None


def main():
    d = json.load(open(FILE, encoding='utf-8')); by = {p['g']: p for p in d['people']}; seen = set()
    L = [l.strip() for l in open('tools/figure-places.txt', encoding='utf-8') if l.strip() and l[0] != '#']; key = lambda s: s.strip().replace(' ', '_')
    hand = {key(g): l.split('|')[1].strip() for l in L if l[0] == '!' for g in l[1:].split('|')[0].split(';')}; assert hand.keys() <= by.keys(), hand.keys() - by.keys()
    for l in L:
        if l[0] == '!': continue
        place, ll, who = [x.strip() for x in l.split('|')]; ll = [float(v) for v in ll.split()]
        for g in map(key, who.split(';')):
            p = by[g]; assert g not in seen, g; seen.add(g)
            s, m = at(min(p['y'], IX['years'][-1]), ll, hand.get(g)); name = hand.get(g) or s
            for k in 'lskm': p.pop(k, None)
            p.update(l=place, ll=ll, s=SHOW.get(name, name))
            if s: p['m'] = m
            if s and s != p['s']: p['k'] = s                # its name on the map
            if '-v' in sys.argv: print(f"{p['n']} {p['y']}: {place}, {p['s'] or '-'}  [{s} {m}]")
    assert len(seen) == len(by), sorted(set(by) - seen)
    json.dump(d, open(FILE, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    print(len(seen), 'people;', sum('m' not in p for p in by.values()), 'whose state is not on the map')


main()
