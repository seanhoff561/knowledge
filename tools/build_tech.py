"""Write data/tech.json (Explore > Technology) from tools/tech.txt, and data/tech-more.json from Wikidata.

    python tools/build_tech.py          check tech.txt and write tech.json; asks Wikidata only for pictures it does not have yet
    python tools/build_tech.py more     also collect the lesser-known inventions again (about ten minutes)

Wikidata is public domain. Answers are kept in tools/cache/tech.json, which is not published.
"""
import collections
import json
import os
import re
import sys
import time
import unicodedata
import http.client
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), "data")
CACHE = os.path.join(HERE, "cache", "tech.json")
FIELDS = {"food", "health", "home", "mat", "make", "energy", "move", "info", "comp", "sci", "war"}
COLS = ["n", "y", "f", "pl", "by", "i", "v", "w", "g", "b", "t"]
OLD = {"Soviet Union": "Russia", "Russian Empire": "Russia", "Russian Soviet Federative Socialist Republic": "Russia", "German Empire": "Germany", "Nazi Germany": "Germany", "West Germany": "Germany", "German Democratic Republic": "Germany", "Weimar Republic": "Germany", "Kingdom of Prussia": "Germany",
       "United Kingdom of Great Britain and Ireland": "United Kingdom", "Kingdom of Great Britain": "United Kingdom", "Kingdom of England": "United Kingdom", "England": "United Kingdom", "Scotland": "United Kingdom", "Wales": "United Kingdom", "British Raj": "India", "Kingdom of Italy": "Italy", "Kingdom of France": "France", "Empire of Japan": "Japan",
       "United States of America": "United States", "People's Republic of China": "China", "Song dynasty": "China", "Han dynasty": "China", "Tang dynasty": "China", "Ming dynasty": "China", "Czech Republic": "Czechia", "Kingdom of the Netherlands": "Netherlands", "Ancient Egypt": "Egypt", "Republic of Ireland": "Ireland"}
EN = "?a schema:about ?i ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t ."


def ask(query):
    """One question to Wikidata, waiting as long as it asks us to."""
    req = urllib.request.Request("https://query.wikidata.org/sparql", data=urllib.parse.urlencode({"query": query}).encode(),
                                 headers={"User-Agent": "invention-list-builder/1.0", "Accept": "application/sparql-results+json"})
    for _ in range(6):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                rows = json.load(r)["results"]["bindings"]
            time.sleep(1)
            return [{k: v["value"] for k, v in row.items()} for row in rows]
        except urllib.error.HTTPError as e:
            time.sleep(min(int(e.headers.get("Retry-After") or 10), 120) + 2)
        except (OSError, ValueError, http.client.HTTPException):
            time.sleep(8)
    sys.exit("Wikidata did not answer. Try again later.")


def chunks(xs, n):
    xs = list(xs)
    return (xs[k:k + n] for k in range(0, len(xs), n))


def qid(url):
    return url.rsplit("/", 1)[-1]


def slug(name):
    s = unicodedata.normalize("NFKD", name.replace("–", "-")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def file_of(url):
    return urllib.parse.unquote(qid(url)).replace("_", " ")


def read_main():
    items, problems = [], []
    with open(os.path.join(HERE, "tech.txt"), encoding="utf-8") as f:
        for no, line in enumerate(f, 1):
            line = line.strip()
            if not line or line[0] == "#":
                continue
            cells = [c.strip() for c in line.split("|")]
            if len(cells) != len(COLS) or not all(cells):
                problems.append(f"line {no}: {len(cells)} columns, or an empty one")
                continue
            x = dict(zip(COLS, cells))
            m = re.fullmatch(r"(c?)(-?\d+)", x["y"])
            if not m:
                problems.append(f"line {no}: year {x['y']!r}")
                continue
            x["y"] = int(m[2])
            if m[1]:
                x["c"] = 1
            x["i"], x["v"] = int(x["i"]), int(x["v"])
            if x["f"] not in FIELDS or not 1 <= x["i"] <= 100 or not -3 <= x["v"] <= 3:
                problems.append(f"line {no}: field, importance or view")
            x["t"], _, x["pt"] = x["t"].partition(" > ")
            x["id"], x["co"] = slug(x["n"]), x["pl"].split(", ")[-1]
            if x["co"] in ("Africa", "Unknown place"):
                del x["co"]
            for k in "wgb":
                x[k] = x[k].rstrip(".")
            items.append(x)
    for k in ("id", "t"):
        problems += [f"{k} used twice: {v}" for v, n in collections.Counter(x[k] for x in items).items() if n > 1]
    if problems:
        sys.exit("\n".join(problems))
    return items


def pictures(items, cache):
    """The Wikidata item and main picture of each page."""
    known = cache.setdefault("page", {})
    for part in chunks(sorted({t for x in items for t in (x["t"], x["pt"]) if t and t not in known}), 100):
        names = " ".join(json.dumps(t, ensure_ascii=False) + "@en" for t in part)
        for r in ask("SELECT ?t ?i ?p WHERE { VALUES ?t { %s } %s OPTIONAL { ?i wdt:P18 ?p } }" % (names, EN)):
            known.setdefault(r["t"], [qid(r["i"]), file_of(r["p"]) if "p" in r else ""])
    for x in items:
        q, p = known.get(x["t"], ["", ""])
        also = x.pop("pt")
        p = known.get(also, ["", ""])[1] if also else p
        if p:
            x["p"] = p
        if not q:
            print("no such page:", x["n"], "->", x["t"])
        elif not p:
            print("no picture:", x["n"])


# kinds of thing that count as technology, and the field each belongs to; the nearest one above an item decides
KIND = {q: f for f, qs in {
    "war": "Q728 weapon", "move": "Q42889 vehicle, Q1420 car, Q11436 aircraft, Q40218 spacecraft, Q26529 space probe",
    "health": "Q12140 medication, Q6554101 medical device, Q134808 vaccine",
    "info": "Q34379 musical instrument, Q8192 writing system, Q340169 communications media, Q8142 currency",
    "comp": "Q15836568 network protocol, Q7397 software, Q9143 programming language, Q68 computer, Q8366 algorithm, Q3966 hardware, Q235557 file format",
    "make": "Q11019 machine", "mat": "Q39546 tool, Q214609 material, Q1924900 metallic material, Q11474 plastic, Q37756 alloy",
    "sci": "Q2041172 measuring instrument, Q4213 telescope, Q196538 microscope, Q3099911 scientific instrument",
    "home": "Q11460 clothing, Q14745 furniture, Q212920 home appliance, Q581105 consumer electronics, Q1501619 water management",
    "food": "Q11451 agriculture",
    "energy": "Q159719 power station, Q44167 engine, Q267298 battery, Q131502 generator, Q174814 substation",
    "other": "Q1183543 device, Q11016 technology, Q2695280 technique, Q10929058 product model, Q811367 assembly, Q28877 goods, Q8205328 artificial object",
    "": "Q151885 concept, Q17737 theory, Q11862829 academic discipline, Q12737077 occupation, Q1190554 occurrence, Q4026292 action, Q937228 property, Q309314 quantity, Q483247 phenomenon, Q1047113 field of study, Q35120 entity",
}.items() for q in re.findall(r"Q\d+", qs)}
# found instead of invented, or not a technology: never kept
NEVER = set(re.findall(r"Q\d+", "Q12136 disease, Q16521 taxon, Q11173 compound, Q11344 element, Q7946 mineral, Q7239 organism, Q8054 protein, Q43229 organization, Q27096213 geographic entity, "
                       "Q2221906 location, Q5 human, Q4936952 anatomy, Q34770 language, Q838948 work of art, Q7725634 literary work, Q11424 film, Q31629 type of sport, Q349 sport, Q11410 game, "
                       "Q6999 astronomical object, Q169872 symptom, Q1441305 clinical sign, Q65943 theorem, Q220659 artefact, Q44539 temple, Q41176 building, Q811979 structure, Q11446 ship, Q2095 food"))


def field_of(kinds, up):
    """Walk up from an item's kinds, level by level, to the first kind listed above."""
    near, level = set(kinds), set(kinds)
    for _ in range(3):
        level = {u for k in level for u in up.get(k, [])} - near
        near |= level
    if near & NEVER:
        return ""
    seen, level = set(), [k for k in kinds]
    for _ in range(9):
        hit = [KIND[k] for k in level if k in KIND]
        if hit:
            good = [h for h in hit if h and h != "other"]
            return good[0] if good else "other" if "other" in hit else ""
        seen.update(level)
        level = [u for k in level for u in up.get(k, []) if u not in seen]
        if not level:
            break
    return ""


def save(cache):
    with open(CACHE, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False)


def year_of(value, precision):
    m = re.match(r"([+-]?)(\d+)-", value)
    y = int(m[2]) * (-1 if m[1] == "-" else 1) if m else None
    return (y, 0 if int(precision) >= 9 else 1) if y else (None, 0)


def lesser(main_items, cache):
    """Inventions with an English Wikipedia page that the main list does not have."""
    facts, up = cache.setdefault("facts", {}), cache.setdefault("up", {})
    sky = " ".join("wd:" + q for q in "Q3863 Q318 Q13890 Q523 Q44559 Q11173 Q113145171 Q839954 Q2247863 Q67206691".split())
    if "ids" not in cache:
        cache["ids"] = sorted({qid(r["i"]) for p in ("P61", "P575") for r in ask("SELECT DISTINCT ?i WHERE { ?i wdt:%s [] . MINUS { ?i wdt:P59 [] } MINUS { VALUES ?x { %s } ?i wdt:P31 ?x } }" % (p, sky))})
        save(cache)
    print(len(cache["ids"]), "with an inventor, discoverer or date", flush=True)
    for part in chunks([i for i in cache["ids"] if i not in facts], 300):
        for i in part:
            facts[i] = None
        for r in ask("SELECT ?i ?t ?n ?c WHERE { VALUES ?i { %s } %s ?i wikibase:sitelinks ?n . OPTIONAL { ?i wdt:P31|wdt:P279 ?c } }" % (" ".join("wd:" + i for i in part), EN)):
            x = facts[qid(r["i"])] = facts[qid(r["i"])] or {"t": r["t"], "n": int(r["n"]), "k": []}
            if "c" in r and qid(r["c"]) not in x["k"]:
                x["k"].append(qid(r["c"]))
        save(cache)
    pages = {i: x for i, x in facts.items() if x}
    print(len(pages), "of them have an English page", flush=True)
    level = {k for x in pages.values() for k in x["k"]}
    for depth in range(8):
        new = sorted(k for k in level if k not in up)
        for part in chunks(new, 300):
            for k in part:
                up[k] = []
            for r in ask("SELECT ?c ?p WHERE { VALUES ?c { %s } ?c wdt:P279 ?p }" % " ".join("wd:" + k for k in part)):
                up[qid(r["c"])].append(qid(r["p"]))
            save(cache)
        level = {u for k in level for u in up.get(k, [])}
        print("kinds, step", depth + 1, len(new), flush=True)
    have = {cache["page"].get(x["t"], [""])[0] for x in main_items}
    titles = {x["t"] for x in main_items} | {x["n"] for x in main_items}
    keep = {i: f for i, x in pages.items() for f in [field_of(x["k"], up)] if f and i not in have and x["t"] not in titles}
    print(len(keep), "are technologies", flush=True)
    more = cache.setdefault("more", {})
    for part in chunks([i for i in keep if i not in more], 120):
        for i in part:
            more[i] = {}
        ids = " ".join("wd:" + i for i in part)
        for r in ask("SELECT ?i ?d ?p WHERE { VALUES ?i { %s } OPTIONAL { ?i schema:description ?d FILTER(LANG(?d) = 'en') } OPTIONAL { ?i wdt:P18 ?p } }" % ids):
            x = more[qid(r["i"])]
            x.setdefault("w", r.get("d", ""))
            if "p" in r:
                x.setdefault("p", file_of(r["p"]))
        for r in ask("SELECT ?i ?k ?v ?pr WHERE { VALUES ?i { %s } { ?i p:P575/psv:P575 ?n BIND(1 AS ?k) } UNION { ?i p:P571/psv:P571 ?n BIND(2 AS ?k) } ?n wikibase:timeValue ?v ; wikibase:timePrecision ?pr }" % ids):
            x, y = more[qid(r["i"])], year_of(r["v"], r["pr"])
            if y[0] is not None and (r["k"], y[0]) < tuple(x.get("y", ["9", 0])[:2]):
                x["y"] = [r["k"], y[0], y[1]]
        for r in ask("SELECT ?i ?b ?bl ?cl WHERE { VALUES ?i { %s } ?i wdt:P61 ?b . ?b rdfs:label ?bl FILTER(LANG(?bl) = 'en') OPTIONAL { ?i wdt:P495 ?c . ?c rdfs:label ?cl FILTER(LANG(?cl) = 'en') } }" % ids):
            x = more[qid(r["i"])]
            if r["bl"] not in x.setdefault("by", []):
                x["by"].append(r["bl"])
        for r in ask("SELECT ?i ?cl WHERE { VALUES ?i { %s } ?i wdt:P495 ?c . ?c rdfs:label ?cl FILTER(LANG(?cl) = 'en') }" % ids):
            x = more[qid(r["i"])]
            if r["cl"] not in x.setdefault("co", []):
                x["co"].append(r["cl"])
        save(cache)
    with open(os.path.join(DATA, "countries.json"), encoding="utf-8") as f:
        c = json.load(f)["c"]
    countries = {x["n"] for x in (c.values() if isinstance(c, dict) else c)} | {"Russia", "United States", "United Kingdom", "China", "Czechia"}
    out = []
    for i, f in keep.items():
        x, m = pages[i], more[i]
        y = m.get("y")
        co = sorted({OLD.get(c, c) for c in m.get("co", [])} & countries)
        out.append([i.lower(), x["t"], y[1] if y else None, y[2] if y else 0, f, co[0] if len(co) == 1 else "", ", ".join(m.get("by", [])[:4]), m.get("w", ""), m.get("p", ""), x["n"]])
    out.sort(key=lambda x: (-x[-1], x[1]))
    return out


def main():
    cache = {}
    if os.path.exists(CACHE):
        with open(CACHE, encoding="utf-8") as f:
            cache = json.load(f)
    items = read_main()
    pictures(items, cache)
    items.sort(key=lambda x: (-x["i"], x["n"]))
    write("tech.json", items)
    save(cache)
    if "more" in sys.argv[1:]:
        write("tech-more.json", lesser(items, cache))


def write(name, items):
    path = os.path.join(DATA, name)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write('{"items":[\n' + ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in items) + "\n]}\n")
    print(name, len(items), "items,", os.path.getsize(path) // 1024, "KB")


if __name__ == "__main__":
    main()
