"""Build the Learn section's data.

- Checks every hand-written deck in data/learn/decks/ (valid JSON, an answer and three distinct wrong
  options per card, no repeated questions) and stops on errors.
- Generates decks from the site's own data: countries (capitals, flags, continents, languages,
  currencies, population, leaders), cities and landmarks (data/places.json, if present), the
  timeline (data/time.json), public figures (data/people.json), and the beliefs and actions with
  the site's own numbers.
- Writes data/learn/index.json: the areas and every deck's id, name, area, level and size.

Run it after build_countries.py, build_people.py or a timeline change (the monthly prompt does).
Deck format: {"id", "n", "area", "g" (Grokipedia page), "lvl", "d" (one line), "cards": [
  {"q": question, "a": answer, "w": [three wrong options], "x": optional explanation,
   "g": optional Grokipedia page, "img": optional picture, "b": optional belief/action id}]}
"""
import json, os, random, re, sys, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import learn_basics

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DATA = os.path.join(ROOT, 'data')
OUT = os.path.join(DATA, 'learn')
DECKS = os.path.join(OUT, 'decks')
GEN = '_gen'          # generated decks carry this flag, so the next run can tell them from hand-written ones

AREAS = [
    ('geography', 'Geography', 'Continents, oceans, countries, capitals, cities, rivers, mountains and climates.', 'Geography', []),
    ('history', 'History', 'From the first humans to this century: empires, revolutions, wars and the people who shaped them.', 'History_of_the_world', ['history']),
    ('body', 'The human body', 'Anatomy, how the body works, and the basics of health and medicine.', 'Human_body', ['health', 'life']),
    ('life', 'Life: plants and animals', 'Cells, genes, evolution, ecosystems, and the common plants, animals, fungi and microbes.', 'Biology', ['earth']),
    ('physical', 'Physics and chemistry', 'Forces, energy, waves, electricity, atoms, elements and reactions.', 'Physics', ['cosmos']),
    ('earth-space', 'Earth and space', 'Rocks, weather and climate; the Solar System, stars, galaxies and the universe.', 'Earth_science', ['cosmos', 'earth']),
    ('math', 'Maths', 'Arithmetic, algebra, geometry, statistics and probability: the tools behind every number in this app.', 'Mathematics', ['reality']),
    ('thinking', 'Thinking clearly', 'Logic, fallacies and cognitive biases: how to judge a claim, which is what this app is for.', 'Critical_thinking', ['psych', 'reality']),
    ('tech', 'Technology', 'Computers, the internet, AI, and the inventions that made the modern world.', 'Technology', ['future']),
    ('society', 'Government, money and society', 'How governments, laws, economies and money work.', 'Civics', ['politics', 'econ', 'ethics']),
    ('culture', 'Religion, ideas and the arts', 'World religions, philosophy, literature, art and music.', 'Culture', ['religion', 'mind']),
    ('language', 'Reading and language', 'Learning to read from the alphabet up, spelling, grammar and words, and the languages of the world.', 'English_language', []),
    ('today', 'The world today', 'Who leads each country, the most famous people alive, and how big countries are. Updated each month.', 'World', ['politics']),
    ('app', 'This app', "The site's own beliefs, actions and timeline, with its numbers.", None, []),
]
AREA_IDS = [a[0] for a in AREAS]
# School stages, in the order of the recommended route. 'pre' is the very basics (learning to read and count), which can be hidden.
STAGES = [('pre', 'Starting out', 'Learning to read and count. Ages about 4 to 7.'),
          ('el', 'Elementary school', 'Grades 1 to 5. Ages about 6 to 11.'),
          ('ms', 'Middle school', 'Grades 6 to 8. Ages about 11 to 14.'),
          ('hs', 'High school', 'Grades 9 to 12. Ages about 14 to 18.'),
          ('app', 'Beyond school', 'The world today and this app’s own beliefs and actions.')]
ST_OF = {'world-flags': 'el', 'world-continents': 'el', 'world-landmarks': 'ms', 'world-capitals': 'ms', 'world-languages': 'ms', 'world-currencies': 'ms',
         'world-population': 'ms', 'world-cities': 'ms', 'timeline-dates': 'ms', 'timeline-deep': 'hs', 'world-leaders': 'app', 'people-faces': 'app',
         'people-who': 'app', 'app-beliefs': 'app', 'app-actions': 'app',
         # hand-written decks a primary-school child can start with
         'geo-continents-oceans': 'el', 'space-solar-system': 'el', 'life-animals': 'el', 'math-arithmetic': 'el', 'life-plants-fungi': 'el', 'body-health': 'el', 'geo-maps-skills': 'el',
         'tech-inventions': 'ms', 'money-basics': 'hs', 'geo-landmarks': 'el'}
ST_LVL = {1: 'el', 2: 'ms', 3: 'hs', 'basic': 'ms', 'core': 'ms', 'elementary': 'el', 'middle school': 'ms', 'high school': 'hs'}
stage = lambda d: d.get('st') or ST_OF.get(d['id']) or ST_LVL.get(d.get('lvl', 2), 'ms')
CONTS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania', 'Antarctica']
rng = random.Random(7)


def load(name):
    p = os.path.join(DATA, name)
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None


def pick(pool, n, avoid):
    pool = [x for x in dict.fromkeys(pool) if x and x not in avoid]
    rng.shuffle(pool)
    return pool[:n]


def card(q, a, wrong, **kw):
    if len(wrong) < 3:
        return None
    c = {'q': q, 'a': a, 'w': wrong[:3]}
    c.update({k: v for k, v in kw.items() if v})
    return c


def first(s, n=220):
    s = re.sub(r'\s+', ' ', s or '').strip()
    m = re.match(r'(.+?[.!?])(\s|$)', s)
    s = m.group(1) if m else s
    return s if len(s) <= n else s[:n - 1].rsplit(' ', 1)[0] + '…'


def deck(id, n, area, lvl, d, cards, g=None):
    cards = [c for c in cards if c]
    seen, out = set(), []
    for c in cards:
        k = (c['q'], c.get('img'), c.get('big'), c.get('say'))
        if k not in seen:
            seen.add(k); out.append(c)
    return {'id': id, 'n': n, 'area': area, 'lvl': lvl, 'd': d, 'g': g, GEN: True, 'cards': out}


# ---------- countries ----------
def country_decks():
    C = (load('countries.json') or {}).get('c', {})
    rows = []
    for k, v in C.items():
        cont = [('Oceania' if x == 'Insular Oceania' else x) for x in v.get('cont', [])]
        cont = [x for x in dict.fromkeys(cont) if x != 'Antarctica'] or ['Oceania' if v['n'] in ('Fiji',) else '']
        caps = list(dict.fromkeys(v.get('cap') or []))
        rows.append(dict(v, cont=cont, caps=caps, k=k))
    rows = [r for r in rows if r['cont'][0]]
    by_cont = {}
    for r in rows:
        by_cont.setdefault(r['cont'][0], []).append(r)
    same = lambda r: [x for x in by_cont[r['cont'][0]] if x is not r] + rng.sample(rows, 6)
    D = []

    cards = []
    for r in rows:
        if not r['caps']:
            continue
        a = r['caps'][0]
        extra = f" {r['n']} has more than one capital: {', '.join(r['caps'])}." if len(r['caps']) > 1 else ''
        cards.append(card(f"What is the capital of {r['n']}?", a, pick([x['caps'][0] for x in same(r) if x['caps']], 3, set(r['caps'])),
                          x=first(r.get('x')) + extra, g=r.get('wp')))
    D.append(deck('world-capitals', 'Capitals of every country', 'geography', 1, 'The capital city of each of the world’s countries.', cards, 'List_of_national_capitals'))

    cards = []
    for r in rows:
        if not r.get('iso2'):
            continue
        cards.append(card("Which country's flag is this?", r['n'], pick([x['n'] for x in same(r)], 3, {r['n']}),
                          img=f"https://flagcdn.com/w320/{r['iso2'].lower()}.png", x=first(r.get('x')), g=r.get('wp')))
    D.append(deck('world-flags', 'Flags of the world', 'geography', 1, 'Every country’s flag, from flagcdn.com.', cards, 'Flag'))

    cards = []
    for r in rows:
        a = ' and '.join(r['cont'])
        wrong = pick(CONTS[:6], 3, set(r['cont']))
        cards.append(card(f"Which continent is {r['n']} in?", a, wrong, x=first(r.get('x')), g=r.get('wp')))
    D.append(deck('world-continents', 'Which continent is each country in?', 'geography', 1, 'Every country and the continent it belongs to.', cards, 'Continent'))

    all_lang = [l for r in rows for l in r.get('lang', [])]
    cards = []
    for r in rows:
        if not r.get('lang'):
            continue
        a = r['lang'][0]
        ex = f"Official languages: {', '.join(r['lang'])}." if len(r['lang']) > 1 else ''
        cards.append(card(f"Which of these is an official language of {r['n']}?", a, pick(all_lang, 3, set(r['lang'])), x=ex, g=r.get('wp')))
    D.append(deck('world-languages', 'Languages of each country', 'language', 2, 'An official language of each country.', cards, 'List_of_official_languages_by_country_and_territory'))

    all_cur = [c for r in rows for c in r.get('cur', [])]
    cards = []
    for r in rows:
        if not r.get('cur'):
            continue
        cards.append(card(f"What is the currency of {r['n']}?", r['cur'][0], pick(all_cur, 3, set(r['cur'])), g=r.get('wp')))
    D.append(deck('world-currencies', 'Currencies of each country', 'society', 2, 'The money each country uses.', cards, 'List_of_circulating_currencies'))

    big = sorted([r for r in rows if r.get('pop')], key=lambda r: -r['pop'])
    cards = []
    for r in big[:60]:
        others = rng.sample([x for x in big[:120] if x is not r and abs(x['pop'] - r['pop']) / r['pop'] > 0.15], 3)
        top = max([r] + others, key=lambda x: x['pop'])
        rest = [x for x in [r] + others if x is not top]
        cards.append(card('Which of these countries has the most people?', top['n'], [x['n'] for x in rest],
                          x='; '.join(f"{x['n']} about {fmt_pop(x['pop'])}" for x in sorted([r] + others, key=lambda x: -x['pop'])) + '.'))
    for i, r in enumerate(big[:30]):
        wrong = [fmt_pop(r['pop'] * f) for f in (0.25, 3.5, 0.55)]
        cards.append(card(f"About how many people live in {r['n']}?", fmt_pop(r['pop']), wrong, x=f"Figure from {r.get('popY', 'recent years')} (UN World Population Prospects)."))
    D.append(deck('world-population', 'The biggest countries by population', 'today', 2, 'Which countries have the most people, and roughly how many.', cards, 'List_of_countries_and_dependencies_by_population'))

    cards = []
    lead_all = [l[1] for r in rows for l in r.get('lead', [])]
    for r in big[:80]:
        for role, name in r.get('lead', [])[:2]:
            cards.append(card(f"Who is the {role} of {r['n']}?", name, pick(lead_all, 3, {l[1] for l in r.get('lead', [])}), g=name.replace(' ', '_')))
    D.append(deck('world-leaders', 'Who leads each country', 'today', 2, 'Heads of state and government of the 80 biggest countries. Refreshed each month.', cards, 'List_of_current_heads_of_state_and_government'))
    return D, {r['n'] for r in rows}


def fmt_pop(p):
    if p >= 1e9:
        return f"{p / 1e9:.1f} billion"
    if p >= 1e6:
        return f"{round(p / 1e6):,} million" if p >= 1e7 else f"{p / 1e6:.1f} million"
    return f"{round(p / 1e3):,} thousand"


# ---------- cities and landmarks ----------
def place_decks(countries):
    """Which country is this city or landmark in? From data/places.json: per country, the large cities after the
    capital (the capitals have their own deck) and its most famous landmarks (3, or 6 for countries of 10 million+),
    leaving out any that span several countries (a lake or a range on a border)."""
    P = (load('places.json') or {}).get('c', {})
    C = (load('countries.json') or {}).get('c', {})
    if not P:
        return []
    r = random.Random(11)   # its own random numbers, so the other decks stay as they were
    cont = {}
    for k, v in C.items():
        c = [('Oceania' if x == 'Insular Oceania' else x) for x in v.get('cont', [])]
        cont[k] = next((x for x in c if x != 'Antarctica'), '')
    name = {k: C[k]['n'] for k in P if k in C and C[k]['n'] in countries}
    by_cont = {}
    for k in name:
        by_cont.setdefault(cont.get(k, ''), []).append(name[k])
    allc = sorted(name.values())

    def wrong(k):   # other countries of the same continent, topped up from anywhere
        same = sorted(x for x in by_cont.get(cont.get(k, ''), []) if x != name[k])
        r.shuffle(same)
        rest = [x for x in r.sample(allc, 8) if x != name[k] and x not in same[:3]]
        return (same[:3] + rest)[:3]

    others = {k: [n for kk, n in name.items() if kk != k] for k in name}
    cities, marks = [], []
    for k in sorted(name):
        v = P[k]
        big = (C[k].get('pop') or 0) >= 1e7
        cs = [c for c in v.get('cities', []) if not c[5]]
        for i, c in enumerate(cs[:8]):
            if (c[3] or 0) >= 1e6 or (i < 2 and (c[3] or 0) >= 3e5):
                cities.append(card(f"Which country is {c[0]} in?", name[k], wrong(k), g=c[4].replace('_', ' ')))
        for s in v.get('sites', [])[:6 if big else 3]:
            x = s[6] if len(s) > 6 else ''
            if any(re.search(r'' + re.escape(n) + r'', x) for n in others[k]):
                continue
            marks.append(card(f"Which country is {s[0]} in?", name[k], wrong(k), x=(x[:1].upper() + x[1:] + '.') if x else None, g=s[4].replace('_', ' ')))
    D = []
    for cards, id, n, d, g in ((cities, 'world-cities', 'Major cities: which country?', 'The world’s major cities and the country each is in.', 'List_of_largest_cities'),
                               (marks, 'world-landmarks', 'Famous landmarks: which country?', 'Famous buildings, monuments and natural wonders, and where they are.', 'Landmark')):
        if cards:
            D.append(deck(id, n, 'geography', 2, d, cards, g))
    return D


# ---------- timeline ----------
def year_label(y):
    return f"{-y} BC" if y < 0 else f"AD {y}" if y < 1000 else str(y)


def ago_label(a):
    if a >= 1e9:
        return f"{a / 1e9:.1f} billion years ago".replace('.0 ', ' ')
    if a >= 1e6:
        return f"{a / 1e6:,.0f} million years ago"
    return f"{a:,.0f} years ago"


def timeline_decks():
    T = load('time.json') or {}
    S = T.get('stops', [])
    hist = [s for s in S if s.get('yr') is not None]
    deep = [s for s in S if s.get('ago')]
    D = []
    cards = []
    for s in hist:
        y = s['yr']
        span = max(30, min(800, abs(2026 - y) // 3))
        wrong = set()
        while len(wrong) < 3:
            w = y + rng.choice([-1, 1]) * rng.randint(max(10, span // 4), span)
            if w != y and w <= 2026 and w != 0:
                wrong.add(w)
        cards.append(card(f"When did this happen: {s['n']}?", year_label(y), [year_label(w) for w in wrong], g=s.get('g'), b=s['id']))
    D.append(deck('timeline-dates', 'Dates on this app’s timeline', 'history', 1, 'The date of every human-history moment on this app’s timeline.', cards, 'Timeline_of_human_history'))
    cards = []
    for s in deep:
        a = s['ago']
        wrong = []
        for f in rng.sample([0.01, 0.1, 10, 0.3, 3], 3):
            wrong.append(ago_label(min(a * f, 13.8e9)) if a * f <= 13.8e9 else ago_label(a / 100))
        wrong = [w for w in dict.fromkeys(wrong) if w != ago_label(a)]
        cards.append(card(f"About when: {s['n']}?", ago_label(a), wrong, g=s.get('g'), b=s['id']))
    D.append(deck('timeline-deep', 'Deep time: the universe, Earth and life', 'earth-space', 2, 'When the big moments before written history happened.', cards, 'Geologic_time_scale'))
    return D


# ---------- people ----------
def people_decks():
    P = (load('people.json') or {}).get('people', [])
    P = [p for p in P if p.get('n')]
    by = {}
    for p in P:
        by.setdefault(p.get('g'), []).append(p)
    D = []
    cards = []
    for p in P[:150]:
        if not p.get('img'):
            continue
        pool = [x['n'] for x in by.get(p.get('g'), []) if x is not p] + [x['n'] for x in rng.sample(P, 6)]
        cards.append(card('Who is this?', p['n'], pick(pool, 3, {p['n']}), img=p['img'], x=p.get('d'), g=p.get('wp')))
    D.append(deck('people-faces', 'Famous faces', 'today', 2, 'The 150 most prominent people on this app, by picture.', cards, None))
    cards = []
    for p in P:
        if not p.get('d'):
            continue
        pool = [x['n'] for x in by.get(p.get('g'), []) if x is not p]
        cards.append(card(f"Who is this: {p['d']}?", p['n'], pick(pool, 3, {p['n']}), x=first(p.get('x')), g=p.get('wp')))
    D.append(deck('people-who', 'Who is who', 'today', 2, 'The public figures on this app and what each is known for.', cards, None))
    return D


# ---------- the app's own beliefs and actions ----------
BUCKETS = ['Under 20%', '20 to 50%', '50 to 80%', 'Over 80%']


def bucket(p):
    return BUCKETS[0 if p < 20 else 1 if p < 50 else 2 if p < 80 else 3]


def app_decks():
    D = []
    for fn, id, n, q in (('skeleton.json', 'app-beliefs', 'This app’s beliefs: how likely?', 'How likely is this, by this app’s estimate? '),
                         ('acting.json', 'app-actions', 'This app’s actions: how likely to help?', 'How likely is this to help most people, by this app’s estimate? ')):
        J = load(fn) or {}
        cards = []
        for it in J.get('items', []):
            if it.get('p') is None or not it.get('t'):
                continue
            a = bucket(it['p'])
            cards.append(card(q + it['t'], a, [b for b in BUCKETS if b != a], x=f"This app says {it['p']}%.", b=it['id']))
        D.append(deck(id, n, 'app', 3, 'Learn the site’s numbers. Open each one in the app to see the reasoning.', cards))
    return D


# ---------- checks ----------
def check(d, fn):
    errs = []
    if not isinstance(d, dict) or not d.get('id') or not d.get('n') or not isinstance(d.get('cards'), list):
        return [f'{fn}: needs id, n and cards']
    if d.get('st') and d['st'] not in [x[0] for x in STAGES]:
        errs.append(f"{fn}: unknown stage {d.get('st')!r}")
    if d.get('area') not in AREA_IDS:
        errs.append(f"{fn}: unknown area {d.get('area')!r}")
    qs = set()
    for i, c in enumerate(d['cards']):
        if not c.get('q') or not c.get('a'):
            errs.append(f'{fn} card {i}: needs q and a'); continue
        w = c.get('w') or []
        if len(w) != 3 or len(set(w)) != 3 or c['a'] in w:
            errs.append(f"{fn} card {i}: needs three distinct wrong options, none equal to the answer ({c['q'][:50]})")
        k = (c['q'], c.get('img'), c.get('big'), c.get('say'))
        if k in qs:
            errs.append(f"{fn} card {i}: repeated question ({c['q'][:50]})")
        qs.add(k)
    return errs


def main():
    os.makedirs(DECKS, exist_ok=True)
    # drop the last run's generated decks
    for f in glob.glob(os.path.join(DECKS, '*.json')):
        try:
            if json.load(open(f, encoding='utf-8')).get(GEN):
                os.remove(f)
        except Exception:
            pass
    errs, decks = [], []
    for f in sorted(glob.glob(os.path.join(DECKS, '*.json'))):
        try:
            d = json.load(open(f, encoding='utf-8'))
        except Exception as e:
            errs.append(f'{os.path.basename(f)}: not valid JSON ({e})'); continue
        e = check(d, os.path.basename(f))
        if e:
            errs += e
        else:
            decks.append(d)
    cd, names = country_decks()
    basics = learn_basics.all_basics()
    for d in basics:
        d[GEN] = True
    gen = basics + cd + place_decks(names) + timeline_decks() + people_decks() + app_decks()
    for d in gen:
        e = check(d, d['id'])
        if e:
            errs += e
    if errs:
        print('\n'.join(errs[:60]))
        print(f'{len(errs)} problems; nothing written.')
        sys.exit(1)
    for d in gen:
        json.dump(d, open(os.path.join(DECKS, d['id'] + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    allD = decks + gen
    ids = [d['id'] for d in allD]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        print('Repeated deck ids:', dup); sys.exit(1)
    order = {a: i for i, a in enumerate(AREA_IDS)}
    so = {k: i for i, (k, _, _) in enumerate(STAGES)}
    # the very first steps go in a set order (reading and counting in turn); after that, by subject, then name
    FIRST = ['read-letters', 'math-counting', 'read-phonics', 'pre-world', 'read-sight', 'math-add10', 'read-rhymes', 'read-sentences']
    allD.sort(key=lambda d: (so[stage(d)], FIRST.index(d['id']) if d['id'] in FIRST else 99, order[d['area']], d['n']))
    idx = {
        'stages': [{'id': k, 'n': n, 'd': d} for k, n, d in STAGES],
        'areas': [{'id': a, 'n': n, 'd': d, 'g': g, 'cats': cats, 'decks': sum(1 for x in allD if x['area'] == a)} for a, n, d, g, cats in AREAS],
        'decks': [{'id': d['id'], 'n': d['n'], 'area': d['area'], 'd': d.get('d', ''), 'g': d.get('g'), 'size': len(d['cards']), 'gen': bool(d.get(GEN)), 'st': stage(d), 'basic': stage(d) == 'pre'} for d in allD],
    }
    json.dump(idx, open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f"{len(allD)} decks ({len(decks)} written by hand, {len(gen)} generated), {sum(len(d['cards']) for d in allD)} cards.")


if __name__ == '__main__':
    main()
