#!/usr/bin/env python3
"""Pictures and people for Explore -> Universe. Writes data/time-media.json:
  pins: {page: picture} for every place on the timeline; people: the list in tools/figures.txt with pictures.
Only addresses are stored; the pictures stay on Wikimedia. Life dates are compared with Wikidata, and differences printed.

  python tools/build_time_media.py      (run from the repository folder)
"""
import json, re, sys, time, urllib.error, urllib.parse, urllib.request
sys.stdout.reconfigure(encoding='utf-8')
UA = {'User-Agent': 'knowledge-build/1.0 (static site builder)'}
def get(host, **q):
    q['format'] = 'json'; u = f'https://{host}/w/api.php?' + urllib.parse.urlencode(q)
    for k in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40))
        except urllib.error.HTTPError as e:   # asked to slow down: wait as long as the server says
            err = e; w = e.headers.get('Retry-After', ''); time.sleep(min(int(w) if w.isdigit() else 20 * (k + 1), 120) + 1)
        except OSError as e: err = e; time.sleep(5 * (k + 1))
    raise err
def lookup(pages):
    """page -> (picture, wikidata id), following redirects"""
    out = {}; L = sorted(set(pages))
    for i in range(0, len(L), 50):
        part = L[i:i + 50]; j = get('en.wikipedia.org', action='query', redirects=1, prop='pageimages|pageprops', ppprop='wikibase_item', piprop='thumbnail', pithumbsize=320, pilimit=50, titles='|'.join(p.replace('_', ' ') for p in part))['query']
        to = {x['from']: x['to'] for x in j.get('normalized', []) + j.get('redirects', [])}; by = {p['title']: p for p in j['pages'].values()}
        for p in part:
            t = p.replace('_', ' ')
            for _ in range(3): t = to.get(t, t)
            o = by.get(t, {}); out[p] = ((o.get('thumbnail', {}).get('source') or '').split('?utm')[0] or None, o.get('pageprops', {}).get('wikibase_item')) if 'missing' not in o and o else (None, None)
        time.sleep(1.5)
    return out
stops = json.load(open('data/time.json', encoding='utf-8'))['stops']
pages = [p['g'] for s in stops for p in s.get('pins', []) if p.get('g')]
F = []
for l in open('tools/figures.txt', encoding='utf-8'):
    if not l.strip() or l[0] == '#': continue
    c = [x.strip() for x in l.split('|')]; pg, _, nm = c[0].partition(' = ')
    life = c[4].split(',') if len(c) > 4 else ['', '']
    F.append({'g': pg.replace(' ', '_'), 'n': nm or re.sub(r' \(.*\)$', '', pg), 'y': int(c[1]), 'w': int(c[2]), 'd': c[3], 'a': int(life[0]), 'b': int(life[1]) if life[1] else None})
M = lookup(pages + [f['g'] for f in F])
ids = {M[f['g']][1]: f for f in F if M[f['g']][1]}; Q = list(ids)
for f in F:
    if not M[f['g']][1]: print('NO PAGE', f['g'])
    assert f['a'] <= f['y'] and (f['b'] is None or f['y'] <= f['b']), f
year = lambda c, k: [int(x['mainsnak']['datavalue']['value']['time'][:5].replace('+', '')) for x in c.get(k, []) if 'datavalue' in x['mainsnak'] and x['mainsnak']['datavalue']['value']['precision'] >= 7]
for i in range(0, len(Q), 50):
    E = get('www.wikidata.org', action='wbgetentities', ids='|'.join(Q[i:i + 50]), props='claims')['entities']
    for q, e in E.items():
        f = ids[q]
        for k, v, l in (('P569', f['a'], 'born'), ('P570', f['b'], 'died')):
            ys = year(e.get('claims', {}), k)
            if ys and (v is None or min(abs(y - v) for y in ys) > (3 if f['y'] > 1300 else 15)): print(f"check {f['n']}: {l} {v}, Wikidata {ys}")
            if not ys and v is not None and k == 'P570' and f['y'] > 1700: print(f"check {f['n']}: died {v}, Wikidata none")
    time.sleep(6)
for f in F:
    img = M[f['g']][0]
    if img: f['i'] = img
    else: print('no picture:', f['n'])
pins = {p: M[p][0] for p in sorted(set(pages)) if M[p][0]}
json.dump({'pins': pins, 'people': F}, open('data/time-media.json', 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(pins), 'of', len(set(pages)), 'places with a picture;', len(F), 'people')
