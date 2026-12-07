"""Lenses for the globe's "Current" view: one number (or category) per country, used to colour the map.

Writes
  data/lenses.json   {"built", "lenses": [...], "blocs": {...}}
Each lens comes from one downloaded, citable dataset (mostly Our World in Data grapher CSVs, which carry
ISO 3166-1 alpha-3 codes), keyed by the alpha-3 codes of data/countries.json. Values are rounded to three
significant figures. A lens has "year" (the most common data year) and, when years differ by country,
"y" with every country's year. "lo"/"hi" are colour-scale bounds (5th/95th percentile unless the index has
natural bounds). Alliance and bloc memberships are hand-kept lists (BLOCS below), checked against news of
late 2026; update them when membership changes.
Downloads are cached in tools/cache/lenses/; delete a file there (or run with --refresh) to fetch it again.
Run:  python tools/build_lenses.py [--refresh]
Standard library only.
"""
import csv
import datetime
import io
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.request
import zipfile
from collections import Counter

import ethnicity

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
CACHE = os.path.join(HERE, "cache", "lenses")
UA = {"User-Agent": "knowledge-app lens builder (open-source educational globe)"}
REFRESH = "--refresh" in sys.argv
OWID = "https://ourworldindata.org/grapher/%s.csv?v=1&csvType=full&useColumnShortNames=true"
OWID_PAGE = "https://ourworldindata.org/grapher/%s"
FIX = {"OWID_KOS": "XKS", "XKX": "XKS", "KOS": "XKS", "XKO": "XKS", "KSV": "XKS",   # Kosovo is XKS in countries.json
       "OWID_CYN": "Q23681", "CTU": "Q23681",   # Northern Cyprus (Wikidata id in countries.json; CTU is RSF's code)
       "OWID_SML": "Q34754"}                     # Somaliland

with open(os.path.join(DATA, "countries.json"), encoding="utf-8") as f:
    TARGET = set(json.load(f)["c"])


# ---------------------------------------------------------------- downloading

def fetch(url, name, headers=None, tries=5):
    """Bytes of url, cached as tools/cache/lenses/<name>."""
    path = os.path.join(CACHE, name)
    if os.path.exists(path) and not REFRESH:
        with open(path, "rb") as f:
            return f.read()
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={**UA, **(headers or {})})
            body = urllib.request.urlopen(req, timeout=300).read()
            break
        except urllib.error.HTTPError as e:
            if e.code in (403, 404) or i == tries - 1:
                raise
            time.sleep(10 * (i + 1))
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if i == tries - 1:
                raise
            time.sleep(10 * (i + 1))
    os.makedirs(CACHE, exist_ok=True)
    with open(path, "wb") as f:
        f.write(body)
    return body


def iso(code):
    code = FIX.get(code, code)
    return code if code in TARGET else None


def owid(slug, col=None):
    """{iso3: {year: value}} from an OWID grapher CSV; col defaults to the first value column."""
    text = fetch(OWID % slug, "owid-%s.csv" % slug).decode("utf-8")
    rows = list(csv.DictReader(io.StringIO(text)))
    if col is None:
        col = [c for c in rows[0] if c not in ("entity", "code", "year", "owid_region")][0]
    out = {}
    for r in rows:
        k, v = iso(r["code"]), r.get(col, "")
        if k and v not in ("", None):
            try:
                v = float(v)
            except ValueError:
                pass
            out.setdefault(k, {})[int(r["year"])] = v
    return out


def latest(series, lo=None, hi=None):
    """{iso3: (year, value)}: each country's latest value with lo <= year <= hi."""
    out = {}
    for k, s in series.items():
        ys = [y for y in s if (lo is None or y >= lo) and (hi is None or y <= hi)]
        if ys:
            out[k] = (max(ys), s[max(ys)])
    return out


def mean_of(series, years):
    """{iso3: (label, mean)} over the given years, for countries with all of them."""
    out = {}
    for k, s in series.items():
        if all(y in s for y in years):
            out[k] = ("%d–%d" % (years[0], years[-1]), sum(s[y] for y in years) / len(years))
    return out


# ---------------------------------------------------------------- lens assembly

def sig(x, n=3):
    if x == 0 or not math.isfinite(x):
        return 0
    v = round(x, n - 1 - int(math.floor(math.log10(abs(x)))))
    return int(v) if v == int(v) and abs(v) >= 1 else v


def pctl(vals, p):
    vals = sorted(vals)
    i = (len(vals) - 1) * p
    a, b = int(math.floor(i)), int(math.ceil(i))
    return vals[a] + (vals[b] - vals[a]) * (i - a)


def years(lens, data):
    ys = {k: str(y) for k, (y, _) in data.items()}
    common = Counter(ys.values()).most_common(1)[0][0]
    lens["year"] = common
    if len(set(ys.values())) > 1:
        lens["y"] = dict(sorted(ys.items()))


def num_lens(id, n, unit, fmt, data, src, url, note="", better=None, log=False, lo=None, hi=None, scale="seq", mul=1):
    data = {k: (y, v * mul) for k, (y, v) in data.items() if isinstance(v, (int, float)) and math.isfinite(v)}
    vals = [v for _, v in data.values()]
    if log:
        pos = [v for v in vals if v > 0]
        lo = lo if lo is not None else pctl(pos, .05)
        hi = hi if hi is not None else pctl(pos, .95)
    else:
        lo = lo if lo is not None else pctl(vals, .05)
        hi = hi if hi is not None else pctl(vals, .95)
    lens = {"id": id, "n": n, "unit": unit, "fmt": fmt, "scale": scale, "lo": sig(lo), "hi": sig(hi), "log": log,
            "better": better, "src": src, "url": url}
    if note:
        lens["note"] = note
    lens["v"] = {k: sig(v) for k, (_, v) in sorted(data.items())}
    years(lens, data)
    return lens


def cat_lens(id, n, cats, data, src, url, note=""):
    keys = {c["k"] for c in cats}
    data = {k: (y, v) for k, (y, v) in data.items() if v and (v in keys if isinstance(v, str) else set(v) <= keys)}
    lens = {"id": id, "n": n, "unit": "", "fmt": "cat", "scale": "cat", "cats": cats, "better": None, "src": src, "url": url}
    if note:
        lens["note"] = note
    lens["v"] = dict(sorted((k, v) for k, (_, v) in data.items()))
    if any(y for y, _ in data.values()):
        years(lens, data)
    return lens


# ---------------------------------------------------------------- non-OWID sources

def worldbank(indicator):
    """{iso3: (year, value)}: most recent non-empty value per economy from the World Bank API."""
    u = "https://api.worldbank.org/v2/country/all/indicator/%s?format=json&per_page=1000&mrnev=1" % indicator
    d = json.loads(fetch(u, "wb-%s.json" % indicator))
    out = {}
    for r in d[1]:
        k = iso(r["countryiso3code"])
        if k and r["value"] is not None:
            out[k] = (int(r["date"]), float(r["value"]))
    return out, d[0].get("lastupdated", "")


RSF_URL = "https://rsf.org/sites/default/files/import_classement/%d.csv"


def rsf():
    """Reporters Without Borders World Press Freedom Index, newest edition available."""
    for yr in range(datetime.date.today().year, 2021, -1):
        try:
            raw = fetch(RSF_URL % yr, "rsf-%d.csv" % yr)
        except urllib.error.HTTPError:
            continue
        text = raw.decode("utf-8", "replace").lstrip("﻿")
        rows = list(csv.reader(io.StringIO(text), delimiter=";"))
        head = rows[0]
        si = next(i for i, h in enumerate(head) if h.startswith("Score"))
        out, miss = {}, []
        for r in rows[1:]:
            if len(r) <= si or not r[si].strip():
                continue
            k = iso(r[0].strip())
            if k:
                out[k] = (yr, float(r[si].replace(",", ".")))
            else:
                miss.append(r[0])
        print("  RSF %d: unmatched codes %s" % (yr, " ".join(miss)))
        return out, yr
    raise RuntimeError("no RSF index found")


def xlsx_rows(raw, sheet=1):
    """Rows (lists of strings) of one sheet of an .xlsx file, read with the standard library."""
    z = zipfile.ZipFile(io.BytesIO(raw))
    ss = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in re.findall(r"<si>(.*?)</si>", z.read("xl/sharedStrings.xml").decode("utf-8"), re.S):
            ss.append(re.sub(r"<[^>]+>", "", si))
    x = z.read("xl/worksheets/sheet%d.xml" % sheet).decode("utf-8")
    out = []
    for row in re.findall(r"<row [^>]*>(.*?)</row>", x, re.S):
        cells = {}
        for c in re.finditer(r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)', row, re.S):
            v = re.search(r"<v>(.*?)</v>", c.group(3) or "", re.S)
            v = v.group(1) if v else ""
            if 't="s"' in c.group(2) and v:
                v = ss[int(v)]
            col = 0
            for ch in c.group(1):
                col = col * 26 + ord(ch) - 64
            cells[col - 1] = v
        out.append([cells.get(i, "") for i in range(max(cells) + 1)] if cells else [])
    return out


CPI_URL = "https://images.transparencycdn.org/images/CPI%d_Results.xlsx"


def cpi():
    """Transparency International Corruption Perceptions Index, newest edition available (falls back to OWID)."""
    for yr in range(datetime.date.today().year, 2023, -1):
        try:
            raw = fetch(CPI_URL % yr, "ti-cpi%d.xlsx" % yr)
        except urllib.error.HTTPError:
            continue
        rows = xlsx_rows(raw, 1)
        hi = next(i for i, r in enumerate(rows) if "ISO3" in r)
        head = rows[hi]
        ci, si = head.index("ISO3"), next(i for i, h in enumerate(head) if h.startswith("CPI %d score" % yr))
        out, miss = {}, []
        for r in rows[hi + 1:]:
            if len(r) > si and r[si].strip():
                k = iso(r[ci].strip())
                if k:
                    out[k] = (yr, float(r[si]))
                else:
                    miss.append(r[ci])
        print("  CPI %d: unmatched codes %s" % (yr, " ".join(miss)))
        return out, yr, CPI_URL % yr
    return latest(owid("ti-corruption-perception-index")), None, OWID_PAGE % "ti-corruption-perception-index"


VOETEN = "https://dataverse.harvard.edu/api/datasets/:persistentId/?persistentId=doi:10.7910/DVN/LEJUQZ"
DV_FILE = "https://dataverse.harvard.edu/api/access/datafile/%d"


def voeten_files():
    d = json.loads(fetch(VOETEN, "voeten-dataset.json"))
    return {f["dataFile"]["filename"]: f["dataFile"] for f in d["data"]["latestVersion"]["files"]}


def cow_to_iso():
    """Correlates of War code -> ISO3, from Voeten's ideal-point file (UN members) plus non-members."""
    files = voeten_files()
    name = max((n for n in files if n.lower().startswith("idealpointestimates") and n.endswith(".csv")),
               key=lambda n: files[n]["id"])
    text = fetch(DV_FILE % files[name]["id"], "voeten-" + name).decode("utf-8", "replace")
    out = {}
    for r in csv.DictReader(io.StringIO(text)):
        if r.get("iso3c") and r["iso3c"] != "NA":
            out[int(r["ccode"])] = r["iso3c"]
    out.update({347: "XKS", 713: "TWN", 6: "PRI", 345: "SRB"})
    return out


def un_agreement(partners):
    """UNGA voting agreement of every country with each partner (COW codes), latest year in Voeten's
    AgreementScores.csv. The file is sorted by year, so only its tail is downloaded (HTTP Range)."""
    files = voeten_files()
    name = max((n for n in files if n.startswith("AgreementScores") and n.endswith(".csv")), key=lambda n: files[n]["id"])
    f = files[name]
    size, tail = f["filesize"], 12_000_000
    raw = fetch(DV_FILE % f["id"], "voeten-%s-tail.csv" % name[:-4], {"Range": "bytes=%d-%d" % (size - tail, size - 1)})
    lines = raw.decode("utf-8", "replace").split("\n")[1:]           # first line is partial
    rows = [r for r in csv.reader(lines) if len(r) == 11]
    last_year = max(int(r[5]) for r in rows)
    assert min(int(r[5]) for r in rows) < last_year, "tail too short to hold a whole year"
    cow = cow_to_iso()
    out = {p: {} for p in partners}
    for r in rows:
        if int(r[5]) != last_year:
            continue
        a, b, agree = int(r[2]), int(r[3]), float(r[4])
        for p in partners:
            if p in (a, b):
                k = iso(cow.get(b if a == p else a, ""))
                if k:
                    out[p][k] = (last_year, agree)
    return out, last_year, name


GLI = "https://raw.githubusercontent.com/bastianherre/global-leader-ideologies/main/global_leader_ideologies.csv"


def leader_ideology():
    text = fetch(GLI, "global_leader_ideologies.csv").decode("utf-8", "replace")
    rows = list(csv.DictReader(io.StringIO(text)))
    last = max(int(r["year"]) for r in rows)
    cow = cow_to_iso()
    m = {"leftist": "left", "centrist": "centre", "rightist": "right", "none": "none"}
    out, miss = {}, set()
    for r in rows:
        if int(r["year"]) != last:
            continue
        k = iso(cow.get(int(r["country_code_cow"]), ""))
        if not k:
            miss.add(r["country_name"])
            continue
        v = m.get(r["leader_ideology"].strip())
        if v:
            out[k] = (last, v)
    print("  leader ideology %d: unmatched %s" % (last, ", ".join(sorted(miss))))
    return out, last


# ---------------------------------------------------------------- alliances and blocs (as of December 2026)

NATO = "ALB BEL BGR CAN HRV CZE DNK EST FIN FRA DEU GRC HUN ISL ITA LVA LTU LUX MNE NLD MKD NOR POL PRT ROU SVK SVN ESP SWE TUR GBR USA"
EU = "AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE"
AU = ("DZA AGO BEN BWA BFA BDI CPV CMR CAF TCD COM COG COD CIV DJI EGY GNQ ERI SWZ ETH GAB GMB GHA GIN GNB KEN LSO LBR "
      "LBY MDG MWI MLI MRT MUS MAR MOZ NAM NER NGA RWA ESH STP SEN SYC SLE SOM ZAF SSD SDN TZA TGO TUN UGA ZMB ZWE")
RIO = "ARG BHS BRA CHL COL CRI DOM SLV GTM HTI HND PAN PRY PER TTO URY"   # Rio Treaty parties the US treats as in force
BLOCS = [  # key, name, colour, members, source
    ("nato", "NATO", "#5aaae8", NATO, "NATO member countries (32; no accession at the July 2026 Ankara summit) — nato.int"),
    ("eu", "European Union", "#f2c94c", EU, "EU member states (27) — european-union.europa.eu"),
    ("g7", "G7", "#9b8cf0", "CAN FRA DEU ITA JPN GBR USA", "G7 members (the EU also attends)"),
    ("g20", "G20", "#c792ea", "ARG AUS BRA CAN CHN FRA DEU IND IDN ITA JPN KOR MEX RUS SAU ZAF TUR GBR USA",
     "G20 member countries (19, plus the EU and the African Union)"),
    ("five_eyes", "Five Eyes", "#4fd1c5", "AUS CAN NZL GBR USA", "UKUSA intelligence agreement"),
    ("aukus", "AUKUS", "#38b2ac", "AUS GBR USA", "AUKUS security pact (2021)"),
    ("quad", "Quad", "#63b3ed", "AUS IND JPN USA", "Quadrilateral Security Dialogue"),
    ("us_treaty", "US treaty allies", "#7aa2f7",
     " ".join(sorted(set(NATO.split() + "AUS NZL JPN KOR PHL THA".split() + RIO.split()) - {"USA"})),
     "US State Department, U.S. Collective Defense Arrangements: NATO, ANZUS (US obligations to New Zealand suspended since "
     "1986), Japan, South Korea, Philippines, Southeast Asia Treaty (Thailand), Rio Treaty (Cuba and Venezuela listed by "
     "the OAS as parties but excluded here)"),
    ("brics", "BRICS", "#e67e22", "BRA RUS IND CHN ZAF EGY ETH IRN ARE SAU IDN",
     "BRICS members (11 after Indonesia joined in Jan 2025; none added at the Sept 2026 New Delhi summit). Saudi Arabia's "
     "membership was long left ambiguous by Riyadh"),
    ("sco", "Shanghai Cooperation Organisation", "#e05a5a", "CHN RUS IND PAK IRN KAZ KGZ TJK UZB BLR",
     "SCO member states (10 after Belarus joined in July 2024; unchanged at the Sept 2026 Bishkek summit)"),
    ("csto", "CSTO", "#b83b3b", "RUS BLR KAZ KGZ TJK ARM",
     "Collective Security Treaty Organization; Armenia froze its participation in Feb 2024 but has not formally left"),
    ("asean", "ASEAN", "#48bb78", "BRN KHM IDN LAO MYS MMR PHL SGP THA VNM TLS", "ASEAN members (11; Timor-Leste joined Oct 2025)"),
    ("au", "African Union", "#68d391", AU, "African Union member states (55, incl. the Sahrawi Republic and members "
     "currently suspended after coups)"),
    ("gcc", "Gulf Cooperation Council", "#d6bcfa", "SAU ARE KWT QAT BHR OMN", "Gulf Cooperation Council"),
]


# ---------------------------------------------------------------- build

def main():
    lenses = []

    def add(fn, *a, **k):
        try:
            lens = fn(*a, **k)
        except Exception as e:   # one broken source should not sink the rest
            print("  SKIPPED %s: %r" % (a[0] if a else fn.__name__, e))
            return
        lenses.append(lens)
        print("  %-10s %3d countries, year %s%s" % (lens["id"], len(lens["v"]), lens.get("year"), " (varies)" if "y" in lens else ""))

    this = datetime.date.today().year

    # 1 GDP per person (PPP)
    s = "gdp-per-capita-worldbank"
    add(num_lens, "gdppc", "GDP per person", "$", "money", latest(owid(s), this - 6), "World Bank WDI via Our World in Data",
        OWID_PAGE % s, "GDP per person adjusted for prices (PPP), constant 2021 international $", better="hi", log=True)

    # 2 Economy size (nominal)
    wb, upd = worldbank("NY.GDP.MKTP.CD")
    add(num_lens, "gdp", "Economy size (GDP)", "$", "money", {k: v for k, v in wb.items() if v[0] >= this - 6},
        "World Bank WDI (updated %s)" % upd, "https://data.worldbank.org/indicator/NY.GDP.MKTP.CD",
        "Total GDP at market exchange rates, current US$ (nominal)", log=True)

    # 3 Population density (latest UN estimate year; later years in the file are projections)
    s = "population-density"
    add(num_lens, "density", "Population density", "/km²", "num", latest(owid(s), hi=2023),
        "UN World Population Prospects 2024 & FAO via Our World in Data", OWID_PAGE % s, "People per km² of land area", log=True)

    # 4 Democracy
    s = "electoral-democracy-index"
    add(num_lens, "dem", "Democracy (V-Dem)", "", "idx", latest(owid(s), this - 6), "V-Dem v16 (2026) via Our World in Data",
        OWID_PAGE % s, "V-Dem electoral democracy index, 0 (least) to 1 (most democratic)", better="hi", lo=0, hi=1)
    # (The EIU Democracy Index is not used: OWID shows it but refuses its CSV download (HTTP 403), as the EIU's licence is restrictive.)
    s = "political-regime"
    rw = {"Closed autocracy": "ca", "Electoral autocracy": "ea", "Electoral democracy": "ed", "Liberal democracy": "ld"}
    reg = {k: (y, rw.get(v)) for k, (y, v) in latest(owid(s), this - 6).items()}
    add(cat_lens, "regime", "Political regime", [
        {"k": "ld", "n": "Liberal democracy", "c": "#3b82c4"}, {"k": "ed", "n": "Electoral democracy", "c": "#8cc4ec"},
        {"k": "ea", "n": "Electoral autocracy", "c": "#f0a868"}, {"k": "ca", "n": "Closed autocracy", "c": "#c8453b"}],
        reg, "V-Dem Regimes of the World via Our World in Data", OWID_PAGE % s, "Regimes of the World classification (Lührmann et al.)")

    # 5 Danger
    s = "death-rate-in-armed-conflicts"
    cd = owid(s)
    last = max(y for v in cd.values() for y in v)
    add(num_lens, "conflict", "Armed-conflict deaths", "per 100k", "1dp", mean_of(cd, list(range(last - 2, last + 1))),
        "UCDP via Our World in Data", OWID_PAGE % s,
        "Deaths in armed conflicts where they occurred, per 100,000 people a year (%d–%d average)" % (last - 2, last),
        better="lo", lo=0)
    s = "homicide-rate-unodc"
    add(num_lens, "homicide", "Homicide rate", "per 100k", "1dp", latest(owid(s), this - 12), "UNODC via Our World in Data",
        OWID_PAGE % s, "Intentional homicides per 100,000 people (latest year reported)", better="lo", log=True)

    # 6 Life expectancy
    s = "life-expectancy"
    add(num_lens, "life", "Life expectancy", "years", "1dp", latest(owid(s), this - 6),
        "UN World Population Prospects 2024 via Our World in Data", OWID_PAGE % s, "Life expectancy at birth", better="hi")

    # 7 Inequality
    s = "economic-inequality-gini-index"
    add(num_lens, "gini", "Income inequality (Gini)", "", "1dp", latest(owid(s), 2005),
        "World Bank Poverty and Inequality Platform via Our World in Data", OWID_PAGE % s,
        "Gini index 0–100 of income or consumption per person; latest survey year varies by country", better="lo", mul=100)

    # 8 Freedom House
    s = "political-regime-fh"
    fh = {"Free": "free", "Partly free": "partly", "Not free": "not"}
    st = {k: (y, fh.get(v)) for k, (y, v) in latest(owid(s), this - 6).items()}
    add(cat_lens, "fh", "Freedom (Freedom House)", [
        {"k": "free", "n": "Free", "c": "#4caf7a"}, {"k": "partly", "n": "Partly free", "c": "#e6b84a"},
        {"k": "not", "n": "Not free", "c": "#d0524a"}], st, "Freedom House, Freedom in the World 2026 via Our World in Data",
        OWID_PAGE % s, "Status in Freedom in the World (covers events of the year shown)")
    pr, cl = latest(owid("political-rights-score-fh"), this - 6), latest(owid("civil-liberties-score-fh"), this - 6)
    tot = {k: (pr[k][0], pr[k][1] + cl[k][1]) for k in pr if k in cl and pr[k][0] == cl[k][0]}
    add(num_lens, "fh_score", "Freedom score (Freedom House)", "/100", "num", tot,
        "Freedom House, Freedom in the World 2026 via Our World in Data", OWID_PAGE % "political-rights-score-fh",
        "Global freedom score: political rights (0–40) + civil liberties (0–60)", better="hi", lo=0, hi=100)

    # 9 Corruption
    c, yr, url = cpi()
    add(num_lens, "cpi", "Corruption Perceptions Index", "/100", "num", c,
        "Transparency International, CPI %s" % (yr or "via Our World in Data"), url,
        "0 = highly corrupt, 100 = very clean (perceived public-sector corruption)", better="hi")

    # 10 Press freedom
    r, yr = rsf()
    add(num_lens, "press", "Press freedom (RSF)", "/100", "1dp", r, "Reporters Without Borders, World Press Freedom Index %d" % yr,
        "https://rsf.org/en/index", "RSF score 0–100, higher = freer press", better="hi")

    # 11 Military spending
    s = "military-spending-as-a-share-of-gdp-sipri"
    add(num_lens, "military", "Military spending", "% of GDP", "pct", latest(owid(s), this - 6),
        "SIPRI Military Expenditure Database via Our World in Data", OWID_PAGE % s, "Military expenditure as a share of GDP")

    # 12 CO2
    s = "co-emissions-per-capita"
    add(num_lens, "co2", "CO₂ per person", "t", "1dp", latest(owid(s), this - 6), "Global Carbon Budget 2026 via Our World in Data",
        OWID_PAGE % s, "Fossil CO₂ emissions per person per year, tonnes (territorial)", log=True)

    # 13 Age and fertility
    s = "median-age"
    add(num_lens, "age", "Median age", "years", "1dp", latest(owid(s, "median_age__sex_all__age_all__variant_estimates"), this - 6),
        "UN World Population Prospects 2024 via Our World in Data", OWID_PAGE % s, "Half the population is older than this")
    s = "children-per-woman-un"
    add(num_lens, "fertility", "Fertility rate", "children", "idx", latest(owid(s), this - 6),
        "UN World Population Prospects 2024 via Our World in Data", OWID_PAGE % s, "Births per woman (total fertility rate); 2.1 ≈ replacement")

    # 14 Political lean (stale: the only global dataset ends in 2020)
    li, yr = leader_ideology()
    add(cat_lens, "lean", "Leader's economic ideology", [
        {"k": "left", "n": "Left", "c": "#d9534f"}, {"k": "centre", "n": "Centre", "c": "#c9b26a"},
        {"k": "right", "n": "Right", "c": "#4a7fd6"}, {"k": "none", "n": "No clear ideology", "c": "#8a8f98"}], li,
        "Herre, Global Leader Ideology dataset (BJPolS 2023), data for %d" % yr, "https://github.com/bastianherre/global-leader-ideologies",
        "Economic left/right of the country's effective leader on 31 Dec %d — the latest year coded; many have changed since" % yr)

    # 15 Alliances and blocs
    blocs = {}
    multi = {}
    for k, n, col, m, src in BLOCS:
        m = m.split()
        blocs[k] = {"n": n, "c": col, "m": m, "src": src}
        for c in m:
            if c in TARGET:
                multi.setdefault(c, []).append(k)
    add(cat_lens, "blocs", "Alliances & blocs", [{"k": k, "n": b["n"], "c": b["c"]} for k, b in blocs.items()],
        {k: (None, v) for k, v in multi.items()}, "Membership lists as of Dec 2026 (see blocs)", "",
        "Countries can belong to several blocs; see blocs for sources")

    # 16 UN voting agreement
    ag, yr, name = un_agreement([2, 710])
    for p, id, who in ((2, "un_us", "United States"), (710, "un_cn", "China")):
        add(num_lens, id, "UN votes with " + ("the US" if p == 2 else "China"), "%", "pct", ag[p],
            "Voeten, UNGA voting data (%s), %d" % (name, yr), "https://doi.org/10.7910/DVN/LEJUQZ",
            "Share of UN General Assembly roll-call votes in agreement with %s (abstain vs yes/no counts as half)" % who,
            mul=100)

    # 17 Ethnicity
    add(ethnicity.lens)

    out = {"built": datetime.date.today().isoformat(), "lenses": lenses, "blocs": blocs}
    path = os.path.join(DATA, "lenses.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote %s: %d lenses, %.0f KB" % (os.path.normpath(path), len(lenses), os.path.getsize(path) / 1024))


if __name__ == "__main__":
    main()
