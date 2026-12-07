#!/usr/bin/env python3
"""Rivers, mountains and roads for Explore -> Current, from Natural Earth (public domain).

  python -I tools/build_terrain.py <folder with the four ne_10m_*.geojson files>

Writes data/over/rivers.json, mountains.json and roads.json. Lines are flat lists of steps in 1/50 degree, the first pair absolute.
  rivers    {u, l: [[rank, name, page or '', [label lon, lat, ...], [line, ...]], ...]}
  mountains {u, r: [[rank, name, page, lon, lat, [ring, ...]]], p: [[rank, name, page, lon, lat, metres]]}
  roads     {u, t: [[line, ...] expressways, [...] main roads, [...] other roads], n: [[number, lon, lat, tier]], f: [[name, page, lon, lat]]}
Pages are Wikipedia titles (the same as Grokipedia's): for mountains from the Wikidata ids in the source, for rivers by name, kept only
when the page's short description says it is a river and the name is not shared with a river far away."""
import collections, json, math, re, sys, time, urllib.error, urllib.parse, urllib.request
sys.stdout.reconfigure(encoding='utf-8')
D = sys.argv[1].rstrip('/\\') + '/'; U = 50
def get(host, **q):
    u = f'https://{host}/w/api.php?' + urllib.parse.urlencode({**q, 'format': 'json'})
    for k in range(6):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'knowledge-build/1.0 (static site builder)'}), timeout=40))
        except urllib.error.HTTPError as e: w = e.headers.get('Retry-After', ''); time.sleep(min(int(w) if w.isdigit() else 20 * (k + 1), 120) + 1)
        except OSError: time.sleep(5 * (k + 1))
    sys.exit(host + ' did not answer')
load = lambda n: json.load(open(D + n, encoding='utf-8'))['features']
def parts(g): return [] if not g else [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
def rdp(P, tol):
    if len(P) < 3: return P
    keep = {0, len(P) - 1}; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop(); (ax, ay), (bx, by) = P[a][:2], P[b][:2]; f = max(.15, math.cos(math.radians((ay + by) / 2))); dx, dy = (bx - ax) * f, by - ay; L = dx * dx + dy * dy; m, mi = 0, -1
        for i in range(a + 1, b):
            px, py = (P[i][0] - ax) * f, P[i][1] - ay; t = max(0, min(1, (px * dx + py * dy) / L)) if L else 0; d = math.hypot(px - t * dx, py - t * dy)
            if d > m: m, mi = d, i
        if m > tol: keep.add(mi); st += [(a, mi), (mi, b)]
    return [P[i] for i in sorted(keep)]
def pack(P):
    out = []; lx = ly = 0
    for x, y, *_ in P:
        x, y = round(x * U), round(y * U)
        if out and x == lx and y == ly: continue
        out += [x - lx, y - ly]; lx, ly = x, y
    return out if len(out) >= 4 else None
def km(P): return sum(111.2 * math.hypot((b[0] - a[0]) * math.cos(math.radians(a[1])), b[1] - a[1]) for a, b in zip(P, P[1:]))
def along(P, f):
    t = km(P) * f; s = 0
    for a, b in zip(P, P[1:]):
        d = km([a, b])
        if s + d >= t and d: q = (t - s) / d; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]
        s += d
    return P[-1][:2]
def join(L):                              # lines that meet end to end, and only there, become one
    ends = collections.defaultdict(list); key = lambda p: (round(p[0], 3), round(p[1], 3)); L = [list(p) for p in L]; live = [True] * len(L)
    for i, p in enumerate(L): ends[key(p[0])].append(i); ends[key(p[-1])].append(i)
    for k, v in list(ends.items()):
        if len(v) != 2 or v[0] == v[1]: continue
        find = []
        for i in v:
            while not live[i]: i = live_to[i]
            find.append(i)
        a, b = find
        if a == b: continue
        A, B = L[a], L[b]
        if key(A[-1]) != k: A = A[::-1]
        if key(B[0]) != k: B = B[::-1]
        if key(A[-1]) != k or key(B[0]) != k: continue
        L[a] = A + B[1:]; live[b] = False; live_to[b] = a
    return [p for i, p in enumerate(L) if live[i]]
live_to = {}
def save(n, o):
    s = json.dumps(o, ensure_ascii=False, separators=(',', ':')); open('data/over/' + n, 'w', encoding='utf-8', newline='\n').write(s); print(n, len(s.encode()) // 1024, 'KB')

# ---------- rivers
G = collections.defaultdict(list)
for f in load('ne_10m_rivers_lake_centerlines.geojson'):
    p = f['properties']; n = (p.get('name_en') or p.get('name') or '').strip(); r = int(p['scalerank'] or 9)
    G[(n, p.get('rivernum') if not n else 0)].append((r, p['featurecla'] == 'River', parts(f['geometry'])))
R = []
for (n, _), fs in G.items():
    P = [q for _, _, pp in fs for q in pp]; r = min(x[0] for x in fs)
    # rivers that share a name but lie far apart are different rivers
    groups = []
    for q in P:
        for g in groups:
            if any(abs(q[0][0] - z[0][0]) + abs(q[0][1] - z[0][1]) < 12 or abs(q[0][0] - z[-1][0]) + abs(q[0][1] - z[-1][1]) < 6 or abs(q[-1][0] - z[0][0]) + abs(q[-1][1] - z[0][1]) < 6 for z in g): g.append(q); break
        else: groups.append([q])
    for g in groups: R.append([r, n, g, len(groups) > 1])
names = sorted({x[1] for x in R if x[1]}); cand = {}
for n in names:
    b = re.sub(r'\s+(River|Delta)$', '', n); cand[n] = list(dict.fromkeys([f'{b} River', f'River {b}', b, f'{b} (river)']))
T = sorted({t for c in cand.values() for t in c}); desc = {}; to = {}
for i in range(0, len(T), 50):
    j = get('en.wikipedia.org', action='query', redirects=1, prop='description|pageprops', ppprop='disambiguation', titles='|'.join(T[i:i + 50]))['query']
    for x in j.get('normalized', []) + j.get('redirects', []): to[x['from']] = x['to']
    for p in j['pages'].values():
        if 'missing' not in p and 'pageprops' not in p: desc[p['title']] = p.get('description', '')
    time.sleep(1.2)
page = {}
for n, c in cand.items():
    for t in c:
        for _ in range(3): t = to.get(t, t)
        if re.search(r'\b(river|stream|tributary|distributary|waterway|watercourse|wadi)\b', desc.get(t, ''), re.I): page[n] = t.replace(' ', '_'); break
out = []
for r, n, g, shared in R:
    L = [pack(rdp(q, .012 if r < 6 else .02)) for q in join(g)]; L = [x for x in L if x]
    if not L: continue
    big = max(join(g), key=km); k = km(big); lab = [along(big, f) for f in ([.5] if k < 900 else [.3, .7] if k < 2200 else [.2, .5, .8])] if n else []
    out.append([r, n, '' if shared else page.get(n, ''), [round(v, 2) for p in lab for v in p], L])
out.sort(key=lambda x: x[0]); print(len(out), 'rivers,', sum(1 for x in out if x[2]), 'with a page,', sum(1 for x in out if x[1] and not x[2]), 'named without')
save('rivers.json', {'u': U, 'l': out})

# ---------- mountains
low = lambda p: {k.lower(): v for k, v in p.items()}
A = [(low(f['properties']), f['geometry']) for f in load('ne_10m_geography_regions_polys.geojson')]; A = [(p, g) for p, g in A if p['featurecla'] == 'Range/mtn']
E = [(low(f['properties']), f['geometry']) for f in load('ne_10m_geography_regions_elevation_points.geojson')]; E = [(p, g) for p, g in E if p.get('elevation') and p.get('name') and p['featurecla'] in ('mountain', 'peak', 'Mountain', 'Peak')]
print(collections.Counter(low(f['properties'])['featurecla'] for f in load('ne_10m_geography_regions_elevation_points.geojson')))
ids = sorted({p.get('wikidataid') for p, _ in A + E if p.get('wikidataid')}); wd = {}
for i in range(0, len(ids), 50):
    for q, e in get('www.wikidata.org', action='wbgetentities', ids='|'.join(ids[i:i + 50]), props='sitelinks|labels', sitefilter='enwiki', languages='en')['entities'].items():
        wd[q] = ((e.get('sitelinks', {}).get('enwiki') or {}).get('title', '').replace(' ', '_'), e.get('labels', {}).get('en', {}).get('value', ''))
    time.sleep(5)
def title(s):                             # RANGE NAMES IN CAPITALS
    s = re.sub(r'\s+', ' ', s or '').strip()
    return s if s != s.upper() else ' '.join(w if i and w in ('of', 'the', 'de', 'la') else w[:1].upper() + w[1:] for i, w in enumerate(s.lower().split(' ')))
rr = []
for p, g in A:
    w = wd.get(p.get('wikidataid'), ('', '')); n = title(p.get('name_en') or p.get('label') or p.get('name')); rings = [q[0] for q in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'])]
    big = max(rings, key=lambda r: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:])))); xs, ys = [q[0] for q in big], [q[1] for q in big]
    # the label goes on the middle of the range: the widest stretch on the line through its centre
    cy = sum(ys) / len(ys); best = None
    for t in (0, .3, -.3, .7, -.7, 1.2, -1.2):
        y = cy + t; X = sorted(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for a, b in zip(big, big[1:]) if (a[1] > y) != (b[1] > y))
        for a, b in zip(X[::2], X[1::2]):
            s = (b - a) / (1 + abs(t))
            if best is None or s > best[0]: best = (s, (a + b) / 2, y)
    L = [pack(rdp(r, .06)) for r in rings]; L = [x for x in L if x and len(x) >= 8]
    if not L or not best: continue
    rr.append([int(p['scalerank']), n, w[0], round(best[1], 2), round(best[2], 2), L])
rr.sort(key=lambda x: x[0])
pk = sorted([int(p['scalerank']), re.sub(r'\bMt\.?\s', 'Mount ', title(p.get('name_en') or p['name'])), wd.get(p.get('wikidataid'), ('', ''))[0], round(g['coordinates'][0], 3), round(g['coordinates'][1], 3), int(p['elevation'])] for p, g in E)
print(len(rr), 'ranges,', len(pk), 'peaks,', sum(1 for x in rr + pk if not x[2]), 'without a page'); print([x[:5] for x in rr[:8]], pk[:8])
save('mountains.json', {'u': U, 'r': rr, 'p': pk})

# ---------- roads
tiers = [[], [], []]; num = collections.defaultdict(list)
for f in load('ne_10m_roads.geojson'):
    p = f['properties']; s = p['scalerank']
    if p['featurecla'] != 'Road' or 'Ferry' in (p['type'] or ''): continue
    t = 0 if p['expressway'] and s <= 7 else 1 if s <= 4 or (p['type'] == 'Major Highway' and s <= 7) else 2 if s <= 6 else None
    lab = None; n = str(p['name'] or '').strip()
    if p['level'] == 'Interstate' and n.isdigit(): lab = 'I-' + n
    elif p['level'] == 'Federal' and p['sov_a3'] == 'USA' and n.isdigit(): lab = 'US ' + n
    else:
        for v in (p['label'], p['namealt'], p['routeraw']):
            m = re.match(r'(E ?\d{1,3}|[A-Z]{1,3}-?\d{1,4})\b', str(v or ''))
            if m: lab = m.group(1).replace('E ', 'E'); break
    if t is None: continue
    for q in parts(f['geometry']):
        if len(q) < 2: continue
        tiers[t].append(q)
        if lab: num[lab].append((km(q), along(q, .5), t))
T = []
for t, L in enumerate(tiers):
    live_to.clear(); J = join(L); P = [x for x in (pack(rdp(q, (.012, .02, .03)[t])) for q in J) if x]; T.append(P); print('tier', t, len(L), '->', len(J), 'lines,', sum(len(x) // 2 for x in P), 'points')
nn = []
for lab, L in num.items():
    got = []
    for d, p, t in sorted(L, key=lambda x: (x[2], -x[0])):
        if d > 8 and all(abs(p[0] - q[0]) + abs(p[1] - q[1]) > 3.5 for q in got): got.append(p); nn.append([lab, round(p[0], 2), round(p[1], 2), t])
nn.sort(key=lambda x: (x[3], not x[0].startswith(('I-', 'E')), len(x[0])))
# well-known roads, named where they pass (page, name, a point on the way)
FAMOUS = """Trans-Siberian_Highway|Trans-Siberian Highway|92.9,56.0
R504_Kolyma_Highway|Kolyma Highway, the Road of Bones|147.0,62.8
Karakoram_Highway|Karakoram Highway|74.6,36.3
Grand_Trunk_Road|Grand Trunk Road|80.3,26.4
Golden_Quadrilateral|Golden Quadrilateral|77.2,17.7
G4_Beijing–Hong_Kong–Macau_Expressway|Beijing to Hong Kong Expressway|113.6,34.7
China_National_Highway_318|China National Highway 318|94.4,29.7
Pamir_Highway|Pamir Highway|73.6,38.2
Asian_Highway_Network|Asian Highway 1|104.9,16.5
Tōmei_Expressway|Tōmei Expressway|138.4,35.0
Gyeongbu_Expressway|Gyeongbu Expressway|127.8,36.3
Trans-Java_Toll_Road|Trans-Java Toll Road|110.4,-7.0
Pan-American_Highway|Pan-American Highway|-76.2,-13.4
Pan-American_Highway|Pan-American Highway|-91.5,14.7
Trans-Amazonian_Highway|Trans-Amazonian Highway|-55.0,-4.3
BR-116|BR-116|-41.9,-18.8
Interoceanic_Highway|Interoceanic Highway|-69.6,-12.2
National_Route_40_(Argentina)|Ruta 40|-70.5,-39.0
Carretera_Austral|Carretera Austral|-72.4,-45.6
Trans-Canada_Highway|Trans-Canada Highway|-101.0,49.9
Trans-Canada_Highway|Trans-Canada Highway|-84.4,48.0
Alaska_Highway|Alaska Highway|-131.0,60.0
Dalton_Highway|Dalton Highway|-150.0,67.0
California_State_Route_1|Pacific Coast Highway|-121.4,36.0
Blue_Ridge_Parkway|Blue Ridge Parkway|-81.4,36.4
U.S._Route_66|Old Route 66|-105.5,35.1
Mexican_Federal_Highway_1|Baja California Highway|-113.3,27.6
Stuart_Highway|Stuart Highway|133.9,-22.0
Eyre_Highway|Eyre Highway|128.9,-31.7
Great_Northern_Highway|Great Northern Highway|119.7,-23.4
Pacific_Highway_(Australia)|Pacific Highway|152.9,-30.6
State_Highway_1_(New_Zealand)|State Highway 1|175.8,-39.0
Trans-Sahara_Highway|Trans-Sahara Highway|5.5,22.8
Cairo–Cape_Town_Highway|Cairo to Cape Town Highway|35.7,-6.2
Cairo–Cape_Town_Highway|Cairo to Cape Town Highway|32.0,20.0
Trans–West_African_Coastal_Highway|West African Coastal Highway|0.5,5.9
Trans-Kalahari_Corridor|Trans-Kalahari Corridor|21.6,-22.6
N1_(South_Africa)|N1|25.5,-30.2
N2_(South_Africa)|N2, the Garden Route|23.0,-34.0
Lagos–Mombasa_Highway|Lagos to Mombasa Highway|18.5,5.2
European_route_E6|E6|12.0,66.0
Bundesautobahn_7|Autobahn A7|9.8,51.3
M1_motorway|M1|-1.2,52.8
Autostrada_A1_(Italy)|Autostrada del Sole|11.6,43.4
A1_autoroute|Autoroute A1|2.8,49.8
Route_1_(Iceland)|Ring Road|-18.0,63.8
Transfăgărășan|Transfăgărășan|24.6,45.6
M11_highway_(Russia)|Moscow to St Petersburg motorway|34.0,57.8
Highway_40_(Saudi_Arabia)|Highway 40|44.0,24.5
E11_road_(United_Arab_Emirates)|Sheikh Zayed Road|54.9,24.8"""
F = [l.split('|') for l in FAMOUS.split('\n')]; ti = sorted({f[0].replace('_', ' ') for f in F}); to = {}; bad = set()
j = []
for i in range(0, len(ti), 50): j.append(get('en.wikipedia.org', action='query', redirects=1, prop='pageprops', ppprop='disambiguation', titles='|'.join(ti[i:i + 50]))['query'])
for q in j:
    for x in q.get('normalized', []) + q.get('redirects', []): to[x['from']] = x['to']
    bad |= {p['title'] for p in q['pages'].values() if 'missing' in p or 'pageprops' in p}
ff = []
for g, n, ll in F:
    t = g.replace('_', ' ')
    for _ in range(3): t = to.get(t, t)
    if t in bad: print('CHECK the page of', n, '|', t)
    ff.append([n, '' if t in bad else t.replace(' ', '_'), *map(float, ll.split(','))])
save('roads.json', {'u': U, 't': T, 'n': nn, 'f': ff}); print(len(nn), 'numbers', nn[:6])
