// debrief.js: works out which moment mattered most in a finished run.
// It replays the run from its recorded orders, then lets a solid automated responder take over at many points in time.
// If things end much better when one order is added at a certain moment, that is the moment worth talking about.
(function (root) {
  'use strict';
  const S = root.Sim || require('./sim.js');

  // ---------- a solid responder. It only uses what a player could see on the screen ----------
  function pickAnswer(s) {
    const c = s.call, known = s.nodes.filter(n => n.inf && n.inf.known).length;
    if (c.id === 'online' || c.id === 'evidence') return 0; if (c.id === 'ransom' || c.id === 'plug') return 1; if (c.id === 'tip') return 0;
    if (c.id === 'press') return known > 5 || s.attackers.some(a => !a.gone && !a.ways.some(w => w.found)) ? 0 : 1;
    return s.queue.length > 1 || known > 5 ? 0 : 1;
  }
  function decide(s) {
    if (s.call) { S.answer(s, pickAnswer(s)); return true; }
    const has = (t, n) => s.jobs.some(j => j.node === n && (!t || j.tool === t)) || s.queue.some(q => q.node === n && (!t || q.tool === t));
    const act = (t, n) => { if (has(t, n) || S.refuse(s, t, n)) return false; S.order(s, t, n); return true; };
    for (const a of s.attackers) if (a.met && !a.seen && !a.gone && s.t >= a.wait) { const f = S.fits(a); if (f.length === 1) { S.identify(s, a.id, f[0]); return true; } }
    if (s.queue.length > 4) return false;
    const known = s.nodes.filter(n => n.inf && n.inf.known), A = n => s.attackers[n.inf.a], proof = s.deals.find(d => d.id === 'evidence'), study = n => !n.inf.traced && (proof || (!A(n).seen && A(n).clues.length < 2));
    const list = [
      () => known.filter(n => n.kind === 'jewel').some(n => act('isolate', n.id) || act('restore', n.id)),
      () => s.attackers.some(a => a.ways.some(w => w.found && w.open && act('patch', w.node))),
      () => known.filter(n => !n.iso && !n.inf.locked).filter(n => !has('restore', n.id)).sort((a, b) => a.cost - b.cost).some(n => act('isolate', n.id)),
      () => known.some(n => study(n) && act('scan', n.id)),
      () => known.filter(n => (n.iso || n.inf.locked) && !study(n) && !(proof && known.some(x => !x.inf.traced))).sort((a, b) => b.cost - a.cost).some(n => act('restore', n.id)),
      () => known.some(n => !n.inf.traced && act('scan', n.id)),
      () => s.nodes.filter(n => s.t - n.alert < 24 && s.t - n.checked > 10 && n.alert > n.checked).some(n => act('scan', n.id)),
      () => known.some(n => n.inf.traced && n.inf.from >= 0 && s.t - s.nodes[n.inf.from].checked > 40 && act('scan', n.inf.from)),
      () => s.nodes.filter(n => n.iso && !n.inf).some(n => act('connect', n.id)),
      () => s.nodes.filter(n => ['core', 'gateway', 'hub', 'login'].includes(n.kind) && s.t - n.checked > 30).sort((a, b) => a.checked - b.checked).slice(0, 1).some(n => act('scan', n.id)),
      () => known.length && s.near[known[0].id].some(m => act('patch', m))
    ];
    return list.some(f => f());
  }

  // A sensible setup for the automated players: watch the middle of the network and guard the way to the vault.
  function prepare(s) { const id = k => (s.nodes.find(n => n.kind === k) || {}).id; for (const [what, kind] of [['decoy', 'core'], ['sensor', 'gateway'], ['copy', 'core'], ['sensor', 'login'], ['copy', 'gateway']]) if (s.prep >= S.DEFENSE[what].cost && !S.canPlace(s, what, id(kind))) S.place(s, what, id(kind)); }

  // ---------- replaying ----------
  const copy = s => { const o = s.o, near = s.near, c = JSON.parse(JSON.stringify({ ...s, o: 0, near: 0, log: [], acts: [], trail: [] })); c.o = o; c.near = near; return c; };
  const redo = (s, a) => a.do === 'order' ? S.order(s, a.tool, a.node) : a.do === 'name' ? S.identify(s, a.id, a.type) : a.do === 'place' ? S.place(s, a.what, a.node) : a.do === 'use' ? S.use(s, a.what, a.node) : a.do === 'read' ? S.read(s, a.key, a.row) : s.call && S.answer(s, a.i);
  // Plays on from a saved moment: first an optional extra order, then the player's own next orders, then the responder.
  function playOn(mark, acts, span, extra, seed) {
    const s = copy(mark), n0 = s.n; if (seed) s.r = S.hash(s.r + ':' + seed); let k = 0, next = n0 + span; if (extra) redo(s, extra);
    for (let i = 0; i < 9000 && !s.over; i++) {
      while (k < acts.length && acts[k].n <= s.n && acts[k].n < n0 + span) { if (acts[k].do !== 'answer' || s.call) redo(s, acts[k]); k++; }
      if (s.call && (s.n >= n0 + span || !(k < acts.length && acts[k].do === 'answer' && acts[k].n < n0 + span))) decide(s);
      if (s.n >= next) { decide(s); next = s.n + 20; } if (s.n - n0 > 3500) break; S.tick(s);
    }
    return { won: !!(s.over && s.over.won), loss: s.over && s.over.won ? s.losses : s.budget };
  }
  const mean = (L, f) => L.reduce((c, x) => c + f(x), 0) / L.length;

  // Only moves with a visible reason count. A lucky guess is not a lesson.
  function reason(s, x) {
    if (x.do === 'name') return 'The evidence already left only one answer.'; const n = s.nodes[x.node], hit = n.inf && n.inf.known;
    if (x.tool === 'isolate') return hit && !n.iso ? 'It was infected and still connected.' : ''; if (x.tool === 'restore') return hit ? 'It was infected, and nobody was cleaning it.' : ''; if (x.tool === 'connect') return n.iso && !n.inf ? 'It was clean and cut off for nothing.' : '';
    if (x.tool === 'scan') return hit && !n.inf.traced ? 'It was infected, and you did not know yet where that came from.' : s.t - n.alert < S.ALERT && n.alert > n.checked ? 'It had just raised an alert.' : '';
    if (s.attackers.some(a => a.ways.some(w => w.node === x.node && w.found && w.open))) return 'You had already found this way in, and it was still open.';
    return s.nodes.some(m => { const f = m.inf; return f && f.known && !S.offline(m) && s.attackers[f.a].seen && ['ransom', 'worm'].includes(s.attackers[f.a].type) && s.near[m.id].includes(x.node); }) ? 'It was next in line, and patches stop this attacker.' : '';
  }

  // A generator, so the page can spread the work over many frames. The last value is the answer.
  function* analyse(s) {
    const r = S.create(s.o), acts = s.acts, marks = [], curve = [[0, r.nodes.filter(n => n.inf).length, 0]], every = Math.max(30, Math.ceil(s.n / 36)); let k = 0;
    while (r.n < s.n && !r.over) {
      if (r.n % every === 0 && !r.call) marks.push(copy(r));
      while (k < acts.length && acts[k].n <= r.n) redo(r, acts[k++]);
      if (r.call) break; S.tick(r); if (r.n % 10 === 0) curve.push([r.real, r.nodes.filter(n => n.inf).length, r.losses]); if (r.n % 200 === 0) yield null;
    }
    const same = Math.abs(r.losses - s.losses) < 1 && r.n === s.n; curve.push([s.real, s.nodes.filter(n => n.inf).length, s.losses]);
    const out = { same, curve, best: null }; if (!same) return out;
    const span = 60, rate = [];
    for (const m of marks) {                             // rough pass: how much did the next six seconds cost, compared with solid play?
      let gap = 0; for (let q = 1; q < 4; q++) { gap += playOn(m, acts.filter(a => a.n >= m.n), span, null, q).loss - playOn(m, [], 0, null, q).loss; yield null; } rate.push([gap / 3, m]);
    }
    // Second pass: try each good idea at the worst moments.
    const ideas = [], runs = function* (m, mine, x, from, to) { const L = []; for (let q = from; q < to; q++) { L.push(playOn(m, mine, span, x, q)); yield null; } return L; };
    for (const [, m] of rate.sort((a, b) => b[0] - a[0]).slice(0, 6)) {
      const c = copy(m); for (let i = 0; i < 5; i++) decide(c); const mine = acts.filter(a => a.n >= m.n), soon = x => mine.some(a => a.n < m.n + 25 && a.do === x.do && a.tool === x.tool && a.node === x.node && a.id === x.id) || [...m.jobs, ...m.queue].some(j => j.node === x.node && j.tool === x.tool);
      const list = c.acts.filter(x => x.do !== 'answer' && reason(m, x) && !soon(x)).slice(0, 4); if (!list.length) continue;
      const base = yield* runs(m, mine, null, 10, 15); for (const x of list) ideas.push({ m, mine, x, d: mean(base, z => z.loss) - mean(yield* runs(m, mine, x, 10, 15), z => z.loss) });
    }
    // Last pass: test the finalists again on fresh runs, so a lucky result does not count. Never claim more than the run really lost.
    const T = 16, real = s.over && s.over.won ? s.losses : s.budget;
    for (const { m, mine, x } of ideas.sort((a, b) => b.d - a.d).slice(0, 5)) {
      const base = yield* runs(m, mine, null, 100, 100 + T), alt = yield* runs(m, mine, x, 100, 100 + T), diff = base.map((b, i) => b.loss - alt[i].loss), avg = mean(diff, v => v), sd = Math.sqrt(mean(diff, v => (v - avg) ** 2) / (T - 1));
      const saved = Math.min(avg, real - mean(alt, z => z.loss)); if (saved < s.budget * .02 || avg < 2.2 * sd) continue;
      if (!out.best || saved > out.best.saved) out.best = { act: x, why: reason(m, x), t: m.real, saved, before: base.filter(z => z.won).length, after: alt.filter(z => z.won).length, tries: T, at: m };
    }
    return out;
  }

  root.Debrief = { decide, prepare, pickAnswer, analyse };
  if (typeof module !== 'undefined') module.exports = root.Debrief;
})(typeof window === 'undefined' ? globalThis : window);
