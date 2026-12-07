"""The starting list for the People section: the most influential living people.

Who is in it:
  - every living person in the knowledge graph (data/graph.json), and
  - SEED below: heads of government, business, technology, science, media and culture who
    matter to current events, whether or not they are in the graph.
For each it asks Wikidata who they are (still living, a human, birth date, country, official
website and accounts on X, Instagram, YouTube and Threads) and Wikipedia for a two-sentence
summary and a small portrait. Influence is ranked by how many Wikipedias have an article on
them plus how connected they are in the graph.

Descriptions and summaries come from Wikipedia and Wikidata (CC BY-SA 4.0 / CC0).
Writes data/people.json. Answers are cached in tools/cache/people-*.json.
Run:  python tools/build_people.py
"""
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_graph import get, DATA, CACHE  # noqa: E402

SEED = """
Donald Trump; JD Vance; Marco Rubio; Pete Hegseth; Scott Bessent; Robert F. Kennedy Jr.; Tulsi Gabbard; Kash Patel; Howard Lutnick;
Susie Wiles; Stephen Miller (political advisor); Mike Johnson (Louisiana politician); John Thune; Chuck Schumer; Hakeem Jeffries; Nancy Pelosi;
Bernie Sanders; Alexandria Ocasio-Cortez; Gavin Newsom; Ron DeSantis; Josh Shapiro; Kamala Harris; Joe Biden; Barack Obama; Zohran Mamdani;
John Roberts; Jerome Powell; Kevin Warsh; Xi Jinping; Li Qiang; Vladimir Putin; Sergey Lavrov; Volodymyr Zelenskyy; Narendra Modi; Keir Starmer;
Emmanuel Macron; Friedrich Merz; Giorgia Meloni; Sanae Takaichi; Mark Carney; Anthony Albanese; Luiz Inácio Lula da Silva; Claudia Sheinbaum;
Javier Milei; Recep Tayyip Erdoğan; Mohammed bin Salman; Mohamed bin Zayed Al Nahyan; Tamim bin Hamad Al Thani; Benjamin Netanyahu; Ali Khamenei;
Masoud Pezeshkian; Kim Jong Un; Lee Jae-myung; Lai Ching-te; Cyril Ramaphosa; Prabowo Subianto; Anwar Ibrahim; Shehbaz Sharif; Asim Munir;
Abdel Fattah el-Sisi; Ahmed al-Sharaa; Bola Tinubu; William Ruto; Abiy Ahmed; Paul Kagame; Viktor Orbán; Donald Tusk; Pedro Sánchez;
Alexander Lukashenko; Nicolás Maduro; Pope Leo XIV; Charles III; 14th Dalai Lama; Ursula von der Leyen; António Costa; Kaja Kallas; Mark Rutte;
António Guterres; Christine Lagarde; Kristalina Georgieva; Ajay Banga; Tedros Adhanom Ghebreyesus; Elon Musk; Sam Altman; Dario Amodei;
Demis Hassabis; Jensen Huang; Mark Zuckerberg; Jeff Bezos; Andy Jassy; Bill Gates; Melinda French Gates; Warren Buffett; Satya Nadella;
Sundar Pichai; Tim Cook; Larry Page; Sergey Brin; Larry Ellison; Peter Thiel; Marc Andreessen; Masayoshi Son; Lisa Su; Che-Chia Wei; Bernard Arnault;
Mukesh Ambani; Gautam Adani; Jamie Dimon; Larry Fink; Ken Griffin; Ray Dalio; Michael Saylor; Changpeng Zhao; Vitalik Buterin; Brian Armstrong (businessman);
Jack Ma; Pony Ma; Zhang Yiming; Liang Wenfeng; Ilya Sutskever; Mira Murati; Geoffrey Hinton; Yann LeCun; Yoshua Bengio; Fei-Fei Li;
Andrej Karpathy; Mustafa Suleyman; Alexandr Wang; Eliezer Yudkowsky; Stuart J. Russell; Jennifer Doudna; Katalin Karikó; Peter Singer;
Steven Pinker; Yuval Noah Harari; Jordan Peterson; Greta Thunberg; Malala Yousafzai; Jane Goodall; MrBeast; Joe Rogan; Tucker Carlson;
Lex Fridman; Ben Shapiro; Charlie Kirk; Candace Owens; Andrew Huberman; Oprah Winfrey; Rupert Murdoch; Taylor Swift; Beyoncé; Bad Bunny;
Kanye West; Drake (musician); Rihanna; BTS; Kim Kardashian; Cristiano Ronaldo; Lionel Messi; Kylian Mbappé; LeBron James; Shohei Ohtani;
Novak Djokovic; Carlos Alcaraz; Simone Biles; Virat Kohli; Christopher Nolan; Steven Spielberg; Tom Cruise; Dwayne Johnson; Volodymyr Zelensky;
Alexei Navalny; Yulia Navalnaya; Jimmy Lai; Narges Mohammadi; María Corina Machado; Edmundo González; Imran Khan; Benjamin Netanyahu
"""
LIMIT = 320          # how many people to keep
UNLIVING = {"Pontius_Pilate", "Kapila", "Gaudapada", "Izumo_no_Okuni", "The_Beach_Boys", "Khalid_Sheikh_Mohammed"}

GROUPS = [  # first match wins; tested against the Wikidata description
    ("politics", r"president|prime minister|minister|politician|senator|chancellor|monarch|\bking\b|queen|emperor|governor|diplomat|"
                 r"supreme leader|head of state|statesman|stateswoman|secretary|mayor|speaker|member of|chair of the federal|judge|justice|"
                 r"general secretary|counsellor|crown prince|emir|premier|federal reserve|chief of defence|chief of the army|military officer|army officer|field marshal|official|commissioner|central banker|banker and politician"),
    ("religion", r"pope|dalai lama|cleric|bishop|rabbi|imam|religious|spiritual"),
    ("business", r"business|entrepreneur|investor|executive|\bceo\b|chief executive|founder|financier|billionaire|banker|industrialist|magnate|hedge fund"),
    ("science", r"scientist|physicist|chemist|biologist|biochemist|mathematician|economist|engineer|researcher|astronaut|psycholog|primatolog|"
                r"neuroscien|cosmonaut|cardiolog|physician|scholar|philosopher|historian|computer|programmer|cryptographer|professor|academic|linguist|anthropolog|etholog|naturalist|cosmolog"),
    ("media", r"journalist|commentator|podcast|broadcaster|host|youtuber|influencer|media|publisher|pundit|writer and political|activist and media"),
    ("sports", r"football|soccer|basketball|tennis|athlete|swimmer|gymnast|boxer|golfer|cricketer|racing|baseball|sprinter|runner|player|skater|chess|wrestler|cyclist|athletics"),
    ("culture", r"actor|actress|singer|rapper|musician|songwriter|band|group|film|director|producer|novelist|writer|author|poet|artist|painter|"
                r"comedian|television|personality|model|composer|playwright|designer|socialite|dancer|photographer|tenor|soprano|conductor"),
    ("activism", r"public figure|activist|campaigner|philanthropist|humanitarian|dissident|opposition|human rights|conservationist"),
]
GROUP_NAMES = {"politics": "Politics & government", "business": "Business & technology", "science": "Science & ideas",
               "media": "Media", "culture": "Arts & entertainment", "sports": "Sports", "religion": "Religion",
               "activism": "Activism", "other": "Other"}


def cached(name):
    p = os.path.join(CACHE, name)
    return p, (json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {})


def wiki_batch(titles):
    """Wikipedia: resolve titles, two-sentence summary, thumbnail and Wikidata id."""
    path, cache = cached("people-wiki.json")
    todo = [t for t in titles if t not in cache]
    for i in range(0, len(todo), 20):
        part = todo[i:i + 20]
        r = get("https://en.wikipedia.org/w/api.php", data={
            "action": "query", "format": "json", "formatversion": 2, "redirects": 1,
            "prop": "extracts|pageimages|pageprops", "exintro": 1, "explaintext": 1, "exsentences": 2, "exlimit": 20,
            "piprop": "thumbnail", "pithumbsize": 160, "ppprop": "wikibase_item", "titles": "|".join(part)}, pace=0.4)
        q = json.loads(r)["query"]
        alias = {}
        for kind in ("normalized", "redirects"):
            for x in q.get(kind, []):
                alias[x["to"]] = alias.get(x["from"], x["from"])
        for pg in q.get("pages", []):
            if pg.get("missing"):
                continue
            src = pg["title"]
            while src in alias:
                src = alias[src]
            rec = {"title": pg["title"], "x": pg.get("extract", ""), "img": (pg.get("thumbnail") or {}).get("source"),
                   "q": (pg.get("pageprops") or {}).get("wikibase_item")}
            cache[src] = rec
            cache[pg["title"]] = rec
        for t in part:
            cache.setdefault(t, None)
        json.dump(cache, open(path, "w", encoding="utf-8"))
        print(f"  wikipedia {min(i + 20, len(todo))}/{len(todo)}")
    return {t: cache.get(t) for t in titles}


def wd_batch(ids):
    path, cache = cached("people-wd.json")
    todo = [q for q in ids if q not in cache]
    for i in range(0, len(todo), 50):
        part = todo[i:i + 50]
        r = get("https://www.wikidata.org/w/api.php", data={
            "action": "wbgetentities", "format": "json", "ids": "|".join(part),
            "props": "claims|descriptions|sitelinks", "languages": "en"}, pace=0.5)
        for q, e in json.loads(r).get("entities", {}).items():
            cl = e.get("claims", {})

            def vals(p):
                out = []
                for c in cl.get(p, []):
                    if c.get("rank") == "deprecated":
                        continue
                    v = c.get("mainsnak", {}).get("datavalue", {}).get("value")
                    if v is not None:
                        out.append(v)
                return out
            born = vals("P569")
            cache[q] = {
                "d": e.get("descriptions", {}).get("en", {}).get("value", ""),
                "human": any(isinstance(v, dict) and v.get("id") == "Q5" for v in vals("P31")),
                "dead": bool(cl.get("P570")),
                "born": born[0]["time"][1:11] if born and isinstance(born[0], dict) and born[0].get("time") else None,
                "country": [v["id"] for v in vals("P27") if isinstance(v, dict)][:2],
                "x": vals("P2002")[:1], "ig": vals("P2003")[:1], "yt": vals("P2397")[:1], "th": vals("P11892")[:1],
                "web": vals("P856")[:1],
                "sl": sum(1 for k in e.get("sitelinks", {}) if k.endswith("wiki") and k not in ("commonswiki", "specieswiki")),
            }
        json.dump(cache, open(path, "w", encoding="utf-8"))
        print(f"  wikidata {min(i + 50, len(todo))}/{len(todo)}")
    return {q: cache.get(q) for q in ids}


def labels(ids):
    path, cache = cached("people-labels.json")
    todo = [q for q in ids if q not in cache]
    for i in range(0, len(todo), 50):
        r = get("https://www.wikidata.org/w/api.php", data={
            "action": "wbgetentities", "format": "json", "ids": "|".join(todo[i:i + 50]), "props": "labels", "languages": "en"}, pace=0.5)
        for q, e in json.loads(r).get("entities", {}).items():
            cache[q] = e.get("labels", {}).get("en", {}).get("value", "")
    json.dump(cache, open(path, "w", encoding="utf-8"))
    return cache


def group(desc):
    d = desc.lower()
    for g, rx in GROUPS:
        if re.search(rx, d):
            return g
    return "other"


def main():
    os.makedirs(CACHE, exist_ok=True)
    graph = json.load(open(os.path.join(DATA, "graph.json"), encoding="utf-8"))
    F = graph["f"]
    deg = {}
    for n in graph["nodes"]:
        r = dict(zip(F, n))
        if r["c"] == 0 and r["e"] == 0 and r["k"] not in UNLIVING:
            deg[r["k"].replace("_", " ")] = r["d"]
    seed = [s.strip() for s in re.split(r"[;\n]", SEED) if s.strip()]
    titles = list(dict.fromkeys(seed + list(deg)))
    print(f"{len(titles)} candidates")
    wk = wiki_batch(titles)
    qs = sorted({r["q"] for r in wk.values() if r and r.get("q")})
    wd = wd_batch(qs)
    people, seen = [], set()
    for t in titles:
        r = wk.get(t)
        if not r or not r.get("q") or r["q"] in seen:
            continue
        w = wd.get(r["q"])
        if not w or not w["human"] or w["dead"]:
            continue
        seen.add(r["q"])
        d = deg.get(r["title"], deg.get(t, 0))
        score = w["sl"] + 0.6 * d + (25 if t in seed else 0)   # current figures get a nudge: they drive the news
        people.append((score, r, w, d))
    people.sort(key=lambda x: -x[0])
    people = people[:LIMIT]
    lab = labels(sorted({c for _, _, w, _ in people for c in w["country"]}))
    out = []
    for rank, (score, r, w, d) in enumerate(people, 1):
        soc = []
        if w["x"]: soc.append(["X", "https://x.com/" + w["x"][0]])
        if w["ig"]: soc.append(["Instagram", "https://www.instagram.com/" + w["ig"][0]])
        if w["yt"]: soc.append(["YouTube", "https://www.youtube.com/channel/" + w["yt"][0]])
        if w["th"]: soc.append(["Threads", "https://www.threads.net/@" + w["th"][0]])
        if w["web"]: soc.append(["Website", w["web"][0]])
        x = re.sub(r"\s*\([^()]*\)", "", r["x"]).replace("  ", " ").strip()   # drop pronunciations and birth-date brackets
        out.append({"id": r["q"], "n": r["title"], "g": group(w["d"]), "d": w["d"][:1].upper() + w["d"][1:],
                    "x": x, "img": r["img"], "born": w["born"], "ctry": [lab.get(c, "") for c in w["country"] if lab.get(c)],
                    "soc": soc, "rank": rank, "sl": w["sl"], "wp": r["title"].replace(" ", "_")})
    meta = {"groups": GROUP_NAMES, "built": time.strftime("%Y-%m-%d"),
            "credit": "Descriptions and summaries from Wikipedia and Wikidata (CC BY-SA 4.0 and CC0)."}
    with open(os.path.join(DATA, "people.json"), "w", encoding="utf-8") as fh:
        json.dump({"meta": meta, "people": out}, fh, ensure_ascii=False, separators=(",", ":"))
    by = {}
    for p in out:
        by[p["g"]] = by.get(p["g"], 0) + 1
    print(f"wrote {len(out)} people:", by)


if __name__ == "__main__":
    main()
