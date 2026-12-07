"""Year-by-year numbers for the globe's filters: the "over time" slider and the line charts in Compare.

Reads the tables that build_lenses.py, build_land.py and build_more.py already keep in tools/cache/lenses, so run those first.
Writes data/years/<filter id>.json  {"from", "to", "lo", "hi", "keep", "v": {iso3: [first year, value, value, ...]}}
   ("keep" is how many years an old figure stands in for a missing one; lo and hi are color bounds that suit every year)
and data/years/index.json  {filter id: [from, to]}. A filter is left out when its table has too few years.
Run:  python tools/build_years.py
"""
import csv
import io
import json
import os
import statistics

import build_lenses as B
import build_more as M

OUT = os.path.join(B.DATA, "years")
COL = {"age": "median_age__sex_all__age_all__variant_estimates"}
REGIME = {"Closed autocracy": "ca", "Electoral autocracy": "ea", "Electoral democracy": "ed", "Liberal democracy": "ld"}
SKIP = {"fh", "fh_score"}        # these join two tables
DROP0 = {"oil", "gasp", "coalp", "wheatp", "ricep", "warheads", "refin", "refout"}
FIRST = 1900


def temperature():
    text = B.fetch(B.OWID % "monthly-average-surface-temperatures-by-year", "owid-monthly-average-surface-temperatures-by-year.csv").decode("utf-8")
    s = {}
    for r in csv.DictReader(io.StringIO(text)):
        k = B.iso(r["code"])
        if k:
            for c, v in r.items():
                if c.startswith("_") and v:
                    s.setdefault(k, {}).setdefault(int(c[1:]), []).append(float(v))
    return {k: {y: sum(v) / 12 for y, v in d.items() if len(v) == 12} for k, d in s.items()}


def three(s):        # the average of each year and the two before it, as the map shows for deaths in war
    return {k: {y: (d[y] + d[y - 1] + d[y - 2]) / 3 for y in d if y - 1 in d and y - 2 in d} for k, d in s.items()}


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        os.remove(os.path.join(OUT, f))
    L = [x for f in ("lenses.json", "over/land.json", "over/more.json") for x in json.load(open(os.path.join(B.DATA, f), encoding="utf-8"))["lenses"]]
    index, total = {}, 0
    for x in L:
        id, url = x["id"], x.get("url", "")
        if "ourworldindata.org/grapher/" not in url or id in SKIP:
            continue
        s = temperature() if id == "temp" else M.population() if id == "pop" else B.owid(url.split("/")[-1], COL.get(id))
        if id == "conflict":
            s = three(s)
        if id == "regime":
            s = {k: {y: REGIME[v] for y, v in d.items() if v in REGIME} for k, d in s.items()}
        if id == "gini":
            s = {k: {y: v * 100 for y, v in d.items()} for k, d in s.items()}
        num = id != "regime"
        last = max(int(str(y)[-4:]) for y in (list(x["y"].values()) if "y" in x else [x["year"]]))
        s = {k: {y: v for y, v in d.items() if FIRST <= y <= last and (not num or isinstance(v, float)) and (id not in DROP0 or v > 0)} for k, d in s.items()}
        s = {k: d for k, d in s.items() if d}
        gaps = [b - a for d in s.values() for a, b in zip(sorted(d), sorted(d)[1:])]
        if not gaps:
            print("  %-9s left out: one year only" % id)
            continue
        step = statistics.mean(gaps)
        keep = 2 if step < 1.2 else 5 if step < 2.5 else 10
        if keep == 2:            # stop at the last year that most countries have reported
            real = {y: sum(1 for d in s.values() if y in d) for y in range(FIRST, last + 1)}
            last = max(y for y in real if real[y] >= max(real.values()) * .6)
        have = {y: sum(1 for d in s.values() if any(y - q in d for q in range(keep + 1))) for y in range(FIRST, last + 1)}
        peak = max(have.values())
        first = min(y for y in have if have[y] >= peak * .5)
        if last - first < 12:
            print("  %-9s left out: only %d to %d" % (id, first, last))
            continue
        out = {"from": first, "to": last, "keep": keep}
        if num:
            vs = sorted(v for d in s.values() for y, v in d.items() if y >= first and (not x["log"] or v > 0))
            fixed = x["scale"] == "div" or (x["lo"] == 0 and x["hi"] in (1, 100)) or id == "temp"
            out["lo"], out["hi"] = (x["lo"], x["hi"]) if fixed else (min(x["lo"], B.sig(B.pctl(vs, .04))), max(x["hi"], B.sig(B.pctl(vs, .96))))
        v, bad = {}, 0
        for k, d in sorted(s.items()):
            ys = [y for y in d if y >= first - keep]
            if not ys:
                continue
            v[k] = [min(ys)] + [(B.sig(d[y]) if num else d[y]) if y in d else None for y in range(min(ys), max(ys) + 1)]
            at = x.get("y", {}).get(k, x["year"])          # the newest figure must match the one on the map
            if id != "temp" and k in x["v"] and d.get(int(str(at)[-4:])) is not None:
                got = d[int(str(at)[-4:])]
                bad += (B.sig(got) if num else got) != x["v"][k]
        out["v"] = v
        p = os.path.join(OUT, id + ".json")
        json.dump(out, open(p, "w", encoding="utf-8"), separators=(",", ":"))
        index[id] = [first, last]
        total += os.path.getsize(p)
        print("  %-9s %d to %d, %3d countries, keeps %2d years, %3.0f KB, colors %s to %s%s" % (id, first, last, len(v), keep, os.path.getsize(p) / 1024, out.get("lo"), out.get("hi"), "  %d DIFFER FROM THE MAP" % bad if bad else ""))
    json.dump(index, open(os.path.join(OUT, "index.json"), "w"), separators=(",", ":"))
    print("%d filters, %.1f MB" % (len(index), total / 1e6))


if __name__ == "__main__":
    main()
