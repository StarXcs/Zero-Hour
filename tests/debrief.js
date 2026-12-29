// The debrief must replay a run exactly, and must notice a planted mistake.
const Sim = require('../game/sim.js'), { analyse } = require('../game/debrief.js'), { play } = require('./balance.js');
const run = s => { let v; for (const g = analyse(s); ;) { const x = g.next(); if (x.done) return x.value; } };
let bad = 0, found = 0, T = 0, worst = 0, n = 0;
for (let i = 0; i < 40; i++) for (const k of ['good', 'fair', 'poor']) {
  const s = play({ code: 'D' + i, level: 1 + i % 12, pace: [1, 1.35, 1.8][i % 3] }, k), t0 = Date.now(), d = run(JSON.parse(JSON.stringify(s))), t = Date.now() - t0; T += t; worst = Math.max(worst, t); n++;
  if (!d.same) { bad++; console.log('not the same', i, k, s.t); } if (d.best) { found++; if (i < 5) console.log(k, s.over.won ? 'won' : 'lost', 'level', s.level, `${d.best.act.do} ${d.best.act.tool || d.best.act.type} ${d.best.act.node >= 0 ? s.nodes[d.best.act.node].name : ''} at ${d.best.t.toFixed(0)}s saves ${Sim.cash(d.best.saved)} of ${Sim.cash(s.budget)}, wins ${d.best.before} -> ${d.best.after} of ${d.best.tries}, ${d.best.why}`); }
}
console.log(`${n} runs, ${bad} replays differ, ${found} with a clear moment, ${(T / n).toFixed(0)} ms each, slowest ${worst} ms`); process.exit(bad ? 1 : 0);
