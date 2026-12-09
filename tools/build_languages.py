"""Writes the language subjects of Learn from tools/lang/:
  phrases.txt       the travel phrases every language has, in order, with their topics
  <code>.txt        one language: its header, the pronunciation guide and the phrases (format in HOW.txt)
  etymology.txt     where common English words come from
Each becomes data/learn/decks/<id>.json, and its entry in tools/course.txt is rewritten between the
'#> travel' and '#< travel' lines (and '#> words' / '#< words'). Then run build_course.py.
  python tools/build_languages.py [codes, to build only some]
"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
LANG = os.path.join(HERE, 'lang')
DECKS = os.path.join(HERE, '..', 'data', 'learn', 'decks')
COURSE = os.path.join(HERE, 'course.txt')
TOPICS = {'basics': 'The basics', 'people': 'Meeting people', 'around': 'Getting around', 'stay': 'Where you stay', 'food': 'Eating and drinking',
          'shop': 'Shopping and money', 'numbers': 'Numbers', 'time': 'Time', 'help': 'Help and health'}
errs = []
lines = lambda f: [(n, l.rstrip('\n')) for n, l in enumerate(open(f, encoding='utf-8'), 1) if l.strip() and not l.lstrip().startswith('#')]
cut = lambda l, k: [x.strip() for x in l.split('|', k - 1)] if k else [x.strip() for x in l.split('|')]

PH = []
for n, l in lines(os.path.join(LANG, 'phrases.txt')):
    p = cut(l, 0)
    if len(p) < 3 or p[1] not in TOPICS: errs.append(f'phrases.txt line {n}: not understood'); continue
    PH.append({'id': p[0], 't': p[1], 'en': p[2]})
ORDER = [x['id'] for x in PH]


def millions(s):
    m = re.match(r'([\d.,]+)\s*(million|billion)', s.replace('about ', '').replace('About ', ''))
    return float(m.group(1).replace(',', '')) * (1000 if m.group(2) == 'billion' else 1) if m else 0


def language(code):
    f = os.path.join(LANG, code + '.txt'); name = code + '.txt'
    head, guide, ph = {}, [], {}
    for n, l in lines(f):
        if l.startswith('- '):
            p = cut(l[2:], 3)
            if len(p) == 3 and all(p): guide.append([p[0], p[1].replace(' ', '_'), p[2]])
            else: errs.append(f'{name} line {n}: a guide line needs heading | page | text')
        elif re.match(r'^[a-z]+:', l) and '|' not in l:
            k, _, v = l.partition(':'); head[k.strip()] = v.strip()
        else:
            p = cut(l, 5)
            if len(p) != 5 or not all(p): errs.append(f'{name} line {n}: a phrase needs five fields'); continue
            if p[0] not in ORDER: errs.append(f'{name} line {n}: no phrase {p[0]}'); continue
            if p[0] in ph: errs.append(f'{name} line {n}: {p[0]} twice')
            ph[p[0]] = p
    for k in ('name', 'native', 'speech', 'speakers', 'where', 'variety'):
        if not head.get(k): errs.append(f'{name}: needs {k}:')
    miss = [x for x in ORDER if x not in ph]
    if miss: errs.append(f'{name}: missing {", ".join(miss)}')
    if not 4 <= len(guide) <= 8: errs.append(f'{name}: {len(guide)} guide lines')
    if errs: return None
    cards = []
    for x in PH:
        _, nat, rom, like, note = ph[x['id']]
        rom = '' if rom == '-' else rom; note = '' if note == '-' else note
        q = 'The number ' + x['en'] if x['t'] == 'numbers' else x['en']
        a = nat + (f' ({rom})' if rom else '')
        c = {'q': q, 'a': a, 'x': 'Say it like: ' + like + '.' + (' ' + note if note else ''), 'say': nat.replace('…', '').strip(), 'sl': head['speech'],
             't': x['t'], 'n': nat, 'p': like}
        if rom: c['r'] = rom
        if note: c['nt'] = note
        cards.append(c)
    for c in cards:      # wrong answers from the same topic, so the quiz is about telling close things apart
        c['w'] = [d['a'] for d in cards if d['t'] == c['t'] and d['a'] != c['a']]
    lg = {k: head[k] for k in ('name', 'native', 'speech', 'speakers', 'where', 'variety')}
    lg['topics'] = TOPICS
    return {'id': 'lang-' + code, 'n': f'{head["name"]} ({head["native"]})', 'area': 'language', 'g': head.get('page', head['name'] + '_language').replace(' ', '_'),
            'lvl': 'basic', 'lang': lg, 'guide': guide, 'cards': cards, 'size': millions(head['speakers'])}


def words():
    f = os.path.join(LANG, 'etymology.txt')
    if not os.path.exists(f): return None
    guide, cards = [], []
    for n, l in lines(f):
        if l.startswith('- '):
            p = cut(l[2:], 3)
            if len(p) == 3 and all(p): guide.append([p[0], p[1].replace(' ', '_'), p[2]])
            else: errs.append(f'etymology.txt line {n}: a summary line needs heading | page | text')
            continue
        p = cut(l, 0)
        w = [x.strip() for x in p[4].split(' / ')] if len(p) == 5 else []
        if len(p) != 5 or not all(p) or len(w) != 3: errs.append(f'etymology.txt line {n}: not understood'); continue
        cards.append({'q': f'Where does the word “{p[0]}” come from?', 'a': p[2], 'w': w, 'x': p[3] + ' From ' + p[1] + '.'})
    seen = set()
    for c in cards:
        if c['q'] in seen: errs.append('etymology.txt: twice: ' + c['q'])
        seen.add(c['q'])
    return {'id': 'language-words', 'n': 'Where English words come from', 'area': 'language', 'g': 'English_language', 'lvl': 'basic', 'guide': guide, 'cards': cards}


def put(mark, text):
    t = open(COURSE, encoding='utf-8').read()
    a, b = f'#> {mark}\n', f'#< {mark}\n'
    if a not in t or b not in t: sys.exit(f'course.txt needs the lines "#> {mark}" and "#< {mark}"')
    i, j = t.index(a) + len(a), t.index(b)
    open(COURSE, 'w', encoding='utf-8', newline='\n').write(t[:i] + text + t[j:])


def save(d):
    o = {k: v for k, v in d.items() if k not in ('guide', 'size')}
    json.dump(o, open(os.path.join(DECKS, d['id'] + '.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))


codes = sorted(f[:-4] for f in os.listdir(LANG) if re.match(r'^[a-z]{2,3}\.txt$', f))
if sys.argv[1:]: codes = [c for c in codes if c in sys.argv[1:]]      # only these, to try some out
L = [x for x in (language(c) for c in codes) if x]
W = words()
if errs: sys.exit('\n'.join(errs))
L.sort(key=lambda d: -d['size'])
block = ''
for d in L:
    g = d['lang']
    save(d)
    block += f'= {d["id"]} | {d["n"]} | language-world\n< Spoken by about {g["speakers"]} people: {g["where"]}. {g["variety"]}\n'
    block += ''.join(f'- {h} | {p} | {t}\n' for h, p, t in d['guide']) + '\n'
put('travel', block)
if W:
    save(W)
    put('words', f'= {W["id"]} | {W["n"]} | language-english\n< Every word has a history. English took its words from Germanic tribes, Vikings, Normans, scholars and traders all over the world, so each one carries a story.\n> t-h-rome, t-h-vikings, t-h-gutenberg\n'
        + ''.join(f'- {h} | {p} | {t}\n' for h, p, t in W['guide']) + '\n')
print(len(L), 'languages:', ', '.join(d['n'] for d in L), '|', len(W['cards']) if W else 0, 'word origins')
