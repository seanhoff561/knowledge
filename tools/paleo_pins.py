"""Where each deep-time pin was on the globe, for every coastline slice.

Reads data/timeline-*.json, takes the pins of stops older than 2.5 million years,
and asks the GPlates Web Service (model MERDITH2021, the same as the coastlines)
where each site was at each slice. Writes data/geo/pins.json:
  {"lon,lat": {"<Ma>": [lon, lat] or null}}
null means the site's rocks are not part of the reconstruction at that time.
Run after editing the timeline:  python tools/paleo_pins.py
"""
import glob
import json
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")


def age_ma(s):
    if s.get("ago") is not None:
        return s["ago"] / 1e6
    return None


def main():
    slices = json.load(open(os.path.join(DATA, "geo", "index.json")))
    pts = set()
    for path in glob.glob(os.path.join(DATA, "timeline-*.json")):
        for s in json.load(open(path, encoding="utf-8")):
            a = age_ma(s)
            if a is None or a < 2.5:
                continue
            for p in s.get("pins", []):
                pts.add((round(p["ll"][0], 2), round(p["ll"][1], 2)))
    pts = sorted(pts)
    out = {f"{x},{y}": {} for x, y in pts}

    def one(t):
        res = {}
        for i in range(0, len(pts), 80):
            chunk = pts[i:i + 80]
            q = ",".join(f"{x},{y}" for x, y in chunk)
            url = f"https://gws.gplates.org/reconstruct/reconstruct_points/?points={q}&time={t}&model=MERDITH2021&return_null_points"
            got = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "knowledge-app"}), timeout=120).read())["coordinates"]
            for (x, y), c in zip(chunk, got):
                ok = c and abs(c[0]) <= 180 and abs(c[1]) <= 90
                res[f"{x},{y}"] = [round(c[0], 2), round(c[1], 2)] if ok else None
        return t, res

    with ThreadPoolExecutor(4) as ex:
        for t, res in ex.map(one, slices):
            for k, v in res.items():
                out[k][str(t)] = v
    with open(os.path.join(DATA, "geo", "pins.json"), "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    found = sum(v is not None for d in out.values() for v in d.values())
    print(f"{len(pts)} sites x {len(slices)} slices, {found} positions found")


if __name__ == "__main__":
    main()
