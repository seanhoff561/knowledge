"""Who sells what to whom, the sea lanes it travels and the flights between countries, for the globe's "Current" view.

Writes
  data/over/sea.json      the sea-lane network, ports and land borders, so the page can find the shortest route between two countries
  data/over/trade.json    for 40 goods: the biggest flows between countries (million US$, latest year in BACI) and how much passes each strait
  data/over/goods.json    per country: what it sells and buys most, and its biggest partners; plus the two map lenses made from that
  data/over/flights.json  airports and direct international routes (OpenFlights, June 2014)
Sources (cached in tools/cache/over):
  baci/BACI_HS22_V202601.zip           CEPII BACI, Gaulier and Zignago 2010, Etalab 2.0, https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37
  sea/marnet_searoute.geojson          searoute-py (Apache 2.0), from Eurostat's marnet and the Oak Ridge shipping lane network
  fly/routes.dat, fly/airports.dat     OpenFlights, ODbL, https://openflights.org/data.php
Run:  python tools/build_trade.py      (needs numpy, pandas and scipy)
"""
import csv
import json
import math
import os
import zipfile
from collections import Counter, defaultdict

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

from ports import GATE, PORTS

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "cache", "over")
DATA = os.path.join(HERE, "..", "data")
OUT = os.path.join(DATA, "over")
os.makedirs(OUT, exist_ok=True)
APP = json.load(open(os.path.join(DATA, "countries.json"), encoding="utf-8"))["c"]
PLACES = json.load(open(os.path.join(DATA, "places.json"), encoding="utf-8"))["c"]
GEO = json.load(open(os.path.join(DATA, "geo", "countries.json"), encoding="utf-8"))["features"]


def dump(name, d):
    p = os.path.join(OUT, name)
    json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("wrote %s %.0f KB" % (name, os.path.getsize(p) / 1024))


# ---------------------------------------------------------------- goods
# the goods you can follow on the map: id, name, group, HS codes, how it mostly travels
GOODS = [
    ("all", "All goods", "Everything", [""], "sea"),
    ("crude", "Crude oil", "Energy", ["2709"], "sea"), ("fuel", "Gasoline and other fuels", "Energy", ["2710"], "sea"),
    ("lng", "Natural gas by ship", "Energy", ["271111"], "sea"), ("gas", "Natural gas by pipeline", "Energy", ["271121"], "land"), ("coal", "Coal", "Energy", ["2701"], "sea"),
    ("iron", "Iron ore", "Metals and minerals", ["2601"], "sea"), ("steel", "Steel", "Metals and minerals", ["7206", "7207", "7208", "7209", "721", "722"], "sea"),
    ("copper", "Copper and its ore", "Metals and minerals", ["2603", "7402", "7403"], "sea"), ("alu", "Aluminum and its ore", "Metals and minerals", ["2606", "281820", "7601"], "sea"),
    ("nickel", "Nickel and its ore", "Metals and minerals", ["2604", "7501", "7502", "720260"], "sea"), ("cobalt", "Cobalt", "Metals and minerals", ["2605", "2822", "8105"], "sea"),
    ("lithium", "Lithium", "Metals and minerals", ["282520", "283691"], "sea"), ("rare", "Rare earths", "Metals and minerals", ["280530", "2846"], "sea"),
    ("gold", "Gold", "Metals and minerals", ["7108"], "air"), ("diamond", "Diamonds", "Metals and minerals", ["7102"], "air"), ("fert", "Fertilizer", "Metals and minerals", ["31"], "sea"),
    ("wheat", "Wheat", "Food and farm", ["1001"], "sea"), ("corn", "Corn", "Food and farm", ["1005"], "sea"), ("rice", "Rice", "Food and farm", ["1006"], "sea"),
    ("soy", "Soybeans", "Food and farm", ["1201"], "sea"), ("palm", "Palm oil", "Food and farm", ["1511"], "sea"), ("beef", "Beef", "Food and farm", ["0201", "0202"], "sea"),
    ("fish", "Fish and seafood", "Food and farm", ["03"], "sea"), ("coffee", "Coffee", "Food and farm", ["0901"], "sea"), ("cocoa", "Cocoa beans", "Food and farm", ["1801"], "sea"),
    ("banana", "Bananas", "Food and farm", ["0803"], "sea"), ("sugar", "Sugar", "Food and farm", ["1701"], "sea"), ("wine", "Wine", "Food and farm", ["2204"], "sea"),
    ("cotton", "Raw cotton", "Food and farm", ["5201"], "sea"), ("wood", "Wood", "Food and farm", ["44"], "sea"),
    ("cars", "Cars", "Manufactured", ["8703"], "sea"), ("chips", "Computer chips", "Manufactured", ["8542"], "air"), ("chipgear", "Machines that make chips", "Manufactured", ["8486"], "air"),
    ("phones", "Smartphones", "Manufactured", ["851713"], "air"), ("pcs", "Computers", "Manufactured", ["8471"], "air"), ("battery", "Lithium batteries", "Manufactured", ["850760"], "sea"),
    ("solar", "Solar panels", "Manufactured", ["854142", "854143"], "sea"), ("drugs", "Medicines", "Manufactured", ["30"], "air"), ("clothes", "Clothes", "Manufactured", ["61", "62"], "sea"),
    ("shoes", "Shoes", "Manufactured", ["64"], "sea"), ("furniture", "Furniture", "Manufactured", ["9401", "9402", "9403"], "sea"), ("toys", "Toys and games", "Manufactured", ["9503", "9504"], "sea"),
]
SECTORS = [("fuel", "Oil, gas and coal", "#b8404e"), ("metal", "Metals and ores", "#b0764a"), ("gem", "Gold and gems", "#e8c04a"), ("food", "Food and farm goods", "#5fae4f"),
           ("cloth", "Clothes and shoes", "#d977b4"), ("chem", "Chemicals and plastics", "#38a7a0"), ("med", "Medicines", "#7fd3c4"), ("mach", "Machines", "#6f86d6"),
           ("elec", "Electronics", "#4fb3ef"), ("cars", "Vehicles, ships and aircraft", "#8a5fd0"), ("home", "Other manufactured goods", "#c9b6a0"), ("other", "Not classified", "#3c3f44")]
MADE = {"cloth", "chem", "med", "mach", "elec", "cars", "home"}
# goods that leave a country from some of its ports only: {good: {ISO: ports}}; the last entry that names a good and country wins
ONLY = {}
for gs, spec in {
    "crude fuel lng": "USA=Houston,New Orleans;SAU=Ras Tanura,Yanbu;CAN=Vancouver,Halifax;ARE=Ruwais,Jebel Ali;COL=Covenas;MEX=Coatzacoalcos;NGA=Bonny",
    "lng": "RUS=Sabetta,Kozmino;AUS=Dampier,Gladstone;IDN=Samarinda;MYS=Bintulu;QAT=Ras Laffan;CAN=Prince Rupert;EGY=Damietta;DZA=Arzew",
    "coal": "USA=New Orleans,Savannah;AUS=Newcastle,Hay Point,Gladstone;CAN=Vancouver,Prince Rupert;ZAF=Richards Bay;IDN=Samarinda,Balikpapan;COL=Cartagena",
    "iron": "AUS=Port Hedland,Dampier;BRA=Tubarao,Sao Luis;ZAF=Saldanha;CAN=Montreal;SWE=Lulea;USA=New York;PER=Matarani",
    "copper lithium": "CHL=Antofagasta;PER=Matarani,Callao", "copper cobalt": "ZMB=Dar es Salaam", "nickel": "IDN=Morowali;PHL=Surigao",
    "wheat corn soy cotton": "USA=New Orleans,Seattle,Houston;BRA=Santos,Paranagua,Sao Luis;ARG=Rosario,Bahia Blanca;AUS=Fremantle,Melbourne,Newcastle;CAN=Vancouver,Montreal;RUS=Novorossiysk",
    "palm": "IDN=Dumai;MYS=Port Klang,Johor", "fert": "CAN=Vancouver;MAR=Jorf Lasfar;RUS=Saint Petersburg,Novorossiysk;CHN=Qingdao,Shanghai"}.items():
    for g in gs.split():
        for x in spec.split(";"):
            ONLY.setdefault(g, {})[x.split("=")[0]] = x.split("=")[1].split(",")
# every HS code belongs to the longest prefix listed here
KINDS = """
01 Live animals|food;02 Meat|food;0201 Beef|food;0202 Beef|food;0203 Pork|food;0207 Poultry|food;03 Fish and seafood|food;04 Milk, cheese and eggs|food;05 Other animal products|food;06 Flowers and plants|food
07 Vegetables|food;08 Fruit and nuts|food;0803 Bananas|food;09 Spices|food;0901 Coffee|food;0902 Tea|food;0905 Vanilla|food;10 Grain|food;1001 Wheat|food;1005 Corn|food;1006 Rice|food;11 Flour and malt|food
12 Seeds and oil crops|food;1201 Soybeans|food;13 Plant gums|food;14 Plant fibers|food;15 Cooking oils|food;1511 Palm oil|food;1509 Olive oil|food;16 Canned meat and fish|food;17 Sugar and sweets|food
18 Cocoa and chocolate|food;1801 Cocoa beans|food;19 Bread, pasta and cereals|food;20 Processed fruit and vegetables|food;21 Other prepared food|food;22 Drinks|food;2204 Wine|food;2208 Spirits|food
23 Animal feed|food;24 Tobacco|food;25 Salt, stone and cement|metal;26 Other ores|metal;2601 Iron ore|metal;2603 Copper ore|metal;2606 Aluminum ore|metal;27 Other fuels|fuel;2701 Coal|fuel;2709 Crude oil|fuel
2710 Gasoline and other fuels|fuel;2711 Natural gas|fuel;2716 Electricity|fuel;28 Chemicals|chem;29 Chemicals|chem;30 Medicines|med;31 Fertilizer|chem;32 Paints and dyes|chem;33 Perfume and cosmetics|chem
34 Soap and cleaning products|chem;35 Chemicals|chem;36 Chemicals|chem;37 Chemicals|chem;38 Chemicals|chem;39 Plastics|chem;40 Rubber and tires|chem;4001 Natural rubber|food;41 Leather|cloth
42 Leather bags|cloth;43 Fur|cloth;44 Wood|home;4403 Wood|food;45 Cork|home;46 Baskets|home;47 Wood pulp|home;48 Paper|home;49 Books and print|home;50 Cloth and yarn|cloth;51 Cloth and yarn|cloth
52 Cloth and yarn|cloth;5201 Raw cotton|food;53 Cloth and yarn|cloth;54 Cloth and yarn|cloth;55 Cloth and yarn|cloth;56 Cloth and yarn|cloth;57 Carpets|cloth;58 Cloth and yarn|cloth;59 Cloth and yarn|cloth
60 Cloth and yarn|cloth;61 Clothes|cloth;62 Clothes|cloth;63 Bedding and other textiles|cloth;64 Shoes|cloth;65 Hats|cloth;66 Umbrellas|home;67 Wigs and feathers|home;68 Stone and cement goods|home
69 Ceramics|home;70 Glass|home;71 Jewelry and precious metals|gem;7102 Diamonds|gem;7108 Gold|gem;7110 Platinum metals|gem;72 Steel|metal;73 Steel goods|home;74 Copper|metal;75 Nickel|metal
76 Aluminum|metal;78 Lead|metal;79 Zinc|metal;80 Tin|metal;81 Rare metals|metal;82 Tools and cutlery|home;83 Metal goods|home;84 Machines|mach;8411 Jet engines and turbines|mach;8471 Computers|elec
8473 Computer parts|elec;8486 Machines that make chips|mach;85 Electrical equipment|elec;8507 Batteries|elec;8517 Phones and network gear|elec;8528 Screens and TVs|elec;8541 Solar panels and diodes|elec
8542 Computer chips|elec;8544 Cables|elec;86 Trains|cars;87 Other vehicles|cars;8703 Cars|cars;8704 Trucks|cars;8708 Car parts|cars;88 Aircraft|cars;89 Ships|cars;90 Medical and precision instruments|mach
91 Watches|home;92 Musical instruments|home;93 Weapons|home;94 Furniture and lamps|home;95 Toys and sports goods|home;96 Small household goods|home;97 Art and antiques|home;98 Not classified|other;99 Not classified|other
"""
KIND = {}
for x in KINDS.replace("\n", ";").split(";"):
    if x:
        c, r = x.split(" ", 1)
        KIND[c] = tuple(r.split("|"))


def kind(code):
    return KIND.get(code[:4]) or KIND.get(code[:2]) or ("Not classified", "other")


# ---------------------------------------------------------------- trade flows
def trade():
    z = zipfile.ZipFile(os.path.join(SRC, "baci", "BACI_HS22_V202601.zip"))
    cc = pd.read_csv(z.open("country_codes_V202601.csv"))
    iso = {r.country_code: {"S19": "TWN", "XKX": "XKS"}.get(r.country_iso3, r.country_iso3) for r in cc.itertuples()}
    names = {iso[r.country_code]: r.country_name for r in cc.itertuples()}
    ys = [n for n in z.namelist() if n.startswith("BACI_HS22_Y")]
    last = max(ys)
    year = int(last[len("BACI_HS22_Y"):][:4])
    d = pd.read_csv(z.open(last), usecols=["i", "j", "k", "v"], dtype={"i": "int32", "j": "int32", "k": str, "v": "float64"})
    d["k"] = d["k"].str.zfill(6)
    d["i"], d["j"] = d["i"].map(iso), d["j"].map(iso)
    d = d[d["i"].notna() & d["j"].notna() & (d["i"] != d["j"])]
    print("trade %d: %.1f trillion US$, %d flows" % (year, d.v.sum() / 1e9, len(d)))
    return d, names, year


# ---------------------------------------------------------------- the sea
R = 6371.0


def km(a, b):
    x1, y1, x2, y2 = map(math.radians, (*a, *b))
    return 2 * R * math.asin(min(1, math.sqrt(math.sin((y2 - y1) / 2) ** 2 + math.cos(y1) * math.cos(y2) * math.sin((x2 - x1) / 2) ** 2)))


PASS = [("ormuz", "Strait of Hormuz", [56.5, 26.4]), ("babalmandab", "Bab el-Mandeb", [43.4, 12.6]), ("suez", "Suez Canal", [32.4, 30.5]), ("malacca", "Strait of Malacca", [100.8, 2.9]),
        ("taiwan", "Taiwan Strait", [119.4, 24.4]), ("panama", "Panama Canal", [-79.7, 9.1]), ("gibraltar", "Strait of Gibraltar", [-5.6, 35.95]), ("bosporus", "Bosporus", [29.1, 41.1]),
        ("danish", "Danish Straits", [11.0, 55.5]), ("south_africa", "Cape of Good Hope", [18.4, -35.2]), ("channel", "English Channel", [1.4, 51.0])]
PI = {p[0]: i for i, p in enumerate(PASS)}


def simplify(pts, tol):
    if len(pts) < 3:
        return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    L = math.hypot(x2 - x1, y2 - y1) or 1e-9
    best, at = 0, 0
    for i in range(1, len(pts) - 1):
        x, y = pts[i]
        e = abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / L if L > 1e-6 else math.hypot(x - x1, y - y1)
        if e > best:
            best, at = e, i
    return simplify(pts[:at + 1], tol)[:-1] + simplify(pts[at:], tol) if best > tol else [pts[0], pts[-1]]


class Sea:
    def __init__(s):
        fs = json.load(open(os.path.join(SRC, "sea", "marnet_searoute.geojson")))["features"]
        key = lambda p: (round((p[0] + 180) % 360 - 180, 3), round(p[1], 3))
        adj, tag = defaultdict(dict), {}
        for f in fs:
            p = f["properties"].get("passage")
            if p in ("northwest", "don-volga"):
                continue
            g = f["geometry"]
            for line in (g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]):
                L = [key(c) for c in line]
                for a, b in zip(L, L[1:]):
                    if a != b:
                        adj[a][b] = adj[b][a] = km(a, b)
                        if p in PI:
                            tag[a, b] = tag[b, a] = PI[p]
        # runs of points with no branch become one edge
        ends = {n for n in adj if len(adj[n]) != 2}
        s.nodes, s.ix, s.edges, seen = [], {}, [], set()
        def node(n):
            if n not in s.ix:
                s.ix[n] = len(s.nodes); s.nodes.append(n)
            return s.ix[n]
        for a in ends:
            for b in adj[a]:
                if (a, b) in seen:
                    continue
                run, prev, cur = [a], a, b
                while True:
                    run.append(cur)
                    if cur in ends:
                        break
                    prev, cur = cur, next(x for x in adj[cur] if x != prev)
                for x, y in zip(run, run[1:]):
                    seen.add((x, y)); seen.add((y, x))
                if run[0] != run[-1]:
                    t = {tag[e] for e in zip(run, run[1:]) if e in tag}
                    s.edges.append([node(run[0]), node(run[-1]), sum(adj[x][y] for x, y in zip(run, run[1:])), t, run])
        # straits the source does not name: any edge that crosses a line
        for e in s.edges:
            for a, b in zip(e[4], e[4][1:]):
                if abs(a[0] - b[0]) > 180:
                    continue
                def cross(x0, y0, x1, y1):      # does a-b cross this gate?
                    o = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
                    g, h = (x0, y0), (x1, y1)
                    return o(a, b, g) * o(a, b, h) < 0 and o(g, h, a) * o(g, h, b) < 0
                if cross(117.9, 24.5, 120.9, 24.3): e[3].add(PI["taiwan"])
                if cross(8.5, 56.0, 13.4, 55.4) or cross(9.2, 54.4, 10.2, 54.2): e[3].add(PI["danish"])
                if cross(1.6, 50.7, 1.1, 51.3): e[3].add(PI["channel"])
                if cross(18.4, -33.9, 18.4, -60): e[3].add(PI["south_africa"])
                if cross(56.4, 27.3, 56.3, 25.9): e[3].add(PI["ormuz"])
                if cross(42.9, 12.6, 43.6, 12.6): e[3].add(PI["babalmandab"])
        # only the main connected part
        n = len(s.nodes)
        print("sea: %d nodes, %d edges" % (n, len(s.edges)))
        s.graph()
        dist = dijkstra(s.g, indices=[s.near((-40, 35))[0]])[0]
        print("  unreachable nodes: %d" % np.isinf(dist).sum())
        s.ok = ~np.isinf(dist)
        s.port = {}
        far = []
        for iso, ps in PORTS.items():
            for name, x, y in ps:
                i, d = s.near((x, y))
                s.port.setdefault(iso, []).append((name, x, y, i, d))
                if d > 160:
                    far.append("%s %s %.0f km" % (iso, name, d))
        print("  ports far from a lane: " + "; ".join(far))
        for iso, g in GATE.items():
            c, name = g.split(":"); name = name.replace("_", " ")
            s.port[iso] = [p for p in s.port[c] if p[0] == name]
            assert s.port[iso], g

    def graph(s):
        n = len(s.nodes); best = {}
        for k, (a, b, w, *_) in enumerate(s.edges):
            if w < best.get((a, b), (9e9,))[0]:
                best[a, b] = best[b, a] = (w, k)
        s.best = best
        r, c = zip(*best)
        s.g = csr_matrix(([v[0] for v in best.values()], (r, c)), (n, n))

    def near(s, p):
        ok = getattr(s, "ok", None)
        b = min((i for i in range(len(s.nodes)) if ok is None or ok[i]), key=lambda i: km(p, s.nodes[i]))
        return b, km(p, s.nodes[b])

    def solve(s):
        src = sorted({p[3] for ps in s.port.values() for p in ps})
        s.row = {n: i for i, n in enumerate(src)}
        s.D, s.P = dijkstra(s.g, indices=src, return_predecessors=True)

    def route(s, a, b, only=None):
        """(km, straits passed) of the shortest way by sea between two countries"""
        if a not in s.port or b not in s.port:
            return None
        d, p, q = min((s.D[s.row[p[3]], q[3]] + p[4] + q[4], i, j) for i, p in enumerate(s.port[a]) if not only or p[0] in only for j, q in enumerate(s.port[b]))
        p, q = s.port[a][p], s.port[b][q]
        t, cur = set(), q[3]
        while cur != p[3]:
            prev = s.P[s.row[p[3]], cur]
            if prev < 0:
                return None
            t |= s.edges[s.best[prev, cur][1]][3]
            cur = prev
        return d, t, p[0], q[0]


# ---------------------------------------------------------------- who can trade over land
NOT_LAND = {frozenset(x.split("-")) for x in "FRA-BRA FRA-SUR IDN-MYS IDN-PNG IDN-TLS MYS-BRN ESP-MAR GBR-IRL KOR-PRK SAU-YEM".split()}
EUROPE = set("ALB AUT BEL BGR BIH BLR CHE CZE DEU DNK ESP EST FRA GBR GRC HRV HUN ITA LTU LUX LVA MDA MKD MNE NLD POL PRT ROU SRB SVK SVN SWE UKR XKS TUR".split())
NAM = {"USA", "CAN", "MEX"}


def borders():
    at = defaultdict(set)
    for f in GEO:
        g = f["geometry"]
        for p in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]):
            for x, y in p[0]:
                at[round(x, 2), round(y, 2)].add(f["id"])
    n = Counter(frozenset((a, b)) for s in at.values() for a in s for b in s if a < b)
    return {k for k, v in n.items() if v >= 2} - NOT_LAND


def main():
    d, names, year = trade()
    sea = Sea(); sea.solve()
    hub = {}
    for iso in APP:
        cs = (PLACES.get(iso) or {}).get("cities") or []
        if cs:
            c = max(cs, key=lambda c: c[3] or 0); hub[iso] = [round(c[1], 2), round(c[2], 2)]
    hub["CHN"] = [121.47, 31.23]        # Shanghai; Chongqing counts a province as a city
    for iso, ps in PORTS.items():
        hub.setdefault(iso, [ps[0][1], ps[0][2]])
    B = borders()
    def by_land(a, b):
        if frozenset((a, b)) in B or (a in NAM and b in NAM):
            return True
        return a in EUROPE and b in EUROPE and a in hub and b in hub and km(hub[a], hub[b]) < 1500
    known = set(hub)

    pair_cache = {}
    for g, m in ONLY.items():
        for iso, ps in m.items():
            assert g in {x[0] for x in GOODS} and all(p in [q[0] for q in sea.port[iso]] for p in ps), (g, iso, ps)
    def sea_route(g, a, b):
        o = tuple(ONLY.get(g, {}).get(a, ()))
        if (a, b, o) not in pair_cache:
            pair_cache[a, b, o] = sea.route(a, b, o)
        return pair_cache[a, b, o]

    goods = []
    pairs = d.groupby(["i", "j", "k"], as_index=False).v.sum()
    for gid, n, grp, codes, mode in GOODS:
        m = pairs if codes == [""] else pairs[pairs.k.str.startswith(tuple(codes))]
        f = m.groupby(["i", "j"], as_index=False).v.sum().sort_values("v", ascending=False)
        tot = f.v.sum()
        f = f[f.i.isin(known) & f.j.isin(known)]
        keep, ne, ni, rest = [], Counter(), Counter(), tot * 2e-5
        through = np.zeros(len(PASS)); by_sea = 0
        for q, (a, b, v) in enumerate(zip(f.i, f.j, f.v)):
            if q < 110 or ((ne[a] < 3 or ni[b] < 3) and v > max(rest, 1000)):
                keep.append([a, b, max(1, round(v / 1000))])
            ne[a] += 1; ni[b] += 1
            if mode == "sea" and not by_land(a, b) and v > tot * 1e-6:
                r = sea_route(gid, a, b)
                if r:
                    by_sea += v
                    for t in r[1]:
                        through[t] += v
        sellers = m.groupby("i").v.sum().sort_values(ascending=False)
        buyers = m.groupby("j").v.sum().sort_values(ascending=False)
        top = lambda s: [[k, round(100 * v / tot, 1)] for k, v in s.head(6).items()]
        goods.append({"id": gid, "n": n, "g": grp, "m": mode, "v": round(tot / 1000), "f": keep, "s": top(sellers), "b": top(buyers),
                      "p": {str(i): round(100 * x / tot) for i, x in enumerate(through) if x / tot >= .01} if mode == "sea" else {}})
        print("  %-9s $%6.0f bn, %3d flows kept (%.0f%%), by sea %.0f%%, sellers %s%s" % (gid, tot / 1e6, len(keep), 100 * sum(k[2] for k in keep) * 1000 / tot, 100 * by_sea / tot,
              " ".join("%s %.0f" % tuple(x) for x in top(sellers)[:4]), " | " + ", ".join("%s %d" % (PASS[int(i)][1], x) for i, x in goods[-1]["p"].items()) if goods[-1]["p"] else ""))
    used = sorted({c for g in goods for f in g["f"] for c in f[:2]} | {c for g in goods for c, _ in g["s"] + g["b"]})
    nm = {"KOR": "South Korea", "HKG": "Hong Kong", "TWN": "Taiwan", "VNM": "Vietnam", "MAC": "Macau"}
    extra = {k: nm.get(k, names.get(k, k)) for k in used if k not in APP}
    dump("trade.json", {"year": year, "goods": goods, "pass": [[p[1], p[2]] for p in PASS], "names": extra,
                        "src": "CEPII BACI %d, Etalab 2.0" % year, "url": "https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37"})

    # the network, thinned out; one lane crossing the date line is cut there by the drawing code
    E = [[a, b, round(w), [[round(x, 2), round(y, 2)] for x, y in unwrap(run)][1:-1]] for a, b, w, _, run in sea.edges]
    for e, (a, b, w, t, run) in zip(E, sea.edges):
        if t:
            e.append(sorted(t))
    dump("sea.json", {"n": [[round(x, 2), round(y, 2)] for x, y in sea.nodes], "e": E,
                      "ports": {i: [[p[0], p[1], p[2], p[3], round(p[4])] for p in ps] for i, ps in sea.port.items()}, "gate": sorted(GATE), "only": ONLY, "hub": hub,
                      "land": sorted("-".join(sorted(x)) for x in {frozenset((a, b)) for a in known for b in known if a < b and by_land(a, b)})})

    # ---- what each country sells and buys
    codes = {k: kind(k) for k in d.k.unique()}
    d["kn"], d["sec"] = d.k.map(lambda k: codes[k][0]), d.k.map(lambda k: codes[k][1])
    out, main_v, main_t, made_v, made_t, share = {}, {}, {}, {}, {}, {}
    made_mask = d.sec.isin(MADE)
    SN = {s[0]: s[1] for s in SECTORS}
    for iso in APP:
        x, m = d[d.i == iso], d[d.j == iso]
        tx, tm = x.v.sum(), m.v.sum()
        if tx < 1000:
            continue
        pc = lambda s, t, n=6: [[k, round(100 * v / t, 1)] for k, v in s.sort_values(ascending=False).items() if k != "Not classified" and v / t >= .004][:n]
        mk = x[made_mask.loc[x.index]]
        out[iso] = {"x": round(tx / 1000), "m": round(tm / 1000), "sell": pc(x.groupby("kn").v.sum(), tx), "buy": pc(m.groupby("kn").v.sum(), tm) if tm else [], "to": pc(x.groupby("j").v.sum(), tx, 5),
                    "from": pc(m.groupby("i").v.sum(), tm, 5) if tm else [], "made": pc(mk.groupby("kn").v.sum(), tx, 5)}
        s = x.groupby("sec").v.sum().drop("other", errors="ignore").sort_values(ascending=False)
        main_v[iso] = s.index[0]; main_t[iso] = ", ".join("%s %.0f%%" % tuple(q) for q in out[iso]["sell"][:3])
        ms = mk.groupby("sec").v.sum().sort_values(ascending=False)
        if len(ms):
            made_v[iso] = ms.index[0]; made_t[iso] = ", ".join("%s %.0f%%" % tuple(q) if q[1] >= 1 else "%s under 1%%" % q[0] for q in out[iso]["made"][:3])
            share[iso] = round(100 * mk.v.sum() / tx, 1)
    cats = [{"k": a, "n": b, "c": c} for a, b, c in SECTORS if a != "other"]
    src = {"src": "CEPII BACI", "url": "https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37", "year": str(year), "g0": "Trade and industry", "better": None}
    L = [dict(id="sells", n="What it sells abroad most", unit="", fmt="cat", scale="cat", cats=cats, v=main_v, t=main_t, note="Goods only, by value. Services such as tourism and banking are not counted", **src),
         dict(id="makes", n="What it manufactures most", unit="", fmt="cat", scale="cat", cats=[c for c in cats if c["k"] in MADE], v=made_v, t=made_t,
              note="Judged by manufactured goods sold abroad, as no source counts all production. Percentages are of all its exports", **src),
         dict(id="madeshare", n="Exports that are manufactured", unit="%", fmt="pct", scale="seq", lo=0, hi=95, log=False, v=share, note="Share of goods sold abroad, by value", **src)]
    # what it sells minus what it buys, in food and in fuel; and whether the US or China is the bigger partner
    food, fuel, dep, pal, palt = {}, {}, {}, {}, {}
    for iso, o in out.items():
        x, m = d[d.i == iso], d[d.j == iso]
        for sec, V in (("food", food), ("fuel", fuel)):
            a, b = x.v[x.sec == sec].sum(), m.v[m.sec == sec].sum()
            if a + b > 1000:
                V[iso] = round(100 * (a - b) / (a + b))
        dep[iso] = round(100 * max(s for _, s in o["sell"]), 1) / 100 if o["sell"] else 0
        u, c = (x.v[x.j == z].sum() + m.v[m.i == z].sum() for z in ("USA", "CHN"))
        if iso in ("USA", "CHN") or u + c < 1000:
            continue
        pal[iso] = "c2" if c > 2 * u else "c1" if c > u else "u1" if u < 2 * c else "u2"
        palt[iso] = "China %.0f%%, United States %.0f%% of its trade" % (100 * c / (x.v.sum() + m.v.sum()), 100 * u / (x.v.sum() + m.v.sum()))
    bal = dict(fmt="bal", scale="div", lo=-100, hi=100, log=False, unit="")
    S2 = dict(src, better="hi")
    L += [dict(id="foodnet", n="Feeds others or buys food", v=food, words=["buys it all", "sells it all"], note="Food sold abroad against food bought, by value", **bal, **S2),
          dict(id="fuelnet", n="Sells or buys energy", v=fuel, words=["buys it all", "sells it all"], note="Oil, gas, coal and power sold abroad against what is bought, by value", **bal, **S2),
          dict(id="onegood", n="Reliance on one product", unit="%", fmt="pct", scale="seq", lo=5, hi=80, log=False, v=dep, t=main_t, note="The biggest export as a share of all exports. High means a price fall hurts", **dict(src, better="lo")),
          dict(id="uscn", n="Trades more with China or the US", unit="", fmt="cat", scale="cat", v=pal, t=palt, note="Goods sold and bought together",
               cats=[{"k": "c2", "n": "China, by twice or more", "c": "#c8413b"}, {"k": "c1", "n": "China", "c": "#e8a08f"}, {"k": "u1", "n": "United States", "c": "#8fb8e8"}, {"k": "u2", "n": "United States, by twice or more", "c": "#2f6fc0"}], **src)]
    print("  bigger partner:", Counter(pal.values()))
    fl = flights(hub)
    L.append(dict(id="links", n="Countries with a direct flight", unit="", fmt="int", scale="seq", lo=3, hi=110, log=False, v=fl, better="hi", src="OpenFlights (ODbL)", url="https://openflights.org/data.php", year="2014",
                  note="Countries and territories reached without a stop", g0="Trade and industry"))
    for iso in "USA CHN DEU SAU AUS BGD CHE COD TWN".split():
        print(" ", iso, main_v[iso], "|", main_t[iso], "|", made_v[iso], "|", made_t[iso], "|", out[iso]["to"][:3])
    print("  main export sector:", Counter(SN[v] for v in main_v.values()).most_common())
    dump("goods.json", {"year": year, "c": out, "lenses": L, "names": {k: nm.get(k, names.get(k, k)) for k in {p for c in out.values() for p, _ in c["to"] + c["from"]} if k not in APP}})


def unwrap(run):
    """longitudes that never jump, so the thinning works across the date line; put back into -180..180 after"""
    L = [run[0]]
    for x, y in run[1:]:
        px = L[-1][0]
        while x - px > 180: x -= 360
        while px - x > 180: x += 360
        L.append((x, y))
    return [((x + 180) % 360 - 180, y) for x, y in simplify(L, .06)]


# ---------------------------------------------------------------- flights
def flights(hub):
    alias = {"United States": "USA", "China": "CHN", "Netherlands": "NLD", "Congo (Kinshasa)": "COD", "Congo (Brazzaville)": "COG", "Cote d'Ivoire": "CIV", "Burma": "MMR", "Myanmar": "MMR", "Czech Republic": "CZE", "Macedonia": "MKD", "Swaziland": "SWZ",
             "East Timor": "TLS", "Kosovo": "XKS", "Hong Kong": "HKG", "Macau": "MAC", "Palestine": "PSE", "West Bank": "PSE", "Gambia": "GMB", "Bahamas": "BHS", "Korea": "KOR"}
    name = {c["n"]: i for i, c in APP.items()}
    ap, miss = {}, Counter()
    for r in csv.reader(open(os.path.join(SRC, "fly", "airports.dat"), encoding="utf-8")):
        iso = alias.get(r[3]) or name.get(r[3])
        if not iso:
            miss[r[3]] += 1
        ap[r[0]] = [r[4], r[2], iso or "~" + r[3], round(float(r[7]), 2), round(float(r[6]), 2)]
    link = defaultdict(set)
    for r in csv.reader(open(os.path.join(SRC, "fly", "routes.dat"), encoding="utf-8")):
        a, b = ap.get(r[3]), ap.get(r[5])
        if a and b and r[7] == "0" and r[6] != "Y" and a[2] != b[2]:
            link[tuple(sorted((r[3], r[5])))].add(r[0])
    L = sorted(link.items(), key=lambda q: -len(q[1]))
    ids, A = {}, []
    def ix(i):
        if i not in ids:
            ids[i] = len(A); A.append(ap[i])
        return ids[i]
    links = [[ix(a), ix(b), len(s)] for (a, b), s in L]
    print("flights: %d airports, %d direct international links; countries only in the flight data: %s" % (len(A), len(links), ", ".join(sorted({a[2][1:] for a in A if a[2][0] == "~"}))))
    to = defaultdict(set)
    for a, b, _ in links:
        to[A[a][2]].add(A[b][2]); to[A[b][2]].add(A[a][2])
    print("  most connected:", sorted(((len(v), k) for k, v in to.items()), reverse=True)[:8])
    dump("flights.json", {"year": "June 2014", "a": A, "l": links, "src": "OpenFlights (ODbL)", "url": "https://openflights.org/data.php"})
    return {k: len(v) for k, v in to.items() if k in APP}


if __name__ == "__main__":
    main()
