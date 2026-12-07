"""The "Ethnicity" lens for the globe: each country's population by broad group, and its largest group.

Figures: the ethnic-groups field of the CIA World Factbook (public domain; the last edition, kept at
github.com/factbook/factbook.json), which mostly repeats each country's own census. Canada and Venezuela,
which it cannot answer for, use their 2021 and 2011 censuses.
Groups: the US government's 2024 definitions (Statistical Policy Directive 15): White = origins in Europe;
Black = Black peoples of Africa; Asian = Central, East, Southeast or South Asia (split here); Middle Eastern
or North African; Indigenous peoples of the Americas; Pacific Islanders. Added to these: Aboriginal
Australians (with Pacific), mixed, and "White or mixed" for countries that count the two together. Turkey and
the Caucasus, which the definitions do not name, are with the Middle East; so are Sudanese Arabs and Tuareg.
Peoples that fit no single group, and "other" in the source, are left out, so shares need not add up to 100.

T below gives, per country, group: the source's percentages to add up, or one of
  all   nearly everyone (the source lists peoples or nationalities, not race, and all but a few belong here)
  most  the majority, but no figure is published
  some  a minority, but no figure is published
Every number is checked against the source text, so a typo or a changed source stops the build.

Run:  python tools/ethnicity.py   (updates the lens inside data/lenses.json; build_lenses.py also includes it)
"""
import html
import io
import json
import os
import re
import sys
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
CACHE = os.path.join(HERE, "cache", "lenses", "factbook.zip")
URL = "https://codeload.github.com/factbook/factbook.json/zip/refs/heads/master"

CATS = [("white", "White / European", "#5b8dd9"), ("black", "Black / African", "#3fa877"),
        ("easia", "East & Southeast Asian", "#c45a9c"), ("sasia", "South Asian", "#8b6fd0"), ("casia", "Central Asian", "#e3a0c8"),
        ("mena", "Middle Eastern & North African", "#dba53f"), ("indig", "Indigenous American", "#3bb3c4"),
        ("pacific", "Pacific Islander & Aboriginal", "#a9bf4b"), ("mixed", "Mixed", "#d8744c"),
        ("wm", "White or mixed, counted together", "#9aa7b8")]
EXTRA = {"asian"}   # Asian, kind not given: part of "Asian (all)" only

# basis: h = Hispanic is a separate question; b = by nationality or country of birth, so it misses the background of citizens; m = people could choose several
BASIS = {"b": "Counted by nationality or country of birth, not by race", "m": "People could choose more than one group",
         "h": "Hispanic people are counted within these groups, not as one of their own"}

ALL_BLACK = "COD SOM KEN LSO SEN MLI BEN NGA CMR TGO GHA GIN GNB LBR SLE BFA CAF COG GAB GNQ ZMB MWI SWZ AGO BDI GMB ERI ETH UGA RWA SSD CIV"
ALL_WHITE = "BLR UKR POL HUN MDA ROU LTU LVA EST ALB HRV SVN SVK CZE BIH MNE SRB"
ALL_EASIA = "IDN THA LAO VNM PRK KOR CHN TWN PHL JPN"
ALL_MENA = "ESH IRQ SYR IRN YEM"
T = {
    "TZA": "black 99", "ZWE": "black 99.6", "MOZ": "black 99; mixed 0.8", "BWA": "black 79+11+3", "DJI": "black 60+35",
    "ZAF": "black 80.9; mixed 8.8; white 7.8; sasia 2.6", "NAM": "black 50+9+7+7+5+4+3+0.5; mixed 6.5+2; white 6",
    "MRT": "black 40+30; mena 30", "NER": "black 53.1+21.2+6.5+5.9+0.8+0.4; mena 11+0.4", "TCD": "black most; mena 9.7",
    "SDN": "mena 70; black some", "MDG": "mixed most; easia some; black some",
    "TUN": "mena 98; white 1", "DZA": "mena 99", "MAR": "mena 99", "EGY": "mena 99.7", "LBY": "mena 97",
    "ISR": "mena 73.5+21.1", "LBN": "mena 95+4", "JOR": "mena 69.3+13.3+6.7+6.7+1.4 b", "SAU": "mena 90", "TUR": "mena 70+19",
    "ARE": "sasia 59.4; mena 11.6+10.2; easia 6.1 b", "KWT": "mena 30.4+27.4; asian 40.3; black 1 b", "OMN": "mena most; sasia some; black some",
    "PSE": "mena all", "ARM": "mena 98.1+1.1", "GEO": "mena 86.8+6.3+4.5", "AZE": "mena 94.8",
    "UZB": "casia 83.8+4.8+2.5+2.2; white 2.3", "TJK": "casia 84.3+13.8", "KGZ": "casia 73.8+14.8; white 5.1; easia 1.1",
    "TKM": "casia 85+5; white 4", "KAZ": "casia 71+3.3+1.5; white 14.9+1.9+1.1", "MNG": "easia 83.8+2.6+2+1.4+1.2+1.1; casia 3.8",
    "AFG": "sasia all", "IND": "sasia 72+25", "BGD": "sasia 99", "PAK": "sasia 44.7+15.4+14.1+8.4+7.6+3.6", "LKA": "sasia 74.9+11.2+9.2+4.2",
    "NPL": "sasia all", "BTN": "sasia all",
    "KHM": "easia 95.4+2.4+1.5", "MMR": "easia 68+9+7+4+3+2; sasia 2", "MYS": "easia 63.8+20.6; sasia 6", "BRN": "easia 67.4+9.6",
    "TLS": "easia most; pacific some",
    "RUS": "white 77.7+1.4", "NOR": "white 81.5+8.9", "SWE": "white 79.6+1.3; mena 1.9+1.4 b", "FRA": "white most; mena some; black some; easia some",
    "AUT": "white 80.8+2.6+1.9+1.6+1.3; mena 1.8 b", "DEU": "white 85.4+1.4+1+1; mena 1.8+1.1 b", "BGR": "white 78.5; mena 7.8",
    "GRC": "white 91.6+4.4 b", "CHE": "white 69.2+4.2+3.2+2.5+2.1+1.1; mena 1 b", "LUX": "white 52.9+14.5+7.6+3.7+3+2+1.3+1 b",
    "BEL": "white 75.2+4.1+2.4+2; mena 3.7+2", "NLD": "white 75.4+6.4; mena 2.4+2.4; easia 2", "PRT": "white 95 b", "ESP": "white 84.8+1.2; mena 1.7 b",
    "IRL": "white 76.6+0.6+9.9; asian 3.3; black 1.5", "ITA": "white most", "DNK": "white 84.2; mena 1.1 b",
    "GBR": "white 87.2; black 3; sasia 2.3+1.9; mixed 2", "ISL": "white 78.7+5.8+1+1 b", "FIN": "white 90.9", "CYP": "white 98.8 b",
    "MKD": "white 58.4+24.3+1.3; mena 3.9", "XKS": "white 92.9+1.6+1.5+0.6; mena 1.1",
    "FJI": "pacific 56.8+1.2; sasia 37.5", "VUT": "pacific 99", "NCL": "pacific 39.1+8.2+2.1+1; white 27.1; easia 1.4+0.9",
    "PNG": "pacific all", "SLB": "pacific 95.3+3.1+1.2", "NZL": "white 64.1; pacific 16.5+3.9+1.8+1.7; easia 4.9+1.5; sasia 4.7 m",
    "AUS": "white most; easia 5.5; sasia 3.1; pacific 2.9 m",
    "USA": "white 61.6; black 12.4; asian 6; indig 1.1; pacific 0.2; mixed 10.2 h", "PRI": "white 75.8; black 12.4; mixed 3.3 h",
    "GRL": "indig 88.1; white 7.1+0.9; easia 1.6 b", "FLK": "white 48.3+23.1 b",
    "MEX": "mixed 62; indig 21+7", "GTM": "mixed 56+0.1; indig 41.7+1.8; black 0.2", "BLZ": "mixed 52.9+25.9+6.1; indig 11.3; white 3.6+1.2; sasia 3.9; asian 1 m",
    "HND": "mixed 90; indig 7; black 2; white 1", "SLV": "mixed 86.3; white 12.7; indig 0.2; black 0.1", "NIC": "mixed 69; white 17; black 9; indig 5",
    "CRI": "wm 83.6; mixed 6.7; indig 2.4; black 1.1", "PAN": "mixed 65+6.8; indig 12.3; black 9.2; white 6.7",
    "CUB": "white 64.1; mixed 26.6; black 9.3", "HTI": "black 95", "DOM": "mixed 70.4; black 15.8; white 13.5", "JAM": "black 92.1; mixed 6.1; sasia 0.8",
    "BHS": "black 90.6; white 4.7; mixed 2.1", "TTO": "sasia 35.4; black 34.2; mixed 15.3+7.7",
    "COL": "wm 87.6; black 6.8; indig 4.3", "ECU": "mixed 77.5+7.7+1.4; indig 7.7; black 2+1.3; white 2.2", "PER": "mixed 60.2; indig 25.8; white 5.9; black 3.6",
    "BOL": "mixed 68+2; indig 20; white 5; black 1", "BRA": "mixed 45.3; white 43.5; black 10.2; indig 0.6; asian 0.4", "PRY": "mixed 95",
    "URY": "white 87.7; black 4.6; indig 2.4", "ARG": "wm 97.2; indig 2.4; black 0.4", "CHL": "wm 88.9; indig 9.1+0.7+1",
    "GUY": "sasia 39.8; black 29.3; mixed 19.9; indig 10.5", "SUR": "mixed 15.7+13.4; sasia 27.4; black 21.7; easia 13.7",
}
for names, g in ((ALL_BLACK, "black"), (ALL_WHITE, "white"), (ALL_EASIA, "easia"), (ALL_MENA, "mena")):
    for c in names.split():
        assert c not in T, c
        T[c] = g + " all"
T["Q34754"] = T["SOM"]   # Somaliland

# figures from elsewhere: ISO code -> (text with the numbers, year)
OWN = {
    # Statistics Canada, The Daily, 26 Oct 2022 and 21 Sep 2022 (White: "close to 70%"; Latin American 1.6% fits no one group)
    "CAN": ("White 70%, South Asian 7.1%, Chinese 4.7%, Black 4.3%, Filipino 2.6%, Arab 1.9%, Southeast Asian 1.1%, West Asian 1.0%, Indigenous 5.0%", "2021"),
    # 2011 census (INE), as given in Wikipedia's "Demographics of Venezuela"; the census report itself is offline
    "VEN": ("Moreno (mixed) 51.6%, White 43.6%, Black 3.6%", "2011"),
}
T["VEN"] = "mixed 51.6; white 43.6; black 3.6"
T["CAN"] = "white 70; sasia 7.1; easia 4.7+2.6+1.1; indig 5.0; black 4.3; mena 1.9+1.0 m"

NAMES = {"CIV": "africa/iv", "MMR": "east-n-southeast-asia/bm", "PSE": "middle-east/gz", "Q34754": "africa/so"}
SAME = {"all": 97, "most": 75, "some": 5}   # how strongly the map shades a share with no figure


def factbook():
    if not os.path.exists(CACHE) or "--refresh" in sys.argv:
        os.makedirs(os.path.dirname(CACHE), exist_ok=True)
        req = urllib.request.Request(URL, headers={"User-Agent": "knowledge-app lens builder (open-source educational globe)"})
        with open(CACHE, "wb") as f:
            f.write(urllib.request.urlopen(req, timeout=300).read())
    with open(CACHE, "rb") as f:
        z = zipfile.ZipFile(io.BytesIO(f.read()))
    out = {}
    for n in z.namelist():
        if not n.endswith(".json") or n.count("/") != 2:
            continue
        d = json.loads(z.read(n).decode("utf-8"))
        g = d.get("Government", {}).get("Country name", {})
        e = d.get("People and Society", {}).get("Ethnic groups", {})
        note = e.get("note") or ""
        t = e.get("text", "") + " " + (note if isinstance(note, str) else note.get("text", ""))
        t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()
        out[n.split("/", 1)[1][:-5]] = ([g.get(k, {}).get("text", "") for k in ("conventional short form", "conventional long form")], t)
    return out


def lens():
    with open(os.path.join(DATA, "countries.json"), encoding="utf-8") as f:
        C = json.load(f)["c"]
    fb = factbook()
    norm = lambda s: re.sub(r"[^a-z]", "", re.sub(r"\(.*?\)|^the ", "", s.lower()))
    by = {}
    for k, (ns, _) in fb.items():
        for n in ns:
            if n and norm(n) != "none":
                by.setdefault(norm(n), k)
    keys = [c[0] for c in CATS]
    v, g, y, b, bad = {}, {}, {}, {}, []
    for iso, spec in T.items():
        if iso in OWN:
            text, year = OWN[iso]
        else:
            k = NAMES.get(iso) or by.get(norm(C[iso]["n"]))
            if not k or not fb[k][1]:
                bad.append("%s: no source text" % iso)
                continue
            text = fb[k][1]
            m = re.search(r"\((?:[^()]*?)((?:19[5-9]|20[0-2])\d)(?:-\d+)?(?: est\.)?\)", text)
            year = m.group(1) if m else ""
        m = re.search(r" ([bmh])$", spec)
        if m:
            b[iso], spec = m.group(1), spec[:-2]
        have = [float(x) for x in re.findall(r"(?<![\d.])\d*\.?\d+(?=-\d+%|%)", text)] + [float(x) for x in re.findall(r"(\d+\.?\d*)%", text)]
        out = {}
        for part in spec.split("; "):
            grp, val = part.split(" ")
            assert grp in keys or grp in EXTRA, (iso, grp)
            if val in SAME:
                out[grp] = val
                continue
            nums = [float(x) for x in val.split("+")]
            bad += ["%s: %s%% is not in the source: %s" % (iso, x, text[:160]) for x in nums if x not in have]
            out[grp] = round(sum(nums), 1)
        size = lambda kk: SAME.get(out[kk], out[kk])
        if sum(size(kk) for kk in out) > 103 and b.get(iso) != "m":
            bad.append("%s: adds up to %s" % (iso, sum(size(kk) for kk in out)))
        out = dict(sorted(out.items(), key=lambda x: -size(x[0])))
        g[iso], v[iso] = out, next(kk for kk in out if kk in keys)
        if year:
            y[iso] = year
    if bad:
        raise ValueError("\n".join(bad))
    return {"id": "ethnic", "n": "Ethnicity", "unit": "", "fmt": "cat", "scale": "cat", "better": None,
            "cats": [{"k": k, "n": n, "c": c} for k, n, c in CATS], "basis": BASIS,
            "src": "CIA World Factbook (final edition) and national censuses", "url": "https://github.com/factbook/factbook.json",
            "note": "Broad groups as the US government defines them; Turkey and the Caucasus are with the Middle East",
            "v": dict(sorted(v.items())), "g": dict(sorted(g.items())), "y": dict(sorted(y.items())), "b": dict(sorted(b.items()))}


if __name__ == "__main__":
    L = lens()
    path = os.path.join(DATA, "lenses.json")
    with open(path, encoding="utf-8") as f:
        J = json.load(f)
    J["lenses"] = [x for x in J["lenses"] if x["id"] != L["id"]] + [L]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(J, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(DATA, "countries.json"), encoding="utf-8") as f:
        C = json.load(f)["c"]
    print("%d countries; none for: %s" % (len(L["v"]), ", ".join(C[k]["n"] for k in C if k not in L["v"])))
