"""Build data/beliefs.json and data/time.json from the source files in data/.

Sources:
  data/skeleton.json   beliefs: categories, statements, probabilities, relations
  data/acting.json     actions: categories, statements, probabilities, relations,
                       plus the section pages, the schedule and the places pathways
  data/policies.json   policies: categories, names, statements, probabilities, relations
  data/prose-*.json    summaries, evidence and sources for beliefs and policies
  data/aprose-*.json   summaries, how-to steps, evidence and sources for actions
  data/glossary.json   people, places, things and concepts linked to Grokipedia:
                       {"g": page title, "m": [words that link to it], "i": 1 to ignore case}
  data/timeline-*.json moments for the time explorer; merged into data/time.json,
                       with each deep-time pin's ancient position from data/geo/pins.json
  data/news/YYYY-MM.json one month of Current events (see prompts/monthly-update.md);
                       checked here and listed in data/news/index.json
  data/news/days/YYYY-MM.json the daily briefings of a month (see prompts/daily-update.md);
                       checked and listed by tools/check_days.py, also run from here

Run from anywhere:  python build.py

It checks that every id and link exists and that the numbers obey the logical
relations. If anything is wrong it lists the problems and does not write
beliefs.json, so the live site never gets inconsistent data.
"""
import glob
import json
import os
import re
import sys

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
sys.path.insert(0, os.path.join(os.path.dirname(DATA), "tools"))
import check_days


def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return json.load(f)


def main():
    sk = load("skeleton.json")
    ac = load("acting.json")
    po = load("policies.json")
    problems = []

    cats = [dict(c, part="b") for c in sk["cats"]] + [dict(c, part="a") for c in ac["cats"]] + [dict(c, part="q") for c in po["cats"]]
    catids = {c["id"] for c in cats}
    secids = {s["id"] for s in ac.get("sections", [])}
    for c in ac["cats"]:
        if c.get("sec") not in secids:
            problems.append(f"category {c['id']}: unknown section {c.get('sec')}")

    items = sk["items"] + ac["items"] + po["items"]
    for it in po["items"]:
        if not it.get("n") or it["k"] != "policy":
            problems.append(f"{it['id']}: a policy needs a short name 'n' and the kind 'policy'")
    byid = {}
    for it in items:
        if it["id"] in byid:
            problems.append(f"duplicate id: {it['id']}")
        byid[it["id"]] = it
        if not 0 <= it["p"] <= 100:
            problems.append(f"{it['id']}: probability {it['p']} is outside 0-100")
        if it["c"] not in catids:
            problems.append(f"{it['id']}: unknown category {it['c']}")

    prose = {}
    for path in sorted(glob.glob(os.path.join(DATA, "prose-*.json")) + glob.glob(os.path.join(DATA, "aprose-*.json"))):
        for e in load(os.path.basename(path)):
            if e["id"] not in byid:
                problems.append(f"{os.path.basename(path)}: prose for unknown id {e['id']}")
            prose[e["id"]] = e

    checks = 0
    for it in items:
        for t, o in it.get("r", []):
            if o not in byid:
                problems.append(f"{it['id']}: relation to unknown id {o}")
                continue
            a, b = it["p"], byid[o]["p"]
            if t == "imp":
                checks += 1
                if a > b:
                    problems.append(f"{it['id']} ({a}%) implies {o} ({b}%), so it cannot be more likely")
            elif t == "ex":
                checks += 1
                if a + b > 100:
                    problems.append(f"{it['id']} ({a}%) and {o} ({b}%) exclude each other but sum to {a + b}%")
            elif t == "not":
                checks += 1
                if abs(a + b - 100) > 1e-9:
                    problems.append(f"{it['id']} ({a}%) and {o} ({b}%) are opposites but sum to {a + b}%")
            elif t not in ("bld", "con"):
                problems.append(f"{it['id']}: unknown relation type {t}")

        e = prose.get(it["id"])
        if not e:
            problems.append(f"{it['id']}: no prose")
            continue
        keys = ("s", "for", "against", "src") + (("how",) if it["k"] == "action" else ())
        for k in keys:
            if not e.get(k):
                problems.append(f"{it['id']}: prose is missing '{k}'")
            it[k] = e.get(k)
        text = " ".join([e.get("s", "")] + e.get("for", []) + e.get("against", []) + e.get("how", []))
        for m in re.findall(r"\[\[([^\]|]+)", text):
            if m not in byid:
                problems.append(f"{it['id']}: link to unknown id [[{m}]]")

    # references from the section pages, schedule and places
    refs = []
    for s in ac.get("sections", []):
        refs += [x[1] for x in s.get("loop", []) + s.get("core", [])]
        for x in s.get("dose", []) + s.get("ladder", []):
            refs += x[2]
    for v in ac.get("schedule", {}).values():
        for row in (v if isinstance(v[0], list) else [v]):
            refs += row[-1]
    for p in ac.get("places", []):
        for st in p["stages"]:
            refs += st["a"]
    for r in refs:
        if r not in byid:
            problems.append(f"sections/schedule/places refer to unknown id {r}")

    # glossary of Grokipedia links
    gloss = load("glossary.json") if os.path.exists(os.path.join(DATA, "glossary.json")) else []
    words = {}
    for e in gloss:
        if not re.fullmatch(r"[^\s#?]+", e.get("g", "")):
            problems.append(f"glossary: bad page title {e.get('g')!r}")
        if not e.get("m"):
            problems.append(f"glossary: {e.get('g')} has no words")
        for w in e.get("m", []):
            k = w.lower() if e.get("i") else w
            if k in words and words[k] != e["g"]:
                problems.append(f"glossary: '{w}' points to both {words[k]} and {e['g']}")
            words[k] = e["g"]

    # timeline for the explorer
    stops, kinds = [], {"life", "place", "event", "tech", "idea", "people"}
    for path in sorted(glob.glob(os.path.join(DATA, "timeline-*.json"))):
        stops += load(os.path.basename(path))
    seen_stop = set()
    for s in stops:
        sid = s.get("id", "?")
        if not sid.startswith("t-") or sid in seen_stop:
            problems.append(f"timeline: bad or duplicate id {sid}")
        seen_stop.add(sid)
        if sum(k in s for k in ("pre", "bb", "ago", "yr", "ahead")) != 1:
            problems.append(f"timeline {sid}: needs exactly one of pre, bb, ago, yr, ahead")
        for k in ("n", "d"):
            if not s.get(k):
                problems.append(f"timeline {sid}: missing '{k}'")
        for b in s.get("b", []):
            if b not in byid:
                problems.append(f"timeline {sid}: unknown belief id {b}")
        for p in s.get("pins", []):
            ll = p.get("ll") or []
            if len(ll) != 2 or not (-180 <= ll[0] <= 180 and -90 <= ll[1] <= 90):
                problems.append(f"timeline {sid}: pin {p.get('n')} has bad coordinates {ll}")
            if p.get("k") not in kinds or not p.get("g") or not p.get("n"):
                problems.append(f"timeline {sid}: pin {p.get('n')} needs n, g and a kind in {sorted(kinds)}")

    def when(s):  # years from 2026, for ordering
        if s.get("pre"):
            return -1e30
        if "bb" in s:
            return -13.787e9 + s["bb"] / 3.15576e7
        if "ago" in s:
            return -s["ago"]
        if "yr" in s:
            return s["yr"] - 2026
        return s["ahead"]

    stops.sort(key=when)
    geo = os.path.join(DATA, "geo")
    slices = json.load(open(os.path.join(geo, "index.json"))) if os.path.exists(os.path.join(geo, "index.json")) else []
    paleo = json.load(open(os.path.join(geo, "pins.json"))) if os.path.exists(os.path.join(geo, "pins.json")) else {}
    nearest = lambda ma: min(slices, key=lambda x: abs(x - ma)) if slices else None
    missing_paleo = 0
    for i, s in enumerate(stops):
        T = when(s)
        if T >= 0 or not slices:
            continue
        hi = -T / 1e6
        lo = -when(stops[i + 1]) / 1e6 if i + 1 < len(stops) else 0
        lo = max(lo, 0)
        if hi < 2.5 or lo > 1100:
            continue
        a, b = nearest(max(lo, 2.5)), nearest(min(hi, 1100))
        want = [x for x in slices if a <= x <= b]
        for p in s.get("pins", []):
            key = f"{round(p['ll'][0], 2)},{round(p['ll'][1], 2)}"
            if key not in paleo:
                missing_paleo += 1
                continue
            p["pp"] = {str(x): paleo[key].get(str(x)) for x in want if paleo[key].get(str(x))}

    news_index = check_news(problems, set(byid) | {st["id"] for st in stops})
    day_index = check_days.check(problems)

    if problems:
        print(f"{len(problems)} problem(s); beliefs.json was NOT updated:")
        for p in problems:
            print("  -", p)
        sys.exit(1)

    out = {
        "cats": cats,
        "kinds": dict(sk["kinds"], **ac.get("kinds", {}), **po.get("kinds", {})),
        "grades": sk["grades"],
        "items": items,
        "sections": ac.get("sections", []),
        "schedule": ac.get("schedule", {}),
        "places": ac.get("places", []),
        "gloss": gloss,
    }
    with open(os.path.join(DATA, "beliefs.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(DATA, "time.json"), "w", encoding="utf-8") as f:
        json.dump({"stops": stops, "slices": slices}, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(DATA, "news", "index.json"), "w", encoding="utf-8") as f:
        json.dump(news_index, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote data/news/index.json: {len(news_index)} month(s) of current events.")
    check_days.write(day_index)
    if missing_paleo:
        print(f"Note: {missing_paleo} deep-time pin(s) have no plate positions yet; run python tools/paleo_pins.py, then build again.")
    print(f"Wrote data/time.json: {len(stops)} moments on the timeline.")
    nb, na, nq = len(sk["items"]), len(ac["items"]), len(po["items"])
    print(f"Wrote data/beliefs.json: {nb} beliefs, {na} actions, {nq} policies, {checks} logical checks, all satisfied, {len(gloss)} Grokipedia links.")


AREAS = {"politics", "conflict", "economy", "science", "tech", "health", "climate", "space", "society"}


def check_news(problems, known):
    """Check every month of Current events and return the list of months, newest first."""
    os.makedirs(os.path.join(DATA, "news"), exist_ok=True)
    index = []
    for path in sorted(glob.glob(os.path.join(DATA, "news", "[0-9][0-9][0-9][0-9]-[0-9][0-9].json"))):
        name = os.path.basename(path)[:-5]
        try:
            with open(path, encoding="utf-8") as f:
                m = json.load(f)
        except ValueError as e:
            problems.append(f"news/{name}.json is not valid JSON: {e}")
            continue
        where = f"news/{name}"
        if m.get("month") != name:
            problems.append(f"{where}: 'month' should be {name!r}")
        imp = m.get("importance")
        if not isinstance(imp, (int, float)) or not 0 <= imp <= 100:
            problems.append(f"{where}: 'importance' must be a number from 0 to 100")
        if not m.get("headline"):
            problems.append(f"{where}: missing 'headline'")
        seen = set()
        for st in m.get("stories", []):
            sid = st.get("id", "?")
            if sid in seen:
                problems.append(f"{where}: story id {sid} is used twice")
            seen.add(sid)
            for k in ("t", "area", "p", "impact"):
                if k not in st:
                    problems.append(f"{where}/{sid}: missing '{k}'")
            if st.get("area") not in AREAS:
                problems.append(f"{where}/{sid}: area {st.get('area')!r} is not one of {sorted(AREAS)}")
            for k in ("p", "impact"):
                v = st.get(k)
                if v is not None and (not isinstance(v, (int, float)) or not 0 <= v <= 100):
                    problems.append(f"{where}/{sid}: '{k}' must be from 0 to 100")
            for b in st.get("b", []):
                if b not in known:
                    problems.append(f"{where}/{sid}: links to unknown belief, action or moment {b!r}")
            for src in st.get("src", []):
                if not (isinstance(src, list) and len(src) == 2 and str(src[1]).startswith("http")):
                    problems.append(f"{where}/{sid}: each source must be [label, url]")
        for u in m.get("updates", []):
            if u.get("id") not in known:
                problems.append(f"{where}: update for unknown id {u.get('id')!r}")
        for c in m.get("charities", []):
            if not str(c.get("url", "")).startswith("http"):
                problems.append(f"{where}: charity {c.get('n')!r} needs a donation url")
        index.append({"month": name, "importance": imp, "headline": m.get("headline", ""), "n": len(m.get("stories", []))})
    index.sort(key=lambda x: x["month"], reverse=True)
    return index


if __name__ == "__main__":
    main()
