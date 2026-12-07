# knowledge

A globe you can spin through all of time, and the questions that matter most, each with an honest number, and every number connected to the others.

**Live site:** https://seanhoff561.github.io/knowledge/

Three parts:

- **Explore** (the home page): a globe of Earth with a time bar along the bottom, from before the Big Bang to the end of the universe. Drag to spin it, scroll or pinch to zoom out to the Moon, the Solar System, nearby stars, the Milky Way, the Local Group and the whole observable universe. As time moves, everything changes with it: the continents drift (real plate reconstructions for the last billion years), ice ages come and go, the Moon was closer and days were shorter, the Sun brightens and later swells, the galaxy turns, and the universe expands. 175 moments in time each have a short explanation, places on the map you can click (each opens Grokipedia), the animals and plants alive then, and the beliefs most worth weighing at that point, with their probabilities. Early on it is about cosmology and the origin of life; later about evolution, then history and technology; at today, the biggest forecasts; and past today, predictions for the future.
- **Beliefs**: 238 statements across 13 categories (reality, mind, religion, cosmos, Earth, history, health, ethics, living well, economics, politics, psychology, the future). Each has a probability of being true, a short explanation, evidence for and against, sources, and links to the beliefs it rests on, implies, or rules out. The logical links are checked so the numbers stay consistent.
- **Acting**: 159 actions for everyday life, each with a probability that it helps, how-to steps, evidence, exceptions, and links to the beliefs it rests on. Organized into sections: Metacognition, Behavior, Organization (with a priority ladder), Schedule (daily, weekly, monthly, yearly, plus automation and money order), and Places, poverty, and upbringing (step-by-step paths from 14 common situations).

Each part has an Introduction, Index (sort and filter), Graph, Line, and Yours (enter your own numbers and see where you disagree or contradict yourself; stored only in your browser).

Every article shows its number as a frequency too ("about 1 in 10"), and the introduction and Metacognition page explain what percentages mean, with a converter. Blue links go to other beliefs and actions; gold links open the [Grokipedia](https://grokipedia.com) article on a person, place, thing or idea mentioned in the text (the first mention on each page).

  - **Find a place** (top right of the globe): search any place on Earth (OpenStreetMap), see it on the globe (where it was at the time shown, using the plate model), open it in Google Maps or on Grokipedia, and add it as a pin. Pins are kept in your browser.
  - **Graph**: switch from Globe to Graph to see about 4,500 important topics on Grokipedia as a web of points: people, technology, science, life, places, history, ideas, society and the arts. Each point's size shows how many of the others its page links to, and lines are the links. Zoom and drag to explore, click a point for its connections, highlight categories to see the links between them (say people and technology), and arrange it by time. The time bar filters it by era: topics from the time shown light up, earlier ones stay grey, and later ones are hidden, so the web grows as you move forward.

The search box at the top finds moments in time, beliefs, actions, topics in the graph, and pages on Grokipedia. The look follows Grokipedia: dark, a serif for headings, pill-shaped controls.

## Files

- `index.html` — the app (plain HTML/CSS/JS, d3 from a CDN for the graph and the globe)
- `explore.js` — the globe, sky and time bar
- `data/timeline-1.json` … `timeline-4.json` — the moments in time: the cosmos and far future, Earth and life, people up to 1492, and 1517 to the future. Each has an id (`t-…`), exactly one time (`pre`, `bb` seconds after the Big Bang, `ago` years before 2026, `yr` a calendar year, or `ahead` years after 2026), a title `n`, text `d`, the Grokipedia page `g`, map pins `pins` (`n`, `ll` [lon, lat], `g`, kind `k`) and related beliefs `b`
- `data/time.json` — the merged timeline the app loads
- `data/geo/` — coastlines: `coast-0.json` today (Natural Earth), `coast-5.json` … `coast-1000.json` past continents every 5 to 50 million years (GPlates, model MERDITH2021), `borders.json` country borders, `pins.json` where each deep-time pin sat on the ancient globe
- `graph.js` — the topic graph
- `data/graph.json` — the graph: topics (title, category, dates, position, number of connections, place) and the links between them
- `data/life.json` — silhouettes of animals and plants from [PhyloPic](https://www.phylopic.org), with their credits and when each lived
- `tools/` — scripts that fetch the map and life data (`fetch_modern.py`, `fetch_coastlines.py`, `paleo_pins.py`, `fetch_life.py` with its list in `life_list.py`). `build_graph.py` (with `layout.js`; run `npm install` in `tools/` once) rebuilds the graph from Grokipedia pages and Wikidata. Run `python tools/paleo_pins.py` after adding pins to moments older than 2.5 million years, then `python build.py`
- `data/beliefs.json` — the merged data the app loads
- `data/skeleton.json` — beliefs: statements, probabilities, categories and logical relations
- `data/acting.json` — actions, plus the section pages, schedule and places pathways
- `data/prose-*.json` — summaries, evidence and sources for each belief
- `data/aprose-*.json` — summaries, how-to steps, evidence and sources for each action
- `data/glossary.json` — terms linked to Grokipedia: page title `g`, the words that link to it `m`, and `i: 1` to ignore case
- `build.py` — merges the skeleton and prose into `data/beliefs.json`, and the timeline into `data/time.json`

## Changing a belief

1. Edit `data/skeleton.json` or `data/acting.json` (statement `t`, probability `p`, relations `r`), or a prose file (summary `s`, `how`, `for`, `against`, `src`). In summaries, link to another belief with `[[id]]` or `[[id|link text]]`.
2. Run `python build.py`. It checks that every link exists and that the numbers obey the logical relations (`imp`: A cannot be more likely than what it implies; `ex`: two exclusive claims sum to at most 100; `not`: opposites sum to exactly 100). If anything fails it lists the problems and leaves `beliefs.json` unchanged.
3. Commit and push. GitHub Pages updates the site within about a minute.

## Credits and approximations

Coastlines of today: Natural Earth (public domain). Past continents: GPlates Web Service, Merdith et al. 2021 plate model. Graph: links between Grokipedia pages; topics from Wikipedia's Level 3 and Level 4 vital article lists plus every page the app links to; categories, dates and places from Wikidata. Place search: OpenStreetMap Nominatim. Grokipedia results in the search box come from Wikipedia's search, since Grokipedia pages share Wikipedia's titles (Grokipedia's own search does not allow other sites to query it). Silhouettes: PhyloPic contributors (CC0, public domain or CC BY, credited under Sources in the app). Continents before 1 billion years ago and in the far future are schematic, and the galaxy, nearby galaxies and cosmic web are illustrations built from real sizes and distances, not maps.

## Run locally

```
python -m http.server 8000
```

then open http://localhost:8000.
