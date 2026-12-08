"""Cities with their time zone, for the Sun, Earth and Moon part of Today (sky.js).

Cities come from data/places.json and the US state capitals from data/geo/states.json. Zones come from the
tz database in the tzdata package (public domain): zone.tab gives each zone's country and a city with its
coordinates. A city gets the nearest zone of its own country; FIX corrects the ones near a zone border.

Writes data/cities.json:
  {"zones": [[name, lat, lon], ...], "alias": {old zone name: index}, "c": [[name, country or state, lat, lon, zone index], ...]}
Run:  python tools/build_cities.py [--check]     (--check prints the countries with more than one zone, to look over)
"""
import datetime, json, math, os, re, sys, zoneinfo
import tzdata

Z = os.path.join(os.path.dirname(tzdata.__file__), 'zoneinfo')
J = lambda p: json.load(open(p, encoding='utf-8'))
FIX = {(n, cc): zone for cc, zone, names in [
    ('US', 'America/New_York', 'New York City|Philadelphia|Charlotte|Jacksonville, Florida|Columbus|Hempstead|Washington, D.C.|Boston|Hartford|Dover|Tallahassee|Atlanta|Frankfort|Augusta|Annapolis|Concord|Trenton|Albany|Raleigh|Harrisburg|Providence|Columbia|Montpelier|Richmond|Charleston'),
    ('US', 'America/Chicago', 'Chicago|Houston|San Antonio|Dallas|Austin|Fort Worth|Nashville|Oklahoma City|Montgomery|Little Rock|Springfield|Des Moines|Topeka|Baton Rouge|Saint Paul|Jackson|Jefferson City|Lincoln|Bismarck|Pierre|Madison'),
    ('US', 'America/Denver', 'Denver|El Paso|Helena|Santa Fe|Salt Lake City|Cheyenne'),
    ('US', 'America/Los_Angeles', 'Los Angeles|San Diego|San Jose|San Francisco|Seattle|Sacramento|Carson City|Salem|Olympia'),
    ('CA', 'America/Edmonton', 'Calgary'), ('CA', 'America/Toronto', 'Quebec City'), ('CA', 'America/Regina', 'Saskatoon'),
    ('PG', 'Pacific/Port_Moresby', 'Kavieng|Rabaul'),
    ('CD', 'Africa/Lubumbashi', 'Kananga|Tshikapa|Kisangani|Isiro'),
    ('RU', 'Europe/Moscow', 'Kazan|Nizhny Novgorod|Krasnodar|Rostov-on-Don|Makhachkala'), ('RU', 'Europe/Samara', 'Izhevsk'), ('RU', 'Asia/Vladivostok', 'Khabarovsk'),
    ('GL', 'America/Nuuk', 'Qaasuitsup'),
    ('MX', 'America/Mexico_City', 'Guadalajara|Zapopan|Aguascalientes City|Tlaquepaque|Victoria de Durango'),
    ('BR', 'America/Sao_Paulo', 'Goiânia'), ('NZ', 'Pacific/Auckland', 'Dunedin'),
    ('UA', 'Europe/Kyiv', 'Odesa|Donetsk|Zaporizhzhia|Kryvyi Rih|Mykolaiv|Luhansk|Makiivka|Kherson')] for n in names.split('|')}
CC = {'Northern Cyprus': 'CY', 'Somaliland': 'SO', 'Kosovo': 'RS'}      # no zones listed under their own code
used = set()


def deg(s):
    sign = -1 if s[0] == '-' else 1; s = s[1:]
    d = len(s) - (4 if len(s) > 5 else 2)
    return round(sign * (int(s[:d]) + int(s[d:d + 2]) / 60 + int(s[d + 2:] or 0) / 3600), 2)


def far(a, b, c, d):
    a, b, c, d = map(math.radians, (a, b, c, d))
    return math.acos(max(-1, min(1, math.sin(a) * math.sin(c) + math.cos(a) * math.cos(c) * math.cos(b - d))))


zones, by = [], {}
for line in open(os.path.join(Z, 'zone.tab'), encoding='utf-8'):
    if line.startswith('#'): continue
    cc, ll, name = line.rstrip('\n').split('\t')[:3]
    a, b = re.match(r'([+-]\d+)([+-]\d+)', ll).groups()
    by.setdefault(cc, []).append(len(zones)); zones.append([name, deg(a), deg(b)])
at = {z[0]: i for i, z in enumerate(zones)}

alias = {}
link = dict((l.split()[2], l.split()[1]) for l in open(os.path.join(Z, 'tzdata.zi'), encoding='utf-8') if l.startswith('L '))
for old, new in link.items():
    if old not in at and new in at and '/' in old and not old.startswith('Etc'): alias[old] = at[new]

YEAR = datetime.date.today().year
rule = lambda i: tuple(datetime.datetime(YEAR, m, 15, 12, tzinfo=zoneinfo.ZoneInfo(zones[i][0])).utcoffset() for m in (1, 4, 7, 10))
co, pl, out, check = J('data/countries.json')['c'], J('data/places.json')['c'], [], {}


def add(name, where, lat, lon, cc):
    L = by.get(cc)
    if (name, cc) in FIX: used.add((name, cc))
    if not L: print('no zone for', name, where, cc); return
    i = at[FIX[(name, cc)]] if (name, cc) in FIX else min(L, key=lambda k: far(lat, lon, zones[k][1], zones[k][2]))
    out.append([name, where, round(lat, 2), round(lon, 2), i])
    if len({rule(k) for k in L}) > 1: check.setdefault(where if cc != 'US' else 'US', []).append(f'{name}: {zones[i][0].split("/", 1)[1]}')


for k, v in pl.items():
    c = co.get(k)
    if not c: continue
    for x in v.get('cities', []): add(x[0], c['n'], x[2], x[1], CC.get(c['n']) or c.get('iso2') or '')
have = {(x[0], x[1]) for x in out}
for f in J('data/geo/states.json')['features']:
    if f.get('cap') and not any(x[0] == f['cap'] and far(x[2], x[3], f['ll'][1], f['ll'][0]) < .01 for x in out): add(f['cap'], f['id'], f['ll'][1], f['ll'][0], 'US')

if set(FIX) - used: print('FIX without a city:', set(FIX) - used)
json.dump({'zones': zones, 'alias': alias, 'c': out}, open('data/cities.json', 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'cities,', len(zones), 'zones,', len(alias), 'old names,', os.path.getsize('data/cities.json') // 1024, 'KB')
if '--check' in sys.argv:
    for k, v in check.items(): print(f'\n{k}: ' + '; '.join(v))
