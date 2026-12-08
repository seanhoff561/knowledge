/* knowledge — the time bar in Explore: which parts of time you can choose, the eras and ages drawn on the bar,
   and a short name and a weight for each event (3: shown even when all of time is on screen).
   Times: 'pre', 's' seconds after the Big Bang, 'b' years after it, 'a' years ago, 'y' a calendar year (negative: BC), 'f' years from now. */
window.Eras = (function () {
  'use strict';
  const CATS = [                                     // start of each part; it ends where the next one starts
    ['pre', 'Before the Big Bang'], [['s', 1e-50], 'Big Bang'], [['b', 380000 - 1], 'First stars'], [['b', 1e9], 'Galaxies'],
    [['a', 4.6e9], 'Sun and Earth'], [['a', 4.05e9], 'Early life'], [['a', 5.8e8], 'First animals'], [['a', 2.515e8], 'Dinosaurs'],
    [['a', 6.55e7], 'Mammals'], [['a', 7.5e6], 'First humans'], [['y', -10000], 'Farms and cities'], [['y', -800], 'Ancient world'],
    [['y', 500], 'Middle Ages'], [['y', 1490], 'Early modern'], [['y', 1770], 'Industrial age'], [['y', 1913], 'World wars'],
    [['y', 1946], 'After 1945'], [['y', 2000], 'This century'], [['f', 2], 'Next hundred years'], [['f', 110], 'Deep future'], [['f', 1e11], 'The end']];
  const EU = 'These dates fit Europe and the Near East. Other regions had their own pace.';
  const C = 'c', G = 'g', H = 'h', F = 'f';          // colour: cosmic, geological, human, future
  const ERAS = [                                     // [from, to, name, colour, note]
    ['pre', ['s', 1e-50], 'Unknown', C, 'Nobody knows whether there was a “before”.'],
    [['s', 1e-50], ['b', 380000], 'Hot early universe', C, 'Too hot for atoms.'],
    [['b', 380000], ['b', 1.5e8], 'Dark Ages', C, 'Atoms, but no stars yet.'],
    [['b', 1.5e8], ['a', 4.567e9], 'Age of stars', C, 'Stars and galaxies form. Astronomers call it the Stelliferous Era, and we are still in it.'],
    [['a', 4.567e9], ['a', 4.031e9], 'Hadean', G, 'Earth is young, hot and often struck.'],
    [['a', 4.031e9], ['a', 2.5e9], 'Archean', G, 'Single-celled life, and almost no oxygen in the air.'],
    [['a', 2.5e9], ['a', 5.388e8], 'Proterozoic', G, 'Oxygen builds up and cells become complex.'],
    [['a', 5.388e8], ['a', 2.519e8], 'Paleozoic', G, '“Old life”: fish, forests, the first land animals.'],
    [['a', 2.519e8], ['a', 6.6e7], 'Mesozoic', G, '“Middle life”: the age of dinosaurs.'],
    [['a', 6.6e7], ['a', 2.6e6], 'Cenozoic', G, '“New life”: the age of mammals. It is still going on.'],
    [['a', 2.6e6], ['y', -3300], 'Stone Age', H, 'From the first common stone tools to the first bronze. ' + EU],
    [['y', -3300], ['y', 500], 'Ancient history', H, 'From writing to the fall of western Rome. ' + EU],
    [['y', 500], ['y', 1500], 'Middle Ages', H, EU],
    [['y', 1500], ['y', 1800], 'Early modern period', H, 'Oceans crossed, modern science begun.'],
    [['y', 1800], ['y', 1945], 'Modern period', H, 'Industry, empires and the world wars.'],
    [['y', 1945], ['f', 0], 'Contemporary', H, 'Our own time.'],
    [['f', 0], ['f', 100], 'Next hundred years', F, 'Forecasts, not history.'],
    [['f', 100], ['f', 1e14], 'Deep future', F, 'What physics and geology suggest.'],
    [['f', 1e14], ['f', 1e40], 'Degenerate Era', F, 'Only the remains of dead stars.'],
    [['f', 1e40], ['f', 1e100], 'Black Hole Era', F, 'Black holes slowly evaporate.'],
    [['f', 1e100], ['f', 1e101], 'Dark Era', F, 'Almost nothing left.']];
  const AGES = [
    [['s', 1e-50], ['s', 1.2e-43], 'Planck epoch', C], [['s', 1.2e-43], ['s', 1e-36], 'Grand unification', C], [['s', 1e-36], ['s', 1e-32], 'Inflation', C],
    [['s', 1e-32], ['s', 1e-12], 'Electroweak epoch', C], [['s', 1e-12], ['s', 1e-6], 'Quark epoch', C], [['s', 1e-6], ['s', 1], 'Hadron epoch', C],
    [['s', 1], ['s', 10], 'Lepton epoch', C], [['s', 10], ['b', 380000], 'Photon epoch', C], [['b', 380000], ['b', 1.5e8], 'First atoms', C],
    [['b', 1.5e8], ['b', 1e9], 'Cosmic dawn', C], [['b', 1e9], ['a', 1.15e10], 'Galaxies grow', C], [['a', 1.15e10], ['a', 9e9], 'Cosmic noon', C, 'Stars formed about ten times faster than now.'], [['a', 9e9], ['a', 4.567e9], 'Expansion starts to speed up', C],
    [['a', 4.567e9], ['a', 4.4e9], 'Magma ocean', G], [['a', 4.4e9], ['a', 4.031e9], 'First oceans', G],
    [['a', 4.031e9], ['a', 3.6e9], 'Eoarchean', G], [['a', 3.6e9], ['a', 3.2e9], 'Paleoarchean', G], [['a', 3.2e9], ['a', 2.8e9], 'Mesoarchean', G], [['a', 2.8e9], ['a', 2.5e9], 'Neoarchean', G],
    [['a', 2.5e9], ['a', 1.6e9], 'Paleoproterozoic', G], [['a', 1.6e9], ['a', 1e9], 'Mesoproterozoic', G], [['a', 1e9], ['a', 5.388e8], 'Neoproterozoic', G],
    [['a', 5.388e8], ['a', 4.869e8], 'Cambrian', G], [['a', 4.869e8], ['a', 4.431e8], 'Ordovician', G], [['a', 4.431e8], ['a', 4.196e8], 'Silurian', G], [['a', 4.196e8], ['a', 3.589e8], 'Devonian', G, 'The age of fishes.'],
    [['a', 3.589e8], ['a', 2.989e8], 'Carboniferous', G, 'The coal forests.'], [['a', 2.989e8], ['a', 2.519e8], 'Permian', G], [['a', 2.519e8], ['a', 2.014e8], 'Triassic', G], [['a', 2.014e8], ['a', 1.431e8], 'Jurassic', G], [['a', 1.431e8], ['a', 6.6e7], 'Cretaceous', G],
    [['a', 6.6e7], ['a', 5.6e7], 'Paleocene', G], [['a', 5.6e7], ['a', 3.39e7], 'Eocene', G], [['a', 3.39e7], ['a', 2.304e7], 'Oligocene', G], [['a', 2.304e7], ['a', 5.333e6], 'Miocene', G], [['a', 5.333e6], ['a', 2.6e6], 'Pliocene', G],
    [['a', 2.6e6], ['a', 3e5], 'Lower Paleolithic', H, 'The longest part of the Stone Age, before our own species.'], [['a', 3e5], ['a', 5e4], 'Middle Paleolithic', H], [['a', 5e4], ['y', -10000], 'Upper Paleolithic', H, 'Cave art, sewn clothes and the last ice age. ' + EU],
    [['y', -10000], ['y', -3300], 'Neolithic', H, 'The New Stone Age: farming and villages. ' + EU], [['y', -3300], ['y', -1200], 'Bronze Age', H, EU], [['y', -1200], ['y', -500], 'Iron Age', H, EU],
    [['y', -500], ['y', 500], 'Classical antiquity', H, 'Greece, Persia, Maurya and Gupta India, Rome and Han China.'],
    [['y', 500], ['y', 1000], 'Early Middle Ages', H, EU], [['y', 1000], ['y', 1300], 'High Middle Ages', H, EU], [['y', 1300], ['y', 1500], 'Late Middle Ages', H, EU],
    [['y', 1500], ['y', 1600], 'Renaissance and Reformation', H, EU], [['y', 1600], ['y', 1700], 'Scientific Revolution', H], [['y', 1700], ['y', 1800], 'Enlightenment', H],
    [['y', 1800], ['y', 1870], 'Industrial Revolution', H, 'It began in Britain around 1760 and spread.'], [['y', 1870], ['y', 1914], 'Age of empires', H], [['y', 1914], ['y', 1918.9], 'World War I', H], [['y', 1918.9], ['y', 1939.7], 'Between the wars', H], [['y', 1939.7], ['y', 1945.7], 'World War II', H],
    [['y', 1945.7], ['y', 1991.9], 'Cold War', H], [['y', 1991.9], ['y', 2022.9], 'Internet age', H], [['y', 2022.9], ['f', 2], 'AI', H],
    [['f', 100], ['f', 5e4], 'A warm, delayed ice age', F], [['f', 5e4], ['f', 5e7], 'Continents drift', F], [['f', 5e7], ['f', 6e8], 'Next supercontinent', F], [['f', 6e8], ['f', 5e9], 'Earth dries out', F], [['f', 5e9], ['f', 7.7e9], 'Red giant Sun', F], [['f', 7.7e9], ['f', 1e14], 'White dwarf Sun', F]];
  const EV = `t-c-pre|Nobody knows|3
t-c-planck|The first instant|2
t-c-inflation|Space inflates|2
t-c-qgp|Quarks and gluons|1
t-c-bbn|First nuclei|2
t-c-cmb|First atoms and light|3
t-c-dark|Cosmic dark ages|1
t-c-firststars|First stars|3
t-c-galaxies|First galaxies|2
t-c-reion|Starlight clears the fog|1
t-c-milkyway|Milky Way|3
t-c-gse|Milky Way hit by a dwarf galaxy|1
t-c-noon|Most stars form|2
t-c-darkenergy|Expansion speeds up|2
t-c-supernova|A supernova nearby|1
t-c-sun|The Sun|3
t-e-earth-forms|Earth|3
t-e-moon-impact|The Moon|3
t-e-zircons|First water|2
t-e-oldest-rocks|Oldest rocks|1
t-e-first-life|First life|3
t-e-cyanobacteria|Cells make oxygen|2
t-e-goe|Oxygen fills the air|3
t-e-columbia|Complex cells|2
t-e-rodinia|First sexual reproduction|1
t-e-snowball|Snowball Earth|2
t-e-ediacaran|First large animals|2
t-e-cambrian|Cambrian explosion|3
t-e-gobe|Seas fill with life|1
t-e-end-ordovician|Mass extinction|1
t-e-silurian|Plants on land|2
t-e-devonian|First forests|2
t-e-tiktaalik|Fish step on land|3
t-e-late-devonian|Devonian extinction|1
t-e-carboniferous|Coal forests|2
t-e-pangaea|Pangaea|2
t-e-great-dying|The Great Dying|3
t-e-first-dinosaurs|First dinosaurs|3
t-e-first-mammals|First mammals|2
t-e-end-triassic|Triassic extinction|1
t-e-jurassic|Giant dinosaurs, first birds|2
t-e-flowers|First flowers|2
t-e-cretaceous-seas|Warm high seas|1
t-e-hell-creek|T. rex|2
t-e-kpg|Asteroid strikes|3
t-e-paleocene|Mammals take over|2
t-e-petm|Sudden warming|1
t-e-whales|Whales go to sea|2
t-e-antarctic-ice|Antarctica freezes|2
t-e-himalaya-grasslands|Himalayas and grass|2
t-e-sahelanthropus|Split from chimpanzees|3
t-e-messinian|Mediterranean dries up|1
t-e-lucy|Lucy|2
t-e-panama-ice|Ice ages begin|2
t-h-oldowan|First stone tools|3
t-h-erectus|Homo erectus|2
t-h-acheulean|Handaxes|1
t-h-fire|Fire|3
t-h-neanderthals|Neanderthals|2
t-h-sapiens|Our species|3
t-h-blombos|Symbols|1
t-h-outofafrica|Out of Africa|3
t-h-cave-art|Cave art|2
t-h-australia|Australia reached|1
t-h-interbreeding|Last Neanderthals|1
t-h-lgm|Peak of the ice age|2
t-h-dog|Dogs|1
t-h-americas|Americas settled|2
t-h-megafauna|Mammoths die out|1
t-h-gobekli|Göbekli Tepe|2
t-h-farming|Farming|3
t-h-towns|First towns|2
t-h-farming-world|Farming spreads|1
t-h-metal-wheel|Metal and the wheel|2
t-h-writing|Writing|3
t-h-stonehenge|Stonehenge|1
t-h-caral|Caral|1
t-h-giza|Pyramids|3
t-h-indus|Indus cities|2
t-h-shang|Shang China|1
t-h-bronze-collapse|Bronze Age collapse|2
t-h-hebrew-bible|Hebrew Bible|2
t-h-persia|Persian Empire|2
t-h-axial|Buddha and Confucius|3
t-h-athens|Athens|2
t-h-ashoka|Ashoka|1
t-h-rome|Roman Empire|3
t-h-jesus|Jesus|3
t-h-han|Han China and paper|2
t-h-christianity|Christian Rome|2
t-h-teotihuacan|Maya and Teotihuacan|2
t-h-islam|Rise of Islam|3
t-h-baghdad|Baghdad’s scholars|2
t-h-vikings|Vikings in America|1
t-h-song|Gunpowder and compass|2
t-h-angkor|Angkor|1
t-h-mongols|Mongol Empire|3
t-h-polynesia|Pacific settled|1
t-h-great-zimbabwe|Great Zimbabwe|1
t-h-mali|Mansa Musa|2
t-h-black-death|Black Death|3
t-h-medici|First big banks|1
t-h-ming-voyages|Zheng He’s fleet|1
t-h-gutenberg|Printing press|3
t-h-aztec-inca|Aztecs and Incas|2
t-h-columbus|Columbus|3
t-m-reformation|Reformation|2
t-m-columbian|Conquest of the Americas|2
t-m-exchange|First stock market|2
t-m-copernicus|Galileo|2
t-m-newton|Newton|3
t-m-slavetrade|Atlantic slave trade|2
t-m-enlightenment|Enlightenment|2
t-m-steam|Steam engine|3
t-m-smith|Adam Smith|2
t-m-revolutions|French Revolution|3
t-m-haiti|Haitian Revolution|1
t-m-jenner|First vaccine|2
t-m-abolition|Slavery abolished|2
t-m-darwin|Darwin|3
t-m-marx|Marx’s Capital|1
t-m-germs|Germ theory|2
t-m-electricity|Electric power|2
t-m-ww1|World War I|3
t-m-russia|Russian Revolution|2
t-m-flu1918|1918 flu|1
t-m-penicillin|Penicillin|2
t-m-depression|Great Depression|2
t-m-ww2|World War II|3
t-m-holocaust|The Holocaust|2
t-m-bretton|Bretton Woods|1
t-m-nukes|Atomic bomb|3
t-m-indep|India independent|2
t-m-udhr|Human rights declared|1
t-m-dna|DNA|2
t-m-pill|The pill|1
t-m-greenrev|Green Revolution|1
t-m-apollo|Moon landing|3
t-m-fiat|Dollar leaves gold|1
t-m-china|China opens up|2
t-m-smallpox|Smallpox gone|1
t-m-chernobyl|Chernobyl|1
t-m-wall|Berlin Wall falls|3
t-m-web|The Web|2
t-m-euro|The euro|1
t-m-genome|Human genome|2
t-m-smartphone|Smartphones|3
t-m-crash2008|Financial crisis|2
t-m-crispr|Gene editing|2
t-m-poverty|Poverty below 10%|1
t-m-covid|COVID-19|3
t-m-llm|ChatGPT|2
t-m-now|Today|3
t-m-riemann|Riemann hypothesis|1
t-m-ai2030|Expert AI?|2
t-m-15c|1.5°C of warming|2
t-m-fusion|Clean energy|1
t-m-mars|Humans on Mars?|2
t-m-risks2045|Nuclear and pandemic risk|1
t-m-ai2050|AI beyond experts?|2
t-m-aging|Slower ageing?|2
t-m-xrisk|Risks to everyone|1
t-m-peak|Population peaks|3
t-m-2100|The year 2100|2
t-m-longrun|2300|1
t-m-iceage|Ice age put off|2
t-m-5000|5,000 years on|1
t-e-next-glacial|Next ice age|2
t-e-supereruptions-impacts|Supereruptions|2
t-e-east-africa-ocean|East Africa splits|2
t-e-mediterranean-closes|Mediterranean closes|1
t-e-next-supercontinent|Next supercontinent|3
t-c-co2|Plants starve|2
t-e-photosynthesis-ends|Most plants die|1
t-c-oceans|Oceans boil|3
t-c-andromeda|Andromeda arrives|2
t-c-redgiant|Sun becomes a red giant|2
t-c-whitedwarf|Sun becomes a white dwarf|2
t-c-horizon|Other galaxies vanish|2
t-c-laststars|Last stars|3
t-c-degenerate|Do atoms decay?|2
t-c-blackholes|Black holes evaporate|2
t-c-heatdeath|Heat death|3`.split('\n').reduce((o, l) => { const [id, n, w] = l.split('|'); o[id] = [n, +w]; return o; }, {});
  return {CATS, ERAS, AGES, EV};
})();
