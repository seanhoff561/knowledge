"""The knowledge graph for the Explore view: important topics on Grokipedia and the links between them.

Topics: Wikipedia's 1,000 Level 3 vital articles, the Level 4 vital articles on people and
technology, and every Grokipedia page the app already links to (glossary, timeline
moments and pins, life). For each topic it
  - reads its Grokipedia page and keeps the links to other topics in the set (the connections),
  - asks Wikidata what it is, when it was (birth and death, start and end, invention), and where.
Then it lays the graph out so topics cluster by category and by their links.

Writes data/graph.json. Page links are cached in tools/cache/ so a re-run only fetches new topics.
Run:  python tools/build_graph.py      (takes a while the first time)
"""
import glob
import html
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
CACHE = os.path.join(HERE, "cache")
UA = {"User-Agent": "knowledge-app (open-source educational graph; github.com/seanryanhoffman/knowledge)"}

CATS = [  # id, name, colour
    ("people", "People", "#e8b04a"),
    ("tech", "Technology", "#5fb3d9"),
    ("science", "Science & maths", "#8f8ff0"),
    ("life", "Life & health", "#6cc48a"),
    ("places", "Places", "#d98a5f"),
    ("history", "History & events", "#e06c75"),
    ("ideas", "Philosophy & religion", "#c58fd9"),
    ("society", "Society & economy", "#9aa7b8"),
    ("arts", "Arts & culture", "#e889b5"),
]


def get(url, tries=6, data=None, pace=0):
    if pace:
        time.sleep(pace)  # Wikimedia asks for unhurried, one-at-a-time requests
    for i in range(tries):
        try:
            body = urllib.parse.urlencode(data).encode() if data else None
            return urllib.request.urlopen(urllib.request.Request(url, data=body, headers=UA), timeout=90).read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code == 429 or e.code >= 500:
                wait = e.headers.get("Retry-After")
                time.sleep(int(wait) if wait and wait.isdigit() else 20 * (i + 1))
                continue
            raise
        except Exception:
            time.sleep(3 * (i + 1))
    return None


def slug(t):
    t = html.unescape(urllib.parse.unquote(t)).strip().replace(" ", "_")
    return t[:1].upper() + t[1:]


# ---------------- topics ----------------
def vital(page, top_override=None):
    w = json.loads(get("https://en.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&prop=wikitext&page=" + urllib.parse.quote(page), pace=1.0))["parse"]["wikitext"]
    out, top, sub = [], top_override, ""
    for line in w.splitlines():
        m = re.match(r"^(=+)\s*(.*?)\s*=+\s*$", line)
        if m:
            lvl = len(m.group(1))
            if lvl == 2 and not top_override:
                top, sub = m.group(2), ""
            elif lvl >= 3 if not top_override else lvl >= 2:
                sub = m.group(2) if (lvl == 3 or top_override) else sub
            continue
        if top and line.lstrip().startswith(("*", "#")):
            m = re.search(r"\[\[([^\]|#]+)", line)
            if m and ":" not in m.group(1):
                out.append((m.group(1), top, sub))
    return out


def vital_cat(top, sub):
    t, s = top.lower(), sub.lower()
    if t.startswith("people"):
        return "people"
    if t.startswith("history"):
        return "history"
    if t.startswith("geography"):
        return "places"
    if t.startswith("arts"):
        return "arts"
    if t.startswith("philosophy"):
        return "ideas"
    if t.startswith("everyday") or t.startswith("society"):
        return "society"
    if t.startswith("health") or t.startswith("biology"):
        return "life"
    if t.startswith("science"):
        return "life" if s.startswith(("biology", "specific organisms", "anatomy", "physiology", "animal", "plant")) else "science"
    if t.startswith("physical"):
        return "science"
    if t.startswith("technology"):
        return "tech"
    if t.startswith("mathematics"):
        return "science"
    return None


def app_topics():
    """Grokipedia pages the app already links to, with a hint of what they are and when they appear."""
    seen = {}

    def add(g, hint=None, when=None):
        k = slug(g)
        e = seen.setdefault(k, {"hint": None, "when": None, "app": True})
        if hint and not e["hint"]:
            e["hint"] = hint
        if when is not None and (e["when"] is None or when < e["when"]):
            e["when"] = when

    tdata = json.load(open(os.path.join(DATA, "time.json"), encoding="utf-8"))
    for s in tdata["stops"]:
        w = stop_T(s)
        if s.get("g"):
            add(s["g"], None, w)
        for p in s.get("pins", []):
            add(p["g"], p.get("k"), w)
    for e in json.load(open(os.path.join(DATA, "glossary.json"), encoding="utf-8")):
        add(e["g"])
    life = json.load(open(os.path.join(DATA, "life.json"), encoding="utf-8"))
    for e in (life if isinstance(life, list) else life.get("life", [])):
        if e.get("g"):
            add(e["g"], "life")
    return seen


def stop_T(s):  # years relative to 2026
    if s.get("pre"):
        return -1.38e10
    if "bb" in s:
        return -13.787e9 + s["bb"] / 3.15576e7
    if "ago" in s:
        return -s["ago"]
    if "yr" in s:
        return s["yr"] - 2026
    return s["ahead"]


# ---------------- Grokipedia links ----------------
LINK = re.compile(r'href="/page/([^"#?]+)')


def page_links(k):
    h = get("https://grokipedia.com/page/" + urllib.parse.quote(k, safe="_()',.-!"))
    if h is None:
        return None
    i = h.find('class="article-body"')
    body = h[i:] if i >= 0 else h
    return sorted({slug(x) for x in LINK.findall(body)} - {k})


# ---------------- Wikidata ----------------
def wd_ids(titles):
    out, canon = {}, {}
    for i in range(0, len(titles), 50):
        chunk = titles[i:i + 50]
        q = "|".join(t.replace("_", " ") for t in chunk)
        d = json.loads(get("https://en.wikipedia.org/w/api.php", pace=1.0, data={"action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "pageprops", "ppprop": "wikibase_item", "titles": q}))["query"]
        norm = {x["from"]: x["to"] for x in d.get("normalized", [])}
        red = {x["from"]: x["to"] for x in d.get("redirects", [])}
        byt = {p["title"]: p.get("pageprops", {}).get("wikibase_item") for p in d.get("pages", [])}
        for t in chunk:
            a = t.replace("_", " ")
            b = norm.get(a, a)
            c = red.get(b, b)
            if byt.get(c):
                out[t] = byt[c]
                canon[t] = c
    return out, canon


PROPS = ["P31", "P569", "P570", "P571", "P576", "P575", "P580", "P582", "P585", "P577", "P1619", "P625", "P279"]


def wd_entities(ids):
    ents = {}
    for i in range(0, len(ids), 50):
        chunk = ids[i:i + 50]
        d = json.loads(get("https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims|sitelinks&ids=" + "|".join(chunk), pace=1.0))
        for q, e in d.get("entities", {}).items():
            cl = e.get("claims", {})
            r = {"sl": len(e.get("sitelinks", {}))}
            for p in PROPS:
                vals = []
                for c in cl.get(p, []):
                    v = c.get("mainsnak", {}).get("datavalue", {}).get("value")
                    if v is None:
                        continue
                    if isinstance(v, dict) and "time" in v:
                        m = re.match(r"([+-]\d+)-", v["time"])
                        if m:
                            vals.append(int(m.group(1)))
                    elif isinstance(v, dict) and "latitude" in v:
                        vals.append([round(v["longitude"], 3), round(v["latitude"], 3)])
                    elif isinstance(v, dict) and "id" in v:
                        vals.append(v["id"])
                if vals:
                    r[p] = vals
            ents[q] = r
    return ents


def labels(ids):
    out = {}
    ids = sorted(ids)
    for i in range(0, len(ids), 50):
        d = json.loads(get("https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=en&ids=" + "|".join(ids[i:i + 50]), pace=1.0))
        for q, e in d.get("entities", {}).items():
            out[q] = e.get("labels", {}).get("en", {}).get("value", "")
    return out


RULES = [  # words in "instance of" labels -> category
    ("life", ["taxon", "species", "disease", "organism", "clade", "anatomical", "hormone", "syndrome", "medical", "symptom", "cell type", "biological", "gene", "protein"]),
    ("places", ["city", "country", "state", "province", "region", "continent", "river", "mountain", "lake", "sea", "ocean", "island", "desert", "capital", "town", "village", "archaeological site", "site", "cave", "national park", "geographic", "valley", "peninsula", "strait", "basin", "plateau", "municipality", "territory", "formation", "crater", "volcano", "glacier", "district", "observatory", "museum", "university", "building", "monument", "temple", "laboratory", "facility", "bay", "canal", "reef", "park"]),
    ("history", ["war", "battle", "revolution", "event", "historical period", "era", "empire", "dynasty", "civilization", "pandemic", "epidemic", "massacre", "genocide", "treaty", "conflict", "invasion", "expedition", "disaster", "extinction event", "historical country", "former country", "culture", "archaeological culture", "period", "age", "election", "attack", "crisis", "accident", "rebellion", "summit", "conference"]),
    ("tech", ["technology", "invention", "device", "machine", "tool", "vehicle", "weapon", "software", "programming", "computer", "aircraft", "spacecraft", "satellite", "engine", "material", "product", "model", "instrument", "telescope", "rocket", "reactor", "class of", "type of", "network", "protocol", "algorithm", "space probe", "space telescope", "launch", "mission", "system", "artificial", "robot", "chip", "vaccine", "drug"]),
    ("ideas", ["religion", "philosophy", "ideology", "belief", "school of thought", "religious", "theology", "philosophical", "doctrine", "mythology", "ethical", "moral"]),
    ("science", ["scientific", "theory", "physical", "chemical", "element", "astronomical", "galaxy", "star", "planet", "field of study", "academic discipline", "branch of", "mathematical", "phenomenon", "law", "quantity", "particle", "unit", "constant", "hypothesis", "concept", "moon", "nebula", "cosmolog", "geolog", "eon", "epoch"]),
    ("arts", ["work", "book", "painting", "film", "novel", "poem", "music", "song", "album", "literary", "art", "play", "sculpture", "genre", "style", "architectur", "language", "writing system", "television"]),
    ("society", ["organization", "company", "party", "business", "enterprise", "agency", "institution", "economic", "social", "political", "government", "law", "currency", "sport", "game", "food", "index", "intergovernmental", "foundation", "movement", "profession", "occupation", "policy", "program", "initiative"]),
]
HINT = {"people": "people", "tech": "tech", "life": "life", "place": "places", "event": "history", "idea": "ideas"}


def classify(p31_labels, hint):
    if any(x.lower() in ("human", "fictional human", "deity", "legendary figure") for x in p31_labels):
        return "people"
    text = " | ".join(p31_labels).lower()
    for cat, words in RULES:
        if any(w in text for w in words):
            return cat
    return HINT.get(hint) or "society"


# ---------------- layout ----------------
def layout(n, edges, cats, catix, deg):
    """Force layout in Node with d3-force (fast for thousands of points): links pull, points repel,
    and each category is pulled gently toward its own sector so categories form regions."""
    import subprocess
    import tempfile
    tmp = tempfile.mkdtemp()
    src, dst = os.path.join(tmp, "in.json"), os.path.join(tmp, "out.json")
    json.dump({"n": n, "nc": len(cats), "cat": catix, "deg": deg, "edges": [[a, b, w] for a, b, w in edges]}, open(src, "w"))
    subprocess.run(["node", os.path.join(HERE, "layout.js"), src, dst], check=True)
    return json.load(open(dst))


def main():
    os.makedirs(CACHE, exist_ok=True)
    topics = {}  # slug -> info
    print("Reading vital article lists ...")
    for t, top, sub in vital("Wikipedia:Vital articles/Level 3"):
        c = vital_cat(top, sub)
        if c:
            topics.setdefault(slug(t), {"vc": c, "v": 3})
    for page, c in [("Wikipedia:Vital articles/Level 4/People", "people"), ("Wikipedia:Vital articles/Level 4/Technology", "tech")]:
        for t, top, sub in vital(page, top_override=page):
            topics.setdefault(slug(t), {"vc": c, "v": 4})
    print(f"  {len(topics)} vital topics")
    for k, e in app_topics().items():
        topics.setdefault(k, {}).update(e)
    keys = sorted(topics)
    print(f"  {len(keys)} topics in all")

    # page links (cached)
    cpath = os.path.join(CACHE, "grok-links.json")
    cache = json.load(open(cpath, encoding="utf-8")) if os.path.exists(cpath) else {}
    todo = [k for k in keys if k not in cache]
    print(f"Reading {len(todo)} Grokipedia pages ({len(keys) - len(todo)} cached) ...")
    done = 0
    with ThreadPoolExecutor(4) as ex:
        for k, links in zip(todo, ex.map(page_links, todo)):
            cache[k] = links
            done += 1
            if done % 100 == 0:
                print(f"  {done}/{len(todo)}")
                json.dump(cache, open(cpath, "w", encoding="utf-8"))
    json.dump(cache, open(cpath, "w", encoding="utf-8"))
    keys = [k for k in keys if cache.get(k) is not None]
    print(f"  {len(keys)} topics have a Grokipedia page")

    # Wikidata (cached)
    wpath = os.path.join(CACHE, "wikidata.json")
    wc = json.load(open(wpath, encoding="utf-8")) if os.path.exists(wpath) else {"ids": {}, "canon": {}, "ents": {}, "labels": {}}
    need = [k for k in keys if k not in wc["ids"]]
    if need:
        print(f"Asking Wikidata about {len(need)} topics ...")
        ids, canon = wd_ids(need)
        for k in need:
            wc["ids"][k] = ids.get(k)
            wc["canon"][k] = canon.get(k)
    qs = sorted({q for q in (wc["ids"].get(k) for k in keys) if q and q not in wc["ents"]})
    if qs:
        wc["ents"].update(wd_entities(qs))
    cls = sorted({c for k in keys for c in wc["ents"].get(wc["ids"].get(k) or "", {}).get("P31", []) if c not in wc["labels"]})
    if cls:
        wc["labels"].update(labels(cls))
    json.dump(wc, open(wpath, "w", encoding="utf-8"))

    # nodes
    life = json.load(open(os.path.join(DATA, "life.json"), encoding="utf-8"))
    life_rng = {slug(e["g"]): (e["from"], e["to"]) for e in (life if isinstance(life, list) else life.get("life", [])) if e.get("g")}
    catid = [c[0] for c in CATS]
    nodes, index = [], {}
    for k in keys:
        info = topics[k]
        q = wc["ids"].get(k)
        e = wc["ents"].get(q or "", {})
        p31 = [wc["labels"].get(c, "") for c in e.get("P31", [])]
        if "P569" in e or any(x == "human" for x in p31):
            cat = "people"
        elif info.get("vc"):
            cat = info["vc"]
        else:
            cat = classify(p31, info.get("hint"))
        title = (wc["canon"].get(k) or k.replace("_", " "))
        Y = lambda y: y - 2026
        s = en = None
        if "P569" in e:
            s = Y(min(e["P569"]))
            en = Y(min(e["P570"])) if "P570" in e else 0
        else:
            for p in ("P571", "P575", "P580", "P585", "P577", "P1619"):
                if p in e:
                    s = Y(min(e[p]))
                    break
            for p in ("P576", "P582"):
                if p in e:
                    en = Y(max(e[p]))
                    break
            if s is not None and en is None and "P585" in e and not any(p in e for p in ("P571", "P575", "P580")):
                en = s
        if k in life_rng:
            s, en = -life_rng[k][0] * 1e6, -life_rng[k][1] * 1e6
        # with no date from Wikidata, use the first moment in the timeline that features it, but only for
        # events and living things: a place, a person or an instrument featured at some moment did not begin then
        w = info.get("when")
        if s is None and w is not None and w <= 0 and cat in ("history", "life"):
            s = w
            if cat == "history":
                en = s
        if s is not None and s > 0 and "P569" not in e:
            s = en = None  # a date in the future is a plan or a forecast, not when it began
        ll = e.get("P625", [None])[0] if cat in ("places", "history") or info.get("hint") == "place" else None
        index[k] = len(nodes)
        nodes.append({"k": k, "t": title, "c": cat, "s": s, "e": en, "ll": ll, "sl": e.get("sl", 0), "v": info.get("v"), "a": 1 if info.get("app") else 0})

    # edges
    E = {}
    for k in keys:
        a = index[k]
        for l in cache[k]:
            b = index.get(l)
            if b is None or b == a:
                continue
            key = (min(a, b), max(a, b))
            E[key] = E.get(key, 0) + 1
    edges = [(a, b, w) for (a, b), w in E.items()]
    deg = [0] * len(nodes)
    for a, b, w in edges:
        deg[a] += 1
        deg[b] += 1
    # drop isolated topics: nothing to connect them to
    keep = [i for i in range(len(nodes)) if deg[i] > 0]
    remap = {o: n for n, o in enumerate(keep)}
    nodes = [nodes[i] for i in keep]
    deg = [deg[i] for i in keep]
    edges = [(remap[a], remap[b], w) for a, b, w in edges if a in remap and b in remap]
    print(f"{len(nodes)} topics, {len(edges)} connections ({sum(1 for e in edges if e[2] > 1)} both ways)")

    print("Laying out the graph ...")
    catix = [catid.index(n["c"]) for n in nodes]
    xy = layout(len(nodes), edges, CATS, catix, deg)

    def r(x):
        return None if x is None else (round(x) if abs(x) < 1e6 else float(f"{x:.4g}"))

    out = {
        "cats": [{"id": i, "n": n, "col": c} for i, n, c in CATS],
        "f": ["k", "t", "c", "s", "e", "x", "y", "d", "ll", "sl", "v", "a"],
        "nodes": [[n["k"], n["t"] if n["t"] != n["k"].replace("_", " ") else 0, catix[i], r(n["s"]), r(n["e"]), xy[i][0], xy[i][1], deg[i], n["ll"], n["sl"], n["v"] or 0, n["a"]] for i, n in enumerate(nodes)],
        "edges": [x for a, b, w in edges for x in (a, b, w)],
    }
    with open(os.path.join(DATA, "graph.json"), "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    by = {}
    for n in nodes:
        by[n["c"]] = by.get(n["c"], 0) + 1
    print("Wrote data/graph.json:", by)
    print("dated:", sum(1 for n in nodes if n["s"] is not None), "with places:", sum(1 for n in nodes if n["ll"]))


if __name__ == "__main__":
    main()
