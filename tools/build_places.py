"""Cities, landmarks and the highest point of each country, for the globe's zoomed-in country view.

For every country in data/countries.json it collects
  - cities: the capital plus the largest cities by population (latest Wikidata P1082 value by P585 date),
            6 to 25 depending on the country's size, and every city of a million or more (up to 25),
  - sites:  up to 25 major landmarks: UNESCO World Heritage Sites, national parks, mountains, natural
            wonders and famous buildings, ranked by their number of Wikipedia sitelinks,
  - peak:   the highest point (Wikidata P610, elevation P2044).
Every place has coordinates and its English Wikipedia title (= Grokipedia page); places without one are left out.
Sites carry their Commons image file (P18) and English Wikidata description.

Writes data/places.json:
  {"built", "credit", "c": {ISO3: {"cities": [[name, lon, lat, population, wikiTitle, isCapital], ...],
                                   "sites":  [[name, lon, lat, kind, wikiTitle, imageFile, description], ...],
                                   "peak":   [name, lon, lat, elevation_m, wikiTitle]}}}
Data from Wikidata (CC0) via query.wikidata.org. Raw query results are cached in tools/cache/places/,
so a re-run only asks for what is missing (delete that folder to refresh).
Run:  python tools/build_places.py
"""
import datetime
import glob
import hashlib
import http.client
import json
import math
import os
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_graph import get, UA, DATA, CACHE  # noqa: E402,F401

PCACHE = os.path.join(CACHE, "places")
ENDPOINT = "https://query.wikidata.org/sparql"
WD = "http://www.wikidata.org/entity/"

# Territories and disputed lands whose places usually carry the sovereign state in P17; for these the
# places are found by P131 (located in) instead, and by the outline on the map.
BY_P131 = {"GRL", "PRI", "NCL", "FLK", "ATF", "ESH", "Q23681", "Q34754", "PSE", "XKS"}

# Kinds of site, each a set of Wikidata classes (with all their subclasses). Checked in this order.
KIND_ROOTS = [
    ("mountain", ["Q8502", "Q8072", "Q46831", "Q1595289", "Q207326"]),       # mountain, volcano, range, massif, summit
    ("park", ["Q46169", "Q179049", "Q473972", "Q22698", "Q1107656"]),        # national park, nature reserve, protected area, park, garden
    ("nature", ["Q23397", "Q34038", "Q35509", "Q150784", "Q8514", "Q35666", "Q40080", "Q83471", "Q11292",
                "Q4421", "Q170321"]),   # lake, waterfall, cave, canyon, desert, glacier, beach, geyser, reef, forest, wetland
    ("building", ["Q811979", "Q4989906", "Q33506", "Q2319498", "Q570116", "Q174782"]),  # structure, monument, museum, landmark,
                                                                                        # tourist attraction, square
    ("other", ["Q839954", "Q1081138", "Q15243209", "Q9259"]),                # archaeological site, historic site/district
]
# Never shown as sites (unless a World Heritage Site): settlements, transport, schools, hospitals, stadiums, roads,
# metropolitan areas, rivers (they cross whole countries and their point sits at the mouth), countries, continents...
EXCLUDE_ROOTS = ["Q486972", "Q1248784", "Q55488", "Q928830", "Q16917", "Q3914", "Q3918", "Q1076486",
                 "Q44782", "Q34442", "Q159719", "Q79007", "Q1907114", "Q31855", "Q4022", "Q6256", "Q5107",
                 "Q62447", "Q18691599"]   # ... aerodromes (airstrips, heliports), military installations
# ...nor administrative areas, regions, islands and archipelagos, except where a class is also one of the kinds
# above (a national park or a castle can be both)
SOFT_EXCLUDE_ROOTS = ["Q56061", "Q82794", "Q23442", "Q33837"]
# Items whose sitelink count is padded by a campaign of stub articles in many small wikis, so it says little about fame
BLOCK = {"Q1143049", "Q36698440",   # Château de Montsoreau and its museum
         "Q1030463",                # Mode Gakuen Cocoon Tower
         "Q42258",                  # Mirante do Vale
         "Q2909160",                # The Temple Institute
         "Q3906600", "Q728428", "Q223644",   # Temple in Jerusalem, Second Temple, Solomon's Temple: no longer standing
         "Q17252",                  # Tibet: a whole region
         "Q13706"}                  # Principality of Sealand: a micronation on a sea fort
# Never shown as cities: regions and municipalities that the city queries pick up as settlements
CITY_BLOCK = {"Q23157", "Q205047", "Q1709322",   # Somerset, Kurdistan Region of Iraq, Centenary District
              "Q476233", "Q695387"}              # Qeqqata, Sermersooq (Greenland municipalities; Sermersooq holds Nuuk)
CITY_BLOCK_CLS = {"Q16423979"}                   # municipality of Greenland
GONE = re.compile(r"(?i)\bformer (lake|waterfall|island|airfield|wharf|aviary|prison)\b|\(destroyed\)")
METRO = re.compile(r"(?i)metropolitan area|métropole|^metropolis of |^greater |urban area|agglomeration")
CITY_ROOTS = ["Q515", "Q3957"]           # city, town (with subclasses)
SETTLEMENT = "Q486972"
KIND_CAP = {"heritage": 20, "building": 12, "mountain": 6, "park": 8, "nature": 6, "other": 8}
MAX_SITES = 25
FAMOUS_SL = 100                           # landmarks known in this many Wikipedias skip the class exclusions
GLOBAL_SL = 22                            # landmarks with at least this many sitelinks are collected world-wide
LOCAL_SL = 3                              # ...and, for countries with too few of them, down to this many


# ---------------- Wikidata Query Service ----------------
_last = [0.0]


def sparql(q, name=None, tries=7):
    """Run a SPARQL query (TSV result), cached on disk. Returns a list of dicts, or None if it keeps failing."""
    os.makedirs(PCACHE, exist_ok=True)
    key = (name or "q") + "-" + hashlib.md5(q.encode()).hexdigest()[:12]
    p = os.path.join(PCACHE, key + ".tsv")
    if os.path.exists(p):
        return parse_tsv(open(p, encoding="utf-8").read())
    for i in range(tries):
        wait = 2.0 - (time.time() - _last[0])  # one request at a time, unhurried
        if wait > 0:
            time.sleep(wait)
        try:
            req = urllib.request.Request(ENDPOINT, data=urllib.parse.urlencode({"query": q}).encode(),
                                         headers={**UA, "Accept": "text/tab-separated-values"})
            body = urllib.request.urlopen(req, timeout=100).read().decode("utf-8")
            _last[0] = time.time()
            if "java.util.concurrent.TimeoutException" in body[-3000:]:
                raise TimeoutError("query timeout")
            with open(p, "w", encoding="utf-8") as f:
                f.write(body)
            return parse_tsv(body)
        except urllib.error.HTTPError as e:
            _last[0] = time.time()
            if e.code == 429:
                ra = e.headers.get("Retry-After")
                time.sleep(int(ra) + 1 if ra and ra.isdigit() else 60)
                continue
            if e.code in (400, 414):
                print("   bad query:", e.read()[:300])
                return None
            print(f"   HTTP {e.code} ({name}), retry {i + 1}")
            time.sleep(8 * (i + 1))
        except (TimeoutError, socket.timeout, http.client.IncompleteRead, urllib.error.URLError, ConnectionError) as e:
            _last[0] = time.time()
            print(f"   {type(e).__name__} ({name}), retry {i + 1}")
            time.sleep(8 * (i + 1))
    return None


def term(s):
    if s.startswith("<") and s.endswith(">"):
        s = s[1:-1]
        return s[len(WD):] if s.startswith(WD) else s
    if s.startswith('"'):
        m = re.match(r'^"(.*)"(?:@[\w-]+|\^\^<[^>]*>)?$', s, re.S)
        if m:
            s = m.group(1)
        return re.sub(r'\\(.)', lambda m: {"t": "\t", "n": "\n", "r": "\r"}.get(m.group(1), m.group(1)), s)
    return s


def parse_tsv(body):
    lines = body.split("\n")
    head = [h.lstrip("?") for h in lines[0].split("\t")]
    out = []
    for ln in lines[1:]:
        if not ln:
            continue
        vals = ln.split("\t")
        out.append({h: term(v) for h, v in zip(head, vals) if v != ""})
    return out


SL_BOUNDS = [(400, 1000), (200, 399), (120, 199), (80, 119), (60, 79), (50, 59), (42, 49), (36, 41), (32, 35),
             (29, 31), (27, 28), (25, 26), (24, 24), (23, 23), (22, 22)]   # about 5,000-15,000 places each


def slice_query(vals):
    """Places with coordinates whose sitelink count is one of `vals` (looked up in the index, so it is quick)."""
    return f"""SELECT ?item ?sl (SAMPLE(?co) AS ?c) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cl),"entity/")) AS ?cls)
          (GROUP_CONCAT(DISTINCT STRAFTER(STR(?k),"entity/")) AS ?cns) WHERE {{
          hint:Query hint:optimizer "None".
          VALUES ?sl {{ {" ".join(map(str, vals))} }}
          ?item wikibase:sitelinks ?sl.
          ?item wdt:P625 ?co.
          OPTIONAL {{ ?item wdt:P31 ?cl }}
          OPTIONAL {{ ?item wdt:P17 ?k }}
        }} GROUP BY ?item ?sl"""


def run_slice(vals):
    rows = sparql(slice_query(vals), f"sl-{vals[0]}-{vals[-1]}", tries=2)
    if rows is None and len(vals) > 1:   # too slow: split it
        h = len(vals) // 2
        return (run_slice(vals[:h]) or []) + (run_slice(vals[h:]) or [])
    if rows is None:
        print("   gave up on sitelink slice", vals)
    return rows or []


def cached_rows(name):
    """All rows of every cached result of the queries called `name` (for per-item detail lookups)."""
    out = []
    for f in sorted(glob.glob(os.path.join(PCACHE, name + "-*.tsv"))):
        out += parse_tsv(open(f, encoding="utf-8").read())
    return out


def values(ids):
    return " ".join("wd:" + q for q in ids)


def subclasses(root):
    rows = sparql(f"SELECT ?c WHERE {{ ?c wdt:P279* wd:{root} }}", "sub-" + root)
    return {r["c"] for r in rows or []} | {root}


def point(wkt):
    """'Point(lon lat)' on Earth -> (lon, lat); other globes (Moon, Mars...) carry a prefix and are skipped."""
    m = re.match(r"^\s*Point\(([-\d.eE+]+) ([-\d.eE+]+)\)\s*$", wkt or "")
    return (float(m.group(1)), float(m.group(2))) if m else None


# ---------------- country outlines ----------------
class Outlines:
    def __init__(self):
        g = json.load(open(os.path.join(DATA, "geo", "countries.json"), encoding="utf-8"))
        self.polys = {}
        for f in g["features"]:
            geom = f["geometry"]
            ps = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
            out = []
            for poly in ps:
                if max(p[0] for p in poly[0]) - min(p[0] for p in poly[0]) > 180:
                    # crosses the 180th meridian (Fiji, Chukotka): move its western half past 180 so the ring is whole
                    poly = [[[x + 360 if x < 0 else x, y] for x, y in ring] for ring in poly]
                xs = [p[0] for p in poly[0]]
                ys = [p[1] for p in poly[0]]
                out.append((min(xs), min(ys), max(xs), max(ys), poly))
            self.polys[f["id"]] = out

    @staticmethod
    def _in_ring(x, y, ring):
        inside = False
        j = len(ring) - 1
        for i in range(len(ring)):
            xi, yi = ring[i]
            xj, yj = ring[j]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                inside = not inside
            j = i
        return inside

    def contains(self, key, x, y):
        for x0, y0, x1, y1, poly in self.polys.get(key, []):
            px = x + 360 if x1 > 180 and x < 0 else x
            if x0 <= px <= x1 and y0 <= y <= y1 and self._in_ring(px, y, poly[0]) and not any(self._in_ring(px, y, h) for h in poly[1:]):
                return True
        return False

    def which(self, x, y):
        for k in self.polys:
            if self.contains(k, x, y):
                return k
        return None

    def dist(self, key, x, y):
        """Rough distance in degrees from a point to a country's outline (0 inside)."""
        if self.contains(key, x, y):
            return 0.0
        best = 1e9
        c = max(math.cos(math.radians(y)), 0.2)
        for x0, y0, x1, y1, poly in self.polys.get(key, []):
            qx = x + 360 if x1 > 180 and x < 0 else x
            if qx < x0 - 6 or qx > x1 + 6 or y < y0 - 6 or y > y1 + 6:
                continue
            for px, py in poly[0]:
                d = math.hypot((px - qx) * c, py - y)
                if d < best:
                    best = d
        return best


def assign(item_countries, x, y, geo, qkey):
    """Which of our countries a place belongs to: its outline on the map wins, then P17 for coastal points."""
    keys = [qkey[c] for c in item_countries if c in qkey]
    g = geo.which(x, y)
    if g and (g in keys or not keys or g == "ATA"):
        return g
    if g in BY_P131 and all(geo.dist(k, x, y) > 0.25 for k in keys):
        return g   # a territory whose places name the sovereign state in P17 (Puerto Rico, Greenland...)
    if g and keys and g not in keys:
        # the point lies in another country: trust P17 only if it is right on that country's edge
        near = [k for k in keys if geo.dist(k, x, y) < 0.25]
        return near[0] if near else None
    near = sorted((geo.dist(k, x, y), k) for k in keys)
    return near[0][1] if near and near[0][0] < 1.2 else None


# ---------------- helpers ----------------
def city_name(lab):
    """The everyday name: "City of Cape Town" -> "Cape Town", "Sandnes Municipality" -> "Sandnes",
    "Ljubljana City Municipality" -> "Ljubljana", "Podgorica Capital City" -> "Podgorica"."""
    lab = re.sub(r"^(City (Municipality )?|Municipality )of ", "", lab)
    lab = re.sub(r" ((Metropolitan|City) )?Municipality$| Metropolitan$| Capital City$", "", lab)
    return {"Tshwane": "Pretoria", "eThekwini": "Durban"}.get(lab, lab)   # metros better known by their main city


def short(desc, n=90):
    desc = (desc or "").strip()
    if len(desc) <= n:
        return desc
    cut = desc[:n - 1].rsplit(" ", 1)[0].rstrip(",;:-")
    return cut + "…"


def wtitle(t):
    return (t or "").replace(" ", "_")


def commons_file(url):
    if not url:
        return ""
    f = urllib.parse.unquote(url.rsplit("/", 1)[-1])
    return f.replace(" ", "_")


def city_target(pop):
    pop = pop or 0
    return 25 if pop >= 50e6 else 20 if pop >= 20e6 else 15 if pop >= 8e6 else 12 if pop >= 3e6 else 10 if pop >= 1e6 else 6


def chunks(xs, n):
    xs = list(xs)
    return [xs[i:i + n] for i in range(0, len(xs), n)]


# ---------------- main ----------------
def main():
    C = json.load(open(os.path.join(DATA, "countries.json"), encoding="utf-8"))["c"]
    cap_names = {k: set(v.get("cap") or []) for k, v in C.items()}   # capitals by name, from countries.json
    qkey = {v["q"]: k for k, v in C.items()}
    geo = Outlines()
    t0 = time.time()

    def in_boxes(k, cond, cols, name):
        """Items with coordinates inside the bounding box(es) of a country's outline that meet `cond`."""
        parts = [(x0, y0, x1, y1) for x0, y0, x1, y1, _ in geo.polys.get(k, [])]
        if not parts:
            return []
        groups = []   # nearby outline parts share a box; far-off ones (overseas lands, across the date line) get their own
        for p in sorted(parts, key=lambda p: -(p[2] - p[0]) * (p[3] - p[1])):
            for g in groups:
                xs = [q[0] for q in g] + [p[0]], [q[2] for q in g] + [p[2]]
                ys = [q[1] for q in g] + [p[1]], [q[3] for q in g] + [p[3]]
                if max(xs[1]) - min(xs[0]) <= 30 and max(ys[1]) - min(ys[0]) <= 30:
                    g.append(p)
                    break
            else:
                groups.append([p])
        def box(x0, y0, x1, y1, tag):
            x0, y0, x1, y1 = max(x0, -180), max(y0, -90), min(x1, 180), min(y1, 90)
            rows = sparql(f"""SELECT ?item {cols} WHERE {{
              SERVICE wikibase:box {{ ?item wdt:P625 ?co.
                bd:serviceParam wikibase:cornerSouthWest "Point({x0:.3f} {y0:.3f})"^^geo:wktLiteral.
                bd:serviceParam wikibase:cornerNorthEast "Point({x1:.3f} {y1:.3f})"^^geo:wktLiteral. }}
              {cond} }} GROUP BY ?item""", f"{name}-{tag}", tries=2)
            if rows is None and x1 - x0 > 20:   # too much at once: halve it
                xm = (x0 + x1) / 2
                return box(x0, y0, xm, y1, tag + "a") + box(xm, y0, x1, y1, tag + "b")
            if rows is None:
                print("   box query failed for", k)
            return rows or []

        out = []
        for i, g in enumerate(groups):
            out += box(min(p[0] for p in g) - 0.05, min(p[1] for p in g) - 0.05,
                       max(p[2] for p in g) + 0.05, max(p[3] for p in g) + 0.05, str(i))
        return out

    # class sets
    print("class trees...")
    kind_sets = [(kind, set().union(*(subclasses(r) for r in roots))) for kind, roots in KIND_ROOTS]
    exclude = set().union(*(subclasses(r) for r in EXCLUDE_ROOTS))
    soft = set().union(*(subclasses(r) for r in SOFT_EXCLUDE_ROOTS)) - set().union(*(s for _, s in kind_sets))
    settle = subclasses(SETTLEMENT)
    blocked = exclude | soft
    ruins = subclasses("Q839954")   # archaeological sites: an ancient city in ruins is a landmark, not a town...
    living = subclasses("Q15284") | {"Q515"}   # ...unless it is also a city or municipality today (Syracuse)
    city_cls = set().union(*(subclasses(r) for r in CITY_ROOTS))
    town_cls = settle | city_cls | subclasses("Q15284")   # ...or a municipality (how many countries model their towns)
    bygone = {"Q3024240", "Q19953632", "Q1520223"}   # historical country, former administrative unit, former state
    region1 = subclasses("Q10864048")                           # provinces, states, prefectures...
    for kind, s in kind_sets:
        print(f"  {kind}: {len(s)} classes")
    print(f"  excluded: {len(exclude)} classes")

    def kind_of(classes):
        for kind, s in kind_sets:
            if classes & s:
                return kind
        return None

    # ---------- capitals ----------
    print("capitals...")
    rows = sparql(f"""SELECT ?c ?cap WHERE {{ VALUES ?c {{ {values(qkey)} }}
      ?c p:P36 ?s. ?s ps:P36 ?cap; wikibase:rank ?r. FILTER(?r != wikibase:DeprecatedRank)
      FILTER NOT EXISTS {{ ?s pq:P582 ?end }} }}""", "capitals") or []
    caps = {}
    for r in rows:
        caps.setdefault(qkey[r["c"]], set()).add(r["cap"])

    # ---------- cities: candidates per country ----------
    print("city candidates...")
    cand = {k: {} for k in C}   # key -> {qid: max truthy population}

    for n, (k, v) in enumerate(C.items()):
        if k == "ATA":
            continue
        q = v["q"]
        rows = []
        if k not in BY_P131:   # cities and towns (with subclasses) of 15,000+ people
            rows = None if glob.glob(os.path.join(PCACHE, f"city2-{k}-*.tsv")) else sparql(f"""SELECT ?item (MAX(?p) AS ?mp) WHERE {{ VALUES ?root {{ {values(CITY_ROOTS)} }}
              ?item wdt:P17 wd:{q}; wdt:P31/wdt:P279* ?root; wdt:P1082 ?p. FILTER(?p >= 15000) }} GROUP BY ?item""", "city-" + k, tries=3)
            if rows is None:   # too slow for countries with very many places: start from the city classes instead
                rows = sparql(f"""SELECT ?item (MAX(?p) AS ?mp) WHERE {{ hint:Query hint:optimizer "None".
                  VALUES ?cls {{ {values(sorted(city_cls))} }} ?item wdt:P31 ?cls. ?item wdt:P17 wd:{q}.
                  ?item wdt:P1082 ?p. FILTER(?p >= 15000) }} GROUP BY ?item""", "city2-" + k, tries=4)
            if rows is None:
                print("   failed city query for", k)
                rows = []
        for r in rows:
            cand[k][r["item"]] = max(cand[k].get(r["item"], 0), float(r.get("mp", 0)))
        if len(cand[k]) < city_target(v.get("pop")) + 3:
            # small countries and territories: any settlement of 1,000+ people within the country's outline
            for r in in_boxes(k, f"""?item wdt:P1082 ?p. FILTER(?p >= 1000) ?item wdt:P31 ?cl.""",
                              "(MAX(?p) AS ?mp) (SAMPLE(?co) AS ?c) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cl),\"entity/\")) AS ?cls)", "town-" + k):
                pt = point(r.get("c"))
                if not pt or not set((r.get("cls") or "").split()) & town_cls or geo.dist(k, *pt) > 0.3:
                    continue
                if geo.which(*pt) not in (k, None):
                    continue
                cand[k][r["item"]] = max(cand[k].get(r["item"], 0), float(r.get("mp", 0)))
        if n % 20 == 0:
            print(f"  {n}/{len(C)} {k}: {len(cand[k])} candidates  ({time.time() - t0:.0f}s)")

    # backstop: some of the largest cities are not filed under city or town at all (Los Angeles is a "charter city",
    # Philadelphia a "consolidated city-county"), so every settlement or municipality known in 60+ Wikipedias joins
    # the candidates too, in the country Wikidata names for it (counties and provinces excepted); ranked by population below
    settle_only = settle - subclasses("Q28575") - region1
    extra = {k: [] for k in C}
    for lo, hi in SL_BOUNDS:
        if lo < 60:
            continue
        for r in run_slice(list(range(lo, hi + 1))) or []:
            pt = point(r.get("c"))
            cls = set((r.get("cls") or "").split())
            # a settlement or city, but not a county, province or municipality alone (Sermersooq holds Nuuk)
            if not pt or not cls & (settle_only | city_cls):
                continue
            keys = {qkey[c] for c in (r.get("cns") or "").split() if c in qkey}
            k = assign(keys, pt[0], pt[1], geo, qkey)
            if k in keys and k != "ATA":
                extra[k].append(r["item"])

    # keep the 45 largest per country, plus capitals
    city_q = {}
    for k in C:
        top = sorted(cand[k].items(), key=lambda x: -x[1])[:45]
        city_q[k] = list(dict.fromkeys([q for q, _ in top] + list(caps.get(k, ())) + extra[k]))
    allc = sorted({q for qs in city_q.values() for q in qs})
    print(f"  {len(allc)} city candidates in all")

    # details and population history of each candidate
    # (cached per item, so a change in the candidate list only asks about the new ones)
    info = {r["item"]: r for r in cached_rows("cityinfo")}
    pops = {}
    for r in cached_rows("citypop"):
        pops.setdefault(r["item"], []).append(r)
    todo = [q for q in allc if q not in info]
    for i, part in enumerate(chunks(todo, 120)):
        rows = sparql(f"""SELECT ?item (SAMPLE(?l) AS ?lab) (SAMPLE(?co) AS ?coord) (SAMPLE(?t) AS ?title) (SAMPLE(?s) AS ?sl)
          (GROUP_CONCAT(DISTINCT STRAFTER(STR(?in),"entity/")) AS ?in131) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cl),"entity/")) AS ?cls) WHERE {{
          VALUES ?item {{ {values(part)} }}
          OPTIONAL {{ ?item rdfs:label ?l. FILTER(LANG(?l) = "en") }}
          OPTIONAL {{ ?item wdt:P625 ?co }}
          OPTIONAL {{ ?a schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }}
          OPTIONAL {{ ?item wikibase:sitelinks ?s }}
          OPTIONAL {{ ?item wdt:P131 ?in }}
          OPTIONAL {{ ?item wdt:P31 ?cl }}
        }} GROUP BY ?item""", "cityinfo") or []
        for r in rows:
            info[r["item"]] = r
        rows = sparql(f"""SELECT ?item ?pop ?d ?r WHERE {{ VALUES ?item {{ {values(part)} }}
          ?item p:P1082 ?s. ?s ps:P1082 ?pop; wikibase:rank ?r. FILTER(?r != wikibase:DeprecatedRank)
          OPTIONAL {{ ?s pq:P585 ?d }} }}""", "citypop") or []
        for r in rows:
            pops.setdefault(r["item"], []).append(r)
        if i % 10 == 0:
            print(f"  city details {i * 120}/{len(todo)}  ({time.time() - t0:.0f}s)")

    def latest_pop(q):
        rs = pops.get(q, [])
        if not rs:
            return 0
        def key(r):
            return (r.get("d", "")[:10], r.get("r", "").endswith("PreferredRank"), float(r["pop"]))
        return int(float(max(rs, key=key)["pop"]))

    # territories: a town found inside the outline may belong to the neighbour (West Jerusalem and the West Bank's
    # 1:110m outline, say); its country (P17) settles it, as for landmarks
    terr = sorted({q for k in BY_P131 for q in city_q.get(k, [])})
    cn = {}
    for r in sparql(f"SELECT ?item ?c WHERE {{ VALUES ?item {{ {values(terr)} }} ?item wdt:P17 ?c }}", "cityP17") or []:
        cn.setdefault(r["item"], set()).add(r["c"])

    out = {k: {"cities": [], "sites": []} for k in C}
    used = set()   # items shown as cities
    for k, v in C.items():
        qs = city_q.get(k, [])
        rows = []
        for q in qs:
            r = info.get(q)
            if not r or "coord" not in r:
                continue
            pt = point(r["coord"])
            if not pt:
                continue
            iscap = q in caps.get(k, ())
            if not iscap and geo.dist(k, *pt) > 0.6:   # not in this country on the map (e.g. a P17 slip)
                continue
            if k in BY_P131 and not iscap and cn.get(q) and assign(cn[q], pt[0], pt[1], geo, qkey) != k:
                continue
            classes = set((r.get("cls") or "").split())
            if q in CITY_BLOCK or classes & CITY_BLOCK_CLS:
                continue
            if ("Q1907114" in classes and not iscap) or classes & bygone or METRO.search(r.get("lab") or ""):   # metro areas, bygone states
                continue
            pop = latest_pop(q)
            if pop < 1000 and not iscap or not r.get("title"):   # every place links to its page
                continue
            name = city_name(r.get("lab") or r["title"])
            iscap = iscap or name in cap_names.get(k, ())   # P36 sometimes names the municipality, not the city
            rows.append({"q": q, "name": name, "x": pt[0], "y": pt[1], "pop": pop, "title": wtitle(r.get("title")),
                         "cap": iscap, "in": set((r.get("in131") or "").split())})
        # a borough or district inside a bigger city on the list is not listed separately
        big = {r["q"]: r["pop"] for r in rows}
        rows = [r for r in rows if not any(p in big and big[p] >= r["pop"] for p in r["in"])]
        # a town and the municipality around it share a name: keep the larger, a capital if either is one
        rows.sort(key=lambda r: -r["pop"])
        kept = {}
        for r in rows:
            if r["name"] in kept:
                kept[r["name"]]["cap"] = kept[r["name"]]["cap"] or r["cap"]
            else:
                kept[r["name"]] = r
        rows = list(kept.values())
        rows.sort(key=lambda r: -r["pop"])
        n = city_target(v.get("pop"))
        n = min(25, max(n, sum(1 for r in rows if r["pop"] >= 1e6)))
        pick = rows[:n]
        for r in rows[n:]:
            if r["cap"]:
                pick.append(r)
        pick.sort(key=lambda r: -r["pop"])
        out[k]["cities"] = [[r["name"], round(r["x"], 3), round(r["y"], 3), r["pop"], r["title"], 1 if r["cap"] else 0] for r in pick]
        used |= {r["q"] for r in pick}

    # ---------- sites: candidates ----------
    print("site candidates...")
    sites = {}   # qid -> {"sl", "pt", "cls", "cn", "whs"}

    def add_rows(rows, whs=False):
        for r in rows or []:
            pt = point(r.get("c"))
            if not pt:
                continue
            s = sites.setdefault(r["item"], {"sl": 0, "pt": pt, "cls": set(), "cn": set(), "whs": False})
            s["sl"] = max(s["sl"], int(float(r.get("sl", 0) or 0)))
            s["cls"] |= set((r.get("cls") or "").split())
            s["cn"] |= set((r.get("cns") or "").split())
            s["whs"] = s["whs"] or whs or r.get("whs") == "1"

    # World Heritage Sites (current inscriptions)
    add_rows(sparql("""SELECT ?item (SAMPLE(?s0) AS ?sl) (SAMPLE(?co) AS ?c) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cl),"entity/")) AS ?cls)
      (GROUP_CONCAT(DISTINCT STRAFTER(STR(?k),"entity/")) AS ?cns) WHERE {
      ?item p:P1435 ?st. ?st ps:P1435 wd:Q9259. FILTER NOT EXISTS { ?st pq:P582 ?end }
      ?item wdt:P625 ?co; wikibase:sitelinks ?s0.
      OPTIONAL { ?item wdt:P31 ?cl } OPTIONAL { ?item wdt:P17 ?k } } GROUP BY ?item""", "whs"), whs=True)
    print(f"  {len(sites)} World Heritage Site items")

    # every well-known place on Earth: walk the sitelink counts from the top down (index lookups, so it is quick)
    for lo, hi in SL_BOUNDS:
        if lo < GLOBAL_SL:
            continue
        add_rows(run_slice(list(range(lo, hi + 1))))
        print(f"  sitelinks {lo}-{hi}: {len(sites)} items  ({time.time() - t0:.0f}s)")

    def ok_site(s):
        # Wikidata's class tree is tangled: the Eiffel Tower is filed under military installations, the Colosseum
        # under sports venues, Stonehenge under regions. A place known in 100+ languages that is one of the kinds
        # is a landmark whatever else it is filed under, unless it is a town; the rest must clear every exclusion.
        if not kind_of(s["cls"]):
            return False
        if s["sl"] >= FAMOUS_SL:
            return not s["cls"] & settle or bool(s["cls"] & ruins and not s["cls"] & living)
        return not s["cls"] & blocked

    def by_country():
        per = {k: [] for k in C}
        for q, s in sites.items():
            if q in used:
                continue
            k = assign(s["cn"], s["pt"][0], s["pt"][1], geo, qkey)
            if not k:
                continue
            if not s["whs"] and not ok_site(s):
                continue
            if s["whs"] and s["cls"] & settle and s["sl"] > 150 and not s["cls"] & ruins:   # a whole city listed as heritage: it is a city
                continue
            if s["cls"] & region1:   # a whole province (Kyoto Prefecture carries the heritage listing, say)
                continue
            per[k].append(q)
        return per

    per = by_country()
    thin = [k for k in C if len(per[k]) < 40]
    print(f"  {len(thin)} countries with few landmarks; looking closer: {' '.join(thin)}")
    for k in thin:
        q = C[k]["q"]
        cols = """(SAMPLE(?s0) AS ?sl) (SAMPLE(?co) AS ?c) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cl),"entity/")) AS ?cls)
          (GROUP_CONCAT(DISTINCT STRAFTER(STR(?k),"entity/")) AS ?cns)"""
        cond = f"""?item wikibase:sitelinks ?s0. FILTER(?s0 >= {LOCAL_SL} && ?s0 < {GLOBAL_SL})
          OPTIONAL {{ ?item wdt:P31 ?cl }} OPTIONAL {{ ?item wdt:P17 ?k }}"""
        if k in BY_P131 or k == "ATA":   # places here often name another state in P17: search the map area
            rows = in_boxes(k, cond, cols, "local-" + k)
        else:
            rows = sparql(f"""SELECT ?item {cols} WHERE {{ ?item wdt:P17 wd:{C[k]["q"]}. {cond}
              ?item wdt:P625 ?co. }} GROUP BY ?item""", "local-" + k, tries=2)
            if rows is None:
                print("   local query failed for", k)
        add_rows(rows)
    per = by_country()

    # rank and fetch details of the leading candidates
    def score(q):
        s = sites[q]
        return s["sl"] * (1.5 if s["whs"] else 1.0)

    lead = {k: sorted(per[k], key=lambda q: -score(q))[:60] for k in C}
    need = sorted({q for qs in lead.values() for q in qs})
    print(f"  details for {len(need)} site candidates")
    det = {r["item"]: r for r in cached_rows("siteinfo")}
    for part in chunks([q for q in need if q not in det], 150):
        rows = sparql(f"""SELECT ?item (SAMPLE(?l) AS ?lab) (SAMPLE(?d) AS ?desc) (SAMPLE(?i) AS ?img) (SAMPLE(?t) AS ?title)
          (SAMPLE(?e) AS ?gone) WHERE {{
          VALUES ?item {{ {values(part)} }}
          OPTIONAL {{ ?item rdfs:label ?l. FILTER(LANG(?l) = "en") }}
          OPTIONAL {{ ?item schema:description ?d. FILTER(LANG(?d) = "en") }}
          OPTIONAL {{ ?item wdt:P18 ?i }}
          OPTIONAL {{ ?item wdt:P576 ?e }}
          OPTIONAL {{ ?a schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }}
        }} GROUP BY ?item""", "siteinfo") or []
        for r in rows:
            det[r["item"]] = r

    for k in C:
        picked, kinds, seen_titles = [], {}, set()
        for q in lead[k]:
            d = det.get(q, {})
            title = d.get("title")
            if not title or title in seen_titles:   # needs an English article for the link
                continue
            s = sites[q]
            # demolished or destroyed (P576; for ruins and heritage sites it only marks when they fell out of use),
            # or sitelinks padded with stubs
            if (d.get("gone") and not s["whs"] and not s["cls"] & ruins) or q in BLOCK or GONE.search(d.get("desc") or ""):
                continue
            kind = "heritage" if s["whs"] else kind_of(s["cls"])
            if kinds.get(kind, 0) >= KIND_CAP.get(kind, 4):
                continue
            kinds[kind] = kinds.get(kind, 0) + 1
            seen_titles.add(title)
            name = d.get("lab") or re.sub(r"\s*\(.*\)$", "", title)
            picked.append([name, round(s["pt"][0], 3), round(s["pt"][1], 3), kind, wtitle(title),
                           commons_file(d.get("img")), short(d.get("desc"))])
            if len(picked) >= MAX_SITES:
                break
        out[k]["sites"] = picked

    # ---------- highest points ----------
    print("highest points...")
    rows = sparql(f"""SELECT ?c ?pk ?lab ?el ?el0 ?co ?t WHERE {{ VALUES ?c {{ {values(qkey)} }}
      ?c wdt:P610 ?pk. ?pk wdt:P625 ?co.
      OPTIONAL {{ ?pk p:P2044/psn:P2044/wikibase:quantityAmount ?el }}
      OPTIONAL {{ ?pk wdt:P2044 ?el0 }}
      OPTIONAL {{ ?pk rdfs:label ?lab. FILTER(LANG(?lab) = "en") }}
      OPTIONAL {{ ?a schema:about ?pk; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }} }}""", "peaks") or []
    peaks = {}
    for r in rows:
        k, pt = qkey[r["c"]], point(r.get("co"))
        if not pt or not (r.get("el") or r.get("el0")) or not r.get("t"):
            continue
        el = float(r.get("el") or r["el0"])
        if k not in peaks or el > peaks[k][3]:
            peaks[k] = [r.get("lab") or r.get("t") or r["pk"], round(pt[0], 3), round(pt[1], 3), el, wtitle(r.get("t"))]
    # no P610: the highest mountain among the country's well-known places
    missing = [k for k in C if k not in peaks]
    mts = {q: k for k in missing for q in per[k] if kind_of(sites[q]["cls"]) == "mountain"}
    for part in chunks(sorted(mts), 200):
        rows = sparql(f"""SELECT ?pk ?el ?lab ?t WHERE {{ VALUES ?pk {{ {values(part)} }}
          ?pk p:P2044/psn:P2044/wikibase:quantityAmount ?el.
          OPTIONAL {{ ?pk rdfs:label ?lab. FILTER(LANG(?lab) = "en") }}
          OPTIONAL {{ ?a schema:about ?pk; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }} }}""", "peaks2") or []
        for r in rows:
            k, s, el = mts[r["pk"]], sites[r["pk"]], float(r["el"])
            if "t" in r and (k not in peaks or el > peaks[k][3]):
                peaks[k] = [r.get("lab") or r["t"], round(s["pt"][0], 3), round(s["pt"][1], 3), el, wtitle(r["t"])]
    for k in C:
        if k in peaks:
            p = peaks[k]
            p[3] = int(round(p[3]))
            out[k]["peak"] = p
            # the highest point is drawn as its own marker, so drop it from the sites
            out[k]["sites"] = [s for s in out[k].get("sites") or [] if s[4] != p[4]]

    # ---------- write ----------
    res = {"built": datetime.date.today().isoformat(),
           "credit": "Places from Wikidata (CC0) and English Wikipedia titles; pictures from Wikimedia Commons (each under its own licence).",
           "c": {k: {kk: vv for kk, vv in v.items() if vv} for k, v in out.items()}}
    path = os.path.join(DATA, "places.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, separators=(",", ":"))
    nc = sum(len(v["cities"]) for v in out.values())
    ns = sum(len(v["sites"]) for v in out.values())
    ni = sum(1 for v in out.values() for s in v["sites"] if s[5])
    print(f"wrote {path}: {os.path.getsize(path) / 1e6:.2f} MB; {nc} cities, {ns} sites ({ni} with pictures), "
          f"{len(peaks)} highest points  ({time.time() - t0:.0f}s)")
    poor = [k for k, v in out.items() if len(v["cities"]) < 3 or len(v["sites"]) < 4]
    print("thin coverage:", ", ".join(f"{k} {len(out[k]['cities'])}c/{len(out[k]['sites'])}s" for k in poor))


if __name__ == "__main__":
    main()
