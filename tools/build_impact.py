"""Write data/impact.json (Explore > People) from tools/impact.txt, and data/impact-more.json from Wikidata.

    python tools/build_impact.py          check impact.txt and write impact.json; asks Wikidata only for people it does not have yet
    python tools/build_impact.py more     also collect the longer list: everyone with a page in 60 or more languages

People who are also in tools/figures.txt take their line, years, place and picture from data/time-media.json, so run
build_time_media.py and figure_places.py first if those changed. Wikidata is public domain. Answers are kept in
tools/cache/impact.json, which is not published.
"""
import collections
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

from build_tech import DATA, EN, FIRST, HERE, OLD, ask, chunks, file_of, qid, slug, write, year_of

sys.stdout.reconfigure(encoding="utf-8")
CACHE = os.path.join(HERE, "cache", "impact.json")
FIELDS = {"lead", "rights", "faith", "ideas", "sci", "health", "make", "art", "write", "stage", "go"}
LANGUAGES = 60
SAME = {"United States of America": "United States", "People's Republic of China": "China", "Dem. Rep. Congo": "Democratic Republic of the Congo", "Congo, the Democratic Republic of the": "Democratic Republic of the Congo", "Czech Republic": "Czechia", "State of Palestine": "Palestine", "Kingdom of Denmark": "Denmark", "Türkiye": "Turkey", "Taiwan, China": "Taiwan", "The Gambia": "Gambia", "Republic of Ireland": "Ireland", **OLD}

# the first of these words in a description decides the field
WORDS = {w: f for f, ws in {
    "faith": "pope|saint|bishop|archbishop|theologian|prophet|apostle|missionary|nun|monk|preacher|rabbi|cardinal|religious|evangelist|caliph of islam|imam|friar|patriarch|disciple|martyr|mystic|lama",
    "health": "physician|doctor|surgeon|psychiatrist|neurologist|nurse|immunologist|pathologist|virologist|bacteriologist|physiologist|pharmacologist|anatomist|neuroscientist|epidemiologist",
    "sci": "physicist|mathematician|chemist|biologist|astronomer|scientist|botanist|zoologist|geologist|naturalist|geneticist|biochemist|astrophysicist|polymath|geographer|cosmologist|logician|paleontologist|entomologist|crystallographer|microbiologist|statistician|meteorologist|ethologist|primatologist",
    "ideas": "philosopher|economist|historian|sociologist|psychologist|psychoanalyst|anthropologist|linguist|educator|pedagogue|thinker|scholar|archaeologist|philologist|orientalist|egyptologist|jurist|intellectual|theorist|lexicographer",
    "make": "inventor|engineer|businessman|businesswoman|entrepreneur|business|industrialist|programmer|magnate|banker|fashion designer|founder of|executive|investor|aviation pioneer|software developer|businessperson|chef|watchmaker|printer",
    "go": "sailor|privateer|astronaut|cosmonaut|explorer|navigator|aviator|mountaineer|conquistador|pilot|traveler|traveller|seafarer|oceanographer",
    "rights": "activist|abolitionist|suffragette|suffragist|human rights|civil rights|humanitarian|environmentalist|feminist|diarist|philanthropist|socialite|whistleblower",
    "write": "writer|novelist|poet|playwright|author|journalist|essayist|dramatist|translator|storyteller|fabulist|comics|cartoonist|mangaka|fairy tale|literary",
    "art": "painter|sculptor|architect|artist|photographer|printmaker|engraver|designer|illustrator|draughtsman|draftsman|animator",
    "stage": "saxophonist|trumpeter|athletics|actor|actress|singer|musician|composer|film|footballer|football|tennis|basketball|rapper|comedian|dancer|director|racing|boxer|swimmer|sprinter|athlete|chess|model|pianist|violinist|cellist|guitarist|conductor|television|entertainer|player|songwriter|band|gymnast|wrestler|cyclist|skater|runner|golfer|filmmaker|screenwriter|magician|youtuber|drummer|choreographer|ballet|driver|martial artist|lyricist|influencer|personality|jumper|skier|soprano|tenor|baseball|librettist|producer|jockey|streamer|singer-songwriter|opera|goalkeeper|celebrity",
    "other": "gangster|serial killer|pirate|outlaw|criminal|mobster|drug lord|con artist|murderer|bank robber|cult leader",
    "lead": "king|queen|emperor|empress|president|prime minister|politician|pharaoh|sultan|caliph|tsar|ruler|chancellor|dictator|monarch|general|statesman|revolutionary|prince|princess|duke|duchess|leader|premier|khan|shah|minister|military|commander|consul|admiral|lawyer|diplomat|regent|heir|archduke|marshal|officer|conqueror|governor|terrorist|member of|secretary|head of|first lady|consort|sovereign|soldier|nobleman|noblewoman|noble|royal|warlord|samurai|shogun|doge|count|countess|chief|mayor|senator|emir|tyrant|usurper|satrap|official|spouse|wife of|daughter of|son of|mother of|spy|guerrilla|war criminal|fascist|nazi|communist|dynasty|partisan|field marshal|politican|stateswoman|founder of the",
}.items() for w in ws.split("|")}
FIND = re.compile(r"\b(" + "|".join(sorted(map(re.escape, WORDS), key=len, reverse=True)) + r")s?\b", re.I)
JOBS = {"Q488111", "Q4610556", "Q1027930", "Q3286043", "Q1141526", "Q15982795"}          # adult film: not in a list for learning
# set by hand where the words or the record mislead
FIELD_SET = {t: f for f, ts in {"lead": "Alfred Rosenberg|Menes|Leonid Kuchma", "sci": "Pliny the Elder|William Gilbert (physicist)|Alfred Kinsey", "stage": "Toto Cutugno|Stephen Hillenburg", "make": "Antonio Stradivari",
                                "faith": "Abdullah ibn Abd al-Muttalib|Abbas ibn Abd al-Muttalib"}.items() for t in ts.split("|")}
BORN = {"Maurice Ravel": [1875, 0]}           # Wikidata said 2014 in December 2026
COUNTRY_SET = {"Abdullah ibn Abd al-Muttalib": "Saudi Arabia"}


# places near a border or in dispute, set by hand: {name: (place, country today, or "" for none)}
PLACE = {"Hippocrates": ("Kos", "Greece"), "Sappho": ("Lesbos", "Greece"), "John Calvin": ("Geneva", "Switzerland"), "Guru Nanak": ("Kartarpur", "Pakistan"), "Zoroaster": ("Eastern Iran, perhaps", ""), "David": ("Jerusalem", ""), "Daniel Kahneman": ("Jerusalem and Princeton", "United States"),
         "Pope John Paul II": ("Vatican City", "Vatican City"), "Donald Henderson": ("Geneva", "Switzerland")}


NO_PICTURE = {"Khadija"}                # the one on record shows Muhammad


def countries():
    with open(os.path.join(DATA, "countries.json"), encoding="utf-8") as f:
        names = {x["n"] for x in json.load(f)["c"].values()}
    return {SAME.get(n, n) for n in names} | {"Monaco", "Singapore", "Hong Kong", "Malta", "Vatican City", "Liechtenstein", "San Marino", "Andorra", "Barbados", "Bahrain", "Maldives", "Palestine", "Grenada", "Dominica", "Saint Lucia", "Cape Verde", "Seychelles", "Mauritius", "Samoa", "Tonga"}


def inside(ring, x, y):
    c, j = False, len(ring) - 1
    for i in range(len(ring)):
        if (ring[i][1] > y) != (ring[j][1] > y) and x < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]:
            c = not c
        j = i
    return c


def country_at(features, ll):
    """Today's country at a point, or the nearest one for towns that lie just off a simplified coast."""
    for r in (0, .2, .5, 1, 1.6):
        for dx, dy in [(0, 0)] if not r else [(r, 0), (-r, 0), (0, r), (0, -r), (r, r), (-r, r), (r, -r), (-r, -r)]:
            for f in features:
                g = f["geometry"]
                for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
                    if inside(poly[0], ll[0] + dx, ll[1] + dy) and not any(inside(h, ll[0] + dx, ll[1] + dy) for h in poly[1:]):
                        return SAME.get(f["properties"]["n"], f["properties"]["n"])
    return ""


def read_main(cache):
    with open(os.path.join(DATA, "time-media.json"), encoding="utf-8") as f:
        old = {p["g"].replace("_", " "): p for p in json.load(f)["people"]}
    with open(os.path.join(DATA, "geo", "countries.json"), encoding="utf-8") as f:
        land = json.load(f)["features"]
    known, items, problems = countries(), [], []
    with open(os.path.join(HERE, "impact.txt"), encoding="utf-8") as f:
        for no, line in enumerate(f, 1):
            line = line.strip()
            if not line or line[0] == "#":
                continue
            c = [v.strip() for v in line.split("|")]
            page, _, name = c[0].partition(" = ")
            p = old.get(page)
            if len(c) not in ((5,) if p else (7, 8)) or not all(c):
                problems.append(f"line {no}: {len(c)} columns, or an empty one: {page}")
                continue
            x = {"n": p["n"] if p else name or page, "t": page, "f": c[1], "i": int(c[2]), "g": c[3].rstrip("."), "b": c[4].rstrip(".")}
            if x["f"] not in FIELDS or not 1 <= x["i"] <= 100:
                problems.append(f"line {no}: field or impact")
            if p:
                x.update(w=p["d"].rstrip("."), co=country_at(land, p["ll"]), a=p.get("a"), e=p.get("b"))
                x["pl"] = p["l"]
                if p.get("i"):
                    x["p"] = picture(p["i"])
            else:
                place = c[6].split(", ")
                x.update(w=c[5].rstrip("."), co=place[-1], pl=", ".join(place[:-1]))
                if len(c) > 7:
                    x["a"], x["e"] = map(int, c[7].split(","))
            x["pl"], x["co"] = PLACE.get(x["n"], (x["pl"], x["co"]))
            if x["co"] not in known | {""}:
                problems.append(f"line {no}: country {x['co']!r} for {x['n']}")
            for k in "gb":
                if x[k] == "-":
                    del x[k]
            x["id"] = slug(x["n"])
            items.append(x)
    for k in ("id", "t"):
        problems += [f"{k} used twice: {v}" for v, n in collections.Counter(x[k] for x in items).items() if n > 1]
    if problems:
        sys.exit("\n".join(problems))
    look_up(items, cache)
    return items


def picture(url):
    """The file name in the address of a Wikimedia picture."""
    parts = urllib.parse.urlparse(url).path.split("/")
    return urllib.parse.unquote(parts[-2] if "thumb" in parts else parts[-1]).replace("_", " ")


def look_up(items, cache):
    """Number on Wikidata, years and main picture of each page."""
    page = cache.setdefault("page", {})
    for part in chunks(sorted({x["t"] for x in items} - set(page)), 60):
        now = renamed(part)
        back = {now.get(t, t): t for t in part}
        names = " ".join(json.dumps(t, ensure_ascii=False) + "@en" for t in back)
        for r in ask("SELECT ?t ?i ?p ?n WHERE { VALUES ?t { %s } %s ?i wikibase:sitelinks ?n OPTIONAL { ?i wdt:P18 ?p } }" % (names, EN)):
            page.setdefault(back[r["t"]], {"q": qid(r["i"]), "p": file_of(r["p"]) if "p" in r else "", "n": int(r["n"])})
        ids = {page[t]["q"]: t for t in part if t in page}
        for q, (a, b) in years(list(ids)).items():
            page[ids[q]].update(a=a, e=b)
    for x in items:
        k = page.get(x["t"])
        if not k:
            sys.exit(f"no such page: {x['n']} -> {x['t']}")
        x["q"] = k["q"]
        if not x.get("p") and k["p"]:
            x["p"] = k["p"]
        a, b = k.get("a") or [None, 0], k.get("e") or [None, 0]
        if "a" not in x:                                  # not in figures.txt, and no years written by hand
            x["a"], x["e"] = a[0], b[0]
            if a[1] or b[1]:
                x["c"] = 1
        else:
            if x["a"] is not None and (a[1] or b[1] or x["a"] < 1400 and a[0] is None or x["a"] < 1400 and abs((a[0] or 0) - x["a"]) > 1):
                x["c"] = 1
            for me, his, what in ((x["a"], a, "born"), (x.get("e"), b, "died")):
                if his[0] is not None and me != his[0] and (not his[1] or me is None) and (me is None or abs(me - his[0]) > 1):
                    print(f"{x['n']}: {what} {me} here, {his[0]} on Wikidata")
            if x.get("e") is None and b[0] is not None:
                x["e"] = b[0]
        x["life"] = [x.pop("a", None), x.pop("e", None)]
        if x["life"][0] is None:
            print("no years:", x["n"])
        if x["n"] in NO_PICTURE:
            x.pop("p", None)
        elif not x.get("p"):
            print("no picture:", x["n"])


def renamed(titles):
    """{old title: title now} for Wikipedia pages that have moved."""
    out = {}
    for part in chunks(titles, 50):
        u = "https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&titles=" + urllib.parse.quote("|".join(part))
        with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "people-list-builder/1.0"}), timeout=60) as r:
            q = json.load(r)["query"]
        step = {x["from"]: x["to"] for k in ("normalized", "redirects") for x in q.get(k, [])}
        for t in part:
            n = t
            while n in step:
                n = step[n]
            if n != t:
                out[t] = n
    return out


def years(ids):
    """Born and died: {number: [[year, about], [year, about]]}; the most exact statement of the best rank."""
    out = {i: [None, None] for i in ids}
    for k, p in enumerate(("P569", "P570")):
        got = {}
        for r in ask("SELECT ?i ?v ?pr ?rank WHERE { " + FIRST + "VALUES ?i { %s } ?i p:%s ?s . ?s a wikibase:BestRank ; psv:%s ?n . ?n wikibase:timeValue ?v . ?n wikibase:timePrecision ?pr }" % (" ".join("wd:" + i for i in ids), p, p)):
            y, about = year_of(r["v"], r["pr"])
            if y is not None:
                got.setdefault(qid(r["i"]), []).append((-int(r["pr"]), y, about))
        for i, v in got.items():
            best = min(v)
            spread = {y for pr, y, _ in v if pr == best[0]}
            out[i][k] = [best[1], 1 if best[2] or max(spread) - min(spread) > 1 else 0]
    return out


def century(v):
    """Wikidata gives "2nd century" as about the year 200."""
    return v[0] is not None and v[1] and (v[0] % 100 == 0 if v[0] > 0 else (v[0] + 1) % 100 == 0)


def save(cache):
    with open(CACHE, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False)


def more(items, cache):
    who = cache.setdefault("who", {})
    bands = [(150, 999), (110, 150), (90, 110), (80, 90), (72, 80), (66, 72), (LANGUAGES, 66)]
    for lo, hi in bands:
        if f"{lo}-{hi}" in cache.setdefault("bands", []):
            continue
        for r in ask("SELECT ?i ?t ?n WHERE { ?i wikibase:sitelinks ?n . hint:Prior hint:rangeSafe true . FILTER(?n >= %d && ?n < %d) ?i wdt:P31 wd:Q5 . %s }" % (lo, hi, EN)):
            who.setdefault(qid(r["i"]), {"t": r["t"], "n": int(r["n"])})
        cache["bands"].append(f"{lo}-{hi}")
        save(cache)
    print(len(who), "people with pages in", LANGUAGES, "or more languages", flush=True)
    for part in chunks([i for i, x in who.items() if "y" not in x], 120):
        ids = " ".join("wd:" + i for i in part)
        for r in ask("SELECT ?i ?d WHERE { VALUES ?i { %s } ?i schema:description ?d FILTER(LANG(?d) = 'en') }" % ids):
            who[qid(r["i"])]["w"] = r["d"]
        for r in ask("SELECT ?i ?p WHERE { VALUES ?i { %s } ?i wdt:P18 ?p }" % ids):
            who[qid(r["i"])].setdefault("p", file_of(r["p"]))
        # numbers first, their names once for all: asking for names each time is slow
        for k, path in (("born", "wdt:P19 ?p . ?p wdt:P17"), ("of", "wdt:P27"), ("job", "wdt:P106")):
            for r in ask("SELECT DISTINCT ?i ?c WHERE { " + FIRST + "VALUES ?i { %s } ?i %s ?c }" % (ids, path)):
                who[qid(r["i"])].setdefault(k, []).append(qid(r["c"]))
        for i, v in years(part).items():
            who[i]["y"] = v
        save(cache)
        print(".", end="", flush=True)
    print()
    names = cache.setdefault("names", {})
    for part in chunks(sorted({q for x in who.values() for k in ("born", "of", "job") for q in x.get(k, []) if q.startswith("Q")} - set(names)), 200):
        for r in ask("SELECT ?c ?l WHERE { VALUES ?c { %s } ?c rdfs:label ?l FILTER(LANG(?l) = 'en') }" % " ".join("wd:" + q for q in part)):
            names[qid(r["c"])] = r["l"]
    save(cache)
    known, have, out, lost = countries(), {x.get("q") for x in items}, [], []
    for i, x in who.items():
        jobs = x.get("job", [])
        if i in have or JOBS & set(jobs):
            continue
        w = re.sub(r"\s*\([^()]*\d[^()]*\)", "", x.get("w", "")).strip()
        hit = FIND.search(re.sub(r"\([^)]*\)", "", w))
        hit = hit or next((m for m in map(FIND.search, (names.get(j, "") for j in jobs)) if m), None)
        f = FIELD_SET.get(x["t"]) or (WORDS[hit[1].lower()] if hit else "")
        if not f:
            lost.append(f"{x['t']} ({w})")
            f = "lead" if not w else "other"
        born = sorted({SAME.get(c, c) for c in (names.get(q, "") for q in x.get("born", []))} & known)
        of = sorted({SAME.get(c, c) for c in (names.get(q, "") for q in x.get("of", []))} & known)
        co = born[0] if len(born) == 1 else of[0] if len(of) == 1 else next((c for c in of if c in born), born[0] if born else "")
        co = COUNTRY_SET.get(x["t"], co)
        a, b = (v or [None, 0] for v in x["y"])
        a = BORN.get(x["t"], a)
        whole = [v for v in (a, b) if century(v)]
        if len(whole) < len([v for v in (a, b) if v[0] is not None]):      # one exact side: leave out a side known only to the century
            a, b = ([None, 0] if century(v) else v for v in (a, b))
        elif whole:                                                        # nothing better: the middle of the century in which they died
            a, b = [None, 0], [whole[-1][0] - 50, 1]
        if a[0] is not None and b[0] is None and a[0] > time.gmtime().tm_year - 18:      # no living children
            continue
        if a[0] is not None and b[0] is not None and not 8 <= b[0] - a[0] <= 125:
            print("years do not fit:", x["t"], a[0], b[0])
        out.append([i.lower(), x["t"], a[0], b[0], 1 if a[1] or b[1] else 0, f, co, 1 if co in born else 0, w, x.get("p", ""), x["n"]])
    print("no field found:", len(lost), "; ".join(lost[:60]))
    out.sort(key=lambda x: (-x[10], x[1]))
    print(collections.Counter(x[5] for x in out), sum(not x[6] for x in out), "without a country,", sum(x[2] is None and x[3] is None for x in out), "without years,", sum(not x[9] for x in out), "without a picture")
    return out


def main():
    cache = {}
    if os.path.exists(CACHE):
        with open(CACHE, encoding="utf-8") as f:
            cache = json.load(f)
    items = read_main(cache)
    items.sort(key=lambda x: (-x["i"], x["n"]))
    save(cache)
    longer = more(items, cache) if "more" in sys.argv[1:] else None
    for x in items:
        x.pop("q", None)
    write("impact.json", items)
    if longer:
        write("impact-more.json", longer)


if __name__ == "__main__":
    main()
