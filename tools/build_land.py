"""Climate and farming for the globe's "Current" view.

Writes
  data/over/climate-{1901,1991,2071}.png   climate zones of 1901-1930, 1991-2020 and 2071-2099 (SSP2-4.5), as pictures
  data/over/crops.png                      how well the land suits crops
  data/over/land.json                      {"c": {iso3: {"z": % of land per climate group, "t": the biggest detailed zones,
                                            "f": the same groups in 2071-2099, "trop": % between the tropics, "lat": [south, north]}},
                                            "lenses": [...], "zones": {...}}
Sources (cached in tools/cache/over and tools/cache/lenses; downloaded once, by hand or by this script):
  koppen/koppen_geiger_tif.zip  Beck et al. 2023, CC BY 4.0, https://figshare.com/articles/dataset/21789074
  suit/SUIT.ZIP                 Ramankutty et al. 2002, suitability for agriculture from temperature, moisture and soil,
                                https://sage.nelson.wisc.edu/data-and-models/atlas-of-the-biosphere/
  Our World in Data country tables (see TABLES)
Run:  python tools/build_land.py     (needs numpy and Pillow)
"""
import io
import json
import os
import struct
import zipfile

import numpy as np
from PIL import Image, ImageDraw

import build_lenses as B

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "cache", "over")
OUT = os.path.join(HERE, "..", "data", "over")
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- climate zones
# number in the maps: (code, plain name, group, colour)
Z = {1: ("Af", "Rainforest", "A", "#0b6b3a"), 2: ("Am", "Monsoon", "A", "#1f9150"), 3: ("Aw", "Savanna", "A", "#6fbf4b"),
     4: ("BWh", "Hot desert", "B", "#e0872f"), 5: ("BWk", "Cold desert", "B", "#e8b98a"), 6: ("BSh", "Hot dry grassland", "B", "#e8c04a"), 7: ("BSk", "Cold dry grassland", "B", "#e9dc9a"),
     8: ("Csa", "Mediterranean, hot summer", "C", "#c8558f"), 9: ("Csb", "Mediterranean, cooler summer", "C", "#d986b0"), 10: ("Csc", "Mediterranean, cooler summer", "C", "#d986b0"),
     11: ("Cwa", "Mild, dry winter", "C", "#a99ce0"), 12: ("Cwb", "Mild, dry winter", "C", "#a99ce0"), 13: ("Cwc", "Mild, dry winter", "C", "#a99ce0"),
     14: ("Cfa", "Humid, hot summer", "C", "#6a5acd"), 15: ("Cfb", "Mild and damp (oceanic)", "C", "#7d8ff0"), 16: ("Cfc", "Mild and damp (oceanic)", "C", "#7d8ff0")}
for i, c in enumerate(["Dsa", "Dsb", "Dsc", "Dsd", "Dwa", "Dwb", "Dwc", "Dwd", "Dfa", "Dfb", "Dfc", "Dfd"], 17):
    last = c[2]
    Z[i] = (c, {"a": "Cold winter, hot summer", "b": "Cold winter, warm summer", "c": "Subarctic", "d": "Severe subarctic"}[last], "D",
            {"a": "#58b4d8", "b": "#3f93c6", "c": "#2c6a9e", "d": "#204a78"}[last])
Z[29] = ("ET", "Tundra", "E", "#b9c4cc")
Z[30] = ("EF", "Ice cap", "E", "#f2f5f8")
GROUPS = [{"k": "A", "n": "Tropical", "c": "#1f9150", "d": "every month averages 18 °C or more"},
          {"k": "B", "n": "Dry", "c": "#e0a13c", "d": "less rain than the heat can dry up"},
          {"k": "C", "n": "Mild", "c": "#7d6fdc", "d": "coldest month above 0 °C"},
          {"k": "D", "n": "Cold winter", "c": "#3f93c6", "d": "coldest month below 0 °C, warmest above 10 °C"},
          {"k": "E", "n": "Polar", "c": "#cfd8de", "d": "no month reaches 10 °C"}]


def koppen(name):
    with zipfile.ZipFile(os.path.join(SRC, "koppen", "koppen_geiger_tif.zip")) as z:
        return np.array(Image.open(io.BytesIO(z.read(name))))


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def picture(grid, colours, name):
    """A palette PNG: index 0 is see-through."""
    im = Image.fromarray(grid.astype(np.uint8), "P")
    pal = [0] * 768
    for i, c in colours.items():
        pal[i * 3:i * 3 + 3] = rgb(c)
    im.putpalette(pal)
    p = os.path.join(OUT, name)
    im.save(p, transparency=0, optimize=True, bits=5 if max(colours) < 32 else 8)
    print("  %s %dx%d %.0f KB" % (name, im.width, im.height, os.path.getsize(p) / 1024))


# ---------------------------------------------------------------- crop suitability (an ESRI binary grid)
def suitability():
    z = zipfile.ZipFile(os.path.join(SRC, "suit", "SUIT.ZIP"))
    hdr, idx, dat = z.read("suit/hdr.adf"), z.read("suit/w001001x.adf"), z.read("suit/w001001.adf")
    per_row, _, tw, _, th = struct.unpack(">5i", hdr[288:308])
    W, H = 720, 360
    out = np.full((H, W), -1.0, np.float32)
    for t in range((len(idx) - 100) // 8):
        off, size = struct.unpack(">2i", idx[100 + t * 8:108 + t * 8])
        r, c = (t // per_row) * th, (t % per_row) * tw
        if size * 2 < tw * th * 4 or r >= H or c >= W:
            continue
        a = np.frombuffer(dat, ">f4", tw * th, off * 2 + 2).reshape(th, tw)
        h, w = min(th, H - r), min(tw, W - c)
        out[r:r + h, c:c + w] = a[:h, :w]
    out[(out < 0) | (out > 1)] = np.nan
    return out


# ---------------------------------------------------------------- which country each cell is in
def country_grid(W, H):
    feats = json.load(open(os.path.join(HERE, "..", "data", "geo", "countries.json"), encoding="utf-8"))["features"]
    im = Image.new("I", (W, H), 0)
    d = ImageDraw.Draw(im)
    def size(f):
        g = f["geometry"]
        ps = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        return sum((max(x for x, _ in p[0]) - min(x for x, _ in p[0])) * (max(y for _, y in p[0]) - min(y for _, y in p[0])) for p in ps)
    ids, box = [None], {}
    for f in sorted(feats, key=size, reverse=True):     # small ones last, so a country inside another is kept
        ids.append(f["id"])
        g = f["geometry"]
        ps = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for p in ps:
            xy = [((x + 180) / 360 * W - .5, (90 - y) / 180 * H - .5) for x, y in p[0]]
            if len(xy) > 2:
                d.polygon(xy, fill=len(ids) - 1, outline=len(ids) - 1)
        ys = [y for p in ps for _, y in p[0]]
        box[f["id"]] = [round(min(ys), 1), round(max(ys), 1)]
    return np.array(im), ids, box


def main():
    now = koppen("1991_2020/koppen_geiger_0p1.tif")
    then = koppen("1901_1930/koppen_geiger_0p1.tif")
    later = koppen("2071_2099/ssp245/koppen_geiger_0p1.tif")
    H, W = now.shape
    cols = {i: v[3] for i, v in Z.items()}
    print("pictures")
    for a, n in ((then, "1901"), (now, "1991"), (later, "2071")):
        picture(a, cols, "climate-%s.png" % n)

    s = suitability()
    print("suitability: mean of land %.3f, range %.2f-%.2f" % (np.nanmean(s), np.nanmin(s), np.nanmax(s)))
    # smooth from 0.5 to 0.1 degrees, then keep to the land cells of the climate map
    v = np.where(np.isnan(s), 0, s); w = (~np.isnan(s)).astype(np.float32)
    up = lambda a: np.array(Image.fromarray(a.astype(np.float32), "F").resize((W, H), Image.BILINEAR))
    fine = up(v) / np.maximum(up(w), 1e-3)
    fine[up(w) < .02] = 0
    land = now > 0
    steps = np.clip(np.round(fine * 20), 0, 20).astype(np.uint8) + 1
    stops = [(0, "#3a3129"), (.15, "#7a4a2a"), (.35, "#c98a3a"), (.6, "#d9cf5a"), (1, "#3fae4e")]
    def ramp(t):
        for (a, c), (b, e) in zip(stops, stops[1:]):
            if t <= b:
                u = (t - a) / (b - a)
                return "#%02x%02x%02x" % tuple(round(x + (y - x) * u) for x, y in zip(rgb(c), rgb(e)))
    picture(np.where(land, steps, 0), {i + 1: ramp(i / 20) for i in range(21)}, "crops.png")

    ci, ids, box = country_grid(W, H)
    lat = 90 - (np.arange(H) + .5) / H * 180
    area = np.repeat(np.cos(np.radians(lat))[:, None], W, 1)
    grp = np.zeros(31, int)
    for i, z in Z.items():
        grp[i] = "ABCDE".index(z[2]) + 1
    n = len(ids)
    def share(mask_vals, k):    # area per country and class, over land cells
        m = (ci > 0) & (mask_vals > 0)
        return np.bincount(ci[m] * k + mask_vals[m], area[m], n * k).reshape(n, k)
    G, F, D, P = share(grp[now], 6), share(grp[later], 6), share(now.astype(int), 31), share(grp[then], 6)
    trop = np.abs(lat) <= 23.436
    m = (ci > 0) & land
    tot = np.bincount(ci[m], area[m], n)
    inT = np.bincount(ci[m], (area * trop[:, None])[m], n)
    suit = np.bincount(ci[m], (area * fine)[m], n)
    moved = np.bincount(ci[m], (area * ((later > 0) & (grp[now] != grp[later])))[m], n)
    C, miss = {}, []
    for i in range(1, n):
        iso = ids[i]
        if not tot[i]:
            miss.append(iso); continue
        pc = lambda A: {k: round(100 * x / A[i].sum(), 1) for k, x in zip("ABCDE", A[i][1:]) if x / A[i].sum() >= .005}
        names = {}
        for z in range(1, 31):
            if D[i][z]:
                names[Z[z][1]] = names.get(Z[z][1], 0) + D[i][z]
        C[iso] = {"z": pc(G), "f": pc(F), "p": pc(P), "t": [[a, round(100 * b / tot[i])] for a, b in sorted(names.items(), key=lambda q: -q[1])[:3] if b / tot[i] >= .05],
                  "trop": round(100 * inT[i] / tot[i]), "move": round(100 * moved[i] / tot[i], 1), "lat": box[iso], "suit": round(100 * suit[i] / tot[i], 1)}
    print("countries %d, too small to measure: %s" % (len(C), " ".join(miss)))

    koppen_src = ("Beck et al. 2023 (CC BY 4.0)", "https://doi.org/10.1038/s41597-023-02549-6")
    this = B.datetime.date.today().year
    L = []
    def add(x, g):
        x["g0"] = g; L.append(x); print("  %-10s %3d countries, %s" % (x["id"], len(x["v"]), x.get("year")))
    add(B.cat_lens("climate", "Main climate", GROUPS, {k: ("1991–2020", max(v["z"], key=v["z"].get)) for k, v in C.items()}, *koppen_src,
                   "The Köppen climate group covering the most land"), "Land and climate")
    add(B.num_lens("tropical", "How tropical", "%", "pct", {k: ("1991–2020", v["z"].get("A", 0)) for k, v in C.items()}, *koppen_src,
                   "Share of land where every month averages 18 °C or more, with enough rain", lo=0, hi=100, better="hi"), "Land and climate")
    add(B.num_lens("shift", "Climate changing by 2071–2099", "%", "pct", {k: ("2071–2099", v["move"]) for k, v in C.items()}, *koppen_src,
                   "Share of land that moves to another climate group, if emissions follow a middle path (SSP2-4.5)", lo=0, hi=40, better="lo"), "Land and climate")
    add(B.num_lens("crops", "Land that suits crops", "%", "pct", {k: ("2002", v["suit"]) for k, v in C.items() if k != "ATA"}, "Ramankutty et al. 2002, University of Wisconsin",
                   "https://sage.nelson.wisc.edu/data-and-models/atlas-of-the-biosphere/mapping-the-biosphere/land-use/suitability-for-agriculture",
                   "From temperature, rain and soil, without irrigation", lo=0, hi=80, better="hi"), "Land and climate")
    T = [("arable", "Land under crops now", "%", "pct", "share-of-land-area-used-for-arable-agriculture", "FAO via Our World in Data", "Share of land plowed and sown", {"better": "hi"}),
         ("rain", "Rainfall", "mm", "num", "average-precipitation-per-year", "Copernicus ERA5 via Our World in Data", "Rain and snow in a year, in millimeters", {}),
         ("yield", "Grain per hectare", "t", "1dp", "cereal-yield", "FAO via Our World in Data", "Metric tons of grain harvested per hectare: soil and rain, but also seed, fertilizer and machines", {"better": "hi"}),
         ("irrig", "Farmland that is watered", "%", "pct", "agricultural-land-irrigation", "FAO via Our World in Data", "Share of farmland that is irrigated", {}),
         ("farmjobs", "People who farm", "%", "pct", "share-of-the-labor-force-employed-in-agriculture", "International Labour Organization via Our World in Data", "Share of workers in farming, forestry and fishing", {})]
    for id, n2, unit, fmt, slug, src, note, kw in T:
        data = B.latest(B.owid(slug), this - (20 if id == "irrig" else 8))
        add(B.num_lens(id, n2, unit, fmt, data, src, B.OWID_PAGE % slug, note, **kw), "Land and climate")
    out = {"built": B.datetime.date.today().isoformat(), "groups": GROUPS, "zones": [[z[1], z[3], z[2]] for z in Z.values()], "c": C, "lenses": L}
    seen, zs = set(), []
    for z in out["zones"]:
        if z[0] not in seen:
            seen.add(z[0]); zs.append(z)
    out["zones"] = zs
    p = os.path.join(OUT, "land.json")
    json.dump(out, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("wrote land.json %.0f KB" % (os.path.getsize(p) / 1024))
    for k in "BRA IND USA EGY NLD RUS IDN SGP KEN UKR AUS SAU COD".split():
        print(k, C.get(k))


if __name__ == "__main__":
    main()
