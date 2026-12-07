# Daily update prompt

Writes the news at the bottom of **Personal → Today**. Give it to your agent as a daily scheduled task, with access to this repository.
Until a file from the last two days exists, Today shows the latest month's top stories instead. Market prices update on their own.

---

> Write the past day's news for the "knowledge" site in this repository.
>
> 1. Find the 3 to 6 stories of the past 24 hours that should most change what a careful person believes or does. Search several countries and political leanings, and prefer primary sources. Do not repeat a story from yesterday's `data/live/daily.json` unless something changed.
> 2. Write each as one checkable claim in plain words, with `p`, the chance from 0 to 100 that it is true. Use base rates; 50 means you cannot tell. Give one link, to the best source.
> 3. Replace `data/live/daily.json` with the format below. `date` is today. Check that it is valid JSON, then commit only this file and push.
>
> If nothing important happened, write fewer stories. Separate what happened from what people say it means.

```json
{
  "date": "2026-12-08",
  "headline": "One sentence on what mattered most today.",
  "stories": [{"t": "The claim, written so it can be checked.", "p": 93, "url": "https://..."}]
}
```
