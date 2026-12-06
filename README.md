# beliefs

The questions that matter most, each with an honest number, and every number connected to the others.

**Live site:** https://seanhoff561.github.io/beliefs/

Two parts:

- **Beliefs**: 238 statements across 13 categories (reality, mind, religion, cosmos, Earth, history, health, ethics, living well, economics, politics, psychology, the future). Each has a probability of being true, a short explanation, evidence for and against, sources, and links to the beliefs it rests on, implies, or rules out. The logical links are checked so the numbers stay consistent.
- **Acting**: 159 actions for everyday life, each with a probability that it helps, how-to steps, evidence, exceptions, and links to the beliefs it rests on. Organized into sections: Metacognition, Behavior, Organization (with a priority ladder), Schedule (daily, weekly, monthly, yearly, plus automation and money order), and Places, poverty, and upbringing (step-by-step paths from 14 common situations).

Each part has an Introduction, Index (sort and filter), Graph, Line, and Yours (enter your own numbers and see where you disagree or contradict yourself; stored only in your browser).

Every article shows its number as a frequency too ("about 1 in 10"), and the introduction and Metacognition page explain what percentages mean, with a converter. Blue links go to other beliefs and actions; gold links open the [Grokipedia](https://grokipedia.com) article on a person, place, thing or idea mentioned in the text (the first mention on each page).

## Files

- `index.html` — the whole app (plain HTML/CSS/JS, d3 from a CDN for the graph)
- `data/beliefs.json` — the merged data the app loads
- `data/skeleton.json` — beliefs: statements, probabilities, categories and logical relations
- `data/acting.json` — actions, plus the section pages, schedule and places pathways
- `data/prose-*.json` — summaries, evidence and sources for each belief
- `data/aprose-*.json` — summaries, how-to steps, evidence and sources for each action
- `data/glossary.json` — terms linked to Grokipedia: page title `g`, the words that link to it `m`, and `i: 1` to ignore case
- `build.py` — merges the skeleton and prose into `data/beliefs.json`

## Changing a belief

1. Edit `data/skeleton.json` or `data/acting.json` (statement `t`, probability `p`, relations `r`), or a prose file (summary `s`, `how`, `for`, `against`, `src`). In summaries, link to another belief with `[[id]]` or `[[id|link text]]`.
2. Run `python build.py`. It checks that every link exists and that the numbers obey the logical relations (`imp`: A cannot be more likely than what it implies; `ex`: two exclusive claims sum to at most 100; `not`: opposites sum to exactly 100). If anything fails it lists the problems and leaves `beliefs.json` unchanged.
3. Commit and push. GitHub Pages updates the site within about a minute.

## Run locally

```
python -m http.server 8000
```

then open http://localhost:8000.
