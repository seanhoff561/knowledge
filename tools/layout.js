// Force layout for the knowledge graph. Called by build_graph.py:  node layout.js in.json out.json
// Install once:  cd tools && npm install
// Each category gets a region around a ring, sized by how many topics it has; links inside a category
// pull firmly, links across categories gently, and the most connected topics drift toward the middle,
// where they bridge the regions.
const fs = require('fs');
const d3 = require('d3-force');
const [src, dst] = process.argv.slice(2);
const g = JSON.parse(fs.readFileSync(src, 'utf8'));
const R = 1000;
const size = Array(g.nc).fill(0);
g.cat.forEach(c => size[c]++);
const total = size.reduce((a, b) => a + b, 0);
const mid = [];
let acc = 0;
for (let c = 0; c < g.nc; c++) { mid.push((acc + size[c] / 2) / total * 2 * Math.PI); acc += size[c]; }
const maxd = Math.max(...g.deg);
const pull = d => 1 - 0.75 * Math.sqrt(d / maxd);         // hubs sit nearer the centre
const cx = n => Math.cos(mid[n.c]) * R * 0.62 * pull(n.d), cy = n => Math.sin(mid[n.c]) * R * 0.62 * pull(n.d);
const nodes = Array.from({length: g.n}, (_, i) => {
  const n = {i, c: g.cat[i], d: g.deg[i]};
  const a = mid[n.c] + (Math.random() - 0.5) * size[n.c] / total * 5, r = R * (0.3 + 0.5 * Math.random()) * pull(n.d);
  n.x = Math.cos(a) * r; n.y = Math.sin(a) * r;
  return n;
});
const links = g.edges.map(([a, b, w]) => ({source: a, target: b, w}));
const rad = n => 2.2 + 10 * Math.sqrt(n.d / maxd);
const sim = d3.forceSimulation(nodes)
  .force('link', d3.forceLink(links).distance(l => l.source.c === l.target.c ? 22 : 80)
    .strength(l => (l.source.c === l.target.c ? 0.35 : 0.025) * (l.w > 1 ? 1.6 : 1) / Math.sqrt(Math.min(l.source.d, l.target.d))))
  .force('charge', d3.forceManyBody().strength(n => -18 - 70 * Math.sqrt(n.d / maxd)).distanceMax(400).theta(0.9))
  .force('x', d3.forceX(cx).strength(0.12))
  .force('y', d3.forceY(cy).strength(0.12))
  .force('collide', d3.forceCollide(n => rad(n) * 0.9 + 1.2).iterations(2))
  .stop();
const N = 500;
for (let t = 0; t < N; t++) { sim.tick(); if (t % 100 === 0) process.stdout.write(`  layout ${t}/${N}\n`); }
// scale so 99% of topics fall inside radius 1000; pull the few outliers in to the edge
const rs = nodes.map(n => Math.hypot(n.x, n.y)).sort((a, b) => a - b);
const r99 = rs[Math.floor(rs.length * 0.99)] || 1;
fs.writeFileSync(dst, JSON.stringify(nodes.map(n => {
  let x = n.x / r99 * 1000, y = n.y / r99 * 1000;
  const r = Math.hypot(x, y);
  if (r > 1060) { x *= 1060 / r; y *= 1060 / r; }
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
})));
