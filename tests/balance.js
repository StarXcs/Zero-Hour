// Automated players try hundreds of random incidents. They only use what a person could see on the map.
const Sim = require('../game/sim.js'), { decide, prepare } = require('../game/debrief.js');
// gap = seconds a player takes per decision, slip = how often a decision is wasted
function play(o, skill, s = Sim.create(o)) {
  const gap = { good: 2, fair: 4.5, poor: 8 }[skill], slip = { good: 0, fair: .15, poor: .3 }[skill]; let next = s.t + 2, R = { r: Sim.hash((o.code || 'x') + skill) }, stuck = 0; if (!s.begun && skill !== 'poor' && !o.bare) prepare(s);
  while (!s.over && s.t < 1800 && stuck < 50) {
    if (s.call) { stuck++; decide(s); continue; } stuck = 0; Sim.step(s, .1); if (s.t < next || s.over) continue; next = s.t + gap * (.7 + .6 * Sim.rnd(R));
    if (Sim.rnd(R) < slip) { const n = Math.floor(Sim.rnd(R) * s.nodes.length); if (Sim.rnd(R) < .4 && !Sim.refuse(s, 'scan', n) && !s.queue.some(q => q.node === n)) Sim.order(s, 'scan', n); continue; }
    decide(s);
  }
  return s;
}
module.exports = { play };
if (require.main === module) {
  const N = +process.argv[2] || 150;
  for (const L of [1, 2, 3, 4, 6, 8, 10, 13, 16]) { let row = `level ${String(L).padEnd(2)}`; for (const k of ['good', 'fair', 'poor']) { let w = 0, T = 0, m = 0, j = 0, st = 0, kept = 0, nn = 0, g = {}; for (let i = 0; i < N; i++) { const s = play({ code: 'T' + L + '-' + i, level: L }, k); nn += s.nodes.length; if (!s.over) { st++; continue; } if (s.over.won) { w++; T += s.t; kept += 1 - s.losses / s.budget; g[s.over.grade] = (g[s.over.grade] || 0) + 1; } else s.over.how === 'jewel' ? j++ : m++; } row += ` | ${k} win ${(100 * w / N).toFixed(0)}% ${(T / (w || 1)).toFixed(0)}s kept ${(100 * kept / (w || 1)).toFixed(0)}% lost:jewel ${j} money ${m}${st ? ' stuck ' + st : ''}` + (k === 'good' ? ' ' + JSON.stringify(g) : ''); if (k === 'poor') row += ` | ${(nn / N).toFixed(0)} machines`; } console.log(row); }
  for (const a of Object.keys(Sim.ATTACK)) { let row = a.padEnd(9); for (const k of ['good', 'fair', 'poor']) { let w = 0, T = 0, j = 0, m = 0; for (let i = 0; i < N; i++) { const s = play({ code: 'A' + a + i, level: 4, attackers: [a] }, k); if (s.over?.won) { w++; T += s.t; } else s.over?.how === 'jewel' ? j++ : m++; } row += ` | ${k} ${(100 * w / N).toFixed(0)}% ${(T / (w || 1)).toFixed(0)}s j${j} m${m}`; } console.log(row); }
}
