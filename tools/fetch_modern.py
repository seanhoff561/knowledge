"""Today's coastlines and country borders for the time explorer.

Source: Natural Earth via the world-atlas package (public domain).
Writes data/geo/coast-0.json (land rings) and data/geo/borders.json (border lines),
each a list of flat [lon, lat, lon, lat, ...] arrays.
Run:  python tools/fetch_modern.py
"""
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from fetch_coastlines import dp, area  # noqa: E402

OUT = os.path.join(HERE, "..", "data", "geo")


def topo(url):
    return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "knowledge-app"}), timeout=120).read())


def decode_arcs(t):
    sx, sy = t["transform"]["scale"]
    tx, ty = t["transform"]["translate"]
    arcs = []
    for arc in t["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    return arcs


def ring(arcs, idx):
    pts = []
    for i in idx:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        pts += a if not pts else a[1:]
    return pts


def flat(pts):
    out = []
    for x, y in pts:
        out += [round(x, 2), round(y, 2)]
    return out


def main():
    land = topo("https://cdn.jsdelivr.net/npm/world-atlas@2/land-50m.json")
    arcs = decode_arcs(land)
    rings = []
    for g in land["objects"]["land"]["geometries"]:
        polys = g["arcs"] if g["type"] == "MultiPolygon" else [g["arcs"]]
        for poly in polys:
            pts = ring(arcs, poly[0])
            if len(pts) > 1 and pts[0] == pts[-1]:
                pts = pts[:-1]
            if len(pts) < 4 or area(pts) < 0.02:
                continue
            s = dp(pts + [pts[0]], 0.06)[:-1]
            if len(s) >= 4:
                rings.append(flat(s))
    with open(os.path.join(OUT, "coast-0.json"), "w") as fh:
        json.dump(rings, fh, separators=(",", ":"))

    countries = topo("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json")
    carcs = decode_arcs(countries)
    used = {}
    for g in countries["objects"]["countries"]["geometries"]:
        polys = g.get("arcs", [])
        if g["type"] == "Polygon":
            polys = [polys]
        for poly in polys:
            for r in poly:
                for i in r:
                    k = i if i >= 0 else ~i
                    used[k] = used.get(k, 0) + 1
    lines = [flat(dp(carcs[k], 0.05)) for k, n in used.items() if n > 1]
    with open(os.path.join(OUT, "borders.json"), "w") as fh:
        json.dump(lines, fh, separators=(",", ":"))
    print(len(rings), "land rings,", len(lines), "border lines")


if __name__ == "__main__":
    main()
