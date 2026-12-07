# knowledge

A globe you can spin through all of time, and the questions that matter most, each with an honest number, and every number connected to the others.

**Live site:** https://seanhoff561.github.io/knowledge/

Six parts:

- **Explore** (the home page): a globe of Earth with a time bar along the bottom, from before the Big Bang to the end of the universe. Drag to spin it, scroll or pinch to zoom out to the Moon, the Solar System, nearby stars, the Milky Way, the Local Group and the whole observable universe. As time moves, everything changes with it: the continents drift (real plate reconstructions for the last billion years), ice ages come and go, the Moon was closer and days were shorter, the Sun brightens and later swells, the galaxy turns, and the universe expands. 175 moments in time each have a short explanation, places on the map you can click (each opens Grokipedia), the animals and plants alive then, and the beliefs most worth weighing at that point, with their probabilities. Early on it is about cosmology and the origin of life; later about evolution, then history and technology; at today, the biggest forecasts; and past today, predictions for the future.
- **Beliefs**: 238 statements across 13 categories (reality, mind, religion, cosmos, Earth, history, health, ethics, living well, economics, politics, psychology, the future). Each has a probability of being true, a short explanation, evidence for and against, sources, and links to the beliefs it rests on, implies, or rules out. The logical links are checked so the numbers stay consistent.
- **Acting**: 159 actions for everyday life, each with a probability that it helps, how-to steps, evidence, exceptions, and links to the beliefs it rests on. Organized into sections: Metacognition, Behavior, Organization (with a priority ladder), Schedule (daily, weekly, monthly, yearly, plus automation and money order), and Places, poverty, and upbringing (step-by-step paths from 14 common situations).

- **Current events**: one page per month. The most impactful stories across every area, each as a checkable claim with how many people believe it, who stands behind it, the evidence, the best arguments on both sides and a percentage true. Then: which beliefs, actions and timeline moments the month changed (old and new numbers, and why), the most cost-effective charities per cause with donation links, and the best AI model for each job. Months are weighted by importance (0–100), so the ones that mattered most stand out in the archive. Every month is made with one published prompt, [`prompts/monthly-update.md`](prompts/monthly-update.md).
- **People**: the most influential people alive today (about 290, from Wikipedia and Wikidata, with their official accounts), plus anyone you add. Keep phone numbers, emails, birthdays, social accounts and notes; call, text or save a contact card; star, hide, delete; sort by influence, name, field, recently added or edited, next birthday or age.
- **Personal**: Today (one dashboard for everything), Calendar with reminders, Alarms, Lists (shopping, to-do and your own), Inbox & notes, Flashcards (spaced repetition, including cards made from the site's beliefs), Tracking (habits and numbers with 30-day charts), Beliefs & actions (your own numbers, checked for contradictions, including between beliefs and actions), Money (general evidence-based guidance and a fee calculator), AI models, Automations and Passwords & security checklists, and Account & app.

Each of Beliefs and Acting has an Introduction, Index (sort and filter), Graph, Line, and Yours (enter your own numbers and see where you disagree or contradict yourself).

Every article shows its number as a frequency too ("about 1 in 10"), and the introduction and Metacognition page explain what percentages mean, with a converter. Blue links go to other beliefs and actions; gold links open the [Grokipedia](https://grokipedia.com) article on a person, place, thing or idea mentioned in the text (the first mention on each page).

  - **Find a place** (top right of the globe): search any place on Earth (OpenStreetMap), see it on the globe (where it was at the time shown, using the plate model), open it in Google Maps or on Grokipedia, and add it as a pin. Pins are kept in your browser.
  - **Graph**: switch from Globe to Graph to see about 4,500 important topics on Grokipedia as a web of points: people, technology, science, life, places, history, ideas, society and the arts. Each point's size shows how many of the others its page links to, and lines are the links. Zoom and drag to explore, click a point for its connections, highlight categories to see the links between them (say people and technology), and arrange it by time. The time bar filters it by era: topics from the time shown light up, earlier ones stay grey, and later ones are hidden, so the web grows as you move forward.

The search box at the top finds moments in time, beliefs, actions, people, current events, topics in the graph, and pages on Grokipedia. The look follows Grokipedia: dark, a serif for headings, pill-shaped controls.

## Your data, accounts and the app

Everything you save (your numbers, people, lists, notes, calendar, alarms, flashcards, tracking, profile, pins) is kept on your device first, so it works offline and without an account. **Personal → Account & app** downloads it all as one backup file and restores it on another device.

### Accounts and sync

Sign-in is by email link (no password), through a free [Supabase](https://supabase.com) project that you own. To switch it on:

1. Create a free account and a new project at supabase.com.
2. In the project, open **SQL Editor → New query**, paste [`tools/supabase.sql`](tools/supabase.sql) and click **Run**. It makes one table where each person can read and write only their own row.
3. In **Authentication → URL Configuration**, set the Site URL to `https://seanhoff561.github.io/knowledge/` and add it to the Redirect URLs.
4. In **Project Settings → API**, copy the Project URL and the `anon` `public` key into [`config.js`](config.js), then commit and push. (Or paste them into Personal → Account & app on one device only.)

The anon key is meant to be public; row-level security keeps each person's data private to them. Data is stored unencrypted in your Supabase project, so do not keep card numbers, ID numbers or passwords in the app. When two devices change the same thing, the newer change wins.

### The app

The site is an installable web app (it has a manifest and an offline service worker), so it installs free on every platform with no app store: **Android** (Chrome → ⋮ → Install app), **iPhone and iPad** (Safari → Share → Add to Home Screen), **Windows** (Edge or Chrome → install icon in the address bar) and **Mac** (Safari → File → Add to Dock, or Chrome's install icon). Alarms and reminders ring while the app is open; for ones that must reach a locked phone, the Calendar and Alarms tabs export them to your phone's calendar (.ics) with alerts.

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
- `store.js` — saving on the device, backup files, and sync with Supabase; `config.js` — the Supabase project to sync with
- `people.js`, `data/people.json` — the People section and its starting list, built by `python tools/build_people.py` from Wikipedia and Wikidata
- `news.js`, `data/news/YYYY-MM.json`, `data/news/index.json` — Current events: one file per month (format in `prompts/monthly-update.md`), and the list of months that `build.py` writes after checking each one
- `personal.js` — the Personal section; `sections.css` — styles for Current events, People and Personal
- `manifest.webmanifest`, `sw.js`, `icons/` — the installable app
- `prompts/monthly-update.md` — the exact monthly prompt
- `build.py` — merges the skeleton and prose into `data/beliefs.json`, and the timeline into `data/time.json`

## Changing a belief

1. Edit `data/skeleton.json` or `data/acting.json` (statement `t`, probability `p`, relations `r`), or a prose file (summary `s`, `how`, `for`, `against`, `src`). In summaries, link to another belief with `[[id]]` or `[[id|link text]]`.
2. Run `python build.py`. It checks that every link exists and that the numbers obey the logical relations (`imp`: A cannot be more likely than what it implies; `ex`: two exclusive claims sum to at most 100; `not`: opposites sum to exactly 100). If anything fails it lists the problems and leaves `beliefs.json` unchanged.
3. Commit and push. GitHub Pages updates the site within about a minute.

## The monthly update

Once a month, open Claude Code in this repository and give it the prompt in [`prompts/monthly-update.md`](prompts/monthly-update.md), with `{MONTH}` replaced by the month just ended (for example `2026-12`). It researches the month, writes `data/news/{MONTH}.json`, updates beliefs, actions and the timeline, re-weighs earlier months, and runs `python build.py`, which refuses to publish a month with broken links or numbers out of range. Then commit and push.

## Credits and approximations

Coastlines of today: Natural Earth (public domain). Past continents: GPlates Web Service, Merdith et al. 2021 plate model. Graph: links between Grokipedia pages; topics from Wikipedia's Level 3 and Level 4 vital article lists plus every page the app links to; categories, dates and places from Wikidata. Place search: OpenStreetMap Nominatim. Grokipedia results in the search box come from Wikipedia's search, since Grokipedia pages share Wikipedia's titles (Grokipedia's own search does not allow other sites to query it). People: summaries and portraits from Wikipedia, descriptions and accounts from Wikidata (CC BY-SA 4.0 and CC0). Silhouettes: PhyloPic contributors (CC0, public domain or CC BY, credited under Sources in the app). Continents before 1 billion years ago and in the far future are schematic, and the galaxy, nearby galaxies and cosmic web are illustrations built from real sizes and distances, not maps.

## Run locally

```
python -m http.server 8000
```

then open http://localhost:8000.
