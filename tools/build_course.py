"""Writes data/learn/course.json (the order, what builds on what and the summaries of Learn)
from tools/course.txt, and checks it against the decks. Run it after changing course.txt:
  python tools/build_course.py
"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'data', 'learn')
subs, errs = [], []


def order():
    """The best-known first: countries and cities by population, landmarks by fame. Only the first `most cards` are used."""
    C = json.load(open(os.path.join(OUT, '..', 'countries.json'), encoding='utf-8'))['c']
    P = json.load(open(os.path.join(OUT, '..', 'places.json'), encoding='utf-8'))['c']
    by = sorted(C, key=lambda k: -(C[k].get('pop') or 0))
    rank = {C[k]['n']: i for i, k in enumerate(by)}
    city, site = {}, {}
    for i, k in enumerate(by):
        for c in P.get(k, {}).get('cities', []): city[c[0], C[k]['n']] = -(c[3] or 0)
        for j, s in enumerate(P.get(k, {}).get('sites', [])): site[s[0], C[k]['n']] = j * .8 + i / 25
    of = lambda c: c['q'][len('Which country is '):-len(' in?')]
    names = sorted(rank, key=len, reverse=True)
    named = lambda c: rank.get(c['a'], next((rank[n] for n in names if n in c['q']), 999))
    for id, key in [('world-cities', lambda c: city.get((of(c), c['a']), 0)), ('world-landmarks', lambda c: site.get((of(c), c['a']), 999))] + [(x, named) for x in ('world-flags', 'world-capitals', 'world-languages', 'world-currencies')]:
        fn = os.path.join(OUT, 'decks', id + '.json')
        d = json.load(open(fn, encoding='utf-8'))
        d['cards'].sort(key=key)
        json.dump(d, open(fn, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


order()
for n, line in enumerate(open(os.path.join(HERE, 'course.txt'), encoding='utf-8'), 1):
    line = line.strip()
    if not line or line.startswith('#'):
        continue
    p = [x.strip() for x in line[1:].split('|')]
    if line[0] == '=':
        s = {'id': p[0], 'n': p[1], 'lv': int(p[2]), 'need': [x.strip() for x in (p[3] if len(p) > 3 else '').split(',') if x.strip()], 'sum': []}
        fn = os.path.join(OUT, 'decks', p[0] + '.json')
        if not os.path.exists(fn):
            errs.append(f'line {n}: no deck {p[0]}'); continue
        s['size'] = len(json.load(open(fn, encoding='utf-8'))['cards'])
        if len(p) > 4 and p[4]:
            s['max'] = int(p[4]); s['size'] = min(s['size'], s['max'])
        for x in s['need']:
            o = next((y for y in subs if y['id'] == x), None)
            if not o: errs.append(f'line {n}: {p[0]} needs {x}, which is not above it')
            elif o['lv'] > s['lv']: errs.append(f'line {n}: {p[0]} needs {x} from a higher level')
        if not s['need'] and subs: errs.append(f'line {n}: only the first subject may build on nothing')
        subs.append(s)
    elif line[0] == '-' and len(p) == 3:
        subs[-1]['sum'].append(p)
    else:
        errs.append(f'line {n}: not understood')
have = {f[:-5] for f in os.listdir(os.path.join(OUT, 'decks'))}
extra = have - {s['id'] for s in subs}
if extra: print('decks not in the course:', ', '.join(sorted(extra)))
if errs: sys.exit('\n'.join(errs))
json.dump({'levels': ['Basic', 'Intermediate', 'Advanced', 'Expert'], 's': subs}, open(os.path.join(OUT, 'course.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(subs), 'subjects', [sum(s['lv'] == k for s in subs) for k in (1, 2, 3, 4)], sum(s['size'] for s in subs), 'cards')
