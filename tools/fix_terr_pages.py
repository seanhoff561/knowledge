#!/usr/bin/env python3
"""After build_territories.py: follows Wikipedia redirects, so that links in data/terr/index.json use the real page titles
(Grokipedia has the same titles, but not always the redirects).   python tools/fix_terr_pages.py"""
import json, sys, time, urllib.error, urllib.parse, urllib.request
sys.stdout.reconfigure(encoding='utf-8')
def get(q):
    u = 'https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode({**q, 'format': 'json'})
    for k in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'knowledge-build/1.0 (static site builder)'}), timeout=40))
        except urllib.error.HTTPError as e: w = e.headers.get('Retry-After', ''); time.sleep(min(int(w) if w.isdigit() else 20 * (k + 1), 120) + 1)
        except OSError: time.sleep(5 * (k + 1))
    sys.exit('Wikipedia did not answer')
P = 'data/terr/index.json'; I = json.load(open(P, encoding='utf-8')); L = sorted({n[1].replace('_', ' ') for n in I['n']}); to = {}; gone = set(); dis = set()
for i in range(0, len(L), 50):
    j = get({'action': 'query', 'redirects': 1, 'prop': 'pageprops', 'ppprop': 'disambiguation', 'titles': '|'.join(L[i:i + 50])})['query']
    for x in j.get('normalized', []) + j.get('redirects', []): to[x['from']] = x['to']
    for p in j['pages'].values():
        if 'missing' in p or 'invalid' in p: gone.add(p['title'])
        if 'pageprops' in p: dis.add(p['title'])
    time.sleep(1.5)
FIX = {'Sultanate of Sambaliung': 'Berau_Regency'}      # no English page of its own
n = 0
for r in I['n']:
    t = FIX.get(r[0], r[1]).replace('_', ' ')
    for _ in range(3): t = to.get(t, t)
    if t in gone or t in dis: print('CHECK', 'missing' if t in gone else 'ambiguous', '|', r[0], '|', t, r[2:])
    if t.replace(' ', '_') != r[1]: n += 1; r[1] = t.replace(' ', '_')
json.dump(I, open(P, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':')); print(n, 'titles changed of', len(I['n']))
