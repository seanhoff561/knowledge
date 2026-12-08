"""Write data/tech.json (Explore > Technology) from tools/tech.txt, and data/tech-more.json from Wikidata.

    python tools/build_tech.py          check tech.txt and write tech.json; asks Wikidata only for pictures it does not have yet
    python tools/build_tech.py more     also collect the lesser-known inventions again (about ten minutes)

Wikidata is public domain. Answers are kept in tools/cache/tech.json, which is not published.
"""
import collections
import json
import os
import re
import sys
import time
import unicodedata
import http.client
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(os.path.dirname(HERE), "data")
CACHE = os.path.join(HERE, "cache", "tech.json")
FIELDS = {"food", "health", "home", "mat", "make", "energy", "move", "info", "comp", "sci", "war"}
COLS = ["n", "y", "f", "pl", "by", "i", "v", "w", "g", "b", "t"]
OLD = {"Soviet Union": "Russia", "Russian Empire": "Russia", "Russian Soviet Federative Socialist Republic": "Russia", "German Empire": "Germany", "Nazi Germany": "Germany", "West Germany": "Germany", "German Democratic Republic": "Germany", "Weimar Republic": "Germany", "Kingdom of Prussia": "Germany",
       "United Kingdom of Great Britain and Ireland": "United Kingdom", "Kingdom of Great Britain": "United Kingdom", "Kingdom of England": "United Kingdom", "England": "United Kingdom", "Scotland": "United Kingdom", "Wales": "United Kingdom", "British Raj": "India", "Kingdom of Italy": "Italy", "Kingdom of France": "France", "Empire of Japan": "Japan",
       "United States of America": "United States", "People's Republic of China": "China", "Song dynasty": "China", "Han dynasty": "China", "Tang dynasty": "China", "Ming dynasty": "China", "Czech Republic": "Czechia", "Kingdom of the Netherlands": "Netherlands", "Ancient Egypt": "Egypt", "Republic of Ireland": "Ireland"}
FIRST = 'hint:Query hint:optimizer "None" . '   # take the parts of a question in the order written
EN = "?a schema:about ?i ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t ."


def ask(query):
    """One question to Wikidata, waiting as long as it asks us to."""
    req = urllib.request.Request("https://query.wikidata.org/sparql", data=urllib.parse.urlencode({"query": query}).encode(),
                                 headers={"User-Agent": "invention-list-builder/1.0", "Accept": "application/sparql-results+json"})
    for _ in range(6):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                rows = json.load(r)["results"]["bindings"]
            time.sleep(1)
            return [{k: v["value"] for k, v in row.items()} for row in rows]
        except urllib.error.HTTPError as e:
            time.sleep(min(int(e.headers.get("Retry-After") or 10), 120) + 2)
        except (OSError, ValueError, http.client.HTTPException):
            time.sleep(8)
    sys.exit("Wikidata did not answer. Try again later.")


def chunks(xs, n):
    xs = list(xs)
    return (xs[k:k + n] for k in range(0, len(xs), n))


def qid(url):
    return url.rsplit("/", 1)[-1]


def slug(name):
    s = unicodedata.normalize("NFKD", name.replace("–", "-")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def file_of(url):
    return urllib.parse.unquote(qid(url)).replace("_", " ")


def read_main():
    items, problems = [], []
    with open(os.path.join(HERE, "tech.txt"), encoding="utf-8") as f:
        for no, line in enumerate(f, 1):
            line = line.strip()
            if not line or line[0] == "#":
                continue
            cells = [c.strip() for c in line.split("|")]
            if len(cells) != len(COLS) or not all(cells):
                problems.append(f"line {no}: {len(cells)} columns, or an empty one")
                continue
            x = dict(zip(COLS, cells))
            m = re.fullmatch(r"(c?)(-?\d+)", x["y"])
            if not m:
                problems.append(f"line {no}: year {x['y']!r}")
                continue
            x["y"] = int(m[2])
            if m[1]:
                x["c"] = 1
            x["i"], x["v"] = int(x["i"]), int(x["v"])
            if x["f"] not in FIELDS or not 1 <= x["i"] <= 100 or not -3 <= x["v"] <= 3:
                problems.append(f"line {no}: field, importance or view")
            x["t"], _, x["pt"] = x["t"].partition(" > ")
            x["id"], x["co"] = slug(x["n"]), x["pl"].split(", ")[-1]
            if x["co"] in ("Africa", "Unknown place"):
                del x["co"]
            for k in "wgb":
                x[k] = x[k].rstrip(".")
            items.append(x)
    for k in ("id", "t"):
        problems += [f"{k} used twice: {v}" for v, n in collections.Counter(x[k] for x in items).items() if n > 1]
    if problems:
        sys.exit("\n".join(problems))
    return items


def pictures(items, cache):
    """The Wikidata item and main picture of each page."""
    known = cache.setdefault("page", {})
    for part in chunks(sorted({t for x in items for t in (x["t"], x["pt"]) if t and t not in known}), 100):
        names = " ".join(json.dumps(t, ensure_ascii=False) + "@en" for t in part)
        for r in ask("SELECT ?t ?i ?p WHERE { VALUES ?t { %s } %s OPTIONAL { ?i wdt:P18 ?p } }" % (names, EN)):
            known.setdefault(r["t"], [qid(r["i"]), file_of(r["p"]) if "p" in r else ""])
    for x in items:
        q, p = known.get(x["t"], ["", ""])
        also = x.pop("pt")
        p = known.get(also, ["", ""])[1] if also else p
        if p:
            x["p"] = p
        if not q:
            print("no such page:", x["n"], "->", x["t"])
        elif not p:
            print("no picture:", x["n"])


# kinds of thing that count as technology, and the field each belongs to; the nearest one above an item decides
KIND = {q: f for f, qs in {
    "war": "Q728 weapon", "move": "Q42889 vehicle, Q1420 car, Q11436 aircraft, Q40218 spacecraft, Q26529 space probe",
    "health": "Q12140 medication, Q6554101 medical device, Q134808 vaccine",
    "info": "Q34379 musical instrument, Q8192 writing system, Q340169 communications media, Q8142 currency",
    "comp": "Q15836568 network protocol, Q7397 software, Q9143 programming language, Q68 computer, Q8366 algorithm, Q3966 hardware, Q235557 file format",
    "make": "Q11019 machine", "mat": "Q39546 tool, Q214609 material, Q1924900 metallic material, Q11474 plastic, Q37756 alloy",
    "sci": "Q2041172 measuring instrument, Q4213 telescope, Q196538 microscope, Q3099911 scientific instrument",
    "home": "Q11460 clothing, Q14745 furniture, Q212920 home appliance, Q581105 consumer electronics, Q1501619 water management",
    "food": "Q11451 agriculture",
    "energy": "Q159719 power station, Q44167 engine, Q267298 battery, Q131502 generator, Q174814 substation",
    "other": "Q1183543 device, Q11016 technology, Q2695280 technique, Q10929058 product model, Q811367 assembly, Q28877 goods, Q8205328 artificial object",
    "": "Q151885 concept, Q17737 theory, Q11862829 academic discipline, Q12737077 occupation, Q1190554 occurrence, Q4026292 action, Q937228 property, Q309314 quantity, Q483247 phenomenon, Q1047113 field of study, Q35120 entity",
}.items() for q in re.findall(r"Q\d+", qs)}
# found instead of invented, or not a technology: never kept
NEVER = set(re.findall(r"Q\d+", "Q12136 disease, Q16521 taxon, Q11173 compound, Q11344 element, Q7946 mineral, Q7239 organism, Q8054 protein, Q43229 organization, Q27096213 geographic entity, "
                       "Q2221906 location, Q5 human, Q4936952 anatomy, Q34770 language, Q838948 work of art, Q7725634 literary work, Q11424 film, Q31629 type of sport, Q349 sport, Q11410 game, "
                       "Q6999 astronomical object, Q169872 symptom, Q1441305 clinical sign, Q65943 theorem, Q220659 artefact, Q44539 temple, Q41176 building, Q811979 structure, Q11446 ship, Q2095 food, Q40050 drink, Q134768 cocktail, Q154 alcoholic drink, Q10943 cheese, Q13276 cake, Q746549 dish, Q14001 malware, Q483677 pseudoscience, Q159535 conspiracy theory, Q15831598 fictional object, Q14897293 fictional entity, Q10855061 archaeological find, Q40614 fossil, Q1066288 archaeological artifact, Q839954 archaeological site, Q133067 mosaic, Q860861 sculpture, Q1640824 inscription, Q87167 manuscript"))


# read by hand: these are technologies although their kinds do not say so, and those in SKIP are not
ADD = {n: f for f, names in {
    "comp": "Graphical user interface|HTTP cookie|Hashtag|MOSFET|Memristor|Binary search tree|Red–black tree|B-tree|Relational model|Relational algebra|Traceroute|AltaVista|Merkle tree|Desktop metaphor|Programmable logic device|Suffix tree|Binomial heap|Fibonacci heap|K-d tree|Datagram|Generic Array Logic|Wiki|Common Intermediate Language|EdDSA|Bit blit|Poly1305|Paillier cryptosystem|Elias gamma coding|Log-structured merge-tree|Asymmetric numeral systems|Hash table|Disjoint-set data structure|Splay tree|R-tree|Always-on display|Van Emde Boas tree|Gunning transceiver logic|Audion",
    "info": "QWERTY|Dvorak keyboard layout|Colemak|Phonograph record|Vinyl record|Alto flute|Saxhorn|Sarrusophone|A4 paper|Isotype (picture language)|View-Master|Tonic sol-fa|Dolby Surround|Movietone sound system|Phonofilm|Cinéorama|Pathécolor|Gestetner|Boehm system|Latham loop|Liquid Paper|Rolodex|Bar chart|Sparkline|Photography|Holography|Wireless communication|Cable radio|Pepper's ghost|Intonarumori",
    "energy": "Wankel engine|Francis turbine|Induction coil|Savonius wind turbine|Ćuk converter|Hexamine fuel tablet|Arc converter|Underground coal gasification|Four-stroke engine|Gas lighting|Dalén light|Bitter electromagnet",
    "health": "Lobotomy|Lugol's iodine|Vaseline|Snellen chart|Diathermy|Ilizarov apparatus|Insulin pen|French catheter scale|Transcatheter aortic valve replacement|Blalock–Thomas–Taussig shunt|Seldinger technique|Mohs surgery|Tommy John surgery|Norwood procedure|Heller myotomy|Ponseti method|B-Lynch suture|Billroth I|Billroth II|Mirror therapy|Varilux|Dover's powder|Rape kit|Ibuprofen|Methylphenidate|Nirmatrelvir/ritonavir|Limulus amebocyte lysate",
    "move": "Caravel|Gyro monorail|Disc parking|Edmondson railway ticket|Ackermann steering geometry|Superbus (transport)|Walschaerts valve gear|Caprotti valve gear|Joy valve gear|Abt rack system|Buchli drive|Roper steam velocipede|Whaleback|Whirlpool Aero Car|Skybus Metro|Fourth-dimension roller coaster|Grid fin|Helicon double-layer thruster|Vacuum airship",
    "make": "Gantt chart|Leonardo's robot|Nanoimprint lithography|Watt's linkage|Sarrus linkage|Parallel motion linkage|Coaxial escapement|Verge escapement|Galileo's escapement|Jewel bearing|Spherical bearing|Sanforization|Electronic lock|Justin (robot)|Cotton-spinning machinery|Taguchi methods",
    "mat": "Aluminothermic reaction|Electric arc furnace|Gold cyanidation|Argon oxygen decarburization|Micarta|Ziegler process|Kaldo converter|Krupp–Renn process|Manhès–David process|Polyester|Polycarbonate|Parkesine|Open-hearth furnace|Basic oxygen steelmaking|Continuous casting|Czochralski method|Flash smelting|Hot blast",
    "food": "Bee smoker|Queen excluder|Flow Hive|Conveyor belt sushi|Cup Noodles|Conching|Dutch process cocoa|Rotolactor|Canned coffee|Ultra-high-temperature processing|Pasteurization|Carbonated water|Cool Whip",
    "home": "Nissen hut|Binishell|New Austrian tunneling method|Tunnelling shield|Wonderbra|AGA cooker|Finish (detergent)|Little Trees|Hippo water roller",
    "sci": "Kater's pendulum|Photoelasticity|Köhler illumination|Winkler titration|Crystal oscillator|Optical amplifier|Phosphoroscope|Two-dimensional nuclear magnetic resonance spectroscopy|Fahrenheit|Lysogeny broth|Dragendorff's reagent",
    "war": "Cannon|Bolt action|Rodman gun|Leonardo's fighting vehicle|Maynard tape primer",
    "other": "Hartley oscillator|Pierce oscillator|Cuisenaire rods|Barbie|Fischertechnik|Stickle Bricks|Double-entry bookkeeping",
}.items() for n in names.split("|")}
FIELD_SET = {"Ball screw": "make", "NACA cowling": "move", "Wing fence": "move", **dict.fromkeys("Enigma machine|Jefferson disk|Rockex|Chaocipher|C-36 (cipher machine)|M-325|Syko Cipher Device".split("|"), "comp")}

# years set by hand, for well-known ones where Wikidata has none or a wrong one; ~ for "about"
YEARS = {m[1]: (int(m[3]), 1 if m[2] else 0) for m in re.finditer(r"([^|\n]+) (~?)(-?\d+)(?=[|\n])", """
Capacitor 1745|Clarinet ~1700|Blockchain 2008|Fahrenheit 1724|ATM 1967|Loudspeaker 1925|Ibuprofen 1961|Ethernet 1973|Synthesizer 1964|Ukulele ~1880|Oscilloscope 1897|BIOS 1975|Remote control 1898|Matryoshka doll 1890|Hashtag 2007|HTTP cookie 1994|Tuning fork 1711|Shower 1872|Electric chair 1888|Cassette tape 1963|Polypropylene 1951|Coaxial cable 1880|Thermostat 1883|Miniskirt ~1964|Monte Carlo method 1946|Gram stain 1884|Safety pin 1849|Pantyhose 1959|Bunsen burner 1855|Faraday cage 1836|Theremin 1920|Wankel engine 1929|Field-effect transistor 1925|Fresnel lens 1822|Nitrocellulose 1846|Smart card 1968|CMOS 1963|Erlenmeyer flask 1860|Laser printer 1969|Tricycle ~1680|Neon lamp 1910|Pitot tube 1732|Segway 2001|Scanning electron microscope 1937|Thermite 1893|Dynamic programming ~1953|Brinell hardness test 1900|Post-it note 1974|Shrapnel shell 1784|Invar 1896|555 timer IC 1971|Magdeburg hemispheres 1654|Optogenetics 2005|Tunnel diode 1957|Achromatic lens ~1730|Prestressed concrete 1928|Adjustable spanner 1891|Lugol's iodine 1829|One-time pad 1882|WorldWideWeb 1990|Crayon 1903|Newtonian telescope 1668|Prim's algorithm 1930|IP camera 1996|Orthopedic cast 1851|Parking meter 1935|Davy lamp 1815|Fast Fourier transform 1965|Ishihara test 1917|Torque converter 1905|Volksempfänger 1933|XMLHttpRequest 1999|Traveling-wave tube 1943|Coherer 1890|Espresso machine 1884|Schmidt camera 1930|Arithmometer 1820|Delaunay triangulation 1934|Linotype machine 1884|Manchester Baby 1948|Calotype 1841|Playfair cipher 1854|Ice resurfacer 1949|Ondes Martenot 1928|Autochrome Lumière 1903|Choropleth map 1826|Phonograph cylinder 1877|Roland TB-303 1981|Crown cork 1892|Frequency-hopping spread spectrum 1941|Lempel–Ziv–Welch 1984|Universal Product Code 1973|Argand lamp 1780|Adrian helmet 1915|Roland TR-909 1983|Self-organizing map 1982|Hartley oscillator 1915|Cinerama 1952|Flyboard 2011|Gregorian telescope 1663|Hungarian algorithm 1955|Maksutov telescope 1941|Cassegrain reflector 1672|DBSCAN 1996|Electronic organ 1935|Heckelphone 1904|Mini-ITX 2001|Viterbi algorithm 1967|Wire chamber 1968|Bombe 1939|Zone System ~1940|Ballistite 1887|Cheese slicer 1925|Clipper chip 1993|Electric unicycle 2004|Ferrocerium 1903|Leonardo's robot ~1495|Nonius (device) 1542|Nissen hut 1916|Scoop (utensil) 1897|Toffoli gate 1980|Vortex tube 1933|BCH code 1959|Branch and bound 1960|Christofides algorithm 1976|Dazzle camouflage 1917|Einstein refrigerator 1926|Nagle's algorithm 1984|Toile ~1760|Automatic Computing Engine 1945|Blind signature 1982|Bootstrap aggregating 1996|Conjugate gradient method 1952|Needham–Schroeder protocol 1978|The Thing (listening device) 1945|Christmas seal 1904|Conching 1879|Leslie speaker 1941|RDS-6s 1953|Seldinger technique 1953|T-distributed stochastic neighbor embedding 2008|Flight data recorder ~1954|Linn LM-1 1980|Random early detection 1993|Alberti cipher 1467|Alberti cipher disk 1467|Elephant clock 1206|Infinite scrolling 2006|CHIRP (algorithm) 2016|Uno (dicycle) 2007|Cayley–Purser algorithm 1999|Underwater telescope 1845|Pencil sharpener 1828|Middle-square method 1949|Galileo's escapement ~1641|Interrotron 1997|Ion trap 1953|Keyboard instrument ~-250
""")}

SKIP = set("""Mathematical induction|Pointillism|M1 Garand|Hepburn romanization|Deus ex machina|Twelve-tone technique|Sfumato|Linear regression|Chicken or the egg|Student's t-test|Credit default swap|McCune–Reischauer|Transcendental Meditation|Action painting|Grid plan|Pomodoro Technique|Ampelmännchen|Johari window|Method acting|Bratz|Frequency analysis|WonderSwan|Nouvelle cuisine|Security dilemma|Mann–Whitney U test|Passenger train|Rabona|Thuluth|Kakiemon|Kolmogorov–Smirnov test|Münchhausen trilemma|Projective test|Stanislavski's system|Elliott wave principle|Time loop|Raven's Progressive Matrices|Wall of Sound|Differential cryptanalysis|Free European Song Contest|Insular script|Nihon-shiki|Sylvanian Families|Yōshoku|Fisher's exact test|Hook shot|Asadora|Blackboard bold|Dolly zoom|Slapping (music)|Tychonic system|Forcing (mathematics)|Likelihood-ratio test|Multi-stage fitness test|Ollie (skateboarding)|Shin-hanga|Rebirthing (breathwork)|Sybian|Too Old to Die Young|Flexagon|Rubidium–strontium dating|Troll doll|McNemar's test|Covered bond|Cunk on Earth|Spherification|16PF Questionnaire|Chopped and screwed|Draw-a-Person test|Nightrider (chess)|Otsu's method|Service dog|Van Eck phreaking|Żydokomuna|Grasshopper (chess)|Kewpie|Oblivious transfer|De Mol (TV series)|Floss (dance)|Gunpla|Index of coincidence|Lifeboat ethics|Rietveld refinement|SCAMPER|Sicherman dice|Wet-folding|Fruit machine (homosexuality test)|Goa stone|Humanist minuscule|Paranoiac-critical method|Tectonic weapon|Beck Anxiety Inventory|Caixa de Rotllan|Campus board|Evolutionary argument against naturalism|Fiat–Shamir transformation|Koshi guruma|Krasnikov tube|Mineral painting|6-3-5 Brainwriting|Calculus of communicating systems|Chabola de la Hechicera|Conflict tactics scale|Core Shamanism|Frippertronics|Logrank test|Novotny (chess)|Olympic cauldron|Operation Triangulation|Rosen Method Bodywork|360 Kickflip|D'Nealian|Flare (acrobatic move)|General Chinese|Italic script|Klecksography|Love Tester|Note by Note cuisine|Quasi-rent|Score test|Wingate test|Ballotin|Creative geography|Drehmann sign|Earring Magic Ken|Kino-Eye|Lammily|Novoolexandrian Draught|Ross 308|Toric code|Unchained camera technique|Adomian decomposition method|Balikbayan box|Beck Hopelessness Scale|Bouncing ball (music)|Dashabatar Cards|Duroziez's disease|Paperclip maximizer|Skiagraphia|Sumizuri-e|Takanawa Embankment|Transcendental Meditation technique|Xenochrony|Baseball rubbing mud|Big Bro|ClickFix|Davies attack|Forced normalization|Gamer's dilemma|Gibbons–Hawking ansatz|Heimler method of human social functioning|Inuit printmaking|Latihan|Moxie Girlz|Pfeffer integral|Sebastião Leme|Slopsquatting|Transport Plan|Venus for Men|Wilkinson spelling|Black Intelligence Test of Cultural Homogeneity|British Chinese cuisine|Canadian clowning|Cognitive Failures Questionnaire|Cœdès transliteration of Thai|Jason Latimer's Laser Fiction|Little Live "Gotta Go" Pets (brand)|Method of normals|MrBeast Lab|Nested association mapping|Playpal|Simplismo|Soundscapes (technique)|Squeeze box (magic trick)|Syuxtun Village|Tetrad of media effects|Totally Hair Barbie|Waddington landscape|Nordic|Ion trap quantum|Microplastics|Ishikawa diagram|Caesium-137|Cellulose|Pectin|Tholin|Phytoncide|Elephant's Foot (Chernobyl)|Pet Rock|Tsavorite|Shergotty meteorite|Yangnyeom chicken|Iron–nickel alloy|Chelyabinsk meteorite|Computronium|Käsekrainer|Yamato 000593|Sebilian|Spiegelman's Monster|Tissint meteorite|Harisen|Příbram meteorite|Zagami meteorite|Vitrain|Big Muley|Lunar basalt 70017|Sayh al Uhaymir 169|St. Augustine Monster|Fried onion burger|Gouge flap|La Mancha Negra|Los Angeles (meteorite)|Renal infarction|Troctolite 76535|Bramley Fall stone|Grey Ghost Streamer|Jessner lymphocytic infiltrate of the skin|Seatbelt basalt|Corinthian leather|Lewis lung carcinoma|Sylacauga marble|Tool stone|Wine Aroma Wheel|Carrickmacross lace|Kilt|Little black dress|Capri pants|Gakuran|A-line (clothing)|Nón lá|Baju Melayu|Jade mask of Pakal|Ukpe-okhue|"Five stars rising in the East" armband|Belted plaid|National liberation skirt|Poodle skirt|Salako|Carlton House desk|Drape suit|Hulk Hands|Energy dome|Human shield|Migration Period spear|Khufu ship|Chatham Island waka|O'Neill cylinder|Bracewell probe|Titan (submersible)|Dr. Young's Ideal Rectal Dilators|Krebiozen|Phall-O-Meter|Ionaco|Heidelberg test|Salk vaccine|Sulfozinum|Zicam|Newcomen Memorial Engine|Great Clock of Lima|Hieronymus machine|Wooden ox|Mitochondrial DNA|Linear B|Cuneiform|Oracle bone script|Cretan hieroglyphs|Karnak King List|Adolescence (TV series)|NGC 4461|Fellow Travelers (miniseries)|Swiss Leaks|Uber Files|Flextime|Rentenmark|Decimalisation|Domain coloring|Armanen runes|Telegraph (disambiguation)|Ejector seat (disambiguation)|Hot air balloon (disambiguation)|Slide rule (disambiguation)|Category:Coin hoards|This is True|Vienna Standard Mean Ocean Water|Egoyomi|Barchowsky Fluent Handwriting|Numbered-junction cycle network|Quantum money|Caxirola|Traffic Light Protocol|Wikipedia:WikiVault|Fizeau's measurement of the speed of light in air|Foucault's measurements of the speed of light|Euler's Disk|Tianchi basin|Beauty micrometer|Imaginary audience|Learning by teaching|Felicific calculus|Hebbian theory|Reversal test|Tai's model|Note G|Checkm8|FORCEDENTRY|Smoothing|Reynolds-averaged Navier–Stokes equations|Ewald's sphere|Cox–Zucker machine|Method of analytic tableaux|Shoelace formula|Trial division|Polynomial long division|Tit for tat|Dining cryptographers problem|Simon's problem|Imaginary|Zeller's congruence|Euler method|Loubignac iteration|Head/tail breaks|Conway's LUX method for magic squares|Clear (Unix)|Miro (video software)|ChatGPT Search|Anderson acceleration|Nussinov algorithm|Irish logarithm|Hello, world|Solar thermal energy|Sampling (music)|Galton board""".split("|"))


def field_of(kinds, up):
    """Walk up from an item's kinds, level by level, to the first kind listed above."""
    near, level = set(kinds), set(kinds)
    for _ in range(3):
        level = {u for k in level for u in up.get(k, [])} - near
        near |= level
    if near & NEVER:
        return ""
    seen, level = set(), [k for k in kinds]
    for _ in range(9):
        hit = [KIND[k] for k in level if k in KIND]
        if hit:
            good = [h for h in hit if h and h != "other"]
            return good[0] if good else "other" if "other" in hit else ""
        seen.update(level)
        level = [u for k in level for u in up.get(k, []) if u not in seen]
        if not level:
            break
    return ""


def save(cache):
    with open(CACHE, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False)


def year_of(value, precision):
    m = re.match(r"([+-]?)(\d+)-", value)            # dates that are "unknown" are links, and give None
    y = int(m[2]) * (-1 if m[1] == "-" else 1) if m else None
    if y is not None and y < 1:
        y -= 1                                      # Wikidata counts 1 BC as year 0
    return y, 0 if int(precision) >= 9 else 1


def lesser(main_items, cache):
    """Inventions with an English Wikipedia page that the main list does not have."""
    facts, up = cache.setdefault("facts", {}), cache.setdefault("up", {})
    sky = " ".join("wd:" + q for q in "Q3863 Q318 Q13890 Q523 Q44559 Q11173 Q113145171 Q839954 Q2247863 Q67206691".split())
    if "ids" not in cache:
        cache["ids"] = sorted({qid(r["i"]) for p in ("P61", "P575") for r in ask("SELECT DISTINCT ?i WHERE { ?i wdt:%s [] . MINUS { ?i wdt:P59 [] } MINUS { VALUES ?x { %s } ?i wdt:P31 ?x } }" % (p, sky))})
        save(cache)
    print(len(cache["ids"]), "with an inventor, discoverer or date", flush=True)
    for part in chunks([i for i in cache["ids"] if i not in facts], 300):
        for i in part:
            facts[i] = None
        for r in ask("SELECT ?i ?t ?n ?c WHERE { VALUES ?i { %s } %s ?i wikibase:sitelinks ?n . OPTIONAL { ?i wdt:P31|wdt:P279 ?c } }" % (" ".join("wd:" + i for i in part), EN)):
            x = facts[qid(r["i"])] = facts[qid(r["i"])] or {"t": r["t"], "n": int(r["n"]), "k": []}
            if "c" in r and qid(r["c"]) not in x["k"]:
                x["k"].append(qid(r["c"]))
        save(cache)
    pages = {i: x for i, x in facts.items() if x}
    print(len(pages), "of them have an English page", flush=True)
    level = {k for x in pages.values() for k in x["k"]}
    for depth in range(8):
        new = sorted(k for k in level if k not in up)
        for part in chunks(new, 300):
            for k in part:
                up[k] = []
            for r in ask("SELECT ?c ?p WHERE { VALUES ?c { %s } ?c wdt:P279 ?p }" % " ".join("wd:" + k for k in part)):
                up[qid(r["c"])].append(qid(r["p"]))
            save(cache)
        level = {u for k in level for u in up.get(k, [])}
        print("kinds, step", depth + 1, len(new), flush=True)
    have = {cache["page"].get(x["t"], [""])[0] for x in main_items}
    titles = {x["t"] for x in main_items} | {x["n"] for x in main_items}
    keep = {i: f for i, x in pages.items() for f in [FIELD_SET.get(x["t"]) or ADD.get(x["t"]) or field_of(x["k"], up)] if f and i not in have and x["t"] not in titles}
    print(len(keep), "are technologies", flush=True)
    more = cache.setdefault("more", {})
    for part in chunks([i for i in keep if i not in more], 120):
        for i in part:
            more[i] = {}
        ids = " ".join("wd:" + i for i in part)
        for r in ask("SELECT ?i ?d WHERE { VALUES ?i { %s } ?i schema:description ?d FILTER(LANG(?d) = 'en') }" % ids):
            more[qid(r["i"])]["w"] = r["d"]
        for r in ask("SELECT ?i ?p WHERE { VALUES ?i { %s } ?i wdt:P18 ?p }" % ids):
            more[qid(r["i"])].setdefault("p", file_of(r["p"]))
        # one old object, dug up or kept in a museum, or a thing from a story: not an invention
        for r in ask("SELECT DISTINCT ?i WHERE { " + FIRST + "VALUES ?i { %s } ?i wdt:P189|wdt:P195|wdt:P217|wdt:P1441|wdt:P1080 ?x }" % ids):
            more[qid(r["i"])]["no"] = 1
        for k, p in (("1", "P575"), ("2", "P571"), ("3", "P1249"), ("4", "P577"), ("5", "P729"), ("6", "P580")):
            for r in ask("SELECT ?i ?v ?pr WHERE { " + FIRST + "VALUES ?i { %s } ?i p:%s ?s . ?s psv:%s ?n . ?n wikibase:timeValue ?v . ?n wikibase:timePrecision ?pr }" % (ids, p, p)):
                x, y = more[qid(r["i"])], year_of(r["v"], r["pr"])
                if y[0] is not None and (k, y[0]) < tuple(x.get("y", ["9", 0])[:2]):
                    x["y"] = [k, y[0], y[1]]
        for r in ask("SELECT ?i ?b ?d ?e WHERE { " + FIRST + "VALUES ?i { %s } ?i wdt:P61 ?b . ?b wdt:P569 ?d OPTIONAL { ?b wdt:P570 ?e } }" % ids):
            more[qid(r["i"])].setdefault("life", {})[qid(r["b"])] = [year_of(r["d"], 9)[0], year_of(r.get("e", ""), 9)[0]]
        for r in ask("SELECT DISTINCT ?i ?b ?cl WHERE { " + FIRST + "VALUES ?i { %s } ?i wdt:P61 ?b . ?b wdt:P27 ?c . ?c rdfs:label ?cl FILTER(LANG(?cl) = 'en') }" % ids):
            more[qid(r["i"])].setdefault("from", {}).setdefault(qid(r["b"]), []).append(r["cl"])
        for r in ask("SELECT ?i ?cl WHERE { VALUES ?i { %s } ?i wdt:P495 ?c . ?c rdfs:label ?cl FILTER(LANG(?cl) = 'en') }" % ids):
            x = more[qid(r["i"])]
            if r["cl"] not in x.setdefault("co", []):
                x["co"].append(r["cl"])
        save(cache)
    # inventors, one name each: the English one, or the one for all languages
    by = cache.setdefault("by", {})
    for part in chunks([i for i in keep if i not in by], 150):
        rows = ask("SELECT ?i ?b ?bl (LANG(?bl) AS ?g) WHERE { " + FIRST + "VALUES ?i { %s } ?i wdt:P61 ?b . ?b rdfs:label ?bl FILTER(LANG(?bl) IN ('en', 'mul')) }" % " ".join("wd:" + i for i in part))
        by.update({i: {} for i in part})
        for r in sorted(rows, key=lambda r: r["g"] == "en"):
            by[qid(r["i"])][qid(r["b"])] = r["bl"]
        save(cache)
    with open(os.path.join(DATA, "countries.json"), encoding="utf-8") as f:
        c = json.load(f)["c"]
    countries = {x["n"] for x in (c.values() if isinstance(c, dict) else c)} | {"Russia", "United States", "United Kingdom", "China", "Czechia"}
    out = []
    for i, f in keep.items():
        x, m, who = pages[i], more[i], list(dict.fromkeys(by[i].values()))
        if m.get("no") or x["t"] in SKIP:
            continue
        y = ["0", *YEARS[x["t"]]] if x["t"] in YEARS else m.get("y")
        life = [v for v in m.get("life", {}).values() if v[0] is not None]
        if y and life and y[0] != "0" and y[1] < min(v[0] for v in life) + 8:      # a date from before its inventors were born is wrong
            print("date left out:", x["t"], y[1], who, life)
            y = None
        if y is None and life:                          # no date on record: the years its first inventor lived, marked as such
            a, b = min(life, key=lambda v: (v[0], v[1] or 9999))
            y, life = ["9", min(a + 40, b or 9999, time.gmtime().tm_year), 2], [[a, b]]
        else:
            life = []
        if y is None and not who:
            continue
        co = sorted({OLD.get(c, c) for c in m.get("co", [])} & countries)
        # no place on record: the country that all its inventors belong to, marked as such
        own = [{OLD.get(c, c) for c in cs} & countries for cs in m.get("from", {}).values()]
        own = set.intersection(*own) if own else set()
        co = co[0] if len(co) == 1 else "~" + min(own) if len(own) == 1 and not co else ""
        out.append([i.lower(), x["t"], y[1] if y else None, y[2] if y else 0, f, co, ", ".join(who[:4]), m.get("w", ""), m.get("p", ""), x["n"]] + life)
    out.sort(key=lambda x: (-x[9], x[1]))
    return out


def main():
    cache = {}
    if os.path.exists(CACHE):
        with open(CACHE, encoding="utf-8") as f:
            cache = json.load(f)
    items = read_main()
    pictures(items, cache)
    items.sort(key=lambda x: (-x["i"], x["n"]))
    write("tech.json", items)
    save(cache)
    if "more" in sys.argv[1:]:
        write("tech-more.json", lesser(items, cache))


def write(name, items):
    path = os.path.join(DATA, name)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write('{"items":[\n' + ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in items) + "\n]}\n")
    print(name, len(items), "items,", os.path.getsize(path) // 1024, "KB")


if __name__ == "__main__":
    main()
