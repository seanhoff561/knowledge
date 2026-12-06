"""Build data/beliefs.json from data/skeleton.json and data/prose-*.json.

Run from anywhere:  python build.py

It checks that the numbers are logically consistent and that every link
points to a real belief. If anything is wrong it lists the problems and
does not write beliefs.json, so the live site never gets inconsistent data.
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
    d = load("skeleton.json")
    items = d["items"]
    byid = {}
    problems = []

    for it in items:
        if it["id"] in byid:
            problems.append(f"duplicate id: {it['id']}")
        byid[it["id"]] = it
        if not 0 <= it["p"] <= 100:
            problems.append(f"{it['id']}: probability {it['p']} is outside 0-100")
        if it["c"] not in {c["id"] for c in d["cats"]}:
            problems.append(f"{it['id']}: unknown category {it['c']}")

    prose = {}
    for path in sorted(glob.glob(os.path.join(DATA, "prose-*.json"))):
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
        for k in ("s", "for", "against", "src"):
            if not e.get(k):
                problems.append(f"{it['id']}: prose is missing '{k}'")
            it[k] = e.get(k)
        text = " ".join([e.get("s", "")] + e.get("for", []) + e.get("against", []))
        for m in re.findall(r"\[\[([^\]|]+)", text):
            if m not in byid:
                problems.append(f"{it['id']}: link to unknown id [[{m}]]")

    if problems:
        print(f"{len(problems)} problem(s); beliefs.json was NOT updated:")
        for p in problems:
            print("  -", p)
        sys.exit(1)

    with open(os.path.join(DATA, "beliefs.json"), "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote data/beliefs.json: {len(items)} beliefs, {checks} logical checks, all satisfied.")


if __name__ == "__main__":
    main()
