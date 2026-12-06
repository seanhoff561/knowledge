# beliefs

The questions that matter most, each with an honest number, and every number connected to the others.

**Live site:** https://seanhoff561.github.io/beliefs/

205 belief statements across 13 categories (reality, mind, religion, cosmos, Earth, history, health, ethics, living well, economics, politics, psychology, the future). Each has a probability of being true, a short explanation, evidence for and against, sources, and links to the beliefs it rests on, implies, or rules out. The logical links are checked so the numbers stay consistent with each other.

Views: Introduction, Index (sort and filter), Graph, Spectrum, and Yours (enter your own numbers and see where you disagree or contradict yourself; stored only in your browser).

## Files

- `index.html` — the whole app (plain HTML/CSS/JS, d3 from a CDN for the graph)
- `data/beliefs.json` — the merged data the app loads
- `data/skeleton.json` — statements, probabilities, categories and logical relations
- `data/prose-*.json` — summaries, evidence and sources for each belief

## Run locally

```
python -m http.server 8000
```

then open http://localhost:8000.
