// game.js: the interface, the four modes, saving, sound, and the main loop.
{
  'use strict';
  const $ = q => document.querySelector(q), S = window.Sim, M = window.Map3D, root = document.documentElement, body = document.body;
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const Y = window.Story, D = window.Debrief, money = S.cash, clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // ---------- themes ----------
  const THEME = {
    terminal: { name: 'Terminal green', bg: '#020a06', main: '#33ff88', text: '#a2ecc0', ink: '#eafff2', iso: '#9fd0ff', warn: '#ffb02e' },
    amber: { name: 'Amber terminal', bg: '#0c0701', main: '#ffb000', text: '#f0cf94', ink: '#fff4dc', iso: '#9fd0ff', warn: '#fff3a6' },
    ice: { name: 'Ice blue', bg: '#030a16', main: '#56b8ff', text: '#b5d6f2', ink: '#f0f8ff', iso: '#d8c9ff', warn: '#ffc14d' },
    graphite: { name: 'Graphite', bg: '#0e0f10', main: '#e8eaec', text: '#c3c7ca', ink: '#ffffff', iso: '#8fc4ff', warn: '#ffc14d' },
    violet: { name: 'Violet', bg: '#0a0616', main: '#a98bff', text: '#cfc4f0', ink: '#f6f2ff', iso: '#6fe3ff', warn: '#ffc14d' },
    contrast: { name: 'High contrast', bg: '#000000', main: '#00ffc8', text: '#ffffff', ink: '#ffffff', iso: '#9fd0ff', warn: '#ffd23f' }
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), hex = c => '#' + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join(''), blend = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

  // ---------- saved data (this browser only) ----------
  const KEY = 'zerohour.v1', UI0 = { look: 'modern', gear: 'hardware', theme: 'terminal', accent: '', scan: 0, glow: 80, roll: false, flick: false, auto: true, view: 'city', shape: 'diamond', arcs: true, labels: 'smart', rotate: true, quality: 'high', text: 100, solid: 62, sound: true, vol: 40, hum: true, humVol: 30, stops: true, pace: 'calm', quick: true, calm: false, lock: false, panels: {} };
  let save = { ui: { ...UI0 }, credits: 0, up: {}, career: {}, endless: { best: 0, score: 0 }, daily: {}, notes: {}, habit: null, rival: { met: 0, beat: 0 }, own: {}, kit: [], open: null };
  try { const got = JSON.parse(localStorage.getItem(KEY)); if (got) { if (got.ui && !got.ui.look) for (const k of ['scan', 'roll', 'flick', 'solid', 'quality']) delete got.ui[k]; save = { ...save, ...got, ui: { ...UI0, ...got.ui } }; } } catch (e) { /* storage blocked or empty: play without saving */ }
  const current = run => !!(run && run.s && run.s.v === 4); if (!current(save.open)) save.open = null;      // a run from older rules cannot continue
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* not saved */ } };
  if (save.career.c3 && save.career.c3.won && !save.own.sweep) { save.own.sweep = 1; save.kit.push('sweep'); }           // earned before abilities existed
  const ui = save.ui, still = matchMedia('(prefers-reduced-motion:reduce)');

  // ---------- career ----------
  // calls: which business calls come up first. rival: which attacker is the one who learns, and how many habits it prepares for.
  const MISSION = [
    { id: 'c1', title: 'First call', sector: 'business', firm: 'Harbor & Pine', jewel: 'Client records', level: 1, attackers: ['ransom'], traits: [[]], speed: .8, slack: 1.3, coach: true, teach: true, brief: 'Someone in this small office opened a fake invoice. You will learn every tool on this one.' },
    { id: 'c2', seed: 'b', title: 'Copy machine', sector: 'business', firm: 'Larkfield Books', jewel: 'Payroll ledger', level: 2, attackers: ['worm'], calls: ['tip', 'online'], brief: 'Something is spreading through this bookshop, and nobody knows what it is. Work that out first, because the right tools depend on it.' },
    { id: 'c3', title: 'Nobody home', sector: 'business', firm: 'Oakhurst Legal', jewel: 'Contract archive', level: 3, attackers: ['intruder'], calls: ['evidence', 'press'], rival: 0, brief: 'No locked files and no loud alarm, just something odd on one machine. Someone wants the contract archive.' },
    { id: 'c4', seed: 'h', title: 'Night shift', sector: 'hospital', firm: 'Lakemoor General', jewel: 'Patient records', level: 4, attackers: ['ransom'], traits: [['backups']], calls: ['ransom', 'online'], brief: 'This one goes after the backup server first. If you lose it, every rebuild takes much longer.' },
    { id: 'c5', seed: 'c', title: 'Badge 4471', sector: 'hospital', firm: 'St. Alder Medical', jewel: 'Medication orders', level: 5, attackers: ['insider'], calls: ['online', 'evidence'], brief: 'Badge 4471 was used at 2 AM. Its owner says they were asleep. Either the badge was stolen or they are lying.' },
    { id: 'c6', seed: 'f', title: 'Two at once', sector: 'hospital', firm: 'Westbrook Children\'s', jewel: 'Imaging archive', level: 6, attackers: ['worm', 'intruder'], rival: 1, learn: 1, brief: 'The first one is loud on purpose. Something quieter is using it as cover.' },
    { id: 'c7', seed: 'g', title: 'Brownout', sector: 'power', firm: 'Copper Ridge Electric', jewel: 'Substation switching', level: 7, site: 'legacy', attackers: ['worm'], traits: [['fast']], brief: 'Some of this plant runs on systems too old to patch, and something fast has already found them.' },
    { id: 'c8', seed: 'd', title: 'Second door', sector: 'power', firm: 'Tidewater Grid', jewel: 'Turbine controls', level: 8, attackers: ['intruder'], traits: [['backdoor', 'deep']], speed: 1.12, slack: .92, rival: 0, learn: 1, brief: 'You will close the way in and think you are done. This attacker made two.' },
    { id: 'c9', seed: 'f', title: 'Inside job', sector: 'power', firm: 'Highmark Energy Co-op', jewel: 'Substation switching', level: 10, attackers: ['insider', 'ransom'], speed: .95, brief: 'Two attackers tonight, and at least one of them has help from inside the building.' },
    { id: 'c10', seed: 'f', title: 'Zero hour', sector: 'power', firm: 'Northline Power', jewel: 'Grid control', level: 12, attackers: ['ransom', 'worm', 'intruder', 'insider'], traits: [[], [], [], []], speed: .78, slack: 1.38, rival: 2, learn: 1, brief: 'Every kind of attacker is in the network at the same time. Keep the grid running.' }
  ];
  const ACT = { business: 'Small business', hospital: 'Hospital', power: 'Power company' };

  // Pace changes how fast attackers move and money drains. Your crews always work at the same speed.
  const PACE = { calm: ['Calm', 1, 'Time to read, think and plan'], steady: ['Steady', 1.35, 'A bit more pressure, 14% more points'], fast: ['Fast', 1.8, 'Attackers move almost twice as fast, 32% more points'] };

  // ---------- sound: everything is made here, there are no audio files ----------
  let audio = null, hissing = null, out = null;
  const speaker = () => { if (!out) { out = audio.createDynamicsCompressor(); out.threshold.value = -9; out.ratio.value = 12; out.connect(audio.destination); } return out; };      // keeps loud moments from distorting
  const env = (g, t, len, vol) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len); };
  const noise = () => { if (!hissing) { hissing = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate); const d = hissing.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const b = audio.createBufferSource(); b.buffer = hissing; b.loop = true; return b; };
  // f: pitch, at: start, len: seconds, type: wave or 'noise', vol: loudness, to: the pitch it glides to
  const tone = (f, at, len, type, vol, to) => {
    const g = audio.createGain(), t = audio.currentTime + at; env(g, t, len, vol * ui.vol / 100); g.connect(speaker()); let o, pitch;
    if (type === 'noise') { o = noise(); const b = audio.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 1.1; pitch = b.frequency; o.connect(b).connect(g); } else { o = audio.createOscillator(); o.type = type; pitch = o.frequency; o.connect(g); }
    pitch.setValueAtTime(f, t); if (to) pitch.exponentialRampToValueAtTime(to, t + len); o.start(t); o.stop(t + len + .02);
  };
  const TUNE = {
    bad: [[196, 0, .34, 'triangle', .3, 118], [140, .09, .42, 'triangle', .26, 88], [1400, 0, .12, 'noise', .1, 300]], warn: [[520, 0, .12, 'sine', .14]], good: [[523, 0, .12, 'sine', .15], [784, .08, .2, 'sine', .15]], done: [[660, 0, .06, 'sine', .1]], tap: [[330, 0, .04, 'sine', .08]], wrong: [[250, 0, .2, 'triangle', .16, 175]],
    scan: [[380, 0, 1.2, 'sine', .07, 1500], [3000, 0, 1.2, 'noise', .03, 900]], rise: [[70, 0, .8, 'sine', .16, 150]], isolate: [[130, 0, .26, 'sine', .5, 40], [2600, 0, .06, 'noise', .3], [800, .05, .22, 'noise', .12, 260]], connect: [[280, 0, .2, 'sine', .12, 560], [560, .12, .2, 'sine', .1]], patch: [[1800, 0, .04, 'noise', .2], [880, .05, .08, 'triangle', .13], [1175, .13, .16, 'triangle', .13]],
    restore: [[262, 0, .16, 'sine', .13], [330, .09, .16, 'sine', .13], [392, .18, .16, 'sine', .13], [523, .27, .42, 'sine', .14]], place: [[440, 0, .07, 'triangle', .14], [660, .06, .16, 'triangle', .12]], trap: [[660, 0, .1, 'sine', .16], [990, .07, .12, 'sine', .15], [1320, .15, .4, 'sine', .14]], sensor: [[1100, 0, .07, 'sine', .14], [1100, .13, .07, 'sine', .14], [196, .22, .3, 'triangle', .26, 118]],
    jewel: [0, .32, .64].flatMap(t => [[880, t, .15, 'triangle', .26], [622, t + .16, .15, 'triangle', .26]]), call: [0, .55].flatMap(t => [[440, t, .4, 'sine', .11], [480, t, .4, 'sine', .11]]),
    win: [[392, 0, .2, 'sine', .2], [523, .12, .2, 'sine', .2], [659, .24, .2, 'sine', .2], [784, .36, .5, 'sine', .2]], lose: [[220, 0, .4, 'triangle', .3], [175, .22, .45, 'triangle', .3], [131, .46, .8, 'triangle', .3]]
  };
  let lastTone = {};
  const play = n => { if (!ui.sound || !audio || !TUNE[n]) return; const t = performance.now(); if (t - (lastTone[n] || 0) < 350) return; lastTone[n] = t; for (const x of TUNE[n]) tone(...x); };
  // The server room: fans and a low hum. A slow heartbeat grows underneath as the danger does, and it all pulls back while the clock is stopped.
  let room = null;
  function air() {
    if (!audio) return; const s = R && R.s, live = !!s && !s.over && ['run', 'plan', 'read', 'hold', 'tune'].includes(phase), on = ui.sound && ui.hum && live && !document.hidden, t = audio.currentTime;
    if (!room) {
      if (!on) return; const gain = (v, to) => { const g = audio.createGain(); g.gain.value = v; g.connect(to); return g; }, filter = (type, f, to) => { const b = audio.createBiquadFilter(); b.type = type; b.frequency.value = f; b.connect(to); return b; }, osc = (f, type, to) => { const o = audio.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
      room = { all: gain(0, speaker()) }; const fan = noise(), hiss = noise(); fan.connect(filter('lowpass', 340, gain(.16, room.all))); hiss.playbackRate.value = .8; hiss.connect(filter('bandpass', 2300, gain(.014, room.all))); fan.start(); hiss.start(0, 1); osc(58, 'sine', gain(.13, room.all)); osc(116.6, 'sine', gain(.035, room.all));
      room.tense = gain(0, room.all); const beat = gain(.5, room.tense); room.tone = filter('lowpass', 160, beat); osc(55, 'sawtooth', room.tone); osc(55.7, 'sawtooth', room.tone); room.lfo = osc(.7, 'sine', gain(.5, beat.gain));
    }
    const hit = live && s.jewels.some(j => { const n = s.nodes[j]; return n.inf && n.inf.known && !n.iso; }), loose = live ? s.nodes.filter(n => n.inf && n.inf.known && !n.iso).length : 0, d = !live ? 0 : hit ? 1 : Math.min(.85, s.losses / s.budget * .65 + Math.min(.45, loose * .1)), run = phase === 'run';
    room.all.gain.setTargetAtTime(on ? ui.humVol / 100 * (run ? 1 : .45) : 0, t, run ? .5 : .3); room.tense.gain.setTargetAtTime(run ? .04 + d * d * .6 : d * .06, t, .9); room.lfo.frequency.setTargetAtTime(.7 + d * 1.9, t, .8); room.tone.frequency.setTargetAtTime(150 + d * 480, t, .8);
  }
  addEventListener('pointerdown', () => { if (!audio) try { audio = new AudioContext(); } catch (e) { /* no sound */ } audio && audio.state === 'suspended' && audio.resume(); }, true); document.addEventListener('visibilitychange', () => air());

  // ---------- game state ----------
  let jobs = new WeakSet(), docFrom = 'run', phase = 'menu', R = null, sel = -1, known = new Set(), logged = 0, done = 0, tab = 'pMachine', compact = false, back = null;
  const GEAR = { hardware: ['Realistic hardware', 'Hardware'], glass: ['Glass holograms', 'Glass'], retro: ['Plain blocks', 'Blocks'] };                          // how machines are drawn
  const STYLE = { modern: ['Modern console', { scan: 0, roll: false, flick: false, gear: 'hardware', solid: 62 }], retro: ['Old terminal', { scan: 25, roll: true, flick: false, gear: 'retro', solid: 86 }] };
  const LOOK = { city: ['Server city', 'City'], stars: ['Constellation', 'Stars'], stack: ['Stacked floors', 'Floors'] };      // the three map views: full name, short name
  const go = p => { phase = p; body.dataset.phase = p; };
  const set = (el, html) => {                            // redraw only when something changed, and keep keyboard focus where it was
    if (el._h === html) return; const a = document.activeElement, k = el.contains(a) && a.dataset.k; el._h = html; el.innerHTML = html; if (k) el.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  };
  const say = t => $('#live').textContent = t;
  const ICON = { scan: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5M10.5 7.6v5.8M7.6 10.5h5.8"/>', isolate: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 7.8 7.5 9.5 4.4-1.7 7.5-4.9 7.5-9.5V6z"/><path d="m9 9 6 6m0-6-6 6"/>', connect: '<path d="M9.5 14.5 14.5 9.5M8 11l-2.6 2.6a3.7 3.7 0 0 0 5.2 5.2L13 16.2M16 13l2.6-2.6a3.7 3.7 0 0 0-5.2-5.2L11 7.8"/>', patch: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 7.8 7.5 9.5 4.4-1.7 7.5-4.9 7.5-9.5V6z"/><path d="m8.6 11.8 2.5 2.5 4.4-4.7"/>', restore: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4h4"/><path d="M12 8.5V12l2.6 1.8"/>' };
  for (const [k, d] of Object.entries(window.Gear.ICON)) ICON[k] = `<path d="${d}"/>`;
  const icon = t => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[t]}</svg>`;

  // ---------- panels ----------
  const PANEL = { pMachine: 'Selected machine', pThreat: 'Attackers', pFeed: 'Event log', pCrew: 'Crews', pList: 'All machines' }, SHORT = { pMachine: 'Machine', pThreat: 'Attackers', pFeed: 'Log', pCrew: 'Crews', pList: 'All' };
  for (const id in PANEL) $('#' + id).innerHTML = `<header><h2 tabindex="0" title="Drag to move. With the keyboard, arrow keys move it and Shift with arrows resizes it.">${PANEL[id]}</h2><button data-min aria-label="Fold ${PANEL[id]}">Fold</button><button data-off aria-label="Hide ${PANEL[id]}">Hide</button></header><div class="body"></div><div class="grip"></div>`;
  set($('#tabs'), Object.keys(PANEL).map(id => `<button data-tab="${id}" data-k="${id}">${SHORT[id]}</button>`).join(''));
  function spot(id) {
    const w = innerWidth, h = innerHeight, top = $('#bar').offsetHeight + 12, A = h - top - 20, L = Math.min(340, w * .27), g = { pThreat: [12, top, L, A * .56], pFeed: [12, top + A * .56 + 8, L, A * .44], pMachine: [w - L - 12, top, L, A * .66], pCrew: [w - L - 12, top + A * .66 + 8, L, A * .34], pList: [L + 22, top + 48, 300, A * .6] }[id];
    return { x: g[0], y: g[1], w: g[2], h: g[3], off: id === 'pList', ...(ui.panels[id] || {}) };
  }
  function arrange() {
    compact = innerWidth < 980 || innerHeight < 540; body.classList.toggle('compact', compact); body.classList.toggle('wide', compact && innerWidth > innerHeight * 1.3); body.classList.toggle('locked', ui.lock);
    const bar = $('#bar').offsetHeight; if (bar) root.style.setProperty('--bar', bar + 'px');
    for (const id in PANEL) {
      const el = $('#' + id), g = spot(id); el.classList.toggle('show', tab === id); el.classList.toggle('min', !!g.min); el.querySelector('[data-min]').textContent = g.min ? 'Open' : 'Fold';
      if (compact) { el.hidden = false; el.style.cssText = ''; continue; }
      const w = Math.min(Math.max(220, g.w), innerWidth - 24), h = Math.min(Math.max(120, g.h), innerHeight - 80); el.hidden = !!g.off; el.style.cssText = `left:${Math.min(Math.max(0, g.x), innerWidth - Math.min(w, 120))}px;top:${Math.min(Math.max($('#bar').offsetHeight, g.y), innerHeight - 44)}px;width:${w}px;height:${h}px;z-index:${front[id] || 0}`;
    }
    for (const b of $('#tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === tab);
    // tell the map how much room the panels leave, so the network is centered in the free space
    let l = 0, r = 0; if (!compact && phase === 'menu') l = $('#menu').offsetWidth - 20; else if (!compact && phase === 'end') r = 500; else if (!compact) for (const id in PANEL) { const el = $('#' + id); if (el.hidden || spot(id).min) continue; const a = el.offsetLeft, b = a + el.offsetWidth, mid = (a + b) / 2; if (mid < innerWidth * .3) l = Math.max(l, b); else if (mid > innerWidth * .7) r = Math.max(r, innerWidth - a); }
    if (!compact && !$('#ui').hidden) r = Math.max(r, $('#ui').offsetWidth); l = Math.min(l, innerWidth * .42); r = Math.min(r, innerWidth * .42); M.insets(l, r, compact && phase === 'end' ? $('#sheet').offsetHeight : newsH, compact || phase === 'menu' || phase === 'end' ? 0 : $('#bar').offsetHeight);
    const w = Math.max(300, Math.min(700, innerWidth - l - r - 24)); $('#gear').style.cssText = compact ? '' : `left:${Math.round(l + 14)}px`; $('#news').style.cssText = compact ? '' : `left:${Math.round(l + (innerWidth - l - r - w) / 2)}px;width:${w}px;z-index:${front.news || 0}`;
  }
  let newsH = 0;                                          // room the news box takes below the map
  const front = {}; let frontN = 1;                       // the panel touched last sits on top
  const edit = (id, o) => { const g = spot(id); ui.panels[id] = { x: g.x, y: g.y, w: g.w, h: g.h, off: g.off, min: g.min, ...o }; arrange(); };
  $('#desk').addEventListener('pointerdown', e => {
    const p = e.target.closest('.panel'); if (!p || compact) return; p.style.zIndex = front[p.id] = ++frontN; const head = e.target.closest('header'), grip = e.target.closest('.grip'); if (ui.lock || e.target.closest('button') || !(head || grip)) return;
    e.preventDefault(); const g = spot(p.id), x0 = e.clientX, y0 = e.clientY, top = $('#bar').offsetHeight;
    const near = (v, t) => Math.abs(v - t) < 12 ? t : v, move = m => { const dx = m.clientX - x0, dy = m.clientY - y0; edit(p.id, head ? { x: near(near(g.x + dx, 12), innerWidth - g.w - 12), y: near(near(Math.max(top, g.y + dy), top + 12), innerHeight - g.h - 12) } : { w: g.w + dx, h: g.h + dy, min: false }); }, end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); keep(); };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });
  $('#desk').addEventListener('keydown', e => { const h = e.target.closest('.panel>header h2'), d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (!h || !d || ui.lock) return; e.preventDefault(); e.stopPropagation(); const id = h.closest('.panel').id, g = spot(id); edit(id, e.shiftKey ? { w: g.w + d[0], h: g.h + d[1] } : { x: g.x + d[0], y: g.y + d[1] }); keep(); });

  // ---------- applying the interface settings ----------
  function applyUI() {
    const t = { ...THEME[ui.theme] || THEME.terminal }; if (/^#[0-9a-f]{6}$/i.test(ui.accent)) { t.main = ui.accent; t.text = blend(t.text, ui.accent, .3); }
    const line = blend(t.bg, t.main, .42), good = blend(t.main, '#ffffff', .62), dim = blend(t.text, t.bg, .22);
    for (const [k, v] of Object.entries({ bg: t.bg, main: t.main, text: t.text, ink: t.ink, line, dim, iso: t.iso, warn: t.warn, panel: t.bg + 'ea', scan: ui.scan / 100, solid: ui.solid + '%', size: 16 * ui.text / 100 + 'px' })) root.style.setProperty('--' + k, v);
    const calm = ui.calm || still.matches; body.classList.toggle('roll', ui.roll && !calm); body.classList.toggle('flick', ui.flick && !calm); body.classList.toggle('calm', calm); body.classList.toggle('modern', ui.look !== 'retro'); body.classList.toggle('plain', ui.quality === 'fast');
    M.theme({ bg: rgb(t.bg), main: rgb(t.main), dim: rgb(line), bad: rgb('#ff4545'), warn: rgb(t.warn), iso: rgb(t.iso), good: rgb(good), css: { bg: t.bg, dim: line, plate: t.bg + 'd9', ink: t.ink, text: t.text } });
    M.options({ glow: ui.glow / 100, scan: 0, quality: ui.quality, auto: ui.auto, gear: GEAR[ui.gear] ? ui.gear : 'hardware', face: ui.look === 'retro' ? 'mono' : 'sans', labels: ui.labels, shape: ui.shape, arcs: ui.arcs, rotate: ui.rotate, calm, text: ui.text / 100 });
    if (!LOOK[ui.view]) ui.view = 'city'; M.view(ui.view); for (const b of document.querySelectorAll('.two [data-view]')) b.setAttribute('aria-pressed', b.dataset.view === ui.view); $('#gear').hidden = !M.is3d; set($('#gear'), ['hardware', 'glass'].map(k => `<button data-gear="${k}" data-k="${k}" aria-pressed="${ui.gear === k}">${GEAR[k][1]}</button>`).join('')); $('#vNext').textContent = 'View: ' + LOOK[ui.view][1]; $('#vNext').setAttribute('aria-label', `Map view: ${LOOK[ui.view][0]}. Press for the next one.`); arrange();
  }

  // ---------- drawing the panels ----------
  const wayAt = (s, id) => s.attackers.flatMap(a => a.ways).find(w => w.node === id && w.found);
  function status(s, n) {
    const f = n.inf && n.inf.known ? n.inf : null;
    if (n.busy === 'restore') return ['Rebuilding', 'good', 4]; if (f && n.iso) return ['Infected, isolated', 'bad', 7]; if (f && f.locked) return ['Locked by ransomware', 'bad', 8]; if (f) return ['Infected', 'bad', 9];
    if (n.iso) return ['Isolated', 'iso', 5]; if (s.t - n.alert < S.ALERT && n.alert > n.checked) return ['Alert', 'warn', 6]; const w = wayAt(s, n.id); if (w && w.open) return ['Way in is open', 'bad', 7]; return [n.patched ? 'Online, patched' : 'Online', '', 0];
  }
  function tools(s, id) {
    const n = s.nodes[id], w = wayAt(s, id); return ['scan', n.iso ? 'connect' : 'isolate', 'patch', 'restore'].map((t, i) => {
      const job = s.jobs.some(j => j.node === id && j.tool === t), wait = s.queue.some(q => q.node === id && q.tool === t), no = job || wait ? '' : S.refuse(s, t, id);
      return { t, key: i + 1, job, wait, no, name: t === 'patch' && w && w.open ? 'Close way in' : S.TOOL[t].name, note: job ? 'Working on it' : wait ? 'Waiting. Press to cancel' : no || (t === 'patch' && w && w.open ? w.fix : t === 'restore' && s.deals.some(d => d.id === 'evidence') ? 'Breaks your promise to Legal' : `${S.duration(s, t, id).toFixed(1)} seconds`) };
    });
  }
  const kitKeys = s => Object.keys(s.kit);
  function kitBox(s) {
    const K = kitKeys(s); if (!K.length) return ''; const n = s.nodes[sel], L = S.members(s, S.area(n)), where = S.areaName(s, S.area(n)); return `<div class="kit"><p class="note">Abilities, once per incident</p><div class="tools">${K.map((k, i) => { const no = !s.begun ? 'Ready once the clock runs' : S.canUse(s, k, sel); return `<button data-use="${k}" data-k="u${k}" ${no ? 'disabled' : ''} title="${esc(S.ABILITY[k].about)}">${icon(k)}<span><kbd>${5 + i}</kbd> ${S.ABILITY[k].name}</span><small>${esc(no || (k === 'sweep' || k === 'cutoff' ? `${where}, ${L.length} machines` : k === 'trip' ? 'Arm it on this machine' : 'Clean and online at once'))}</small></button>`; }).join('')}</div></div>`;
  }
  function drawMachine(s) {
    const el = $('#pMachine .body'); if (sel < 0) return set(el, `<p>Pick a machine on the map to see it here and work on it.</p>${compact ? '' : `<p class="note">Keys: 1 scan, 2 isolate, 3 patch, 4 rebuild${kitKeys(s).length ? ', 5 and up for abilities' : ''}. N jumps to the next problem. T asks for a hint. Space uses a planning pause.</p>`}`);
    const n = s.nodes[sel], [st, cl] = status(s, n), from = n.inf && n.inf.known && n.inf.traced ? n.inf.from : -2, w = wayAt(s, sel);
    set(el, `<div><h3>${esc(n.name)}</h3><p class="note">${S.KIND[n.kind].name}${n.group ? ', ' + esc(s.depts.find(d => d[1] === n.group)[0]) : ''}</p></div><p class="${cl}"><b class="${cl}">${st}</b>${placed(s, sel)}</p>
      <div class="tools">${tools(s, sel).map(t => `<button data-tool="${t.t}" data-k="t${t.key}" ${t.no || t.job ? 'disabled' : ''} class="${t.wait ? 'go' : ''}">${icon(t.t)}<span><kbd>${t.key}</kbd> ${t.name}</span><small>${esc(t.note)}</small></button>`).join('')}</div>${kitBox(s)}
      <dl>${n.inf && n.inf.known && s.attackers.length > 1 ? `<dt>Attacker</dt><dd>${esc(S.foe(s, s.attackers[n.inf.a]))}</dd>` : ''}<dt>Offline cost</dt><dd>${money(n.cost)} a second</dd>${n.inf && n.inf.known ? `<dt>Can spread to</dt><dd class="warn">${S.offline(n) ? 'Nothing while it is cut off' : names(s, S.atRisk(s, sel)) || 'Nothing right now'}</dd>` : ''}<dt>Protection</dt><dd>${n.patched ? 'Patched' : n.legacy ? 'Too old to patch' : 'Not patched'}</dd>${w ? `<dt>Way in</dt><dd>${esc(w.why)}${w.open ? '' : ' (closed)'}</dd>` : ''}${from >= 0 ? `<dt>Infected by</dt><dd>${esc(s.nodes[from].name)}</dd>` : from === -1 ? '<dt>Infected by</dt><dd>It started here</dd>' : ''}</dl>
      <div><p class="note">Connected to</p><div class="chips">${s.near[sel].map(m => `<button data-node="${m}" data-k="c${m}" class="${status(s, s.nodes[m])[1]}">${esc(s.nodes[m].name)}</button>`).join('')}</div></div>`);
  }
  const names = (s, ids, max = 4) => ids.slice(0, max).map(i => esc(s.nodes[i].name)).join(', ') + (ids.length > max ? ` and ${ids.length - max} more` : '');
  // Evidence board: what the scans found, and the four kinds of attacker to choose from.
  function proof(s, a) {
    if (a.gone) return ''; const p = R.pick && R.pick[a.id], list = S.papers(s).filter(x => x.a === a.id).map(x => `<button class="doc ${x.doc.read ? '' : 'new'}" data-doc="${x.key}" data-k="d${x.key}">${icon('doc')}<b>${x.doc.kind}${x.doc.node >= 0 ? ` <span class="dim">${esc(s.nodes[x.doc.node].name)}</span>` : ''}</b><small>${x.doc.read ? esc(x.doc.find) : x.way ? 'How they got in. Not read yet' : 'Not read yet'}</small></button>`).join('');
    if (a.seen) return list ? `<div class="proof"><b>Evidence</b>${list}</div>` : ''; if (!a.met) return '';
    const wait = Math.ceil((a.wait - s.t) / (s.pace || 1));
    return `<div class="proof"><b>Evidence</b>${list || '<p class="note">None yet. Scan an infected machine.</p>'}<b>What is it?</b><div class="types">${Object.keys(S.ATTACK).map(t => `<button data-pick="${a.id}" data-type="${t}" data-k="p${a.id}${t}" aria-pressed="${p === t}" ${a.not.includes(t) ? 'disabled' : ''}>${S.ATTACK[t].name}</button>`).join('')}</div>
      ${p ? `<p class="note">${Y.SIGN[p]}</p><button class="go" data-name="${a.id}" data-k="n${a.id}" ${wait > 0 ? 'disabled' : ''}>${wait > 0 ? 'Your team is recovering' : `Name it: ${S.ATTACK[p].name}`}</button><p class="note">Right: rebuilds a third faster. Wrong: lose ${money(S.wrongCost(s))}.</p>` : '<p class="note">Pick one to see the signs it leaves.</p>'}</div>`;
  }
  function drawThreat(s) {
    set($('#pThreat .body'), s.attackers.map(a => {
      const hits = s.nodes.filter(n => n.inf && n.inf.known && n.inf.a === a.id).length, ways = a.ways.filter(w => w.found), closed = a.ways.filter(w => !w.open).length;
      return `<div class="foe ${a.gone ? 'gone' : ''}"><h3 class="${a.gone ? 'good' : 'bad'}">${esc(S.foe(s, a))}</h3><small>${a.gone ? 'Out of the network.' : a.seen ? `<b>${S.ATTACK[a.type].name}.</b> ${S.ATTACK[a.type].about}` : a.met ? (a.clues.length ? '' : 'Name it to see how it moves and to rebuild faster.') : 'Not found yet. Scan machines that behave strangely.'}</small>${proof(s, a)}
        ${a.gone ? '' : `<dl><dt>Known infected</dt><dd>${hits}</dd><dt>Way in</dt><dd>${ways.length ? ways.map(w => `${esc(s.nodes[w.node].name)}, ${w.open ? '<span class="bad">open</span>' : '<span class="good">closed</span>'}`).join('<br>') : 'Not found yet'}</dd>${a.seen && a.traits.length ? `<dt>Habit</dt><dd>${a.traits.map(t => S.TRAIT[t]).join('<br>')}</dd>` : ''}</dl>${a.seen ? `<div class="next"><span>${S.ATTACK[a.type].loud ? 'Next spread' : 'Next step'}</span><i data-next="${a.id}"></i></div>` : ''}${closed && closed === ways.length && !hits ? '<small class="warn">Still inside. Something is hidden, or there is another way in.</small>' : ''}`}</div>`;
    }).join('') + (s.site ? `<p class="note">${S.SITE[s.site]}.</p>` : ''));
    for (const a of s.attackers) { const i = $(`#pThreat [data-next="${a.id}"]`); i && i.style.setProperty('--p', Math.min(100, Math.max(0, (s.t - (a.since || 0)) / (a.next - (a.since || 0)) * 100)) + '%'); }
  }
  function drawCrew(s) {
    const J = s.jobs, free = s.crews - J.length;
    set($('#pCrew .body'), J.map(j => `<div class="job"><span>${S.TOOL[j.tool].name} ${j.node < 0 ? 'a witness' : esc(s.nodes[j.node].name)}</span><span></span><i data-j="${j.tool}${j.node}"></i></div>`).join('') + (free > 0 ? `<p class="note">${many(free, 'crew')} ready.</p>` : '') + (s.queue.length ? `<p class="note">Waiting</p>` + s.queue.map(q => `<div class="job"><span>${S.TOOL[q.tool].name} ${esc(s.nodes[q.node].name)}</span><button data-cancel="${q.tool}" data-at="${q.node}" data-k="q${q.tool}${q.node}">Cancel</button></div>`).join('') : ''));
    for (const j of J) { const i = $(`#pCrew [data-j="${j.tool}${j.node}"]`); i && i.style.setProperty('--p', Math.min(100, j.t / j.time * 100) + '%'); }
  }
  const drawFeed = s => set($('#pFeed .body'), `<ol id="feed" role="log">${s.log.slice(-60).reverse().map(l => `<li class="${l.tone === 'info' ? '' : l.tone}">${l.node === undefined ? '' : `<button data-node="${l.node}">`}<time>${clock(l.t)}</time> ${esc(l.text)}${l.node === undefined ? '' : '</button>'}</li>`).join('')}</ol>`);
  const drawList = s => set($('#pList .body'), `<div class="rows">${s.nodes.map(n => [n, status(s, n)]).sort((a, b) => b[1][2] - a[1][2] || b[0].cost - a[0].cost).map(([n, st]) => `<button data-node="${n.id}" data-k="r${n.id}" aria-current="${n.id === sel}"><b>${esc(n.name)}</b><span class="${st[1]}">${st[0]}</span></button>`).join('')}</div>`);
  function advice(s) {
    if (s.call) return `A solid responder would answer: ${s.call.opts[D.pickAnswer(s)][0]}.`;
    if (!s.begun && s.prep) { const at = k => s.nodes.find(n => n.kind === k), c = at('core'), g = at('gateway'); if (s.prep > 1 && !c.def.decoy) return `Put a decoy on ${c.name}. Most paths to the vault run through it.`; const f = [g, at('login'), c].find(n => !n.def.sensor); if (f) return `Put a sensor on ${f.name}, so you hear about it the moment it is infected.`; } const K = s.nodes.filter(n => n.inf && n.inf.known), busy = n => n.busy || s.queue.some(q => q.node === n.id), j = K.find(n => n.kind === 'jewel' && !n.iso && !busy(n)); if (j) return `The crown jewels are under attack. Isolate ${j.name} now.`;
    const w = s.attackers.flatMap(a => a.ways).find(w => w.found && w.open && !busy(s.nodes[w.node])); if (w) return `You found a way in. Patch ${s.nodes[w.node].name} to close it.`;
    const sure = s.attackers.find(a => a.met && !a.seen && !a.gone && a.clues.some(c => c.read) && S.fits(a, true).length === 1 && s.t >= a.wait); if (sure) return `The evidence only fits one kind: ${S.ATTACK[S.fits(sure, true)[0]].name}. Name it in the Attackers panel.`;
    const page = S.papers(s).find(p => !p.way && !p.doc.read && !s.attackers[p.a].seen), run = K.find(n => !n.iso && !n.inf.locked && !busy(n)); if (run) return `${run.name} is infected and can spread. Isolate it.`;
    if (page) return `You have evidence you have not read: ${page.doc.kind.toLowerCase()}. Open it in the Attackers panel.`;
    const odd = s.nodes.find(n => s.t - n.alert < S.ALERT && n.alert > n.checked && !busy(n)); if (odd) return `Something is wrong on ${odd.name}. Scan it.`;
    const half = s.attackers.find(a => a.met && !a.seen && a.clues.length === 1), x2 = half && K.find(n => n.inf.a === half.id && !n.inf.traced && !busy(n)); if (x2) return `What you read fits ${S.fits(half).map(t => S.ATTACK[t].name.toLowerCase()).join(' or ')}. Scan ${x2.name} for another one.`;
    const open = s.attackers.some(a => !a.gone && !a.ways.every(w => w.found && !w.open)), tr = open && K.find(n => !n.inf.traced && !busy(n)); if (tr) return `Scan ${tr.name} to see where its infection came from.`;
    const up = open && K.find(n => n.inf.traced && n.inf.from >= 0 && !(s.nodes[n.inf.from].inf && s.nodes[n.inf.from].inf.traced) && s.t - s.nodes[n.inf.from].checked > 40 && !busy(s.nodes[n.inf.from])); if (up) return `The trail leads to ${s.nodes[up.inf.from].name}. Scan it.`;
    const fix = K.find(n => !busy(n)); if (fix) return `Rebuild ${fix.name} to remove the infection.`;
    const cut = s.nodes.find(n => n.iso && !busy(n)); if (cut) return `${cut.name} looks clean. Reconnect it to stop losing money.`;
    return s.jobs.length ? '' : 'Someone is still inside. Scan the switches and servers to find them.';
  }
  function paint() {
    const s = R.s, left = s.budget - s.losses, k = s.losses / s.budget, m = $('.meter'), J = s.jewels.map(i => s.nodes[i]), hit = J.find(n => n.inf && n.inf.known && !n.iso);
    set($('#firm'), esc(s.firm)); set($('#case'), esc(R.label)); $('#clock').textContent = clock(s.real || 0); $('#rate').textContent = `-${money(S.lossRate(s) * (s.pace || 1))}/s`; $('#lossText').textContent = `Lost ${money(s.losses)} of ${money(s.budget)}`; $('#lossBar').style.width = Math.min(100, k * 100) + '%'; m.className = 'meter' + (k > .8 ? ' crit' : k > .55 ? ' hot' : '');
    const jw = $('#jewel'); jw.textContent = hit ? `Stolen in ${Math.max(0, Math.ceil((s.hold - s.breach) / (s.pace || 1)))}s` : J.every(n => n.iso) ? 'Cut off' : 'Safe'; jw.className = hit ? 'bad' : ''; body.classList.toggle('alarm', !!hit);
    const p = $('#plan'), n = s.pauses - s.pausesUsed; p.textContent = phase === 'plan' ? STOP[R.stop.kind] + (R.stop.kind !== 'call' ? '' : compact ? ' below' : ' the call') : compact ? `Plan (${n})` : `Plan (${n} left)`; p.className = phase === 'plan' && R.stop.kind === 'call' ? '' : 'go'; p.disabled = phase === 'plan' ? R.stop.kind === 'call' : n < 1;
    drawStrip(s); drawNews(s);
    drawMachine(s); drawThreat(s); drawCrew(s); drawFeed(s); drawList(s); drawQuick(s); coach();
  }
  // The strip under the top bar: open promises, and a hint once the player asks for one.
  const promise = (s, d) => { const t = clock(Math.max(0, (d.due - s.t) / (s.pace || 1))); return d.id === 'online' ? `${s.nodes[d.node].name} must be online in ${t}` : d.id === 'press' ? `The story breaks in ${t}` : `Legal: scan ${d.need - d.got} more before any rebuild`; };
  function drawStrip(s) {
    body.classList.toggle('coached', R.coach !== undefined); if (R.hint && R.hint !== advice(s)) R.hint = ''; const t = [...s.deals.map(d => promise(s, d)), R.hint].filter(Boolean).join('. '), el = $('#advice span'); if (el.textContent !== t) el.textContent = t;
  }
  function hint() { const s = R && R.s; if (!s || (phase !== 'run' && phase !== 'plan') || R.coach !== undefined) return; const t = advice(s) || 'Your crews are on it. Wait for them to finish.'; if (R.hint !== t) { s.hints++; R.hint = t; play('tap'); say(t); } paint(); }
  function drawQuick(s) { const q = $('#quick'), on = ui.quick && sel >= 0 && (phase === 'run' || phase === 'plan') && !(compact && tab === 'pMachine'); q.hidden = !on; if (on) set(q, tools(s, sel).filter(t => !t.no).map(t => `<button data-tool="${t.t}" data-k="k${t.key}" class="${t.job || t.wait ? 'on' : ''}" title="${esc(t.note)}">${icon(t.t)}<kbd>${t.key}</kbd> ${t.name}</button>`).join('')); }
  function moveQuick() { const q = $('#quick'); if (q.hidden || sel < 0) return; const p = M.positions[sel]; if (!p) return; const at = M.project([p.at[0], p.base, p.at[2]]); if (!at) return; const st = $('#stage'), w = q.offsetWidth / 2 + 6, i = M.inset; q.style.left = Math.min(st.clientWidth - w - i.r, Math.max(w + i.l, at[0])) + 'px'; q.style.top = Math.min(st.clientHeight - q.offsetHeight - 8, at[1] + 16) + 'px'; }

  // ---------- the guided first mission ----------
  const STEPS = [
    { text: () => `This is the company network. ${compact ? 'Drag with one finger to turn it and pinch to zoom.' : 'Drag to turn it and scroll to zoom.'} The red machine is infected. Time is stopped while you look around.`, next: 'Got it', speed: 0 },
    { text: s => `${compact ? 'Tap' : 'Click'} ${s.nodes[R.lead].name}, the red machine.`, ok: () => sel === R.lead, speed: 0 },
    { text: () => `Isolate it, so the infection cannot spread from it. ${compact ? 'Use the button under the machine.' : 'Press 2, or use the button under the machine.'}`, ok: s => s.nodes[R.lead].iso || s.nodes[R.lead].busy === 'isolate', speed: 0 },
    { text: () => 'Now scan it. A scan checks the machine and its neighbors, and shows where this infection came from.', ok: s => s.nodes[R.lead].inf?.traced || !s.nodes[R.lead].inf, speed: 1 },
    { text: s => `The scan brought back a document: ${s.attackers[0].clues[0].kind.toLowerCase()}. One line in it does not belong. Open it and point at that line. The clock waits while you read.`, next: 'Open it', open: 'c0.0', ok: s => !s.attackers[0].clues.length || !!s.attackers[0].clues[0].read, speed: 0 },
    { text: () => 'It did not start here. Follow the red line back and scan the machine it points to. Keep going until you find the way in.', ok: s => s.attackers[0].ways[0].found, speed: 1 },
    { text: s => `Now name the attacker. ${compact ? 'Open the Attackers tab' : 'In the Attackers panel'}, open the documents you have not read, pick the kind that fits all of them, then press Name it. The right name makes rebuilds a third faster, and a wrong one costs money.`, ok: s => s.attackers[0].seen || s.attackers[0].clues.length < 2, speed: 0 },
    { text: s => `${s.nodes[s.attackers[0].ways[0].node].name} is where the attacker got in. Use Close way in on it.`, ok: s => !s.attackers[0].ways[0].open, speed: 1 },
    { text: () => 'Last job: rebuild every infected machine. A rebuilt machine comes back online clean and patched. Anything still isolated can be reconnected with key 2.', ok: s => s.over, speed: 1 }
  ];
  function coach() { const c = $('#coach'), on = R && R.coach !== undefined && (phase === 'run' || phase === 'plan') && R.coach < STEPS.length; c.hidden = !on; if (!on) return; const st = STEPS[R.coach]; if (st.ok && st.ok(R.s)) { R.coach++; play('good'); return coach(); } set(c, `<p role="status">${esc(st.text(R.s))}</p>${st.next ? `<button class="go" ${st.open ? `data-doc="${st.open}"` : 'data-coach'} data-k="coach">${st.next}</button>` : ''}`); }

  // ---------- giving orders ----------
  function choose(id, jump) { sel = id; M.select(id); if (id >= 0) { play('tap'); if (jump) M.focus(id); if (compact && tab !== 'pMachine') { tab = 'pMachine'; arrange(); } } if (R && R.s) paint(); }
  function order(tool, id = sel) {
    if (!R || id < 0 || (phase !== 'run' && phase !== 'plan')) return; const n = R.s.nodes[id]; if (tool === 'isolate' && n.iso) tool = 'connect';
    const no = S.order(R.s, tool, id); if (no && no !== 'removed') say(no); else play('tap'); paint();
  }
  function put(what) { if (!R || phase !== 'plan' || sel < 0) return; const s = R.s, had = what === 'wall' ? s.walls.includes(S.area(s.nodes[sel])) : s.nodes[sel].def[what], no = S.place(s, what, sel); if (no) say(no); else { play(had ? 'tap' : 'place'); if (!had) M.ring(sel, 'good', 2.4); say(`${S.DEFENSE[what].name} ${had ? 'removed' : 'placed'}. ${many(s.prep, 'setup point')} left.`); } R.hint = ''; paint(); }
  function use(what) {
    if (!R || (phase !== 'run' && phase !== 'plan') || R.s.call) return; const s = R.s, no = !s.begun ? 'Abilities work once the clock runs.' : S.use(s, what, sel); if (no) { say(no); return paint(); }
    play(what === 'cutoff' ? 'isolate' : what === 'snap' ? 'restore' : what === 'sweep' ? 'scan' : 'place'); if (what === 'sweep' || what === 'cutoff') for (const n of S.members(s, S.area(s.nodes[sel]))) M.ring(n.id, what === 'sweep' ? 'good' : 'iso', 3); watch(); paint();
  }

  // ---------- reading evidence: a document with a line that does not belong. The clock waits ----------
  function openDoc(key) { if (phase !== 'read') { if (phase !== 'run' && phase !== 'plan') return; docFrom = phase; go('read'); } R.doc = key; $('#desk').inert = $('#bar').inert = true; $('#doc').hidden = false; $('#doc')._h = ''; paint(); drawDoc(); $('#doc').scrollTop = 0; ($('#doc [data-row]:not(:disabled)') || $('#doc .go'))?.focus({ preventScroll: true }); }
  function shutDoc() { $('#doc').hidden = true; $('#desk').inert = $('#bar').inert = false; if (R) R.doc = ''; }
  function closeDoc() { shutDoc(); if (phase === 'read') { go(docFrom); arrange(); paint(); $('#news button.go')?.focus({ preventScroll: true }); } }
  function point(row) { if (phase !== 'read') return; const p = S.papers(R.s).find(x => x.key === R.doc), was = p && p.doc.read, got = S.read(R.s, R.doc, row); if (!got || was) return; play(got === 'right' ? 'good' : 'wrong'); drawDoc(); say(got === 'right' ? `Right. ${p.doc.find}` : got === 'wrong' ? `Not that one. ${p.doc.fine}` : `It was another line. ${p.doc.find}`); (p.doc.read ? $('#doc .go') : $('#doc [data-row]:not(:disabled)'))?.focus({ preventScroll: true }); if (p.doc.read && compact) $('#doc .found')?.scrollIntoView({ block: 'nearest' }); store(); }
  function drawDoc() {
    const s = R.s, p = S.papers(s).find(x => x.key === R.doc); if (!p) return closeDoc(); const d = p.doc, a = s.attackers[p.a], next = unread(s).find(x => x.key !== p.key), pts = d.read === 1 ? 100 : d.read === 2 ? 50 : 0;
    set($('#doc'), `<div class="head"><div><h2 id="docT">${d.kind}</h2><p>${d.node >= 0 ? `From ${esc(s.nodes[d.node].name)}` : 'Brought in by the witness'}${p.way ? '. This is how they got in' : ''}</p></div><button data-do="closedoc" data-k="x">Close</button></div>
      <p class="ask">${d.read ? d.read === 3 ? 'The line that does not belong is marked.' : `You found it.${pts ? ` <b class="good">${pts} points</b>` : ''}` : d.wrong.length ? `<b class="warn">Not that one.</b> ${d.fine} One more try.` : d.ask}</p>
      <div class="table" style="--w:${d.w}"><div class="cols" aria-hidden="true">${d.cols.map(c => `<span>${c}</span>`).join('')}</div>${d.rows.map((r, i) => `<button data-row="${i}" data-k="w${i}" class="${d.read && d.bad.includes(i) ? 'odd' : d.wrong.includes(i) ? 'miss' : ''}" ${d.read || d.wrong.includes(i) ? 'disabled' : ''}>${r.map((c, k) => `<span><i class="away">${d.cols[k]}: </i>${esc(c) || '<i class="dim">none</i>'}</span>`).join('')}</button>`).join('')}</div>
      ${d.read ? `<div class="found"><p><b>${esc(d.find)}</b></p><p>${esc(d.why)}</p>${p.way || a.seen ? '' : '<p class="note">Each finding fits two kinds of attacker. Compare it with the signs in the Attackers panel.</p>'}</div>` : ''}
      <div class="act">${d.read && next ? `<button class="go" data-doc="${next.key}" data-k="next">Next document</button>` : ''}${d.read && !p.way && !a.seen && R.coach === undefined ? `<button class="${next ? '' : 'go'}" data-do="signs" data-k="signs">Compare the signs</button>` : ''}<button class="${d.read && !next && (p.way || a.seen || R.coach !== undefined) ? 'go' : ''}" data-do="closedoc" data-k="done">${d.read ? 'Done' : 'Read it later'}</button></div>`);
  }
  // The clock stops at the start of every incident, for big news, and for planning pauses. It stays stopped until the player continues.
  const STOP = { assess: 'Start', news: 'Continue', plan: 'Resume', call: 'Answer' };
  function stop(o) { R.stop = o; front.news = ++frontN; go('plan'); arrange(); store(); }
  function plan() { if (phase === 'plan' && R.stop && R.stop.kind === 'call' && R.s.call) return; if (phase === 'plan') { R.stop = null; R.last = R.s.real || 0; go('run'); arrange(); } else if (phase === 'run' && R.s.pausesUsed < R.s.pauses) { R.s.pausesUsed++; stop({ kind: 'plan' }); } paint(); }
  // What is already placed on a machine, in words.
  const placed = (s, id) => { const n = s.nodes[id], L = [...['decoy', 'copy', 'sensor'].filter(k => n.def[k]).map(k => S.DEFENSE[k].name), s.walls.includes(S.area(n)) && 'Wall', n.trip && 'Tripwire'].filter(Boolean); return L.length ? ` <span class="good">${L.join(', ')}</span>` : ''; };
  // Before the clock starts: spend a few points on defenses for the selected machine.
  function setupBox(s, first) {
    const n = sel >= 0 && s.nodes[sel], where = n && S.areaName(s, S.area(n)), done = [...s.nodes.flatMap(x => ['decoy', 'copy', 'sensor'].filter(k => x.def[k]).map(k => [k, x.id, x.name])), ...s.walls.map(w => ['wall', S.members(s, w)[0].id, S.areaName(s, w)])];
    return `<h3>Get ready</h3><p>${first ? esc(first.text) + ' ' : ''}Nothing moves until you start the clock.</p><p class="points"><b>${many(s.prep, 'setup point')} left.</b> ${n ? `Placing on <b>${esc(n.name)}</b>.` : compact ? 'Tap a machine on the map.' : 'Click a machine on the map, then choose what to put on it.'}</p>
      <div class="opts four">${Object.entries(S.DEFENSE).map(([k, d], i) => { const on = n && (k === 'wall' ? s.walls.includes(S.area(n)) : n.def[k]), no = n ? S.canPlace(s, k, sel) : 'x'; return `<button data-place="${k}" data-k="pl${k}" aria-pressed="${!!on}" ${no ? 'disabled' : ''} title="${esc(no && no !== 'x' ? no : d.about)}">${icon(k)}<b>${d.name}</b><em>${many(d.cost, 'point')}</em><small class="sm">${d.short}</small><small class="lg">${k === 'wall' && n ? `Stops 6 of 10 attempts to get in or out of ${esc(where)}.` : d.about}</small></button>`; }).join('')}</div>${done.length ? `<div class="chips"><span class="note">Placed</span>${done.map(([k, id, t]) => `<button data-node="${id}" data-k="g${k}${id}">${S.DEFENSE[k].name}: ${esc(t)}</button>`).join('')}</div>` : ''}`;
  }
  const unread = s => S.papers(s).filter(p => !p.doc.read);
  function drawNews(s) {
    const el = $('#news'), o = phase === 'plan' && R.stop, setup = o && o.kind === 'assess' && s.prepMax > 0 && !s.begun, todo = o && o.proof ? unread(s) : []; body.classList.toggle('setup', !!setup); el.hidden = !o; if (!o) { if (newsH) { newsH = 0; arrange(); } return; } const left = s.pauses - s.pausesUsed, tip = R.hint, first = s.log.find(l => l.node !== undefined);
    const ask = o.kind === 'call' && s.call, [title, lines] = ask ? [`Call from ${esc(ask.who)}`, [esc(ask.text)]] : o.kind === 'assess' ? ['Assess the situation', [first ? esc(first.text) : '', 'Nothing moves until you start the clock. Turn the map, open a few machines, and line up your first orders.']] : o.kind === 'plan' ? ['Planning pause', [`Take your time. Orders you give now start when you resume. ${many(left, 'planning pause')} left after this one.`]] : [o.title, o.lines];
    set(el, `${setup ? setupBox(s, first) : `<h3>${title}</h3>${lines.filter(Boolean).map(l => `<p>${l}</p>`).join('')}`}${ask ? `<div class="opts">${ask.opts.map(([n, t], i) => `<button data-answer="${i}" data-k="a${i}"><b>${esc(n)}</b><small>${esc(t)}</small></button>`).join('')}</div>` : ''}${tip ? `<p class="tip">Hint: ${esc(tip)}</p>` : ''}<div class="act">${todo.length ? `<button class="go" data-doc="${todo[0].key}" data-k="doc">Read the evidence${todo.length > 1 ? ` (${todo.length})` : ''}</button>` : ''}${ask ? '' : `<button class="${todo.length ? '' : 'go'}" data-do="plan" data-k="go">${o.kind === 'assess' ? 'Start the clock' : STOP[o.kind]}</button>`}${o.proof && !todo.length && s.attackers.some(a => a.met && !a.seen && a.clues.length) ? '<button data-do="proof" data-k="proof">' + (compact ? 'Evidence' : 'Look at the evidence') + '</button>' : ''}${o.node >= 0 && o.node !== sel ? `<button data-node="${o.node}" data-k="show">Show ${esc(s.nodes[o.node].name)}</button>` : ''}${tip ? '' : '<button data-do="hint" data-k="hint" title="Each hint costs 100 points">Hint</button>'}${o.first ? '<span class="note">These stops can be turned off in Interface.</span>' : ''}</div>`);
    const h = compact ? 0 : el.offsetHeight + 24; if (h !== newsH) { newsH = h; arrange(); }
  }
  // Decides whether what just happened is worth stopping for, and puts it in plain words.
  function bigNews(lines, hits) {
    const s = R.s; if (!ui.stops || R.coach !== undefined || s.over) return; const by = k => lines.find(l => l.news === k), n = l => s.nodes[l.node], risk = [...new Set(s.nodes.flatMap(x => S.atRisk(s, x.id)))], next = risk.length ? `Next in line: ${names(s, risk)}.` : ''; let o = null, l;
    if (l = by('jewel')) o = { title: `${esc(n(l).name)} is under attack`, lines: [`It will be stolen in ${Math.ceil((s.hold - s.breach) / (s.pace || 1))} seconds unless you isolate it. Cutting it off costs ${money(n(l).cost * (s.pace || 1))} a second.`], node: l.node };
    else if (l = by('back')) o = { title: 'The attacker came back', lines: [`They used the same way in on ${esc(n(l).name)}. Rebuilding is not enough while it stays open. Patch it first.`], node: l.node };
    else if (l = by('way')) o = { title: 'You found a way in', lines: [`It is ${esc(n(l).name)}, through ${esc(wayAt(s, l.node).why)}. Close it with Patch, or the attacker can return after every rebuild.`, next], node: l.node, proof: true };
    else if (l = by('deal')) o = { title: 'That was expensive', lines: [esc(l.text)], node: -1 };
    else if (l = by('tip')) o = { title: 'The witness helped', lines: [esc(l.text)], node: -1, proof: true };
    else if (l = by('trap')) o = { title: /tripwire/i.test(l.text) ? 'Your tripwire worked' : 'Your decoy worked', lines: [esc(l.text), next], node: l.node, proof: true };
    else if (l = by('scan')) { const c = s.lastScan; o = { title: c.area ? `Sweep: ${esc(c.area)}` : `Scan result: ${esc(n(l).name)}`, proof: !!c.clue, lines: [c.clue ? `It brought back a document: ${esc(c.clue.toLowerCase())}. Can you see what is wrong in it?` : '', c.area && !c.fresh.length ? 'Nothing new here.' : '', c.fresh.length ? `Also infected: ${names(s, c.fresh, 6)}.` : '', c.source ? `${esc(n(l).name)} was infected by ${esc(c.source)}. Follow the trail there.` : '', next], node: c.source ? s.nodes.findIndex(x => x.name === c.source) : c.fresh[0] }; }
    else if (l = by('sensor')) o = { title: 'A sensor went off', lines: [esc(l.text), next], node: l.node };
    else if (l = by('gone')) { const still = s.attackers.filter(a => !a.gone).length; if (still) o = { title: 'One attacker is out', lines: [esc(l.text), `${many(still, 'attacker')} still inside.`], node: -1 }; }
    else if (hits.length && (s.real || 0) - (R.last || 0) > 20) o = { title: 'It is spreading', lines: [`Newly infected: ${names(s, hits, 6)}.`, next], node: hits[0] };
    if (o) { o.kind = 'news'; if (!save.stopsSeen) { save.stopsSeen = true; o.first = true; } stop(o); }
  }
  // Answering a call keeps the clock stopped, so there is time to line up orders before it matters.
  function reply(i) {
    const s = R.s, c = s.call; if (!c) return; const at = s.log.length; S.answer(s, i); play('tap'); const more = s.log.slice(at + 1).map(l => esc(l.text)), d = s.deals.find(x => x.id === c.id && x.due); mark(); R.hint = '';
    const cost = s.said.at(-1).cost; stop({ kind: 'news', title: `Your answer: ${esc(c.opts[i][0])}`, lines: [...more, cost > 0 ? `That cost ${money(cost)}.` : '', c.id === 'online' && d ? `${esc(s.nodes[c.node].name)} has to be online when the time is up. The countdown starts when you continue.` : c.id === 'press' && d ? 'The countdown starts when you continue.' : c.id === 'evidence' && !i ? 'Scan 2 infected machines you have not scanned yet, and hold every rebuild until then.' : c.id === 'tip' && !i ? 'One crew is busy with the witness for 10 seconds.' : ''], node: c.node }); paint();
  }
  function nextProblem() { const s = R.s, L = s.nodes.filter(n => status(s, n)[2] >= 5).sort((a, b) => status(s, b)[2] - status(s, a)[2] || a.id - b.id); if (L.length) choose(L[(L.findIndex(n => n.id === sel) + 1) % L.length].id); }

  // ---------- starting and finishing incidents ----------
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const DAILY = [9, 3, 4, 5, 6, 7, 8], nice = d => new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', newCode = L => `ZH${L}-` + Array.from({ length: 5 }, () => LETTERS[Math.random() * LETTERS.length | 0]).join('');
  function streak() { let n = 0; const d = new Date(); if (!save.daily[today()]) d.setDate(d.getDate() - 1); for (; ;) { const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (!save.daily[k]) return n; n++; d.setDate(d.getDate() - 1); } }
  function start(o) {                                     // o: { mode, code, level, label, warn, ...options for Sim.create }
    const { mode, label, title, brief, id, perks, total } = o, up = { ...(mode === 'endless' || mode === 'career' ? save.up : {}) }; for (const k in perks || {}) if (S.UPGRADE[k]) up[k] = (up[k] || 0) + perks[k];
    // Career and Endless use the abilities you chose. A shared case gives everyone the same two.
    const all = Object.keys(S.ABILITY), kit = [...new Set([...(o.coach ? [] : mode === 'daily' || mode === 'code' ? S.shuffle({ r: S.hash(o.code + 'kit') }, all).slice(0, 2) : save.kit), ...all.filter(k => perks && perks[k])])];
    const s = S.create({ ...o, kit, up, pace: mode === 'daily' ? 1 : PACE[ui.pace][1] }); R = { mode, label, title, brief, id, perks: perks || {}, total: total || 0, level: o.level, s, stop: null, last: 0, hint: '', pick: {}, guide: !!o.coach }; if (o.coach) { R.coach = 0; R.lead = s.log.find(l => l.node !== undefined).node; }
    load(); go('brief'); arrange(); const sec = S.SECTOR[s.sector], night = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][S.hash(s.code) % 7], hr = 1 + S.hash(s.code + 'h') % 4, mi = S.hash(s.code + 'm') % 60;
    sheet(`<div><p class="note">${night}, ${hr}:${String(mi).padStart(2, '0')} AM. Incoming call from</p><h2>${esc(s.firm)}</h2></div><p>${esc(brief || pickBrief(s))}</p>${o.warn ? `<p class="warn">${o.warn}</p>` : ''}
      <dl><dt>Company</dt><dd>${sec.name}, ${s.nodes.length} machines</dd><dt>Protect</dt><dd>${s.jewels.map(j => esc(s.nodes[j].name)).join(' and ')}</dd><dt>Can lose</dt><dd>${money(s.budget)}</dd><dt>Attackers</dt><dd>${s.attackers.length}</dd>${s.site ? `<dt>Tonight</dt><dd>${S.SITE[s.site]}</dd>` : ''}<dt>Your team</dt><dd>${many(s.crews, 'crew')}, ${many(s.pauses, 'planning pause')}</dd>${kitKeys(s).length ? `<dt>Abilities</dt><dd>${kitKeys(s).map(k => S.ABILITY[k].name).join(' and ')}</dd>` : ''}${s.prepMax ? `<dt>Setup</dt><dd>${many(s.prepMax, 'point')} for defenses before the clock starts</dd>` : ''}<dt>Case</dt><dd>${esc(label)}</dd></dl>
      ${mode === 'daily' ? '<p class="note">Everyone plays the daily incident at the Calm pace.</p>' : `<div class="pace" role="group" aria-label="Pace"><span>Pace</span>${Object.entries(PACE).map(([k, p]) => `<button data-pace="${k}" aria-pressed="${ui.pace === k}">${p[0]}</button>`).join('')}<small id="paceNote" role="status">${PACE[ui.pace][2]}.</small></div>`}
      <div class="act"><button class="go" data-do="take">Take the call</button><button data-do="menu">Back</button></div>`, 'slim');
  }
  const pickBrief = s => { const l = s.log.find(x => x.node !== undefined), a = s.nodes[l.node]; return l.tone === 'bad' ? `${a.name} just went down with an infection, and it was not the first machine hit. Nobody knows how the attacker got in.` : `Nothing is broken yet, but ${a.name} is behaving strangely. Someone may already be inside.`; };
  function load() { sel = -1; jobs = new WeakSet(); shutDoc(); known = new Set(R.s.nodes.filter(n => n.inf && n.inf.known).map(n => n.id)); logged = R.s.log.length; done = R.s.done || 0; M.set(R.s); M.home(); M.select(-1); }
  function take() { closeSheet(); go('run'); arrange(); if (R.mode === 'daily' && !save.daily[R.day = R.s.code.slice(4)]) R.counts = true; for (const i of known) M.ring(i, 'bad', 6); if (R.coach === undefined) stop({ kind: 'assess', node: -1 }); store(); paint(); $('#over').focus({ preventScroll: true }); }
  const store = () => { save.open = R && !R.s.over && ['run', 'plan', 'hold', 'tune', 'read'].includes(phase) ? R : null; keep(); };
  function watch() {                                      // turn what just happened in the simulation into light and sound
    const s = R.s, hits = [], fresh = []; for (const n of s.nodes) { const is = n.inf && n.inf.known; if (is && !known.has(n.id)) { known.add(n.id); hits.push(n.id); M.hit(n.id); if (n.inf.from >= 0) M.pulse(n.inf.from, n.id); else M.ring(n.id); } else if (!is && known.has(n.id)) known.delete(n.id); }
    for (const j of s.jobs) if (!jobs.has(j)) { jobs.add(j); if (j.tool === 'scan') play('scan'); else if (j.tool === 'isolate') play('rise'); }
    const end = (s.done || 0) !== done; if (end) { done = s.done; play(s.lastTool); if (s.lastTool === 'scan') for (const m of s.near[s.lastNode]) M.pulse(s.lastNode, m, false, 0, .5); }
    if (s.log.length !== logged || s.log.at(-1) !== R.tail) { const at = R.tail ? s.log.lastIndexOf(R.tail) + 1 : logged; for (const l of s.log.slice(at)) { fresh.push(l); if (l.tone !== 'info') { if (!(end && l.tone === 'good' && !l.news)) play(TUNE[l.news] ? l.news : l.tone); say(l.text); } if (l.node !== undefined && (l.tone === 'good' || l.tone === 'warn')) M.ring(l.node, l.tone, l.tone === 'warn' ? 2.6 : 4); } mark(); }
    bigNews(fresh, hits); if (s.call && phase === 'run') play('call'), stop({ kind: 'call', node: s.call.node === undefined ? -1 : s.call.node });
  }
  const mark = () => { const s = R.s; logged = s.log.length; Object.defineProperty(R, 'tail', { value: s.log.at(-1), writable: true, configurable: true, enumerable: false }); };
  function replay(e) { if (e === 'button') { peek(true); $('[data-do=replay]').scrollIntoView({ block: 'center' }); } if (shown) { shown = false; M.set(R.s); M.home(); } M.select(-1); sel = -1; const L = R.s.trail, gap = Math.min(.5, 7 / L.length); L.forEach((x, i) => x.from >= 0 ? M.pulse(x.from, x.to, true, i * gap, .6) : setTimeout(() => M.ring(x.to, 'bad', 6), i * gap * 1000)); }
  // ---------- after the run: debrief, field notes, and what the rival learned ----------
  let shown = false;                                      // true while the map shows an earlier moment instead of the end
  const VERB = { scan: 'Scanning', isolate: 'Isolating', patch: 'Patching', restore: 'Rebuilding', connect: 'Reconnecting' };
  function facts(s) {
    const L = []; for (const a of s.attackers) { const kind = S.ATTACK[a.type].name.toLowerCase(), miss = a.not.length ? ` after ${many(a.not.length, 'wrong guess').replace('guesss', 'guesses')}` : ''; L.push(a.named ? `You named <b>${esc(a.name)}</b> at ${clock(a.named)}${miss}.` : a.clues.length > 1 ? `You never named <b>${esc(a.name)}</b>, but you had the proof. Only ${kind} fits both of these: ${a.clues.slice(0, 2).map(c => `"${esc(c.text)}"`).join(' and ')}` : `You found ${a.clues.length ? 'only one document' : 'no evidence'} about <b>${esc(a.name)}</b>. It was ${kind === 'insider' ? 'an insider' : kind === 'ransomware' ? kind : 'a ' + kind}.`); }
    const P = S.papers(s), right = P.filter(p => p.doc.read === 1).length; if (P.length) L.push(`You read ${P.filter(p => p.doc.read).length} of ${many(P.length, 'document')}${right ? `, ${right} right on the first try` : ''}.`);
    const T = s.log.filter(l => l.news === 'trap').length, W = s.log.filter(l => /^The wall around/.test(l.text)).length; if (T) L.push(`Your traps caught an attacker ${T === 1 ? 'once' : T + ' times'}.`); if (W) L.push(`Your ${s.walls.length > 1 ? 'walls' : 'wall'} stopped ${many(W, 'attempt')}.`); if (s.prep && s.prepMax) L.push(`You started with ${many(s.prep, 'setup point')} unused.`);
    for (const c of s.said) L.push(`${esc(c.who)}: you chose "${esc(c.label)}". ${c.cost > 0 ? `It cost ${money(c.cost)}.` : c.cost < 0 ? `It saved ${money(-c.cost)}.` : 'It cost nothing.'}`); return L;
  }
  function chart(s, curve, at) {
    const T = Math.max(1, curve.at(-1)[0]), top = Math.max(...curve.map(c => c[1]), 1), x = t => (t / T * 600).toFixed(1), y = v => (74 - v / top * 66).toFixed(1), peak = curve.find(c => c[1] === top);
    return `<figure><svg viewBox="0 0 600 78" preserveAspectRatio="none" role="img" aria-label="Infected machines over time. It started at ${curve[0][1]}, peaked at ${top} at ${clock(peak[0])} and ended at ${curve.at(-1)[1]}."><path class="area" d="M0 74${curve.map((c, i) => `${i ? `H${x(c[0])}` : ''}V${y(c[1])}`).join('')}V74Z"/>${at === undefined ? '' : `<path class="at" d="M${x(at)} 0V78"/>`}</svg><figcaption><span>0:00</span><span>Infected machines, at most ${top}</span><span>${clock(T)}</span></figcaption></figure>`;
  }
  function debrief(run) {
    const s = run.s, g = D.analyse(s), t0 = performance.now(); let r; const turn = () => {
      if (R !== run || phase !== 'end' || !$('#debrief')) return; const t = performance.now(); try { while (performance.now() - t < 9 + (t - t0) * .02) { r = g.next(); if (r.done) break; } } catch (e) { r = { done: true, value: null }; } if (!r.done && performance.now() - t0 < 25000) return setTimeout(turn, 0);
      const v = r.done && r.value, b = v && v.best; let main = ''; run.best = b;
      if (b) { const x = b.act, what = x.do === 'name' ? `Naming the attacker as ${S.ATTACK[x.type].name.toLowerCase()}` : x.tool === 'patch' && x.w ? `Closing the way in on <b>${esc(s.nodes[x.node].name)}</b>` : `${VERB[x.tool]} <b>${esc(s.nodes[x.node].name)}</b>`; main = `<p><b>The moment that mattered:</b> ${what} at ${clock(b.t)} ${s.over.won ? `would have saved about ${money(Math.round(b.saved / 5) * 5)}. ${b.why}` : `could still have saved the company. ${b.why} From there, solid play wins ${b.after} of ${b.tries} tries.`}</p><div class="act"><button data-do="moment">Show that moment</button></div>`; }
      else if (v) main = `<p>${s.over.won ? (/[SA]/.test(s.over.grade) ? 'No single move would have changed much. That was clean work.' : 'No single move stands out. The cost came from many small delays.') : 'No single move would have saved this one. It slipped away a little at a time.'}</p>`;
      $('#debrief').innerHTML = `<h3>Debrief</h3>${v ? chart(s, v.curve, b ? b.t : undefined) : ''}${main}<ul class="story">${facts(s).map(f => `<li>${f}</li>`).join('')}</ul>`;
    }; turn();
  }
  // On a phone the results slide down while the map shows something. Touching them brings them back.
  const peek = on => { if (!compact || phase !== 'end') return; const el = $('#sheet'); el.classList.toggle('peek', on); arrange(); };
  $('#sheet').addEventListener('click', e => { if (!e.target.closest('button,a')) peek(false); }); $('#sheet').addEventListener('touchmove', () => peek(false), { passive: true });
  function showMoment() { const b = R && R.best; if (!b) return; shown = true; peek(true); $('[data-do=moment]').scrollIntoView({ block: 'center' }); M.set(b.at); if (b.act.node >= 0) { M.select(b.act.node); M.focus(b.act.node); } }
  function unlock(s) {
    const met = new Set(['scan', 'isolate', 'patch', 'restore'].filter(t => s.acts.some(a => a.tool === t))); for (const a of s.attackers) { met.add(a.type); for (const w of a.ways) met.add(w.note); for (const t of a.traits) met.add(t); } for (const c of s.said) met.add(c.id === 'ransom' ? 'pay' : c.id); for (const p of S.papers(s)) if (p.doc.read && Y.PAGE[p.doc.kind]) met.add(Y.PAGE[p.doc.kind]); for (const a of s.acts) if (a.do === 'place') met.add(a.what);
    const L = [...met].filter(k => Y.NOTE[k] && !save.notes[k]); for (const k of L) save.notes[k] = true; if (!L.length) return ''; const best = L.sort((a, b) => (Y.NOTE[a].tech ? 0 : 1) - (Y.NOTE[b].tech ? 0 : 1)).slice(0, 2);
    return `<div><h3>In real life</h3><p class="note">${many(L.length, 'new note')} in Field notes, on the main menu.</p></div><div class="cards" style="grid-template-columns:1fr">${best.map(k => noteCard(k, Y.NOTE[k])).join('')}</div>`;
  }
  function learn(s) {
    save.habit = Y.mixHabits(save.habit, Y.habits(s)); const foe = s.attackers.find(a => a.rival); if (!foe) return ''; const first = !save.rival.met, last = R.id === 'c10' && s.over.won; save.rival.met++; if (s.over.won) save.rival.beat++;
    const k = Y.topHabits(save.habit)[0], L = Y.RIVAL.learns[k]; return `<div><h3 class="bad">${foe.name}</h3><p>${last ? 'It ran out of tricks tonight. You beat it for good.' : `${first ? 'This attacker will be back, and it was watching you.' : 'It got away again, and it is still learning.'} ${L ? `${L.habit} Next time, ${L.plan}.` : ''}`}</p></div>`;
  }
  function finish() {
    const s = R.s, o = s.over, won = o.won, a0 = s.attackers, name = i => esc(s.nodes[i].name); go('end'); body.classList.remove('alarm', 'setup'); play(won ? 'win' : 'lose'); $('#quick').hidden = $('#coach').hidden = true; M.home(); arrange(); replay();
    let extra = '', acts = '', gain = 0; const again = `<button data-do="again">Play it again</button>`, menu = `<button data-do="menu">Main menu</button>`;
    if (R.mode === 'daily') {
      if (R.counts) { save.daily[R.day] = { won, grade: o.grade, score: o.score, kept: Math.round((1 - s.losses / s.budget) * 100), t: Math.round(s.real) }; } const d = save.daily[R.day];
      extra = R.counts ? `<p>Streak: ${many(streak(), 'day')}. A new incident arrives at midnight.</p>` : `<p>Practice run. Your score for this day stays at ${d ? d.score : 0}.</p>`; acts = `<button class="go" data-do="share">Copy result</button>${again}${menu}`;
    } else if (R.mode === 'career') {
      if (won && R.id === 'c3' && !save.own.sweep) { save.own.sweep = 1; if (save.kit.length < 2) save.kit.push('sweep'); extra = '<p><b class="good">New ability: Sweep.</b> Once per incident, scan a whole department or zone at once. Find more in the Toolkit.</p>'; }
      const m = MISSION.findIndex(x => x.id === R.id), old = save.career[R.id]; gain = Math.round(o.score / (old && old.won ? 250 : 80)); if (!old || o.score > old.score) save.career[R.id] = { won: won || !!(old && old.won), grade: won ? o.grade : old ? old.grade : 'F', score: o.score };
      acts = `${won && MISSION[m + 1] ? `<button class="go" data-mission="${m + 1}">Next: ${MISSION[m + 1].title}</button>` : ''}<button class="${won ? '' : 'go'}" data-do="again">${won ? 'Play it again' : 'Try again'}</button>${menu}`; if (won && m === MISSION.length - 1) extra += '<p>That was the last mission. The grid is still running because of you.</p>';
    } else if (R.mode === 'endless') {
      R.total += o.score; gain = Math.round(o.score / 100); const best = save.endless; if (won && R.level > best.best) best.best = R.level; if (R.total > best.score) best.score = R.total;
      if (won) { const own = { ...save.up }; for (const k in R.perks) own[k] = (own[k] || 0) + R.perks[k]; const pool = S.shuffle({ r: S.hash(s.code + 'perk') }, [...Object.keys(S.UPGRADE).filter(k => !(own[k] && S.UPGRADE[k].cost.length === 1)), ...Object.keys(S.ABILITY).filter(k => !(k in s.kit))]).slice(0, 3), boost = k => S.UPGRADE[k] || { name: 'Ability: ' + S.ABILITY[k].name, about: S.ABILITY[k].about }; extra = `<p>Incident ${R.level} cleared, ${R.total.toLocaleString()} points so far. Pick one boost for the rest of this run:</p><div class="cards" style="grid-template-columns:1fr">${pool.map(k => `<button class="card" data-perk="${k}"><h3>${boost(k).name}</h3><p>${boost(k).about}</p></button>`).join('')}</div>`; acts = `<button data-do="menu">End the run here</button>`; }
      else { extra = `<p>Run over at incident ${R.level} with ${R.total.toLocaleString()} points. Best: incident ${best.best}.</p>`; acts = `<button class="go" data-do="endless">New run</button>${menu}`; }
    } else acts = `<button class="go" data-do="again">Play it again</button>${menu}`;
    const learned = R.guide || o.how === 'quit' ? '' : learn(s), fresh = unlock(s);
    save.credits += gain; save.open = null; keep(); const saved = s.nodes.length - new Set(s.trail.map(x => x.to)).size;
    sheet(`<div class="head"><div><h2>${won ? 'Attack stopped' : 'Company lost'}</h2><p>${esc(o.why)}</p></div><div class="grade ${won ? '' : 'lost'}" aria-label="Grade ${o.grade}">${o.grade}</div></div>
      <dl><dt>Score</dt><dd>${o.score.toLocaleString()}</dd><dt>Time</dt><dd>${clock(s.real || 0)}</dd><dt>Money lost</dt><dd>${money(s.losses)} of ${money(s.budget)}</dd><dt>Never touched</dt><dd>${saved} of ${many(s.nodes.length, 'machine')}</dd>${s.hints ? `<dt>Hints</dt><dd>${s.hints}, ${s.hints * 100} points</dd>` : ''}${gain ? `<dt>Earned</dt><dd>${many(gain, 'credit')}</dd>` : ''}</dl>
      ${extra}<div class="act">${acts}</div>
      <div id="debrief"><h3>Debrief</h3><p class="note">Going back over the run...</p></div>${learned}
      <div><h3>How they got in</h3><ul class="story">${a0.map(a => `<li><b>${esc(a.name)}</b> (${S.ATTACK[a.type].name.toLowerCase()}) came in at ${a.ways.map(w => `${name(w.node)} through ${esc(w.why)}`).join(', and at ')}. It reached ${many(new Set(s.trail.filter(x => x.a === a.id).map(x => x.to)).size, 'machine')}${a.gone ? ` and was out by ${clock(a.gone)}` : ''}.</li>`).join('')}</ul></div><div><button data-do="replay">Replay the attack</button></div>${fresh}
     <p class="note">${R.mode === 'daily' || R.mode === 'career' ? '' : `Case code: <b>${esc(s.code)}</b>. Anyone who enters it gets the same case.`}<span id="copied" role="status"></span></p>`, 'side'); arrange(); debrief(R);
  }
  const startDaily = () => start({ mode: 'daily', code: 'DAY-' + today(), level: DAILY[new Date().getDay()], label: `Daily, ${nice(today())}` });
  const startEndless = (L = 1, perks = {}, total = 0) => { const code = newCode(L); start({ mode: 'endless', code, level: L, label: `Endless, incident ${L}`, perks, total }); };
  // The rival prepares for the habits it has seen. Its first mission is a plain introduction.
  function rivalFor(m) {
    if (m.rival === undefined) return {}; const L = Y.RIVAL.learns, top = Y.topHabits(save.habit).filter(k => !(m.traits && (m.traits[m.rival] || []).includes(L[k].trait))).slice(0, m.learn || 0), base = m.traits && m.traits[m.rival] || [];
    const rival = { at: m.rival, name: Y.RIVAL.name, ...(m.learn ? { traits: top.length ? [...base.slice(0, 1), ...top.map(k => L[k].trait)] : base } : {}) };
    return { rival, warn: m.learn && save.rival.met ? `${Y.RIVAL.name} may be behind this one. ${top.length ? `It has watched you work: ${lower(L[top[0]].habit)} So this time, ${L[top[0]].plan}.` : 'It has not worked out your habits yet.'}` : '' };
  }
  const lower = t => t[0].toLowerCase() + t.slice(1);
  const startMission = i => { const m = MISSION[i]; start({ ...m, ...rivalFor(m), mode: 'career', code: 'CAREER-' + m.id + (m.seed || ''), label: `Career, ${m.title}` }); };
  function startCode(t) { const m = /^ZH(\d{1,2})-?([A-Z0-9]{3,8})$/.exec(t.trim().toUpperCase()); if (!m || +m[1] < 1 || +m[1] > 40) { $('#codeMsg').textContent = 'Codes look like ZH5-K7MQX. The number sets the level.'; return; } $('#codeMsg').textContent = ''; const code = `ZH${+m[1]}-${m[2]}`; start({ mode: 'code', code, level: +m[1], label: `Case ${code}` }); }

  // ---------- screens ----------
  function sheet(html, cls = '') { const el = $('#sheet'); el.className = cls; el.innerHTML = html; el.hidden = false; el.scrollTop = 0; (el.querySelector('.go') || el).focus({ preventScroll: true }); }
  const closeSheet = () => { $('#sheet').hidden = true; };
  function menu() {
    closeSheet(); shutDoc(); R = null; sel = -1; body.classList.remove('alarm', 'setup'); go('menu'); $('#quick').hidden = $('#coach').hidden = true; newDemo(); const d = save.daily[today()], L = DAILY[new Date().getDay()], cleared = MISSION.filter(m => save.career[m.id] && save.career[m.id].won).length;
    set($('#choices'), (save.open ? `<button class="go" data-do="resume"><b>Resume incident</b><span>${esc(save.open.s.firm)}, ${esc(save.open.label)}</span></button>` : '') + [
      ['career', 'Career', cleared ? `${cleared} of ${MISSION.length} missions cleared` : 'Start here. It teaches you the tools', !cleared],
      ['daily', 'Daily incident', d ? `Done: grade ${d.grade}, ${d.score.toLocaleString()} points. Streak ${many(streak(), 'day')}` : `The same case for everyone today. Level ${L}${streak() ? `, streak ${many(streak(), 'day')}` : ''}`, !!cleared && !d],
      ['endless', 'Endless', save.endless.best ? `Best: incident ${save.endless.best}` : 'A new network every time, harder until you lose'],
      ['toolkit', 'Toolkit', `${many(save.credits, 'credit')} to spend on abilities and upgrades`],
      ['notes', 'Field notes', `${Object.keys(save.notes).filter(k => Y.NOTE[k]).length} of ${Object.keys(Y.NOTE).length} found. The real attacks behind the game`]
    ].map(([k, n, t, hot]) => `<button data-do="${k}" data-k="${k}" class="${hot && !save.open ? 'go' : ''}"><b>${n}</b><span>${t}</span></button>`).join('') + `<div><button data-do="ui" data-k="ui">Interface</button><button data-do="view" data-k="view">Switch view</button><button data-do="help" data-k="help">How to play</button></div>`); arrange();
  }
  const top = (t, sub = '') => `<div class="head"><div><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button data-do="close">Close</button></div>`;
  function rivalCard() {
    const v = save.rival; if (!v.met) return ''; const done = (save.career.c10 || {}).won, k = Y.topHabits(save.habit)[0], L = Y.RIVAL.learns[k];
    return `<div class="card rival"><h3 class="bad">Your rival: ${Y.RIVAL.name}</h3><p>${done ? 'Beaten for good. It still turns up if you replay its missions.' : `A silent intruder who studies how you work. You have met ${v.met === 1 ? 'once' : v.met + ' times'} and stopped it ${v.beat === 1 ? 'once' : v.beat + ' times'}.`} ${L ? `<b>What it knows:</b> ${L.habit} <b>Its answer:</b> ${L.plan}.` : 'It has not worked out your habits yet.'}</p></div>`;
  }
  function careerSheet() {
    let out = '', act = ''; MISSION.forEach((m, i) => { const r = save.career[m.id], open = !i || (save.career[MISSION[i - 1].id] || {}).won; if (ACT[m.sector] !== act) { act = ACT[m.sector]; out += `${i ? '</div>' : ''}<h3>${act}</h3><div class="cards four">`; } out += `<button class="card ${open ? '' : 'off'}" data-mission="${i}" ${open ? '' : 'disabled'}><h3>${m.title}</h3><p>${open ? esc(m.brief) : 'Clear the mission before this one to unlock it.'}</p><span class="note">${r && r.won ? `Cleared, grade ${r.grade}` : open ? 'Not cleared yet' : 'Locked'}</span></button>`; });
    sheet(top('Career', 'Ten calls, from a small office to the power grid.') + rivalCard() + out + '</div>');
  }
  function toolkitSheet(msg = '') {
    sheet(top('Toolkit', `You have <b>${many(save.credits, 'credit')}</b>. Everything here is permanent and works in Career and Endless. The daily incident gives everyone the same kit.`) + `<p role="status" class="good">${msg}</p><h3>Abilities</h3><p class="note">Each one works once per incident. You bring two.</p><div class="cards four">${Object.entries(S.ABILITY).map(([k, a]) => { const has = save.own[k], on = save.kit.includes(k); return `<div class="card ${on ? 'on' : ''}">${icon(k)}<h3>${a.name}</h3><p>${a.about}${k === 'sweep' && !has ? ' Free when you win Nobody home.' : ''}</p><button ${has ? `data-bring="${k}" aria-pressed="${on}"` : `data-get="${k}" ${a.cost > save.credits ? 'disabled' : ''}`} data-k="b${k}">${has ? on ? 'Bringing it' : 'Bring it' : `Buy for ${a.cost}`}</button></div>`; }).join('')}</div><h3>Upgrades</h3><div class="cards">${Object.entries(S.UPGRADE).map(([k, u]) => { const l = save.up[k] || 0, c = u.cost[l]; return `<div class="card"><h3>${u.name}</h3><p>${u.about}</p><span class="pips" role="img" aria-label="Level ${l} of ${u.cost.length}">${'■'.repeat(l)}${'□'.repeat(u.cost.length - l)}</span><button data-buy="${k}" ${c === undefined || c > save.credits ? 'disabled' : ''}>${c === undefined ? 'Fully upgraded' : `Buy for ${c}`}</button></div>`; }).join('')}</div>`);
  }
  const noteCard = (k, n) => `<div class="card"><h3>${n.title}</h3>${n.tech ? `<a href="${Y.techLink(n.tech[0])}" target="_blank" rel="noopener">${n.tech[0]} ${n.tech[1]}</a>` : ''}<p>${n.real}</p><p><b>${n.act.split(':')[0]}:</b>${n.act.slice(n.act.indexOf(':') + 1)}</p>${n.link ? `<a href="${n.link}" target="_blank" rel="noopener">${n.name || (n.link.includes('nist') ? 'NIST incident response' : 'CISA ransomware guide')}</a>` : ''}</div>`;
  function notesSheet() {
    const by = {}; for (const [k, n] of Object.entries(Y.NOTE)) (by[n.group] ||= []).push([k, n]);
    sheet(top('Field notes', 'Play to find them all. Technique numbers are from MITRE ATT&amp;CK. Detect, Respond, Recover and Protect are the names NIST uses.') + Object.entries(by).map(([g, L]) => `<h3>${g}</h3><div class="cards">${L.filter(x => save.notes[x[0]]).map(([k, n]) => noteCard(k, n)).join('')}</div>${L.some(x => !save.notes[x[0]]) ? `<p class="note">${L.filter(x => !save.notes[x[0]]).length} left to find.</p>` : ''}`).join(''));
  }
  const helpSheet = () => sheet(top('How to play', 'You win when every infected machine is clean and every way in is closed. You lose if the crown jewels are stolen or the losses reach the limit.') + `<div class="cards four">${[['1', 'scan'], ['2', 'isolate'], ['3', 'patch'], ['4', 'restore']].map(([k, t]) => `<div class="card"><h3>${k} ${S.TOOL[t].name}</h3><p>${S.TOOL[t].about}</p></div>`).join('')}</div>
    <h3>The four attackers</h3><div class="cards four">${Object.entries(S.ATTACK).map(([k, a]) => `<div class="card"><h3>${a.name}</h3><p>${a.about}</p><p><b>Signs:</b> ${Y.SIGN[k]}</p></div>`).join('')}</div>
    <h3>Evidence</h3><p>Scanning an infected machine brings back a document: a login log, an email, a list of programs. One line in it does not belong. Point at that line. The first try is worth 100 points, the second 50, and after that the answer is shown. The clock waits while you read.</p><p>Every finding fits two kinds of attacker, so two different findings usually leave one answer. Name it in the Attackers panel. The right name makes rebuilds a third faster and earns 300 points. A wrong one costs money. Rebuilding wipes the evidence on that machine.</p>
    <h3>Getting ready</h3><p>From the second mission on, you have a few points to spend on defenses before the clock starts.</p><div class="cards four">${Object.entries(S.DEFENSE).map(([k, d]) => `<div class="card">${icon(k)}<h3>${d.name}</h3><p>${d.about}</p></div>`).join('')}</div>
    <h3>Abilities</h3><p>Buy them in the Toolkit and bring two. Each works once per incident.</p><div class="cards four">${Object.entries(S.ABILITY).map(([k, d]) => `<div class="card">${icon(k)}<h3>${d.name}</h3><p>${d.about}</p></div>`).join('')}</div>
    <h3>Calls</h3><p>The business will call you during an incident. The clock stops until you answer, and every answer shows what it costs. Open promises count down at the top of the map.</p>
    <h3>Hints</h3><p>Press Hint, or the T key, when you are stuck. Each new hint costs 100 points.</p>
    <h3>The clock</h3><p>Every incident starts frozen so you can look around. It also stops for big news, such as a scan result or an attack on the crown jewels, until you press Continue. You get three planning pauses for any other moment, with no time limit.</p>
    <h3>What the map shows</h3><dl><dt class="bad">Red</dt><dd>Infected. A bright red line shows where the infection came from.</dd><dt class="warn">Alert</dt><dd>Something odd happened on or next to this machine.</dd><dt class="warn">Alert line</dt><dd>An infection can spread along it next.</dd><dt class="iso">Shield</dt><dd>Isolated: safe, but losing money.</dd><dt class="good">Ring</dt><dd>Patched.</dd><dt class="good">Small barrier</dt><dd>A wall, on every link that leaves the department.</dd><dt class="good">Floating shape</dt><dd>A decoy, waiting next to its machine.</dd></dl>
    <h3>Controls</h3><dl><dt>Map</dt><dd>Drag to turn, scroll or pinch to zoom, right-drag to move, double-click to fly to a machine</dd><dt>1 2 3 4</dt><dd>Use a tool on the selected machine</dd><dt>5 6 7 8</dt><dd>Place a defense during setup, use an ability later</dd><dt>N</dt><dd>Next problem</dd><dt>T</dt><dd>Ask for a hint</dd><dt>Space</dt><dd>Planning pause, or start the clock again</dd><dt>V</dt><dd>Next map view: city, constellation or floors</dd><dt>M</dt><dd>Switch machines between hardware and glass</dd><dt>H</dt><dd>Reset the camera</dd><dt>Esc</dt><dd>Stop the clock and open the menu</dd></dl>`);
  function hold() { if (phase !== 'run' && phase !== 'plan') return; back = phase; go('hold'); store(); sheet(`<h2>Clock stopped</h2><p>${esc(R.s.firm)} is waiting. The map stays hidden while the clock is stopped, so this does not use a planning pause.</p><div class="act"><button class="go" data-do="unhold">Continue</button><button data-do="ui2">Interface</button><button data-do="help2">How to play</button><button data-do="quit">Give up this incident</button></div>`, 'slim'); }
  function resume(run) { R = run; R.pick ||= {}; load(); go('hold'); back = 'run'; arrange(); if (!R.stop) go('run'); else go('plan'); hold(); }

  // ---------- interface settings ----------
  let uiFrom = '';
  function openUI() { if (phase === 'run' || phase === 'plan') { uiFrom = phase; go('tune'); arrange(); } $('#ui').hidden = false; drawUI(); arrange(); $('#ui').focus({ preventScroll: true }); }
  function closeUI() { $('#ui').hidden = true; arrange(); if (phase === 'tune') { go(uiFrom); arrange(); paint(); $('#over').focus({ preventScroll: true }); } keep(); }
  function drawUI() {
    const sw = (k, t) => `<label class="line">${t}<input type="checkbox" id="u-${k}" data-u="${k}" ${ui[k] ? 'checked' : ''}></label>`, sl = (k, t, a, b, s = 5) => `<label class="line">${t}<input type="range" id="u-${k}" data-u="${k}" min="${a}" max="${b}" step="${s}" value="${ui[k]}"></label>`, se = (k, t, o) => `<label class="line">${t}<select id="u-${k}" data-u="${k}">${Object.entries(o).map(([v, n]) => `<option value="${v}" ${String(ui[k]) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    $('#ui').innerHTML = `<div class="head"><h2>Interface</h2><button class="go" data-do="closeui">Done</button></div>${phase === 'tune' ? '<p class="note">The clock is stopped while this is open.</p>' : ''}
      <fieldset><legend>Style</legend>${se('look', 'Interface', { modern: STYLE.modern[0], retro: STYLE.retro[0] })}${se('gear', 'Machines', Object.fromEntries(Object.entries(GEAR).map(([k, v]) => [k, v[0]])))}</fieldset>
      <fieldset><legend>Colors</legend><div class="swatch">${Object.entries(THEME).map(([k, t]) => `<button data-theme="${k}" data-k="${k}" aria-pressed="${ui.theme === k}"><i style="--a:${t.bg};--b:${t.main}"></i>${t.name}</button>`).join('')}</div><label class="line">Your own accent color<input type="color" id="u-accent" data-u="accent" value="${ui.accent || THEME[ui.theme].main}"></label>${ui.accent ? '<button data-do="noaccent">Use the theme color</button>' : ''}</fieldset>
      <fieldset><legend>Screen effects</legend>${sl('glow', 'Glow', 0, 150)}${sl('scan', 'Scanlines', 0, 60)}${sw('roll', 'Rolling band')}${sw('flick', 'Flicker')}</fieldset>
      <fieldset><legend>Map</legend>${se('view', 'View', Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, v[0]])))}${se('shape', 'Constellation shapes', { diamond: 'Diamond', cube: 'Cube', sphere: 'Sphere', hex: 'Hexagon' })}${se('arcs', 'Links outside the city view', { true: 'Curved', false: 'Straight' })}${se('labels', 'Names', { smart: 'Important machines', all: 'Every machine', none: 'Selected only' })}${sw('rotate', 'Turn slowly when idle')}${sw('quick', 'Tools next to the machine')}${se('quality', 'Detail', { high: 'High', fast: 'Fast, for slower computers' })}${sw('auto', 'Lower the detail when it gets slow')}</fieldset>
      <fieldset><legend>Panels</legend>${compact ? '<p class="note">On a wider window you can drag, resize and hide each panel. Here they are tabs under the map.</p>' : Object.entries(PANEL).map(([id, n]) => `<label class="line">${n}<input type="checkbox" data-panel="${id}" id="u-${id}" ${spot(id).off ? '' : 'checked'}></label>`).join('') + sw('lock', 'Lock panels in place')}${sl('solid', 'Panel background', 30, 100)}<button data-do="resetpanels">Reset panel layout</button></fieldset>
      <fieldset><legend>Comfort</legend>${sl('text', 'Text size', 90, 130)}${sw('stops', 'Stop the clock for big news')}${sw('sound', 'Sounds')}${sl('vol', 'Volume', 0, 100)}${sw('hum', 'Server room sound')}${sl('humVol', 'Room volume', 0, 100)}${sw('calm', 'Reduce motion')}</fieldset><button data-do="resetui">Reset everything here</button>`;
  }
  $('#ui').addEventListener('input', e => { const t = e.target, k = t.dataset.u; if (t.dataset.panel) { edit(t.dataset.panel, { off: !t.checked }); return keep(); } if (!k) return; ui[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : k === 'arcs' ? t.value === 'true' : t.value; if (k === 'look') { Object.assign(ui, STYLE[ui.look][1]); drawUI(); $('#u-look').focus(); } applyUI(); if (R && phase === 'tune') paint(); keep(); if (k === 'vol' || k === 'sound') play('good'); });

  // ---------- buttons ----------
  const ACTS = {
    take, plan, menu, close: menu, hint, closedoc: closeDoc, signs: () => { closeDoc(); showProof(); }, proof: showProof, notes: notesSheet, moment: showMoment, resume: () => resume(save.open), career: careerSheet, toolkit: () => toolkitSheet(), help: helpSheet, daily: startDaily, endless: () => startEndless(), ui: openUI, closeui: closeUI, replay: () => replay('button'),
    view: () => { const L = Object.keys(LOOK); ui.view = L[(L.indexOf(ui.view) + 1) % L.length]; applyUI(); keep(); say(LOOK[ui.view][0]); }, again: () => R.mode === 'daily' ? startDaily() : R.mode === 'career' ? startMission(MISSION.findIndex(m => m.id === R.id)) : startCode(R.s.code),
    unhold: () => { closeSheet(); go(back || 'run'); arrange(); paint(); $('#over').focus({ preventScroll: true }); }, ui2: () => { closeSheet(); go(back || 'run'); arrange(); openUI(); }, help2: () => { helpSheet(); $('#sheet [data-do=close]').dataset.do = 'rehold'; }, rehold: () => { go('run'); const b = back; hold(); back = b; },
    quit: () => { closeSheet(); R.stop = null; R.s.over = { won: false, why: 'You left the incident.', how: 'quit', t: R.s.real || 0, score: 0, grade: 'F' }; for (const n of R.s.nodes) if (n.inf) n.inf.known = true; finish(); },
    noaccent: () => { ui.accent = ''; applyUI(); drawUI(); }, resetpanels: () => { ui.panels = {}; arrange(); drawUI(); keep(); }, resetui: () => { Object.assign(ui, UI0, { panels: {} }); applyUI(); drawUI(); keep(); },
    share: () => { const d = save.daily[R.day], n = Math.round(d.kept / 10), text = `Zero Hour, ${nice(R.day)}\n${d.won ? 'Attack stopped' : 'Company lost'}: grade ${d.grade}, ${d.score.toLocaleString()} points\n${'▮'.repeat(n)}${'▯'.repeat(10 - n)} ${d.kept}% of the money saved in ${clock(d.t)}\nStreak: ${many(streak(), 'day')}`; (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => $('#copied').textContent = ' Copied.', () => { $('#copied').innerHTML = `<br><textarea readonly rows="4" style="width:100%" aria-label="Your result">${esc(text)}</textarea>`; $('#copied textarea').select(); }); }
  };
  const wear = k => { ui.gear = k; applyUI(); keep(); say(GEAR[k][0]); };
  function showProof() { const id = 'pThreat'; if (compact) { tab = id; arrange(); } else { front[id] = ++frontN; edit(id, { off: false, min: false }); } $('#pThreat [data-pick]')?.focus(); }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.do) return ACTS[d.do](); if (d.tool) return order(d.tool); if (d.doc) return openDoc(d.doc); if (d.row !== undefined) return point(+d.row); if (d.place) return put(d.place); if (d.use) return use(d.use); if (d.node !== undefined) return choose(+d.node, !compact); if (d.cancel) return order(d.cancel, +d.at); if (d.tab) { tab = d.tab; return arrange(); }
    if (d.answer !== undefined) return reply(+d.answer); if (d.pick !== undefined) { R.pick[d.pick] = d.type; paint(); return $(`#pThreat [data-name="${d.pick}"]`)?.scrollIntoView({ block: 'nearest' }); }
    if (d.name !== undefined) { const a = R.s.attackers[d.name], no = S.identify(R.s, a.id, R.pick[a.id]); if (no) say(no); else { play(a.seen ? 'good' : 'bad'); say(R.s.log.at(-1).text); delete R.pick[a.id]; mark(); } return paint(); }
    if (d.pace) { ui.pace = d.pace; R.s.pace = R.s.o.pace = PACE[d.pace][1]; for (const x of document.querySelectorAll('[data-pace]')) x.setAttribute('aria-pressed', x === b); $('#paceNote').textContent = PACE[d.pace][2] + '.'; return keep(); }
    if (d.gear) return wear(d.gear);
    if (d.view) { ui.view = d.view; applyUI(); return keep(); } if (d.mission) return startMission(+d.mission); if (d.theme) { ui.theme = d.theme; ui.accent = ''; applyUI(); drawUI(); return keep(); }
    if (d.buy) { const u = S.UPGRADE[d.buy], l = save.up[d.buy] || 0; if (save.credits >= u.cost[l]) { save.credits -= u.cost[l]; save.up[d.buy] = l + 1; keep(); play('good'); toolkitSheet(`${u.name} upgraded.`); } return; }
    if (d.get) { const a = S.ABILITY[d.get]; if (save.credits >= a.cost && !save.own[d.get]) { save.credits -= a.cost; save.own[d.get] = 1; if (save.kit.length < 2) save.kit.push(d.get); keep(); play('good'); toolkitSheet(`${a.name} is yours.${save.kit.includes(d.get) ? '' : ' You already bring two, so swap one out to use it.'}`); } return; }
    if (d.bring) { const i = save.kit.indexOf(d.bring); let out = ''; if (i >= 0) save.kit.splice(i, 1); else { if (save.kit.length > 1) out = ` ${S.ABILITY[save.kit.shift()].name} stays home.`; save.kit.push(d.bring); } keep(); play('tap'); toolkitSheet(i >= 0 ? `${S.ABILITY[d.bring].name} stays home.` : `You bring ${S.ABILITY[d.bring].name}.${out}`); return $(`[data-bring="${d.bring}"]`)?.focus(); }
    if (d.perk) { const p = { ...R.perks }; p[d.perk] = (p[d.perk] || 0) + 1; return startEndless(R.level + 1, p, R.total); }
    if (d.coach !== undefined) { R.coach++; return paint(); }
    if (d.min !== undefined) { const id = b.closest('.panel').id; edit(id, { min: !spot(id).min }); return keep(); } if (d.off !== undefined) { edit(b.closest('.panel').id, { off: true }); return keep(); }
    ({ plan, toUi: openUI, toMenu: hold })[b.id]?.();
  });
  $('#codeForm').addEventListener('submit', e => { e.preventDefault(); startCode($('#codeIn').value); });
  addEventListener('keydown', e => {
    if (phase === 'read' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (e.key === 'Escape') { e.preventDefault(); return closeDoc(); } if (/^[1-9]$/.test(e.key)) return point(e.key - 1); if (e.key === 'Tab') { const L = [...$('#doc').querySelectorAll('button:not(:disabled)')], a = document.activeElement; if (L.length && (e.shiftKey ? a === L[0] : a === L.at(-1))) { e.preventDefault(); L.at(e.shiftKey ? -1 : 0).focus(); } } return; }
    if (e.key === 'Escape') { if (!$('#ui').hidden) closeUI(); else if (phase === 'run' || phase === 'plan') hold(); else if (phase === 'hold') ACTS.unhold(); else if (phase === 'menu' && !$('#sheet').hidden) menu(); return; }
    if ((phase !== 'run' && phase !== 'plan') || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), on = e.target === $('#over') || e.target === body;
    if (k >= '1' && k <= '4') order(['scan', 'isolate', 'patch', 'restore'][k - 1]); else if (k >= '5' && k <= '8') { const s = R.s; if (phase === 'plan' && s.prepMax && !s.begun) put(Object.keys(S.DEFENSE)[k - 5]); else if (kitKeys(s)[k - 5]) use(kitKeys(s)[k - 5]); } else if (k === ' ' && !e.target.closest('button')) { e.preventDefault(); plan(); } else if (k === 'n') nextProblem(); else if (k === 't') hint(); else if (k === 'v') ACTS.view(); else if (k === 'm') wear(ui.gear === 'hardware' ? 'glass' : 'hardware'); else if (k === 'h') M.home();
    else if (on && k.startsWith('arrow')) { e.preventDefault(); M.turn({ arrowleft: .12, arrowright: -.12 }[k] || 0, { arrowup: .08, arrowdown: -.08 }[k] || 0); } else if (on && (k === '+' || k === '=')) M.zoom(.88); else if (on && k === '-') M.zoom(1.14);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) hold(); }); addEventListener('pagehide', () => { if (R) store(); });

  // ---------- a quiet demonstration behind the main menu ----------
  let demo = null, demoNext = 0, demoN = Math.random() * 1e6 | 0;
  function newDemo() { demo = S.create({ code: 'demo' + demoN++, level: 5 + demoN % 3, calls: false }); demoNext = 0; M.set(demo); M.home(); }
  function runDemo(dt) {
    if (demo.over) { if ((demoNext += dt) > 5) newDemo(); return; } S.step(demo, dt * 2); if (demo.over) { demoNext = 0; return; } if (demo.t < demoNext) return; demoNext = demo.t + 5; const K = demo.nodes.filter(n => n.inf && n.inf.known && !n.busy), a = K.find(n => !n.iso && !n.inf.locked), b = K.find(n => n.iso || n.inf.locked), w = demo.attackers.flatMap(a => a.ways).find(w => w.found && w.open), o = demo.nodes.find(n => demo.t - n.alert < S.ALERT && n.alert > n.checked);
    if (w && !demo.nodes[w.node].busy) S.order(demo, 'patch', w.node); else if (a) S.order(demo, 'isolate', a.id); else if (o) S.order(demo, 'scan', o.id); else if (b) S.order(demo, b.inf.traced || demoN % 2 ? 'restore' : 'scan', b.id);
  }

  // ---------- main loop ----------
  let last = performance.now(), drawn = 0, held = 0, aired = 0;
  function loop(now) {
    requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (phase === 'menu' && demo) runDemo(dt);
    if (phase === 'run') { const sp = R.coach !== undefined && STEPS[R.coach] ? STEPS[R.coach].speed : 1; for (let q = dt * sp * (R.s.pace || 1); q > 0; q -= .05) S.step(R.s, Math.min(.05, q)); watch(); if (R.s.over) { finish(); } else if (now - held > 4000) { held = now; store(); } }
    if (now - aired > 200) { aired = now; air(); } M.frame(now, dt); if (phase === 'run' || phase === 'plan') { moveQuick(); if (now - drawn > 120) { drawn = now; paint(); } }
  }
  M.init($('#map'), $('#over'), { select: i => { if (phase === 'run' || phase === 'plan') choose(i); }, slow: () => { body.classList.add('plain'); say('Map detail lowered to keep things smooth.'); } });
  addEventListener('resize', arrange); const barRO = new ResizeObserver(() => arrange()); barRO.observe($('#bar')); still.addEventListener('change', applyUI); document.fonts && document.fonts.ready.then(() => M.signs());
  applyUI(); menu(); M.snap(); const hot = window.claude?.hot; hot?.snapshot(() => ({ run: R && !R.s.over && phase !== 'brief' && phase !== 'end' ? R : null })); hot?.ready?.(d => { if (d && current(d.run)) resume(d.run); });
  requestAnimationFrame(loop);
  window.ZeroHour = { get run() { return R; }, get phase() { return phase; }, MISSION };       // handy for testing in the browser console
}
