// Every document must have the right number of odd lines, no doubled lines, and a finding that fits two kinds of attacker.
const E = require('../game/evidence.js'), Sim = require('../game/sim.js'); let n = 0, bad = 0; const R = { r: Sim.hash('evidence') }, rnd = () => Sim.rnd(R);
const check = (name, d, one) => { n++; const ok = (one ? d.bad.length === 1 : d.bad.length > 0) && d.rows.every(r => r.length === d.cols.length) && new Set(d.rows.map(r => r.join('|'))).size === d.rows.length && d.find && d.why && d.fine; if (!ok) { bad++; console.log('BAD', name, JSON.stringify(d.rows)); } };
for (const pair of Object.keys(E.DOC)) { if (pair.split(' ').some(k => !Sim.ATTACK[k])) { bad++; console.log('BAD pair', pair); } for (let i = 0; i < 600; i++) check(pair, E.clue(pair, rnd), true); }
for (const way of Object.keys(E.ENTRY)) for (let i = 0; i < 100; i++) check(way, E.entry(way, '', rnd), false);
console.log(`${n} documents checked, ${bad} wrong`); process.exit(bad ? 1 : 0);
