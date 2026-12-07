"""The first steps of the Learn route, generated: learning to read (letters, sounds, sight words,
first sentences), counting and early maths, and elementary maths and spelling.

Cards can carry "say" (the app reads it aloud, so a child who cannot read yet can play) and "big"
(a picture or word shown large). Used by build_learn.py.
"""
import random

rng = random.Random(11)
UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
LOOKALIKE = {'b': 'dpq', 'd': 'bpq', 'p': 'qbd', 'q': 'pdb', 'm': 'nwu', 'n': 'mhu', 'u': 'nvw', 'w': 'mvu', 'i': 'jlt', 'j': 'igy',
             'l': 'itj', 'e': 'aco', 'a': 'eod', 'o': 'aec', 'c': 'oes', 'h': 'nkb', 'g': 'qyj', 'y': 'gvj', 'v': 'uwy', 'f': 'ttk', 't': 'fli'}


def c(q, a, w, **kw):
    w = [x for x in dict.fromkeys(w) if x != a][:3]
    if len(w) < 3:
        return None
    o = {'q': q, 'a': a, 'w': w}
    o.update({k: v for k, v in kw.items() if v})
    return o


def others(pool, a, n=3, near=None):
    p = [x for x in pool if x != a]
    if near:
        p.sort(key=near)
        p = p[:max(n * 3, 6)]
    rng.shuffle(p)
    return p[:n]


def D(id, n, area, st, d, cards, g=None):
    return {'id': id, 'n': n, 'area': area, 'st': st, 'lvl': 1, 'd': d, 'g': g, 'basic': st == 'pre', 'cards': [x for x in cards if x]}


# ---------------- reading ----------------
def letters():
    out = []
    for i, L in enumerate(UP):
        l = L.lower()
        look = list(LOOKALIKE.get(l, '')) + others(list(UP.lower()), l)
        out.append(c('Which is the small letter for this big letter?', l, [x for x in look if x != l][:3], big=L))
        out.append(c('Listen. Which letter is it?', L, others(list(UP), L), say=L))
        if i < 25:
            out.append(c(f'Which letter comes after {L}?', UP[i + 1], others(list(UP), UP[i + 1], near=lambda x: abs(UP.index(x) - i - 1))))
    return D('read-letters', 'The alphabet', 'language', 'pre', 'Letter names, big and small letters, and their order. Press the speaker to hear each one.', out, 'English_alphabet')


PICS = [('apple', '🍎'), ('ball', '⚽'), ('cat', '🐱'), ('dog', '🐶'), ('egg', '🥚'), ('fish', '🐟'), ('goat', '🐐'), ('hat', '🎩'), ('igloo', '🛖'),
        ('jam', '🍓'), ('kite', '🪁'), ('lion', '🦁'), ('moon', '🌙'), ('nose', '👃'), ('octopus', '🐙'), ('pig', '🐷'), ('queen', '👑'),
        ('rabbit', '🐰'), ('sun', '☀️'), ('tree', '🌳'), ('umbrella', '☂️'), ('van', '🚐'), ('whale', '🐋'), ('yo-yo', '🪀'), ('zebra', '🦓'),
        ('bus', '🚌'), ('car', '🚗'), ('duck', '🦆'), ('frog', '🐸'), ('house', '🏠'), ('leaf', '🍃'), ('milk', '🥛'), ('nut', '🥜'), ('pen', '🖊️'),
        ('ring', '💍'), ('sock', '🧦'), ('ten', '🔟'), ('web', '🕸️'), ('box', '📦'), ('cup', '☕'), ('bed', '🛏️'), ('bee', '🐝'), ('cow', '🐄'),
        ('fox', '🦊'), ('hen', '🐔'), ('bat', '🦇'), ('ant', '🐜'), ('owl', '🦉'), ('bear', '🐻'), ('star', '⭐'), ('tooth', '🦷'), ('shoe', '👟'),
        ('chair', '🪑'), ('ship', '🚢'), ('cake', '🍰'), ('book', '📖'), ('door', '🚪'), ('key', '🔑'), ('horse', '🐴'), ('mouse', '🐭')]


def sounds():
    out = []
    first = {}
    for w, e in PICS:
        first.setdefault(w[0], []).append((w, e))
    for w, e in PICS:
        L = w[0]
        out.append(c('What sound does this start with?', L, others(list('abcdefghijklmnoprstuvwz'), L), big=e, say=w))
    for w, e in PICS:
        pool = [x for x, _ in PICS if x != w]
        near = [x for x in pool if x[0] == w[0] or x[-1] == w[-1] or len(x) == len(w)]
        out.append(c('Read the word. Which picture is it?', e, [dict(PICS)[x] for x in others(near or pool, w)], big=w))
        out.append(c('Look at the picture. Which word is it?', w, others(near or pool, w), big=e))
    return D('read-phonics', 'Letter sounds and first words', 'language', 'pre', 'The sound each letter makes, and reading short words by matching them to pictures.', out, 'Phonics')


SIGHT = ('a and away big blue can come down find for funny go help here I in is it jump little look make me my not one play red run said see the three to two up we where yellow you '
         'all am are at ate be black brown but came did do eat four get good have he into like must new no now on our out please pretty ran ride saw say she so soon that there they this too under want was well went what white who will with yes '
         'after again an any as ask by could every fly from give going had has her him his how just know let live may of old once open over put round some stop take thank them then think walk were when '
         'always around because been before best both buy call cold does don\'t fast first five found gave goes green its made many off or pull read right sing sit sleep tell their these those upon us use very wash which why wish work would write your').split()


def sight():
    out = []
    seen = set()
    for w in SIGHT:
        if w in seen:
            continue
        seen.add(w)
        near = lambda x: (x[0] != w[0], abs(len(x) - len(w)))
        out.append(c('Listen, then pick the word you hear.', w, others(SIGHT, w, near=near), say=w))
    return D('read-sight', 'Sight words', 'language', 'pre', 'The most common small words, which make up about half of everything children read (the Dolch list). Press the speaker to hear each word.', out, 'Dolch_word_list')


RHYMES = [['cat', 'hat', 'bat', 'mat', 'sat'], ['dog', 'log', 'frog', 'fog'], ['sun', 'run', 'fun', 'bun'], ['pen', 'ten', 'hen', 'men'], ['pig', 'big', 'dig', 'wig'],
          ['bed', 'red', 'fed', 'head'], ['cake', 'lake', 'make', 'bake'], ['star', 'car', 'far', 'jar'], ['tree', 'bee', 'see', 'three'], ['boat', 'coat', 'goat', 'note'],
          ['ring', 'sing', 'king', 'wing'], ['book', 'look', 'cook', 'hook'], ['night', 'light', 'kite', 'bite'], ['mouse', 'house', 'blouse'], ['rain', 'train', 'chain', 'plane'],
          ['moon', 'spoon', 'soon', 'June'], ['bear', 'chair', 'hair', 'pear'], ['ball', 'tall', 'wall', 'fall'], ['duck', 'truck', 'luck', 'stuck'], ['fish', 'dish', 'wish']]


def rhymes():
    out = []
    for fam in RHYMES:
        for i in range(len(fam) - 1):
            a, b = fam[i], fam[i + 1]
            pool = [w for f in RHYMES if f is not fam for w in f]
            out.append(c(f'Which word rhymes with “{a}”?', b, others(pool, b), say=a))
    return D('read-rhymes', 'Rhyming words', 'language', 'pre', 'Hearing which words sound alike at the end, a first step in reading.', out)


SENTENCES = [
    ('Sam has a red ball.', 'What colour is the ball?', 'red', ['blue', 'green', 'yellow']),
    ('The cat is on the bed.', 'Where is the cat?', 'on the bed', ['in the box', 'under the tree', 'in the car']),
    ('Mia can run fast.', 'What can Mia do?', 'run fast', ['swim', 'sing', 'jump high']),
    ('The dog ate the cake.', 'Who ate the cake?', 'the dog', ['the cat', 'Mia', 'the bird']),
    ('I see three ducks in the pond.', 'How many ducks are there?', 'three', ['one', 'two', 'four']),
    ('Ben is sad because it is raining.', 'Why is Ben sad?', 'it is raining', ['he is hungry', 'he lost his hat', 'it is hot']),
    ('The sun is hot. Let us go to the beach.', 'Where will they go?', 'the beach', ['school', 'the shop', 'the park']),
    ('Tom put on his coat and hat. It was cold.', 'What was the weather like?', 'cold', ['hot', 'windy', 'sunny']),
    ('The big brown bear sleeps in the cave all winter.', 'When does the bear sleep in the cave?', 'all winter', ['at lunch', 'in summer', 'every morning']),
    ('Ana gave her friend a book for her birthday.', 'What did Ana give?', 'a book', ['a cake', 'a toy', 'a card']),
    ('The bus stops at the school at eight o’clock.', 'Where does the bus stop?', 'at the school', ['at the zoo', 'at the park', 'at home']),
    ('Lily planted a seed. She watered it every day, and it grew into a flower.', 'What did the seed grow into?', 'a flower', ['a tree', 'a carrot', 'grass']),
    ('Jack looked under his bed for his shoe, but it was in the kitchen.', 'Where was the shoe?', 'in the kitchen', ['under the bed', 'in the garden', 'in his bag']),
    ('First we wash our hands. Then we eat lunch.', 'What do we do first?', 'wash our hands', ['eat lunch', 'go to bed', 'play outside']),
    ('The little bird could not fly yet, so its mother brought it food.', 'Why did the mother bring food?', 'the bird could not fly yet', ['the bird was big', 'it was night', 'the food was cold']),
    ('Grandpa reads the paper every morning with a cup of tea.', 'What does Grandpa drink?', 'tea', ['milk', 'juice', 'water']),
    ('The frog jumped into the pond with a big splash.', 'Where did the frog jump?', 'into the pond', ['onto a rock', 'up a tree', 'into a box']),
    ('Zoe was the tallest girl in her class, but her brother was even taller.', 'Who is taller than Zoe?', 'her brother', ['her teacher', 'her friend', 'nobody']),
    ('We could not play outside because the storm knocked a tree onto the swing.', 'What happened to the swing?', 'a tree fell on it', ['it was painted', 'it was stolen', 'it got wet']),
    ('Leo saved his coins for six weeks to buy a new bike.', 'What did Leo want to buy?', 'a new bike', ['a ball', 'a game', 'a book']),
]


def sentences():
    out = [c(s + '\n\n' + q, a, w, say=s + ' ' + q) for s, q, a, w in SENTENCES]
    return D('read-sentences', 'Reading short sentences', 'language', 'pre', 'Read a sentence or two and answer a question about it.', out, 'Reading_comprehension')


# ---------------- counting and early maths ----------------
OBJ = ['🍎', '⭐', '🐟', '🌼', '🚗', '🐤', '🍪', '⚽']
WORDS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split()


def numwrong(a, lo=0, hi=None):
    pool = [x for x in range(max(lo, a - 4), (hi or a + 5) + 1) if x != a]
    rng.shuffle(pool)
    return [str(x) for x in pool[:3]]


def counting():
    out = []
    for n in range(1, 21):
        e = OBJ[n % len(OBJ)]
        out.append(c('How many?', str(n), numwrong(n, 1), big=e * n))
        out.append(c(f'Which number is “{WORDS[n]}”?', str(n), numwrong(n, 0), say=WORDS[n]))
    for n in range(1, 20):
        out.append(c(f'What number comes after {n}?', str(n + 1), numwrong(n + 1, 0)))
    for a, b in [(3, 7), (9, 4), (12, 21), (15, 5), (8, 18), (6, 2), (14, 11), (19, 20), (10, 1), (17, 13)]:
        out.append(c(f'Which is more: {a} or {b}?', str(max(a, b)), [str(min(a, b)), 'They are the same', str(a + b)]))
    return D('math-counting', 'Counting to 20', 'math', 'pre', 'Counting things, number words, and which number is bigger.', out, 'Counting')


def add10():
    out = []
    for a in range(0, 11):
        for b in range(0, 11 - a):
            if a + b == 0:
                continue
            big = (OBJ[(a + b) % 8] * a + ' + ' + OBJ[(a + b) % 8] * b) if a and b and a + b <= 10 else None
            out.append(c(f'{a} + {b} = ?', str(a + b), numwrong(a + b, 0), big=big))
    for a in range(1, 11):
        for b in range(0, a + 1):
            out.append(c(f'{a} − {b} = ?', str(a - b), numwrong(a - b, 0)))
    rng.shuffle(out)
    return D('math-add10', 'Adding and taking away within 10', 'math', 'pre', 'The number facts everything else in maths is built on.', out[:90], 'Addition')


SHAPES = [('circle', '⚪'), ('square', '🟦'), ('triangle', '🔺'), ('star', '⭐'), ('heart', '❤️'), ('diamond', '🔷'), ('rectangle', '▭'), ('oval', '⬯')]
COLOURS = [('red', '🔴'), ('orange', '🟠'), ('yellow', '🟡'), ('green', '🟢'), ('blue', '🔵'), ('purple', '🟣'), ('brown', '🟤'), ('black', '⚫'), ('white', '⚪')]
DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']


def world_basics():
    out = []
    for n, e in SHAPES:
        out.append(c('What shape is this?', n, others([x for x, _ in SHAPES], n), big=e, say=None))
    for n, e in COLOURS:
        out.append(c('What colour is this?', n, others([x for x, _ in COLOURS], n), big=e))
    for i, d in enumerate(DAYS):
        out.append(c(f'Which day comes after {d}?', DAYS[(i + 1) % 7], others(DAYS, DAYS[(i + 1) % 7])))
    for i, m in enumerate(MONTHS):
        out.append(c(f'Which month comes after {m}?', MONTHS[(i + 1) % 12], others(MONTHS, MONTHS[(i + 1) % 12])))
    out += [c('How many days are in a week?', '7', ['5', '10', '12']), c('How many months are in a year?', '12', ['10', '7', '52']),
            c('Which season is the coldest?', 'winter', ['summer', 'spring', 'autumn (fall)']), c('Which season is the hottest?', 'summer', ['winter', 'spring', 'autumn (fall)']),
            c('In which season do many trees lose their leaves?', 'autumn (fall)', ['spring', 'summer', 'winter']),
            c('When the sun goes down and it gets dark, it is…', 'night', ['morning', 'noon', 'lunch']),
            c('How many hours are in a day?', '24', ['12', '60', '100']), c('How many minutes are in an hour?', '60', ['100', '24', '30']),
            c('At a traffic light, which colour means stop?', 'red', ['green', 'yellow', 'blue']),
            c('At a traffic light, which colour means go?', 'green', ['red', 'yellow', 'purple'])]
    return D('pre-world', 'Shapes, colours, days and seasons', 'math', 'pre', 'Shapes, colours, the days of the week, the months and the seasons.', out)


# ---------------- elementary maths ----------------
def times():
    out = []
    for a in range(2, 13):
        for b in range(2, 13):
            if b < a:
                continue
            p = a * b
            near = sorted({p + a, p - a, p + b, p - b, (a + 1) * (b - 1) if b > 1 else p + 2, p + 1} - {p})
            out.append(c(f'{a} × {b} = ?', str(p), [str(x) for x in rng.sample(near, 3)]))
    return D('math-times', 'Times tables to 12 × 12', 'math', 'el', 'Every multiplication fact up to 12 × 12. Knowing these by heart makes all later maths easier.', out, 'Multiplication_table')


def arith100():
    out = []
    for _ in range(40):
        a, b = rng.randint(11, 89), rng.randint(5, 60)
        if a + b <= 100:
            out.append(c(f'{a} + {b} = ?', str(a + b), [str(a + b + d) for d in rng.sample([-10, 10, -1, 1, 2, -2], 3)]))
        if a > b:
            out.append(c(f'{a} − {b} = ?', str(a - b), [str(a - b + d) for d in rng.sample([-10, 10, -1, 1, 2, -2], 3)]))
    for a in range(2, 13):
        for b in (3, 6, 7, 9):
            out.append(c(f'{a * b} ÷ {a} = ?', str(b), [str(b + d) for d in rng.sample([-2, -1, 1, 2, 3], 3)]))
    for n, place in [(4729, ('7', '700')), (3185, ('1', '100')), (6052, ('5', '50')), (91340, ('9', '90,000')), (2718, ('8', '8')), (58306, ('8', '8,000'))]:
        d, v = place
        w = ['7', '70', '700', '7,000', '1', '10', '100', '1,000', '5', '50', '500', '5,000', '9', '90', '900', '9,000', '90,000', '8', '80', '800', '8,000', '80,000']
        out.append(c(f'In {n:,}, what is the {d} worth?', v, [x for x in w if x[0] == d and x != v][:3]))
    out += [c('Round 347 to the nearest hundred.', '300', ['350', '400', '340']), c('Round 68 to the nearest ten.', '70', ['60', '65', '100']),
            c('Round 2,451 to the nearest thousand.', '2,000', ['3,000', '2,500', '2,400']), c('Which is an even number?', '14', ['7', '21', '33']),
            c('Which is an odd number?', '9', ['12', '20', '4'])]
    return D('math-arith', 'Adding, subtracting, dividing and place value', 'math', 'el', 'Two-digit sums, division facts, what each digit is worth, and rounding.', out, 'Arithmetic')


def fractions_money_time():
    out = [
        c('What is half of 18?', '9', ['8', '6', '36']), c('What is a quarter of 20?', '5', ['4', '10', '80']), c('Which is bigger: 1/2 or 1/3?', '1/2', ['1/3', 'They are equal', 'You cannot tell']),
        c('Which is bigger: 3/4 or 2/3?', '3/4', ['2/3', 'They are equal', 'You cannot tell']), c('2/4 is the same as…', '1/2', ['1/4', '2/3', '4/2']),
        c('What is 1/4 as a decimal?', '0.25', ['0.4', '1.4', '0.14']), c('What is 0.5 as a percentage?', '50%', ['5%', '0.5%', '500%']),
        c('What is 3/10 as a decimal?', '0.3', ['3.10', '0.03', '0.13']), c('1/2 + 1/4 = ?', '3/4', ['2/6', '1/6', '2/4']), c('What is 10% of 70?', '7', ['10', '0.7', '17']),
        c('How many cents are in a dollar?', '100', ['10', '50', '1,000']), c('How many cents is a quarter (US coin)?', '25', ['20', '10', '50']),
        c('How many cents is a dime?', '10', ['5', '1', '25']), c('How many cents is a nickel?', '5', ['1', '10', '25']),
        c('You pay with $5 for something that costs $3.40. What change do you get?', '$1.60', ['$2.60', '$1.40', '$2.40']),
        c('The short hand points to 3 and the long hand to 12. What time is it?', '3:00', ['12:15', '12:03', '3:30']),
        c('The short hand is between 7 and 8 and the long hand points to 6. What time is it?', '7:30', ['6:35', '8:30', '7:06']),
        c('What time is a quarter past 4?', '4:15', ['4:45', '3:45', '4:25']), c('What time is a quarter to 9?', '8:45', ['9:15', '9:45', '8:15']),
        c('How many seconds are in a minute?', '60', ['100', '30', '24']), c('How many days are in a year (not a leap year)?', '365', ['360', '366', '300']),
        c('How many centimetres are in a metre?', '100', ['10', '1,000', '12']), c('How many inches are in a foot?', '12', ['10', '3', '100']),
        c('How many grams are in a kilogram?', '1,000', ['100', '10', '500']), c('How many sides does a hexagon have?', '6', ['5', '8', '7']),
        c('How many sides does a pentagon have?', '5', ['6', '4', '8']), c('How many degrees is a right angle?', '90', ['180', '45', '360']),
        c('A rectangle is 5 cm by 3 cm. What is its area?', '15 square cm', ['16 square cm', '8 square cm', '30 square cm']),
        c('A square has sides of 4 m. What is its perimeter?', '16 m', ['8 m', '16 square m', '12 m']),
    ]
    return D('math-fractions', 'Fractions, money, time and measuring', 'math', 'el', 'Halves and quarters, decimals and percentages, coins and change, clocks, and units.', out, 'Fraction')


SPELL = ['because', 'beautiful', 'believe', 'friend', 'different', 'separate', 'necessary', 'definitely', 'tomorrow', 'until', 'which', 'receive', 'whether', 'weird',
         'library', 'February', 'Wednesday', 'business', 'calendar', 'environment', 'government', 'restaurant', 'surprise', 'knowledge', 'thought', 'through', 'enough',
         'Science', 'address', 'accommodate', 'beginning', 'occurred', 'embarrass', 'neighbour', 'rhythm', 'immediately', 'interesting', 'probably', 'favourite', 'height',
         'piece', 'their', 'there', 'answer', 'island', 'guess', 'quiet', 'quite', 'children', 'people', 'woman', 'women', 'eight', 'minute', 'sentence', 'excellent',
         'experience', 'important', 'remember', 'special', 'straight', 'success', 'though', 'February', 'environment', 'government', 'grammar', 'argument', 'achieve',
         'apparent', 'calendar', 'conscious', 'existence', 'foreign', 'guarantee', 'harass', 'independent', 'millennium', 'noticeable', 'occasion', 'possession',
         'privilege', 'recommend', 'referred', 'religious', 'succeed', 'tendency', 'truly', 'vacuum']


def misspell(w):
    v = set()
    swaps = [('ie', 'ei'), ('ei', 'ie'), ('ss', 's'), ('cc', 'c'), ('mm', 'm'), ('rr', 'r'), ('ll', 'l'), ('ary', 'ery'), ('ent', 'ant'), ('ant', 'ent'),
             ('ible', 'able'), ('ence', 'ance'), ('ough', 'uff'), ('ght', 't'), ('ph', 'f'), ('c', 'k'), ('ea', 'ee'), ('ou', 'o'), ('ui', 'iu'), ('our', 'or'), ('or', 'our')]
    for a, b in swaps:
        if a in w:
            v.add(w.replace(a, b, 1))
    for i in range(1, len(w) - 1):
        if w[i] in 'aeiou' and len(v) < 8:
            v.add(w[:i] + w[i + 1:])
    for i in range(1, len(w) - 1):
        if w[i] in 'lrstnmcp' and w[i] != w[i + 1] and len(v) < 10:
            v.add(w[:i + 1] + w[i] + w[i + 1:])
    v.discard(w)
    return list(v)


def spelling():
    out = []
    for w in dict.fromkeys(x.lower() if x not in ('February', 'Wednesday') else x for x in SPELL):
        wr = misspell(w)
        rng.shuffle(wr)
        out.append(c('Which is spelled correctly?', w, wr[:3], say=w))
    return D('lang-spelling', 'Spelling the words people get wrong', 'language', 'el', 'The most commonly misspelled English words. Press the speaker to hear the word.', out, 'English_orthography')


def all_basics():
    return [letters(), sounds(), sight(), rhymes(), sentences(), counting(), add10(), world_basics(), times(), arith100(), fractions_money_time(), spelling()]
