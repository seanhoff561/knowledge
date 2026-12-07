#!/usr/bin/env python3
"""Who ruled where, 3400 BC to 2024, for Explore -> Universe. Writes data/terr/<year>.json and data/terr/index.json.

Source: Cliopatria, Seshat Global History Databank (CC BY 4.0), cliopatria.geojson.zip from
https://github.com/Seshat-Global-History-Databank/cliopatria. Its outlines are simplified here and kept only for the
years below. Names in brackets in the source are groups (an empire with its parts); each part is drawn on its own and
shares its group's colour.

  python -I tools/build_territories.py <folder with cliopatria.geojson.zip>      (run from the repository folder)
"""
import sys, os, json, zipfile, heapq, re, collections
import numpy as np
sys.stdout.reconfigure(encoding='utf-8')
U = 20                      # units per degree
MINA = 0.018                # triangles smaller than this (square degrees) are smoothed away
OUT = 'data/terr'
COLS = 14                   # colours the app has for territories

stops = json.load(open('data/time.json', encoding='utf-8'))['stops']
Y = set(int(s['yr']) for s in stops if s.get('yr') is not None and -3400 <= s['yr'] <= 2024) | {2024, -3400}
for a, b, n in ((-3250, -1500, 250), (-1400, 0, 100), (50, 1500, 50), (1525, 1800, 25), (1810, 1900, 10), (1905, 2020, 5)): Y |= set(range(a, b + 1, n))
Y |= {1812, 1871, 1914, 1916, 1919, 1938, 1942, 1944, 1991, 1992, 2014, 2022}
Y = sorted(Y)

z = zipfile.ZipFile(os.path.join(sys.argv[1], 'cliopatria.geojson.zip'))
F = [f for f in json.load(z.open('cliopatria.geojson'))['features'] if f['properties']['Type'] == 'POLITY' and not f['properties']['Name'].startswith('(') and f['geometry']]

def thin(r):
    """Visvalingam: drop the point whose triangle is smallest, again and again. Shared borders lose the same points."""
    if r[0] == r[-1]: r = r[:-1]
    n = len(r)
    if n < 8: return r
    L = [(i - 1) % n for i in range(n)]; R = [(i + 1) % n for i in range(n)]; live = [True] * n; left = n
    def area(i): (ax, ay), (bx, by), (cx, cy) = r[L[i]], r[i], r[R[i]]; return abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2
    A = [area(i) for i in range(n)]; H = [(a, i) for i, a in enumerate(A)]; heapq.heapify(H)
    while H and left > 6:
        a, i = heapq.heappop(H)
        if not live[i] or a != A[i]: continue
        if a > MINA: break
        live[i] = False; left -= 1; l, q = L[i], R[i]; R[l] = q; L[q] = l
        for j in (l, q): A[j] = max(area(j), a); heapq.heappush(H, (A[j], j))
    return [r[i] for i in range(n) if live[i]]
def size(r): return abs(sum(r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1] for i in range(len(r)))) / 2
def inner(r):
    """a point well inside the ring, for its name, and how wide the ring is there (degrees)"""
    P = np.array(r, float); Q = np.roll(P, -1, 0); lo, hi = P.min(0), P.max(0); k = np.cos(np.radians(np.clip((lo[1] + hi[1]) / 2, -80, 80)))
    def best(x0, x1, y0, y1, n):
        X, Yv = np.meshgrid(np.linspace(x0, x1, n), np.linspace(y0, y1, n)); X = X.ravel()[:, None]; V = Yv.ravel()[:, None]
        cr = ((P[:, 1] > V) != (Q[:, 1] > V)) & (X < (Q[:, 0] - P[:, 0]) * (V - P[:, 1]) / np.where(Q[:, 1] == P[:, 1], 1e-9, Q[:, 1] - P[:, 1]) + P[:, 0])
        ins = cr.sum(1) % 2 == 1; d = (Q - P) * [k, 1]; w = np.maximum((d ** 2).sum(1), 1e-12)
        px, py = (X - P[:, 0]) * k, V - P[:, 1]; t = np.clip((px * d[:, 0] + py * d[:, 1]) / w, 0, 1)
        D = np.sqrt((px - t * d[:, 0]) ** 2 + (py - t * d[:, 1]) ** 2).min(1) * np.where(ins, 1, -1); i = D.argmax(); return X[i, 0], V[i, 0], D[i]
    x, y, d = best(lo[0], hi[0], lo[1], hi[1], 15); s = (hi - lo) / 14
    x, y, d = best(x - s[0], x + s[0], y - s[1], y + s[1], 9); return round(float(x), 1), round(float(y), 1), round(float(max(d, 0) * 2), 1)
geo = {}
def shape(i):
    if i in geo: return geo[i]
    g = F[i]['geometry']; P = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]; big = []
    for p in P:
        outer = thin(p[0]); a = size(outer)
        if a < 0.03 and big and size(big[0][0]) > 1: continue
        big.append([outer] + [h for h in (thin(x) for x in p[1:]) if size(h) > 0.5])
    big.sort(key=lambda p: -size(p[0])); big = big[:60]
    code = []
    for p in big:
        rings = []
        for r in p:
            q = []; px = py = 0
            for x, y in r:
                x, y = round(x * U), round(y * U)
                if not q or x != px or y != py: q += [x - px, y - py]; px, py = x, y
            if len(q) >= 6: rings.append(q)
        if rings: code.append(rings)
    cells = {(round(x / 1.5), round(y / 1.5)) for p in big for x, y in p[0]}
    geo[i] = (code, inner(big[0][0]), cells, sum(size(p[0]) for p in big)); return geo[i]

names = {}; info = []
def key(p): return p['Name']
for f in F:
    p = f['properties']; n = key(p); top = [g for g in (p['MemberOf'] or '').split(';') if g]
    if n not in names: names[n] = len(info); info.append({'n': n, 'w': collections.Counter(), 'a': p['FromYear'], 'b': p['ToYear'], 'g': collections.Counter()})
    o = info[names[n]]; o['a'] = min(o['a'], p['FromYear']); o['b'] = max(o['b'], p['ToYear']); o['w'][p['Wikipedia'] or n] += p['ToYear'] - p['FromYear'] + 1; o['g'][(top[0][1:-1] if top else '')] += p['ToYear'] - p['FromYear'] + 1

near = collections.defaultdict(collections.Counter); weight = collections.Counter(); years = []; total = 0; snaps = {}
for y in Y:
    S = sorted((i for i, f in enumerate(F) if f['properties']['FromYear'] <= y <= f['properties']['ToYear']), key=lambda i: -F[i]['properties']['Area'])
    if not S: continue
    T = []; at = collections.defaultdict(set)
    for i in S:
        p = F[i]['properties']; c, (lx, ly, w), cells, ar = shape(i)
        if not c: continue
        grp = [g for g in (p['MemberOf'] or '').split(';') if g]; grp = grp[-1][1:-1] if grp else ''
        T.append([names[key(p)], lx, ly, w, c, grp if grp != p['Name'] else '']); G = grp or p['Name']; weight[G] += ar
        for q in cells: at[q].add(G)
    for q in at.values():
        for a in q:
            for b in q:
                if a != b: near[a][b] += 1
    snaps[y] = T
col = {}
for g, _ in weight.most_common():
    use = collections.Counter(); [use.update({col[h]: n}) for h, n in near[g].items() if h in col]
    tot = collections.Counter(col.values()); col[g] = min(range(COLS), key=lambda c: (use[c], tot[c]))
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT): os.remove(os.path.join(OUT, f))
used = sorted({t[0] for T in snaps.values() for t in T}); re_ix = {o: i for i, o in enumerate(used)}
for y, T in snaps.items():
    rows = [[re_ix[n], lx, ly, w, col[g or info[n]['n']], g, c] for n, lx, ly, w, c, g in T]
    s = json.dumps({'y': y, 't': rows}, ensure_ascii=False, separators=(',', ':')); total += len(s)
    open(f'{OUT}/{y}.json', 'w', encoding='utf-8', newline='\n').write(s)
json.dump({'unit': U, 'years': sorted(snaps), 'n': [[info[o]['n'], info[o]['w'].most_common(1)[0][0].replace(' ', '_'), info[o]['a'], info[o]['b']] for o in used]}, open(f'{OUT}/index.json', 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(snaps), 'years,', len(used), 'territories,', total // 1024, 'KB; largest', max((os.path.getsize(f'{OUT}/{y}.json'), y) for y in snaps), 'index', os.path.getsize(f'{OUT}/index.json'))
print('neighbours with the same colour:', sum(1 for a in near for b in near[a] if col[a] == col[b]) // 2)
