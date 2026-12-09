"""Writes data/learn/course.json (the order, what builds on what and the summaries of Learn)
from tools/course.txt, and checks it against the decks and the places it links to. Run it after changing course.txt:
  python tools/build_course.py
"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'data', 'learn')
subs, stages, errs = [], [], []
load = lambda *p: json.load(open(os.path.join(OUT, '..', *p), encoding='utf-8'))


def order():
    """The best-known first: countries and cities by population, landmarks by fame. Only the first `most cards` are used."""
    C = load('countries.json')['c']
    P = load('places.json')['c']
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


# the places a subject may link to, besides the moments of the Universe
PAGES = {'universe', 'explore', 'species', 'technology', 'topics', 'people', 'index', 'graph', 'acting-index', 'markets', 'bets', 'news', 'personal/money'} | {x['id'] for x in load('beliefs.json')['items']}
STOP = {s['id']: s['n'] for s in load('time.json')['stops']}
TECH = ' '.join(json.dumps(x, ensure_ascii=False) for f in ('tech.json', 'tech-more.json') for x in load(f)['items']).lower()


def goes(n, t):
    out = []
    for x in filter(None, (x.strip() for x in t.split(','))):
        h, _, name = (y.strip() for y in x.partition(' = '))
        if h in STOP: name = name or STOP[h]
        elif h.startswith('technology/find/'):
            if h[16:].lower() not in TECH: errs.append(f'line {n}: nothing in Technology for {h[16:]}')
        elif not re.match(r'species/at/\d+$', h) and h not in PAGES: errs.append(f'line {n}: no such place: {h}')
        if not name: errs.append(f'line {n}: {h} needs a name')
        out.append([h, name])
    return out


order()
for n, line in enumerate(open(os.path.join(HERE, 'course.txt'), encoding='utf-8'), 1):
    line = line.strip()
    if not line or line.startswith('#'):
        continue
    t = line[1:].strip()
    p = [x.strip() for x in t.split('|')]
    if line[0] == '@':
        stages.append(t)
    elif line[0] == '=' and stages and len(p) > 1:
        s = {'id': p[0], 'n': p[1], 'lv': len(stages), 'need': [x.strip() for x in (p[2] if len(p) > 2 else '').split(',') if x.strip()], 'sum': []}
        fn = os.path.join(OUT, 'decks', p[0] + '.json')
        if not os.path.exists(fn):
            errs.append(f'line {n}: no deck {p[0]}'); continue
        s['size'] = len(json.load(open(fn, encoding='utf-8'))['cards'])
        if len(p) > 3 and p[3]:
            s['max'] = int(p[3]); s['size'] = min(s['size'], s['max'])
        for x in s['need']:
            if not any(y['id'] == x for y in subs): errs.append(f'line {n}: {p[0]} needs {x}, which is not above it')
        if not s['need'] and len(stages) > 1: errs.append(f'line {n}: only subjects of the first stage may build on nothing')
        subs.append(s)
    elif line[0] == '<' and subs:
        subs[-1]['why'] = t
    elif line[0] == '>' and subs:
        subs[-1]['go'] = goes(n, t)
    elif line[0] == '-' and len(p) == 3 and all(p):
        subs[-1]['sum'].append(p)
    else:
        errs.append(f'line {n}: not understood')
for s in subs:
    for k, w in (('why', 'how it follows (<)'), ('go', 'where to see it (>)'), ('sum', 'a summary (-)')):
        if not s.get(k) and not (k == 'go' and s['id'].startswith('lang-')): errs.append(f'{s["id"]}: needs {w}')
have = {f[:-5] for f in os.listdir(os.path.join(OUT, 'decks'))}
extra = have - {s['id'] for s in subs}
if extra: print('decks not in the course:', ', '.join(sorted(extra)))
if errs: sys.exit('\n'.join(errs))
json.dump({'levels': stages, 's': subs}, open(os.path.join(OUT, 'course.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(subs), 'subjects', {x: sum(s['lv'] == i + 1 for s in subs) for i, x in enumerate(stages)}, sum(s['size'] for s in subs), 'cards')
