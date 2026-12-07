# Monthly update prompt

This is the exact prompt used to make each month of **Current events**, and to update the rest of the site to match.
Run it once a month, in Claude Code, inside this repository, and replace `{MONTH}` with the month just ended, written as `YYYY-MM` (for example `2026-11`).

---

## The prompt

> You are updating the "knowledge" site in this repository for **{MONTH}**, the calendar month that just ended. Work carefully, think like a forecaster, and be honest about uncertainty. Everything you write is read by people deciding what to believe and do.
>
> **1. Read the site first.** Read `data/skeleton.json` and `data/acting.json` (every belief and action, with its probability), skim the prose files `data/prose-*.json` and `data/aprose-*.json`, the timeline `data/timeline-*.json`, and the previous months in `data/news/`. You need to know what the site already claims before you judge what changed.
>
> **2. Gather the month's news from many kinds of sources.** Search widely; do not rely on one outlet or one side. Use at least: wire services and major newspapers from more than one country and political leaning; primary sources (official statements, court rulings, government data releases, central bank decisions, company filings and announcements, preprints and peer-reviewed papers, WHO/CDC/IPCC/UN reports); posts on X (Twitter) and other platforms from the people and organisations involved (heads of state and ministers, company founders and CEOs, AI labs, space agencies, scientists in the field) — quote or link the post itself, not a report about it; and forecasting signals (Metaculus, Manifold, Polymarket, Kalshi, Good Judgment) and opinion polls where they exist. Note the date of every source. If a claim appears only on social media, say so.
>
> **3. Choose the 12 to 20 most impactful stories.** Impact means how much the story should change what a careful person believes or does, weighted by how many people it affects, how much, and for how long, and by how strongly it bears on the site's beliefs and actions. Cover every area that had something important: politics and government, war and security, the economy and markets, science, technology and AI, health and medicine, climate, energy and the environment, space, and society and culture. Do not pad an area that had a quiet month. Include widely spread rumours and contested claims if many people believe them, because judging them is part of the job.
>
> **4. Judge each story.** Write each as a clear, checkable claim. Then give:
> - `support`: how many people believe or report it, with numbers where possible (poll shares, market prices, how many outlets, how many posts or views on X);
> - `credence`: who stands behind it and how reliable they are (primary documents, named officials, anonymous sources, a single influencer);
> - `evidence`: the strongest evidence, and what is missing;
> - `for` and `against`: the best rational and logical arguments on each side — steelman both, and point out fallacies or weak reasoning where you see it;
> - `p`: the percentage chance the claim is true, given everything above. Use base rates, check whether the claim was later confirmed or retracted, and prefer well-calibrated numbers over confident ones. 50 means you cannot tell.
> - `impact` from 0 to 100, and the ids of related beliefs or actions in `b`.
>
> **5. Charities.** List the most cost-effective charities per dollar, one or two for each cause area: global health, extreme poverty, animal welfare, climate, AI safety and other global catastrophic risks, and any area where this month's news created an urgent, cost-effective need (for example a disaster appeal with a good track record). Use independent evaluators (GiveWell, Giving What We Can, Animal Charity Evaluators, Giving Green, Founders Pledge, and similar) and their latest numbers. Give the cost per outcome where an evaluator estimates one, and link to the charity's own donation page.
>
> **6. AI models.** Update the list of the best AI models for each use (everyday questions, writing, coding, research with sources, maths and reasoning, images, video, voice, running locally and privately, and cheapest good option), based on this month's releases, published benchmarks and hands-on reviews. Say why, and name a runner-up.
>
> **7. Update the whole site.** For every belief or action whose probability should move because of this month's evidence, edit its `p` in `data/skeleton.json` or `data/acting.json`, and its prose if the reasoning changed. Add new beliefs only for questions that became important. Add or edit timeline moments in `data/timeline-4.json` for events that history will remember, with pins on the map. Keep every logical relation consistent: run `python build.py`, which refuses to write the site if any probability breaks a relation, and fix what it reports. Record every change in `updates` with the old and new number and the reason. Small moves are fine; do not move a number without a reason from this month.
>
> **8. Weigh the month.** Give the month an `importance` from 0 to 100 compared with other months in recent history (an ordinary month is about 30; the month a pandemic or a major war began, or a transformative technology arrived, is 90 or more). Re-read the previous months' files: if this month's events changed how important an earlier month now looks, update that month's `importance` too and say so in its `notes`.
>
> **9. Write it down.** Save `data/news/{MONTH}.json` in the format below, then run `python build.py` (it checks the file and rebuilds the month list), and check the site in a browser.
>
> Be rational and even-handed: separate what happened from what people say it means, give numbers rather than adjectives, and do not let any outlet, party or company decide the framing.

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
    "g": "Grokipedia_page_title"
  }],
  "charities": [{"cause": "Global health", "n": "Charity name", "why": "What a dollar does", "cost": "About $5,000 per life saved", "eval": "GiveWell", "url": "https://...donate"}],
  "ai": [{"use": "Coding", "pick": "Model", "why": "Why", "alt": "Runner-up"}],
  "sources": [["Sources for the charities and AI picks, with dates", "https://..."]],
  "updates": [{"id": "belief, action or timeline id", "from": 40, "to": 45, "why": "The reason, from this month"}],
  "notes": "What this month changes about earlier beliefs and earlier months."
}
```
