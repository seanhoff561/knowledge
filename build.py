"""Build data/beliefs.json from the source files in data/.

Sources:
  data/skeleton.json   beliefs: categories, statements, probabilities, relations
  data/acting.json     actions: categories, statements, probabilities, relations,
                       plus the section pages, the schedule and the places pathways
  data/prose-*.json    summaries, evidence and sources for beliefs
  data/aprose-*.json   summaries, how-to steps, evidence and sources for actions
  data/glossary.json   people, places, things and concepts linked to Grokipedia:
                       {"g": page title, "m": [words that link to it], "i": 1 to ignore case}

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


def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return json.load(f)


def main():
    sk = load("skeleton.json")
    ac = load("acting.json")
    problems = []

    cats = [dict(c, part="b") for c in sk["cats"]] + [dict(c, part="a") for c in ac["cats"]]
    catids = {c["id"] for c in cats}
    secids = {s["id"] for s in ac.get("sections", [])}
    for c in ac["cats"]:
        if c.get("sec") not in secids:
            problems.append(f"category {c['id']}: unknown section {c.get('sec')}")

    items = sk["items"] + ac["items"]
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

    if problems:
        print(f"{len(problems)} problem(s); beliefs.json was NOT updated:")
        for p in problems:
            print("  -", p)
        sys.exit(1)

    out = {
        "cats": cats,
        "kinds": dict(sk["kinds"], **ac.get("kinds", {})),
        "grades": sk["grades"],
        "items": items,
        "sections": ac.get("sections", []),
        "schedule": ac.get("schedule", {}),
        "places": ac.get("places", []),
        "gloss": gloss,
    }
    with open(os.path.join(DATA, "beliefs.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    nb, na = len(sk["items"]), len(ac["items"])
    print(f"Wrote data/beliefs.json: {nb} beliefs, {na} actions, {checks} logical checks, all satisfied, {len(gloss)} Grokipedia links.")


if __name__ == "__main__":
    main()
