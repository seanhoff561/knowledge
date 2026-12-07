"""More lenses for the globe's "Current" view: one number per country from each of about 50 small tables.

Writes data/over/more.json {"built", "lenses": [...]} in the format of build_lenses.py, plus "u", a unit shown after the number.
Most come from Our World in Data (cached in tools/cache/lenses); population, area, income, HDI and happiness come from data/countries.json.
Run:  python tools/build_more.py
"""
import csv
import datetime
import io
import json
import os

import build_lenses as B

THIS = datetime.date.today().year
# id, name, unit shown, format, table, source, note, {options}; options: since = oldest year kept, else num_lens arguments
T = [
    ("growth", "Population growth", "%", "pct1", "population-growth-rates", "UN World Population Prospects 2024", "Change in one year, births, deaths and migration together", {"scale": "div", "lo": -3, "hi": 3, "better": "hi"}),
    ("urban", "Living in cities", "", "pct", "share-of-population-urban", "UN World Urbanization Prospects", "Share of people in towns and cities", {}),
    ("migrants", "Born in another country", "", "pct", "migrant-stock-share", "UN DESA", "Immigrants as a share of everyone living there", {"log": False}),
    ("relig", "People with a religion", "", "pct", "religious-composition", "Pew Research Center", "Share who belong to any religion", {"lo": 20, "hi": 100}),
    ("school", "Years at school", "", "1dp", "years-of-schooling", "UNDP", "Average for adults over 25", {"better": "hi"}),
    ("literacy", "Adults who can read", "", "pct", "cross-country-literacy-rates", "UNESCO and others", "Many rich countries stopped counting, as nearly everyone can read", {"better": "hi", "since": 2008}),
    ("womenp", "Women in parliament", "", "pct", "share-of-women-in-parliament", "V-Dem", "Share of seats in the lower house", {"lo": 0, "hi": 50, "since": 2023}),
    ("gii", "Gender inequality", "", "idx", "gender-inequality-index-from-the-human-development-report", "UNDP", "0 is equal. Counts health, schooling, work and political power", {"better": "lo"}),

    ("childm", "Children who die before five", "", "pct1", "child-mortality", "UN IGME", "Share of children born", {"better": "lo"}),
    ("obese", "Adults with obesity", "", "pct", "share-of-adults-defined-as-obese", "World Health Organization", "Body mass index of 30 or more", {"better": "lo"}),
    ("doctors", "Doctors", " per 1,000", "1dp", "physicians-per-1000-people", "World Health Organization", "Doctors for every 1,000 people", {"better": "hi", "since": 2014}),
    ("smoke", "Adults who use tobacco", "", "pct", "share-of-adults-who-smoke", "World Health Organization", "Age 15 and over", {"better": "lo"}),
    ("alcohol", "Alcohol", " L", "1dp", "total-alcohol-consumption-per-capita-litres-of-pure-alcohol", "World Health Organization", "Liters of pure alcohol per person over 15 in a year", {}),
    ("health", "Spending on health", "", "pct", "total-healthcare-expenditure-gdp", "World Health Organization", "Public and private, as a share of the economy", {}),
    ("calories", "Food per person", " kcal", "num", "daily-per-capita-caloric-supply", "FAO", "Calories available each day, before waste", {}),
    ("hunger", "People who go hungry", "", "pct", "prevalence-of-undernourishment", "FAO", "Share without enough calories. 2.5% means 2.5% or less", {"better": "lo"}),
    ("meat", "Meat per person", " kg", "num", "meat-supply-per-person", "FAO", "Kilograms available in a year", {}),

    ("unemp", "Unemployment", "", "pct1", "unemployment-rate", "International Labour Organization", "Share of people who want work and have none", {"better": "lo"}),
    ("poverty", "Extreme poverty", "", "pct", "share-of-population-in-extreme-poverty", "World Bank", "Living on less than $3 a day at 2021 prices", {"better": "lo", "since": 2010}),
    ("infl", "Inflation", "", "pct1", "inflation-of-consumer-prices", "World Bank", "Rise in prices in one year", {"better": "lo", "since": 2023}),
    ("gdpg", "Economic growth", "", "pct1", "real-gdp-growth", "International Monetary Fund", "Change in one year after inflation", {"scale": "div", "lo": -7, "hi": 7, "better": "hi", "since": 2023}),
    ("open", "Trade compared with the economy", "", "pct", "trade-as-share-of-gdp", "World Bank", "Exports plus imports, goods and services, as a share of GDP. It can pass 100%", {"since": 2018}),
    ("tourists", "Tourists a year", "", "big", "international-tourist-arrivals", "UN Tourism", "Visitors from abroad who stayed a night. Some figures are from pandemic years", {"log": True, "better": "hi", "since": 2018}),
    ("hours", "Hours worked a year", "", "num", "annual-working-hours-per-worker", "Penn World Table", "Average per worker", {"since": 2014}),
    ("net", "People online", "", "pct", "share-of-individuals-using-the-internet", "International Telecommunication Union", "Used the internet in the last three months", {"better": "hi"}),
    ("rnd", "Spending on research", "", "pct1", "research-spending-gdp", "UNESCO", "Share of the economy", {"better": "hi", "since": 2012}),
    ("patents", "Patent applications", "", "big", "annual-patent-applications", "World Intellectual Property Organization", "Filed by residents in a year", {"log": True, "better": "hi", "since": 2012}),

    ("renew", "Electricity from renewables", "", "pct", "share-electricity-renewables", "Ember; Energy Institute", "Water, wind, sun and plants", {"lo": 0, "hi": 100}),
    ("nuke", "Electricity from nuclear", "", "pct", "share-electricity-nuclear", "Ember; Energy Institute", "", {"lo": 0, "hi": 70}),
    ("energy", "Energy used per person", " kWh", "num", "per-capita-energy-use", "Energy Institute; US EIA", "All energy, not only electricity, in a year", {"log": True}),
    ("power", "Homes with electricity", "", "pct", "share-of-the-population-with-access-to-electricity", "World Bank", "Share of people", {"better": "hi", "since": 2018}),
    ("oil", "Oil produced", " TWh", "num", "oil-production-by-country", "Energy Institute", "Energy in the oil pumped in a year", {"log": True, "better": "hi", "drop0": True}),
    ("gasp", "Natural gas produced", " TWh", "num", "gas-production-by-country", "Energy Institute", "Energy in the gas produced in a year", {"log": True, "better": "hi", "drop0": True}),
    ("coalp", "Coal produced", " TWh", "num", "coal-production-by-country", "Energy Institute", "Energy in the coal mined in a year", {"log": True, "better": "hi", "drop0": True}),
    ("ev", "New cars that are electric", "", "pct", "electric-car-sales-share", "International Energy Agency", "Share of new cars sold, plug-in hybrids included", {"better": "hi"}),
    ("co2t", "CO₂ in total", " t", "big", "annual-co2-emissions-per-country", "Global Carbon Budget", "Metric tons from fossil fuels and industry in a year", {"log": True, "since": 2022}),
    ("forest", "Covered by forest", "", "pct", "forest-area-as-share-of-land-area", "FAO", "Share of land", {"lo": 0, "hi": 80}),
    ("air", "Air pollution", " µg/m³", "1dp", "pm25-air-pollution", "State of Global Air", "Fine dust (PM2.5) the average person breathes. The WHO limit is 5", {"better": "lo"}),
    ("parks", "Protected land", "", "pct", "terrestrial-protected-areas", "UNEP", "Share of land in parks and reserves", {"better": "hi"}),
    ("water", "Strain on fresh water", "", "pct", "freshwater-withdrawals-as-a-share-of-internal-resources", "FAO", "Water taken each year as a share of what rain and rivers renew. Over 100% drains old groundwater or uses the sea", {"better": "lo", "lo": 0, "hi": 100}),

    ("wheatp", "Wheat grown", " t", "big", "wheat-production", "FAO", "Metric tons in a year", {"log": True, "better": "hi", "since": 2018, "drop0": True}),
    ("ricep", "Rice grown", " t", "big", "rice-production", "FAO", "Metric tons in a year", {"log": True, "better": "hi", "since": 2018, "drop0": True}),

    ("soldiers", "Soldiers", "", "big", "armed-forces-personnel", "International Institute for Strategic Studies", "Active forces and paramilitaries", {"log": True, "better": "hi", "since": 2016}),
    ("warheads", "Nuclear weapons", "", "num", "nuclear-warhead-stockpiles", "Federation of American Scientists", "Estimated warheads ready for use. Retired ones are not counted", {"log": True, "better": "hi", "drop0": True}),
    ("refin", "Refugees living there", "", "big", "refugee-population-by-country-or-territory-of-asylum", "UNHCR", "People who fled another country", {"log": True, "better": "hi", "since": 2022, "drop0": True}),
    ("refout", "Refugees from there", "", "big", "refugee-population-by-country-or-territory-of-origin", "UNHCR", "People who fled and now live abroad", {"log": True, "better": "hi", "since": 2022, "drop0": True}),
    ("rights", "Human rights", "", "idx", "human-rights-index-vdem", "V-Dem", "0 to 1: freedom from torture and killing by the state, and freedom of movement, belief and speech", {"better": "hi", "lo": 0, "hi": 1, "since": 2023}),
]


def temperature():
    text = B.fetch(B.OWID % "monthly-average-surface-temperatures-by-year", "owid-monthly-average-surface-temperatures-by-year.csv").decode("utf-8")
    ys = ["_%d" % y for y in range(THIS - 5, THIS)]
    s = {}
    for r in csv.DictReader(io.StringIO(text)):
        k = B.iso(r["code"])
        if k:
            s.setdefault(k, []).extend(float(r[y]) for y in ys if r[y])
    return {k: ("%d–%d" % (THIS - 5, THIS - 1), round(sum(v) / len(v), 1)) for k, v in s.items() if len(v) == 60}


def population():
    """{iso3: {year: people}}: the UN counts behind Our World in Data's CO2 tables, as total CO2 divided by CO2 per person."""
    t, p = B.owid("annual-co2-emissions-per-country"), B.owid("co-emissions-per-capita")
    return {k: {y: t[k][y] / v for y, v in d.items() if v > 0 and t.get(k, {}).get(y)} for k, d in p.items()}


def main():
    L = []
    def add(x, u):
        if u:
            x["u"] = u
        L.append(x)
        print("  %-9s %3d countries, %s, %s to %s" % (x["id"], len(x["v"]), x.get("year"), x["lo"], x["hi"]))
    for id, n, u, fmt, slug, src, note, o in T:
        o = dict(o); since = o.pop("since", THIS - 7); drop = o.pop("drop0", False)
        data = {k: v for k, v in B.latest(B.owid(slug), since, THIS).items() if not drop or v[1] > 0}
        if o.get("log") and "lo" not in o:
            vs = [v for _, v in data.values() if v > 0]
            o["lo"], o["hi"] = B.pctl(vs, .1), max(vs) if len(vs) < 60 else B.pctl(vs, .98)
        add(B.num_lens(id, n, u.strip(), fmt, data, src + " via Our World in Data", B.OWID_PAGE % slug, note, **o), u)
    add(B.num_lens("temp", "Average temperature", "°C", "1dp", temperature(), "Copernicus ERA5 via Our World in Data", B.OWID_PAGE % "monthly-average-surface-temperatures-by-year",
                   "Day and night, all year, across the whole country", lo=-5, hi=29), " °C")
    C = json.load(open(os.path.join(B.DATA, "countries.json"), encoding="utf-8"))
    c, q = C["c"], C["meta"]["qolSources"]
    get = lambda f, y: {k: (str(v.get(y) or y), v[f]) for k, v in c.items() if v.get(f)}
    wd = ("Wikidata", "https://www.wikidata.org")
    # Wikidata's counts are from many different years, so they only fill the gaps; the UN ones go back into countries.json too
    for k, (y, v) in B.latest(population(), THIS - 3).items():
        c[k]["pop"], c[k]["popY"] = round(v, -3 if v > 1e6 else -2), str(y)
        c[k]["pop"] = int(c[k]["pop"])
    json.dump(C, open(os.path.join(B.DATA, "countries.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    pops = {k: (v["popY"], v["pop"]) for k, v in c.items() if v.get("pop") and v.get("popY")}
    add(B.num_lens("pop", "Population", "", "big", pops, "UN World Population Prospects 2024 via Our World in Data", B.OWID_PAGE % "population",
                   "Everyone living in the country at the middle of the year", log=True, better="hi"), "")
    add(B.num_lens("area", "Size", "km²", "big", {k: ("now", v["area"]) for k, v in c.items() if v.get("area")}, *wd, "Land and inland water", log=True, better="hi"), " km²")
    add(B.num_lens("gni", "Income per person", "$", "money", get("gni", "2025"), "UNDP Human Development Report 2026", "https://hdr.undp.org", "National income, adjusted for what money buys there", log=True, better="hi"), "")
    add(B.num_lens("hdi", "Human development", "", "idx", get("hdi", "hdiY"), "UNDP Human Development Report 2026", "https://hdr.undp.org", "0 to 1, from length of life, schooling and income", better="hi"), "")
    add(B.num_lens("happy", "Happiness", "", "1dp", get("whr", "2023–2025"), "World Happiness Report 2026", "https://worldhappiness.report", "How people rate their own lives, 0 to 10", better="hi"), " / 10")
    for x in L:
        x.pop("unit", None)
    p = os.path.join(B.DATA, "over", "more.json")
    json.dump({"built": datetime.date.today().isoformat(), "lenses": L}, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("wrote more.json: %d lenses, %.0f KB" % (len(L), os.path.getsize(p) / 1024))


if __name__ == "__main__":
    main()
