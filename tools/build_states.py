"""US state outlines and capitals for the globe quizzes: writes data/geo/states.json.

Outlines: us-atlas (github.com/topojson/us-atlas), made from the US Census Bureau's public-domain
cartographic boundary files. Put states-10m.json in tools/cache/states/ first.
Capital positions are hand-kept; each must fall inside its state or the build stops.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
CAP = """Alabama|Montgomery|-86.30,32.38;Alaska|Juneau|-134.42,58.30;Arizona|Phoenix|-112.07,33.45;Arkansas|Little Rock|-92.29,34.75
California|Sacramento|-121.49,38.58;Colorado|Denver|-104.99,39.74;Connecticut|Hartford|-72.68,41.76;Delaware|Dover|-75.52,39.16
Florida|Tallahassee|-84.28,30.44;Georgia|Atlanta|-84.39,33.75;Hawaii|Honolulu|-157.83,21.33;Idaho|Boise|-116.20,43.62
Illinois|Springfield|-89.65,39.80;Indiana|Indianapolis|-86.16,39.77;Iowa|Des Moines|-93.61,41.59;Kansas|Topeka|-95.68,39.05
Kentucky|Frankfort|-84.87,38.20;Louisiana|Baton Rouge|-91.15,30.45;Maine|Augusta|-69.78,44.31;Maryland|Annapolis|-76.52,38.98
Massachusetts|Boston|-71.08,42.35;Michigan|Lansing|-84.55,42.73;Minnesota|Saint Paul|-93.09,44.95;Mississippi|Jackson|-90.18,32.30
Missouri|Jefferson City|-92.17,38.57;Montana|Helena|-112.03,46.59;Nebraska|Lincoln|-96.70,40.81;Nevada|Carson City|-119.77,39.16
New Hampshire|Concord|-71.54,43.21;New Jersey|Trenton|-74.75,40.23;New Mexico|Santa Fe|-105.94,35.69;New York|Albany|-73.77,42.66
North Carolina|Raleigh|-78.64,35.78;North Dakota|Bismarck|-100.77,46.81;Ohio|Columbus|-83.00,39.96;Oklahoma|Oklahoma City|-97.52,35.47
Oregon|Salem|-123.03,44.94;Pennsylvania|Harrisburg|-76.88,40.27;Rhode Island|Providence|-71.42,41.82;South Carolina|Columbia|-81.03,34.00
South Dakota|Pierre|-100.34,44.37;Tennessee|Nashville|-86.78,36.16;Texas|Austin|-97.74,30.27;Utah|Salt Lake City|-111.89,40.76
Vermont|Montpelier|-72.58,44.26;Virginia|Richmond|-77.44,37.54;Washington|Olympia|-122.90,47.03;West Virginia|Charleston|-81.63,38.35
Wisconsin|Madison|-89.40,43.07;Wyoming|Cheyenne|-104.82,41.14"""


def inside(p, rings):
    c = False
    for r in rings:
        for (x1, y1), (x2, y2) in zip(r, r[1:]):
            if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1:
                c = not c
    return c


def main():
    with open(os.path.join(HERE, "cache", "states", "states-10m.json"), encoding="utf-8") as f:
        T = json.load(f)
    (sx, sy), (tx, ty) = T["transform"]["scale"], T["transform"]["translate"]
    arcs = []
    for a in T["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in a:
            x += dx
            y += dy
            pts.append([round(x * sx + tx, 2), round(y * sy + ty, 2)])
        arcs.append(pts)

    def ring(ids):
        out = []
        for i in ids:
            for p in (arcs[i] if i >= 0 else arcs[~i][::-1]):
                if not out or out[-1] != p:
                    out.append(p)
        return out

    caps = {}
    for x in CAP.replace("\n", ";").split(";"):
        s, c, ll = x.split("|")
        caps[s] = (c, [float(v) for v in ll.split(",")])
    feats = []
    for g in T["objects"]["states"]["geometries"]:
        n = g["properties"]["name"]
        if n not in caps:
            continue   # territories and the District of Columbia
        polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        polys = [[r for r in map(ring, p) if len(r) >= 5] for p in polys]
        polys = [p for p in polys if p]
        cap, ll = caps[n]
        if not inside(ll, [r for p in polys for r in p]):
            raise ValueError("%s is not inside %s" % (cap, n))
        feats.append({"type": "Feature", "id": n, "cap": cap, "ll": ll, "geometry": {"type": "MultiPolygon", "coordinates": polys}})
    assert len(feats) == 50
    out = os.path.join(HERE, "..", "data", "geo", "states.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": sorted(feats, key=lambda x: x["id"])}, f, separators=(",", ":"))
    print("50 states, %d KB" % (os.path.getsize(out) / 1024))


if __name__ == "__main__":
    main()
