# knowledge

A free, minimal everything app: the world now, all of time, what is likely true, what to do about it, and your own day, in one place. Made by Sean Ryan Hoffman.

**Live site:** https://seanryanhoffman.github.io/knowledge/ (computers open on Explore, phones on Personal)

- **Explore**
  - **Current** (the home page): a 3D Earth from NASA imagery and elevation data. A list on the left, which folds away, sorts about 95 filters and 11 overlays into climate and nature, farming and food, trade and industry, travel, energy, economy, people, health, government and rights, and power and conflict. Overlays can be combined: rivers, mountains and roads with their names, latitude and longitude with the tropics, live earthquakes, storms and volcanoes, day and night, trade routes for 42 goods with the straits they pass, flights between countries, and cities. Click any country for its leaders, government, climate, farming, what it sells and buys, figures, rankings, cities, landmarks with photos, news and related betting markets. The side panel has this month's events, markets and the biggest open questions.
  - **Universe**: the globe and a time bar from before the Big Bang to the far future, with 176 moments sorted into parts of time, drifting continents, and the people and animals of each era. From 3400 BC on you can switch between satellite view and the territories of that year; click a territory or a place to read about it.
  - **Graph**: about 4,500 linked Grokipedia topics.
  - **Species**: scroll through about 1.1 million living species with photos and names, by group or by search, or through the known fossil genera of any time in the past.
  - **Technology**: what people invented, when, where and by whom, and what it is credited with and blamed for. Sort by importance, date, how it is regarded or country, and add lesser-known inventions.
  - **People**: the people who changed the world most, when and where they lived, and what they are credited with and criticized for. Look up anyone with a Wikipedia page, filter by field, time or country, and see who was alive at the same time.
- **Learn**: a course of 113 subjects that starts from nothing and builds up in order: math, physics, chemistry, the universe, Earth, life and the body, mind and society, economics, investing and markets, geography, world history, the United States, the world today. Do the day's review, then learn for as long as you like: read a summary with pictures and Grokipedia links, do the flashcards, take the quiz (some on a globe or a 3D model, some from the earlier subjects it builds on), then see it in Universe. Everything comes back when you are about to forget it (FSRS, the scheduler Anki uses), and only the few subjects that follow naturally are offered next. Make your own subjects, by hand or with AI, and share them.
- **Personal**: Today (the lists you pin, what is due in Learn, news and markets), Lists, Tracking, Contacts (from or to your phone), Beliefs & actions, Next steps, and guides: Studying, Passwords & security, Money, What to get, Automations, AI models, Agent (set up an always-on AI assistant with a brief built from your data).
- **Predictions**: 258 beliefs and 176 actions, each with a probability, evidence and logical links, plus the largest betting markets (Polymarket, Kalshi, Manifold). Each has Yours, Index, Line, Graph and Info. In Yours you see the site's number and agree with it in one click (one, a topic or all that is left), or set your own.
- **Data**: three parts in one section.
  - **Current events**: a short briefing every day, and each month's most important stories as checkable claims with a chance of being true, sources and related markets.
  - **Markets**: indices, bonds, currencies, commodities, crypto, the largest companies and US sectors, with 1-day to 1-year changes.
  - **Public figures**: about 290 of the most influential people alive.
- **Chat**: a public room like the chat beside a livestream. Pick a name and write (shown once it is [switched on](#chat-accounts-and-sync)).

The welcome pop-up says what each section is for; click **knowledge** at the top left to see it again.

Double-click any word for its definition and a translation; hover a gold link for a picture and summary. The search box (or `/`) finds anything.

## Your data, accounts and the app

Everything you save (your numbers, contacts, lists, flashcards, quizzes, your own subjects, tracking, profile, pins) is kept on your device first, so it works offline and without an account. **Personal → Account & app** downloads it all as one backup file and restores it on another device.

### Chat, accounts and sync

The chat and the accounts both use one free [Supabase](https://supabase.com) project that you own. Until it is set up, the Chat tab stays hidden. To switch them on:

1. Create a free account and a new project at supabase.com.
2. In the project, open **SQL Editor → New query**, paste all of [`tools/supabase.sql`](tools/supabase.sql) and click **Run**. Running it again later is safe.
3. In **Project Settings**, find the Project URL (under **Data API**) and the publishable key (under **API Keys**; it starts with `sb_publishable_`). Paste both between the quotes in [`config.js`](https://github.com/seanryanhoffman/knowledge/edit/main/config.js) and commit. Never use a secret or `service_role` key there. The Chat tab appears within about ten minutes (refresh the page).
4. For accounts: in **Authentication → URL Configuration**, change the Site URL from `http://localhost:3000` to `https://seanryanhoffman.github.io/knowledge/`, save, and add the same address under Redirect URLs. If a sign-in email leads to `localhost:3000`, this step is missing: do it, then ask for a new email, because links that were already sent keep the old address.
5. To be the chat's host, who can delete any message and block people: sign in once on the site (Personal → Account & app), then run this in the SQL editor with your own address:

   ```sql
   insert into private.chat_hosts select id from auth.users where email = 'you@example.com';
   ```

**Chat.** One public room. People pick a name and write, with no account. A name stays with the device that uses it until it has gone unused for 30 days. Messages have up to 300 characters, at most 10 a minute per person, and the newest 1,000 are kept. Everyone can delete their own messages and hide other people for themselves. The database keeps devices and internet addresses only as salted hashes, the address for one day (longer for someone who was blocked). To lift every block, run `truncate private.chat_blocked;`. Free Supabase projects are paused after about a week without use; if the chat stops connecting, restore the project in the Supabase dashboard.

**Accounts.** Sign-in is by email link (no password). The publishable key is meant to be public; row-level security keeps each person's data private to them. Data is stored unencrypted in your Supabase project, so do not keep card numbers, ID numbers or passwords in the app. When two devices change the same thing, the newer change wins.

### The app

The site is an installable web app (it has a manifest and an offline service worker), so it installs free on every platform with no app store: **Android** (Chrome → ⋮ → Install app), **iPhone and iPad** (Safari → Share → Add to Home Screen), **Windows** (Edge or Chrome → install icon in the address bar) and **Mac** (Safari → File → Add to Dock, or Chrome's install icon).

## Daily and monthly updates

Two [Claude scheduled tasks](https://claude.ai/code/routines) with this repository attached keep the news current. They run in the cloud, so your computer can be off.

- **Daily**, early in the morning: `Follow "The prompt" in prompts/daily-update.md exactly. Work on the main branch and push to main, not to a new branch.`
- **Monthly**, on the 1st: `Follow "The prompt" in prompts/monthly-update.md for the month that just ended. When python build.py reports no problems, commit, run git pull --rebase and push to main, not to a new branch.`

Remove every connector (mail, calendar and so on) from both tasks: this repository is public and they do not need them. A personal agent such as Claude Duet is separate. It reads this site and handles your own things; **Personal → Agent** makes the text to give it.

## Files

- `index.html` — the app (plain HTML/CSS/JS, d3 from a CDN for the graph and the globe)
- `explore.js` — the globe, sky and time bar
- `data/timeline-1.json` … `timeline-4.json` — the moments in time: the cosmos and far future, Earth and life, people up to 1492, and 1517 to the future. Each has an id (`t-…`), exactly one time (`pre`, `bb` seconds after the Big Bang, `ago` years before 2026, `yr` a calendar year, or `ahead` years after 2026), a title `n`, text `d`, the Grokipedia page `g`, places `pins` (`n`, `ll` [lon, lat], `g`, kind `k`; `off: 1` for one that is related but not where it happened, such as a museum: it is listed and never drawn on the globe) and related beliefs `b`
- `data/time.json` — the merged timeline the app loads
- `data/geo/` — coastlines: `coast-0.json` today (Natural Earth), `coast-5.json` … `coast-1000.json` past continents every 5 to 50 million years (GPlates, model MERDITH2021), `borders.json` country borders, `pins.json` where each deep-time pin sat on the ancient globe
- `species.js` — the Species page. It stores nothing here: living species come from the [iNaturalist](https://www.inaturalist.org) API and fossils from the [Paleobiology Database](https://paleobiodb.org) and Wikipedia, loaded as you scroll
- `technology.js` — the Technology page. Its main list is written in `tools/tech.txt`; `python tools/build_tech.py` checks it, adds pictures and the lesser-known inventions from [Wikidata](https://www.wikidata.org), and writes `data/tech.json` and `data/tech-more.json`
- `figures.js` — the People page in Explore. Its main list is written in `tools/impact.txt` (people who are also in `tools/figures.txt` take their line, years, place and picture from there); `python tools/build_impact.py` checks it, adds years and pictures and writes `data/impact.json`, and with `more` also `data/impact-more.json`: everyone with a page in 60 or more languages of Wikipedia, from Wikidata. Living political leaders are only in the longer list, which has facts and no ratings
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
- `store.js` — saving on the device, backup files, and sync with Supabase; `config.js` — the Supabase project for sync and the chat
- `chat.js` — the Chat section; its table, limits and host tools are in `tools/supabase.sql`
- `people.js`, `data/people.json` — the People section and its starting list, built by `python tools/build_people.py` from Wikipedia and Wikidata
- `news.js`, `data/news/YYYY-MM.json`, `data/news/index.json` — Current events: one file per month (format in `prompts/monthly-update.md`), and the list of months that `build.py` writes after checking each one
- `personal.js` — the Personal section; `sections.css` — styles for every section except Beliefs and Acting
- `quest.js` — quizzes on the globe (part of the subjects in Learn): type where or when something is, one level up, then tap it. Uses the Explore data, `data/time.json` for events, and `data/geo/states.json` (`tools/build_states.py`, from us-atlas)
- `models.js` — the 3D viewer (three.js, loaded only when a model opens), the human body and the heart, and the page to explore each model. The body is in `data/models/`, made by `tools/build_body.py` from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International; parts were merged and simplified
- `machines.js` — models made in code: machines that run, a cell and the planets, with their questions and where each was invented; `ideas.js` — the same for ideas: the phases of the Moon, the seasons, curved spacetime and the double slit
- `labs.js` — charts and a game to try inside the summaries of Learn (supply and demand, compound interest, bonds, portfolios, options and more), each shown after the paragraph named in its `rel`
- `study.js` — the study guide (Personal → Studying): timer, radio, places and habits
- `sky.js` — Sun, Earth and Moon at the bottom of Today: the orbits, seasons, Moon phase and nodes, sunrise and sunset, all worked out on the device (`node tools/check_sky.js` compares it with published times); `data/cities.json` (cities and time zones, `tools/build_cities.py`)
- `stars.js` — the other two views of the sky in Today: the planets (where they are, how far, when and where to see them) and a map of tonight's sky with stargazing tips and meteor showers; `data/stars.json` (Yale Bright Star Catalogue)
- `current.js` — Explore → Current; `data/countries.json` (`tools/build_countries.py`, Wikidata and World Bank), `data/geo/countries.json` (outlines), `data/lenses.json` (`tools/build_lenses.py`; the ethnicity lens is `tools/ethnicity.py`, which also documents its groups and sources), `data/places.json` (cities and landmarks, `tools/build_places.py`), `data/tex/` (NASA Blue Marble and SRTM elevation textures)
- `layers.js` — the map layers list and the overlays on that globe. Sea routes are found in the page: the shortest way between main ports through a lane network. Live earthquakes come from the [US Geological Survey](https://earthquake.usgs.gov/), storms and volcanoes from [NASA EONET](https://eonet.gsfc.nasa.gov/); the page asks them directly
- `terr.js` — states and empires through time, and the quick lines and shapes both globes are drawn with. `data/terr/` comes from [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria) (CC BY 4.0): `tools/build_territories.py`, then `tools/fix_terr_pages.py`
- `eras.js` — the parts of time, periods and event names on the time bar; `data/time-media.json` — pictures of the places and the people of each time, built by `tools/build_time_media.py` from `tools/figures.txt` and Wikipedia, then `python tools/figure_places.py` adds where each person mainly lived (`tools/figure-places.txt`) and the state on the map then
- `compare.js` — the Compare sheet on that globe: two measures on a scatter plot, up to four countries side by side with line charts, a sortable table with CSV download, and the countries most like another
- `data/years/` — 65 of the map's filters year by year, for the time slider and the line charts (`tools/build_years.py`, from the same tables as the filters)
- `data/over/` — rivers, mountains and roads (Natural Earth, `tools/build_terrain.py`); climate zones of 1901–1930, 1991–2020 and 2071–2099 ([Beck et al. 2023](https://doi.org/10.1038/s41597-023-02549-6), CC BY 4.0), crop suitability (Ramankutty et al. 2002) and farming figures (`tools/build_land.py`); trade in goods (CEPII [BACI](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37), Etalab 2.0), sea lanes ([searoute-py](https://github.com/genthalili/searoute-py), Apache 2.0, from Eurostat) and flights of June 2014 ([OpenFlights](https://openflights.org/data.php), ODbL; `flights.json` is under the same license) (`tools/build_trade.py`, `tools/ports.py`); about 50 more country tables, mostly Our World in Data (`tools/build_more.py`)
- `markets.js` — Markets and betting markets; `tools/fetch_live.py` fetches them and `.github/workflows/live-data.yml` runs it every 30 minutes, publishing to the `data` branch (GitHub pauses scheduled workflows after 60 days without a commit; push anything, or run the workflow by hand, to restart it). `data/live/` is the fallback copy
- `lookup.js` — the dictionary and picture cards (dictionaryapi.dev, MyMemory, Wikipedia)
- `data/agent.json`, `data/recs.json` — the Agent and What to get guides, with their sources and dates
- `learn.js` — the Learn section, the flashcards, and the due dates of quiz questions (saved as `quizDue`; a question is remembered by its text, so rewording one starts it afresh); `data/learn/decks/` one file per deck (`id`, `n`, `area`, `lvl`, `cards` of `q`, `a`, three wrong answers `w`, explanation `x`, Grokipedia page `g`); `data/learn/course.json` the order of the subjects, what builds on what and the summaries, written by `python tools/build_course.py` from `tools/course.txt`, whose format is described at its top; the script also checks every link and that nothing comes before what it builds on. `python tools/build_learn.py` checks the hand-written decks, generates the rest from the site's data, and builds the course
- Languages in Learn: travel phrasebooks for 24 languages (`lang-*` subjects, listed on their own under Languages for travel) and Where English words come from. Written in `tools/lang/` (`phrases.txt` lists the phrases, `HOW.txt` the format, one file per language, `etymology.txt` the word origins); `python tools/build_languages.py` makes their decks and their part of `tools/course.txt`, then run `python tools/build_course.py`. The 🔊 buttons use the device's own voice for the language.
- `manifest.webmanifest`, `sw.js`, `icons/` — the installable app
- `prompts/monthly-update.md` — the exact monthly prompt; `prompts/daily-update.md` — the one for the daily briefings on Personal → Today and in each month of Current events (`data/news/days/`, one file per month, checked and listed by `python tools/check_days.py`)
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
