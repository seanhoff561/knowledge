"""Countries for the globe: click a country to see its key facts.

Writes
  data/geo/countries.json  country outlines (Natural Earth 1:110m, via the world-atlas package), id = ISO alpha-3
  data/countries.json      facts per country: capital, population, area, GDP, form of government, head of
                           state and of government, languages, currency, life expectancy, inequality,
                           quality of life, and a two-sentence summary
Facts come from Wikidata (CC0) and Wikipedia (CC BY-SA 4.0). The Human Development Index and World
Happiness Report scores, where present, come from data/places-qol.json (the official tables), which
win over Wikidata's copies.
Run:  python tools/build_countries.py
"""
import json
import os
import re
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_graph import get, DATA, CACHE  # noqa: E402

ATLAS = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json"
NO_ID = {"Kosovo": "Q1246", "Somaliland": "Q34754", "N. Cyprus": "Q23681"}   # outlines in the atlas without an ISO number
HEADS = "https://en.wikipedia.org/w/index.php?title=List_of_current_heads_of_state_and_government&action=raw"
# Wikidata's form-of-government values are uneven for some large countries; these read better
GOV = {"USA": ["federal presidential republic"], "CHN": ["one-party socialist republic"], "IND": ["federal parliamentary republic"],
       "GBR": ["parliamentary constitutional monarchy"], "JPN": ["parliamentary constitutional monarchy"], "FRA": ["semi-presidential republic"],
       "MEX": ["federal presidential republic"], "BRA": ["federal presidential republic"], "IDN": ["presidential republic"],
       "COL": ["presidential republic"], "KEN": ["presidential republic"], "TZA": ["presidential republic"], "RUS": ["federal semi-presidential republic"],
       "CAN": ["federal parliamentary constitutional monarchy"], "AUS": ["federal parliamentary constitutional monarchy"], "KOR": ["presidential republic"]}
AREA = {"BIH": 51197}        # Wikidata gave 10 km² in December 2026
LANG = {"USA": ["English"]}   # English was made the official language by executive order in March 2025; Wikidata lists only state-level ones


def drop_templates(t, names=("efn", "refn", "sfn", "cite", "Collapsible list")):
    """Remove {{efn ...}} and similar templates, whose text may hold nested braces and links."""
    out, i = [], 0
    while i < len(t):
        if t.startswith("{{", i) and any(t[i + 2:i + 2 + len(n)].lower() == n.lower() for n in names):
            depth = 0
            while i < len(t):
                if t.startswith("{{", i):
                    depth += 1; i += 2
                elif t.startswith("}}", i):
                    depth -= 1; i += 2
                    if depth == 0:
                        break
                else:
                    i += 1
            continue
        out.append(t[i]); i += 1
    return "".join(out)


def unwiki(t):
    t = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", t)
    t = re.sub(r"\{\{[^{}|]*\|", "", t).replace("}}", "").replace("{{", "")
    t = re.sub(r"'{2,}", "", t)
    return " ".join(t.split()).strip(" |")


def heads():
    """Current leaders from Wikipedia's list of heads of state and government, which editors keep up to date within hours.
    Returns, per country, up to three [role, name] pairs in the list's order (head of state first)."""
    raw = get(HEADS) or ""
    raw = re.sub(r"<!--.*?-->", "", raw, flags=re.S)
    raw = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", raw, flags=re.S)
    raw = drop_templates(raw)
    out, name = {}, None
    for row in raw.split("\n|-"):
        m = re.search(r"\{\{flag(?:country)?\|([^}|]+)", row)
        if m and 'scope="row"' in row:
            name = m.group(1).strip()
            out[name] = []
        if not name:
            continue
        for line in row.split("\n"):
            if line.startswith("!") or re.search(r"Representative|Governor[- ]General|Administrator", line):
                continue
            for c in re.findall(r"\[\[[^\]]+\]\][^\[\]{}|]*?–\s*(?:\[\[[^\]]+\]\]|[^|{}\n]+)", line):
                c = unwiki(c)
                if "–" in c:
                    role, who = [x.strip() for x in c.split("–", 1)]
                    if role and who and len(who) < 60 and [role, who] not in out[name]:
                        out[name].append([role, who])
    res = {n: v[:3] for n, v in out.items() if v}
    print(f"  leaders for {len(res)} countries")
    return res


def cached(name, fn):
    p = os.path.join(CACHE, name)
    if os.path.exists(p):
        return json.load(open(p, encoding="utf-8"))
    v = fn()
    json.dump(v, open(p, "w", encoding="utf-8"))
    return v


def topo_to_geo(topo):
    """Decode a TopoJSON object of countries into GeoJSON features."""
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append([round(x * sx + tx, 3), round(y * sy + ty, 3)])
        arcs.append(pts)

    def ring(ix):
        out = []
        for i in ix:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            out.extend(a if not out else a[1:])
        return out

    feats = []
    for g in topo["objects"]["countries"]["geometries"]:
        if g["type"] == "Polygon":
            coords = [ring(r) for r in g["arcs"]]
        elif g["type"] == "MultiPolygon":
            coords = [[ring(r) for r in poly] for poly in g["arcs"]]
        else:
            continue
        feats.append({"type": "Feature", "id": g.get("id"), "properties": {"name": g["properties"]["name"]}, "geometry": {"type": g["type"], "coordinates": coords}})
    return feats


def sparql(q):
    r = get("https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(q))
    return json.loads(r)["results"]["bindings"]


def entities(ids, props="claims|sitelinks|labels", name="countries-wd.json"):
    p = os.path.join(CACHE, name)
    cache = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}
    todo = [q for q in ids if q not in cache]
    for i in range(0, len(todo), 50):
        r = get("https://www.wikidata.org/w/api.php", data={"action": "wbgetentities", "format": "json", "ids": "|".join(todo[i:i + 50]),
                                                             "props": props, "languages": "en", "sitefilter": "enwiki"}, pace=0.5)
        for q, e in json.loads(r).get("entities", {}).items():
            cache[q] = e
        json.dump(cache, open(p, "w", encoding="utf-8"))
        print(f"  wikidata {min(i + 50, len(todo))}/{len(todo)}")
    return cache


def stmts(e, p):
    return [c for c in e.get("claims", {}).get(p, []) if c.get("rank") != "deprecated" and c["mainsnak"].get("datavalue")]


def qual_time(c, p):
    q = c.get("qualifiers", {}).get(p)
    if q and q[0].get("datavalue"):
        return q[0]["datavalue"]["value"]["time"][1:5]
    return None


def best(e, p, unit=None):
    """The current value: preferred rank, else the latest by 'point in time' (P585)."""
    cs = stmts(e, p)
    if unit:
        cs = [c for c in cs if c["mainsnak"]["datavalue"]["value"].get("unit", "").endswith("/" + unit)]
    if not cs:
        return None, None
    pref = [c for c in cs if c["rank"] == "preferred"]
    pool = pref or cs
    pool = sorted(pool, key=lambda c: qual_time(c, "P585") or "0000")
    c = pool[-1]
    return c["mainsnak"]["datavalue"]["value"], qual_time(c, "P585")


def current_items(e, p):
    """Item values still in force: no end time (P582); preferred rank first."""
    cs = [c for c in stmts(e, p) if "P582" not in c.get("qualifiers", {})]
    pref = [c for c in cs if c["rank"] == "preferred"]
    return [c["mainsnak"]["datavalue"]["value"]["id"] for c in (pref or cs) if isinstance(c["mainsnak"]["datavalue"]["value"], dict) and "id" in c["mainsnak"]["datavalue"]["value"]]


def num(v):
    return float(v["amount"]) if v else None


def main():
    os.makedirs(CACHE, exist_ok=True)
    topo = cached("world-atlas-110m.json", lambda: json.loads(get(ATLAS)))
    feats = topo_to_geo(topo)
    # ISO numeric code -> Wikidata item, for current countries and territories
    rows = cached("countries-iso.json", lambda: sparql("SELECT ?item ?num WHERE { ?item wdt:P299 ?num . FILTER NOT EXISTS { ?item wdt:P576 ?end } }"))
    bynum = {}
    for r in rows:
        bynum.setdefault(r["num"]["value"], r["item"]["value"].rsplit("/", 1)[1])
    qid = {}
    for f in feats:
        q = bynum.get(f["id"]) if f["id"] else NO_ID.get(f["properties"]["name"])
        if q:
            qid[f["properties"]["name"]] = q
    missing = [f["properties"]["name"] for f in feats if f["properties"]["name"] not in qid]
    print(f"{len(feats)} outlines, {len(qid)} matched to Wikidata; unmatched: {missing}")
    E = entities(sorted(set(qid.values())))

    # labels for capitals, governments, leaders, languages, currencies, continents
    refs = set()
    qid = {k: v for k, v in qid.items() if v in E and "claims" in E[v]}
    for q in set(qid.values()):
        e = E[q]
        for p in ("P36", "P122", "P35", "P6", "P37", "P38", "P30"):
            refs.update(current_items(e, p))
    L = entities(sorted(refs), props="labels", name="countries-labels.json")
    lab = lambda q: L.get(q, {}).get("labels", {}).get("en", {}).get("value")

    # two-sentence summaries from Wikipedia
    wp = {q: E[q].get("sitelinks", {}).get("enwiki", {}).get("title") for q in set(qid.values())}
    sp = os.path.join(CACHE, "countries-wiki.json")
    summ = json.load(open(sp, encoding="utf-8")) if os.path.exists(sp) else {}
    titles = [t for t in wp.values() if t and t not in summ]
    for i in range(0, len(titles), 20):
        r = json.loads(get("https://en.wikipedia.org/w/api.php", data={"action": "query", "format": "json", "formatversion": 2, "prop": "extracts",
                                                                       "exintro": 1, "explaintext": 1, "exsentences": 2, "exlimit": 20, "titles": "|".join(titles[i:i + 20])}, pace=0.4))
        for pg in r["query"]["pages"]:
            summ[pg["title"]] = re.sub(r"\s*\([^()]*\)", "", pg.get("extract", "")).replace("  ", " ").strip()
        json.dump(summ, open(sp, "w", encoding="utf-8"))

    qol = {}
    qp = os.path.join(DATA, "places-qol.json")
    if os.path.exists(qp):
        Q = json.load(open(qp, encoding="utf-8"))
        qol = {c["iso"]: c for c in Q.get("countries", []) if c.get("iso")}
        qsrc = Q.get("sources", [])
    else:
        qsrc = []

    HD = heads()
    out, geo = {}, []
    for f in feats:
        name = f["properties"]["name"]
        q = qid.get(name)
        if not q:
            continue
        e = E[q]
        iso3 = (stmts(e, "P298") or [{}])[0].get("mainsnak", {}).get("datavalue", {}).get("value") or {"Q1246": "XKX"}.get(q, q)
        iso2 = (stmts(e, "P297") or [{}])[0].get("mainsnak", {}).get("datavalue", {}).get("value")
        pop, popy = best(e, "P1082")
        gdp, gdpy = best(e, "P2131", "Q4917")
        gpc, _ = best(e, "P2132", "Q4917")
        hdi, hdiy = best(e, "P1081")
        le, ley = best(e, "P2250")
        gini, giniy = best(e, "P1125")
        area, _ = best(e, "P2046")
        inc = (stmts(e, "P571") or [{}])[0].get("mainsnak", {}).get("datavalue", {}).get("value", {}).get("time")
        rec = {
            "n": e.get("labels", {}).get("en", {}).get("value", name), "q": q, "iso2": iso2, "wp": (wp.get(q) or "").replace(" ", "_"),
            "x": summ.get(wp.get(q), ""),
            "cap": [lab(x) for x in current_items(e, "P36") if lab(x)][:2],
            "cont": [lab(x) for x in current_items(e, "P30") if lab(x)][:2],
            "pop": num(pop), "popY": popy, "area": num(area),
            "gdp": num(gdp), "gdpY": gdpy, "gdppc": num(gpc),
            "gov": [lab(x) for x in current_items(e, "P122") if lab(x)][:4],
            "hos": [lab(x) for x in current_items(e, "P35") if lab(x)][:2],
            "hog": [lab(x) for x in current_items(e, "P6") if lab(x)][:2],
            "lang": [lab(x) for x in current_items(e, "P37") if lab(x)][:5],
            "cur": [lab(x) for x in current_items(e, "P38") if lab(x)][:2],
            "hdi": num(hdi), "hdiY": hdiy, "le": num(le), "leY": ley, "gini": num(gini), "giniY": giniy,
            "inc": inc[1:5].lstrip("0") if inc and inc[0] == "+" else None,
        }
        h = HD.get(rec["wp"].replace("_", " ")) or HD.get(rec["n"]) or HD.get(name)
        if h:   # the maintained list wins over Wikidata
            rec["lead"] = h
            rec.pop("hos", None)
            rec.pop("hog", None)
        if iso3 in AREA:
            rec["area"] = AREA[iso3]
        if iso3 in GOV:
            rec["gov"] = GOV[iso3]
        elif rec["gov"]:
            g = rec["gov"]
            spec = [x for x in g if x not in ("republic", "unitary state", "federation", "democratic republic", "constitutional republic", "representative democracy")]
            rec["gov"] = (spec or g)[:2]
        if iso3 in LANG:
            rec["lang"] = LANG[iso3]
        o = qol.get(iso3)
        if o:   # the official tables win
            for k_src, k_dst in (("hdi", "hdi"), ("hdi_rank", "hdiR"), ("whr", "whr"), ("whr_rank", "whrR"), ("le", "le"), ("gni", "gni")):
                if o.get(k_src) is not None:
                    rec[k_dst] = o[k_src]
            if o.get("hdi") is not None:
                rec["hdiY"] = "2025"
            if o.get("le") is not None:
                rec["leY"] = "2025"
            rec["qol"] = 1
        out[iso3] = {k: v for k, v in rec.items() if v not in (None, [], "")}
        f2 = {"type": "Feature", "id": iso3, "properties": {"n": rec["n"]}, "geometry": f["geometry"]}
        geo.append(f2)
    meta = {"credit": "Facts from Wikidata (CC0) and Wikipedia (CC BY-SA 4.0); leaders from Wikipedia's list of current heads of state and government; outlines from Natural Earth.", "qolSources": qsrc,
            "built": __import__("datetime").date.today().isoformat(),
            "hdiN": sum(1 for c in qol.values() if c.get("hdi") is not None), "whrN": sum(1 for c in qol.values() if c.get("whr") is not None)}
    json.dump({"meta": meta, "c": out}, open(os.path.join(DATA, "countries.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    json.dump({"type": "FeatureCollection", "features": geo}, open(os.path.join(DATA, "geo", "countries.json"), "w", encoding="utf-8"), separators=(",", ":"))
    print(f"wrote {len(out)} countries; quality-of-life tables joined for {sum(1 for c in out.values() if c.get('qol'))}")


if __name__ == "__main__":
    main()
