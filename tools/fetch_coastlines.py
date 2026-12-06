"""Download past coastlines from the GPlates Web Service and simplify them.

Writes data/geo/coast-<Ma>.json for each time slice: a list of rings, each a flat
list [lon, lat, lon, lat, ...] rounded to 0.1 degree. The app draws the nearest
slice for the time being shown.

Plate model: Merdith et al. 2021 (MERDITH2021), which reaches back 1 billion years.
Run:  python tools/fetch_coastlines.py
"""
import json
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "geo")
TIMES = [5, 10, 20, 30, 40, 50, 66, 80, 90, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280,
         300, 320, 340, 360, 380, 400, 420, 440, 460, 480, 500, 520, 540, 560, 580, 600, 630,
         660, 700, 750, 800, 850, 900, 950, 1000]
TOL = 0.25        # simplification tolerance, degrees
MIN_AREA = 0.6    # drop rings smaller than this many square degrees


def dp(pts, tol):
    """Douglas-Peucker on a list of (x, y)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        n = math.hypot(dx, dy) or 1e-12
        best, bi = -1, -1
        for i in range(a + 1, b):
            x0, y0 = pts[i]
            d = abs(dy * x0 - dx * y0 + x2 * y1 - y2 * x1) / n if (dx or dy) else math.hypot(x0 - x1, y0 - y1)
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def area(pts):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))) / 2


def rings(geom):
    if geom["type"] == "Polygon":
        yield from geom["coordinates"][:1]
    elif geom["type"] == "MultiPolygon":
        for poly in geom["coordinates"]:
            yield from poly[:1]


def fetch(t):
    url = f"https://gws.gplates.org/reconstruct/coastlines/?time={t}&model=MERDITH2021"
    data = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "knowledge-app"}), timeout=180).read())
    out = []
    for f in data["features"]:
        for r in rings(f["geometry"]):
            pts = [(round(x, 3), round(y, 3)) for x, y in r]
            if len(pts) > 1 and pts[0] == pts[-1]:
                pts = pts[:-1]
            if len(pts) < 4 or area(pts) < MIN_AREA:
                continue
            s = dp(pts + [pts[0]], TOL)[:-1]
            if len(s) < 4:
                continue
            flat = []
            for x, y in s:
                flat += [round(x, 1), round(y, 1)]
            out.append(flat)
    path = os.path.join(OUT, f"coast-{t}.json")
    with open(path, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    return t, len(out), os.path.getsize(path)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    with ThreadPoolExecutor(4) as ex:
        for t, n, size in ex.map(fetch, TIMES):
            print(f"{t:>5} Ma  {n:>4} rings  {size // 1024} KB")
    with open(os.path.join(OUT, "index.json"), "w") as fh:
        json.dump(TIMES, fh)
