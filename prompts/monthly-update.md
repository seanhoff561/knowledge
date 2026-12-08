# Monthly update prompt

The prompt used to make each month of **Current events** and to bring the whole site up to date.
Run it once a month in Claude Code inside this repository, with `{MONTH}` replaced by the month just ended (`YYYY-MM`).

**Model (checked 2026-12-07):** Claude Fable 5.2 (`claude-fable-5-2`), Anthropic's most capable widely released model, at **high** effort. Claude Opus 5.5 (`claude-opus-5-5`) at high effort is the cheaper alternative. Step 10 keeps this line current.

---

## The prompt

> You are updating the "knowledge" site in this repository for **{MONTH}**, the month that just ended. People use it to decide what to believe and do, so be accurate, calibrated and even-handed. Work efficiently: research in parallel, change only what the month's evidence changes, and build once at the end.
>
> **1. Read what the site claims.** Skim `data/skeleton.json`, `data/acting.json` and `data/policies.json` (beliefs, actions and policy claims with probabilities; check whether any policy's legal status changed), the timeline `data/timeline-4.json`, the last two months in `data/news/` (and every story there marked `recheck`), and the dated guides: `data/recs.json` (what to get), `data/agent.json` (AI agents), the AI-model list in last month's file, and the guide lists in `personal.js` (`AUTO`, `SEC`, Money). Note every fact that has a date or could go stale: leaders, prices, products, model names, laws, rankings.
>
> **2. Gather the month's news.** Start from the month's daily briefings in `data/news/days/{MONTH}.json`: check again what they said, above all the stories marked `recheck`, and look for what they missed. Use subagents in parallel, one per area (politics, war and security, economy and markets, science, technology and AI, health, climate and energy, space, society). Each searches widely across countries and political leanings, and prefers primary sources: official statements, court rulings, data releases, central bank decisions, filings, papers, and posts by the people involved (link the post itself). Include forecasting signals (Polymarket, Kalshi, Manifold, Metaculus) and polls. Date every source; say when a claim exists only on social media. Each subagent returns a short list of candidate stories with sources, plus **any fact in the site that its news makes outdated**.
>
> **Late-month stories.** Events from the last days of a month often have no solid proof until the next. So this month may include a story that happened late in the previous month but was only confirmed or reported in this one: give it its real date in `when` and judge it on what is known now. First check last month's file: skip it if it is already there, and only record a change to its `p` in `updates`. In the other direction, a story from the last days of this month with weak evidence goes in with an honest `p` and `"recheck": true`, and next month's run must look at it again and record what changed.
>
> **3. Choose 12 to 20 stories** by impact: how much each should change what a careful person believes or does, weighted by people affected, size and duration, and by its bearing on the site's beliefs and actions. Cover each area that had something important; do not pad quiet ones. Include widely believed rumours and contested claims, because judging them is the point.
>
> **4. Judge each story** as a checkable claim with `support` (who and how many believe it, with numbers), `credence` (who stands behind it and how reliable they are), `evidence` (the strongest, and what is missing), `for` and `against` (steelman both; name fallacies), `p` (chance it is true; use base rates; 50 means you cannot tell), `impact` (0 to 100), and related belief or action ids in `b`.
>
> **5. Charities and AI models.** List the most cost-effective charities per dollar for each cause area from independent evaluators (GiveWell, Giving What We Can, Animal Charity Evaluators, Giving Green, Founders Pledge), with cost per outcome and the charity's own donation link. Update the best AI model for each use (everyday, writing, coding, research, maths, images, video, voice, local and private, cheapest good option) from this month's releases, benchmarks and reviews, with a runner-up.
>
> **6. Refresh everything the month made outdated.** For each stale fact found in steps 1 and 2:
> - Beliefs and actions: move `p` in `data/skeleton.json` or `data/acting.json`, and the prose if the reasoning changed. Add a belief only for a question that became important. Add timeline moments (in `data/timeline-4.json`) for events history will remember: give `yr` as a decimal for events of this year (November 2026 is about 2026.89), so they keep their order; the app always puts them before Today. A pin must be where the thing itself happened; mark a museum, a lab that studied it or any other related place with `"off": 1`, which keeps it off the globe. If someone who shaped the age died or became important, update `tools/figures.txt`; after any of this run `python build.py`, then `python tools/build_time_media.py`, and give the moment a short name in `EV` in `eras.js`.
> - Countries: re-run `python tools/build_countries.py` (leaders, government, figures from Wikidata) and `python tools/build_lenses.py` if a source published new yearly data; then always `python tools/build_more.py` (it puts the UN population counts back into countries.json) and `python tools/build_years.py`; fix overrides in those scripts for leaders who changed this month.
> - People: re-run `python tools/build_people.py` if someone on the list died, took or lost major office, or became newly prominent.
> - Learn: run `python tools/build_learn.py` after the steps above, so the decks made from the site's data (leaders, people, timeline, beliefs) match. Fix any hand-written card in `data/learn/decks/` that this month made wrong (a record broken, a country renamed, a new leader).
> - Guides: update `data/recs.json` (products and services that were released, discontinued or repriced), `data/agent.json` (agent apps: launches, prices, regions, features), and the Personal guide text in `personal.js`, keeping each entry's source and date. Bump that file's `?v=` in `index.html`.
> - Markets and betting markets update themselves through `.github/workflows/live-data.yml`; check its last run succeeded and fix `tools/fetch_live.py` if a source changed.
> Do not move a number or rewrite text without a reason from this month. Record every change in `updates` with the old value, the new value and why.
>
> **7. Keep the logic consistent.** Run `python build.py`; it refuses to write the site if a probability breaks a logical relation. Fix what it reports.
>
> **8. Weigh the month.** Give it an `importance` from 0 to 100 against recent history (an ordinary month is about 30; the start of a pandemic, a major war or a transformative technology is 90 or more). If this month changes how an earlier month looks, revise that month's `importance` and say so in its `notes`.
>
> **9. Save and check.** Write `data/news/{MONTH}.json` in the format below, run `python build.py`, and open the site in a browser: the month, Explore → Current, Predictions and Personal → What to get and Agent.
>
> **10. Improve this prompt.** Check Anthropic's current model list and prompting guidance (platform.claude.com/docs: models overview and prompt engineering). Update the **Model** line above to the most capable model available and its recommended effort, and edit any step that wasted time or missed something this month. Keep the prompt short; add one line to the changelog at the bottom.
>
> Separate what happened from what people say it means, give numbers rather than adjectives, and let no outlet, party or company set the framing.

---

## The format of a month

```json
{
  "month": "2026-11",
  "importance": 45,
  "headline": "One sentence on what mattered most.",
  "summary": "A short paragraph tying the month together.",
  "stories": [{
    "id": "n-2026-11-short-name",
    "area": "politics | conflict | economy | science | tech | health | climate | space | society",
    "t": "The claim, written so it can be checked.",
    "d": "What happened, in two to four sentences.",
    "impact": 80,
    "p": 92,
    "support": "Who and how many believe or report it, with numbers.",
    "credence": "Who stands behind it, and how reliable they are.",
    "evidence": "The strongest evidence, and what is missing.",
    "for": ["Best argument that it is true or important"],
    "against": ["Best argument that it is false, overstated or unimportant"],
    "src": [["Label, with date", "https://..."]],
    "b": ["belief-or-action-id"],
    "g": "Grokipedia_page_title",
    "when": "2026-10-30 (optional: the real date, when the story happened in an earlier month)",
    "recheck": false
  }],
  "charities": [{"cause": "Global health", "n": "Charity name", "why": "What a dollar does", "cost": "About $5,000 per life saved", "eval": "GiveWell", "url": "https://...donate"}],
  "ai": [{"use": "Coding", "pick": "Model", "why": "Why", "alt": "Runner-up"}],
  "sources": [["Sources for the charities and AI picks, with dates", "https://..."]],
  "updates": [{"id": "belief, action or timeline id", "from": 40, "to": 45, "why": "The reason, from this month"}],
  "notes": "What this month changes about earlier beliefs and earlier months."
}
```

## Changelog

- 2026-12-07: The month starts from its daily briefings.
- 2026-12-07: Timeline moments of the current year get a decimal year and come before Today; pins only where it happened, with `off` for related places.
- 2026-12-07: Added parallel research by area, a site-wide refresh of stale facts (countries, people, guides, agents), and a self-update step that keeps the model choice and prompting current.
- 2026-12-07: Late-month rule: stories confirmed only after their month ends go in the next month with their real date (`when`); weak late stories are marked `recheck` and revisited.
