// sim.js: the rules of Zero Hour. Nothing here draws or touches the page, so it also runs in Node for tests.
// Everything about a run lives in one plain object (s), which can be saved as JSON at any moment.
(function (root) {
  'use strict';
  const { URGENT } = root.Story || require('./story.js'), Papers = root.Evidence || require('./evidence.js');

  // ---------- repeatable random numbers: the same case code always gives the same incident ----------
  const hash = str => { let h = 2166136261; for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const rnd = s => { s.r = (s.r + 0x6D2B79F5) >>> 0; let t = s.r; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (s, list) => list[Math.floor(rnd(s) * list.length)];
  const between = (s, a, b) => a + Math.floor(rnd(s) * (b - a + 1));
  const shuffle = (s, list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const cash = k => k >= 1000 ? '$' + (k / 1000).toFixed(2) + 'M' : k >= 10 || !k ? '$' + Math.round(k) + 'k' : k >= 1 ? '$' + (Math.round(k * 10) / 10) + 'k' : '$' + Math.round(k * 1000);

  // ---------- machines: cost is thousands of dollars lost for every second the machine is offline ----------
  const KIND = {
    gateway: { name: 'Internet gateway', code: 'GATE', zone: 'edge', cost: 3.6 },
    vpn: { name: 'Remote access server', code: 'VPN', zone: 'edge', cost: 1.6 },
    web: { name: 'Web server', code: 'WEB', zone: 'edge', cost: 2.4 },
    mail: { name: 'Mail server', code: 'MAIL', zone: 'edge', cost: 2 },
    hub: { name: 'Department switch', code: 'SW', zone: 'office', cost: 1.6 },
    pc: { name: 'Workstation', code: 'PC', zone: 'office', cost: 0.4 },
    core: { name: 'Core switch', code: 'CORE', zone: 'server', cost: 3.2 },
    file: { name: 'File server', code: 'FILE', zone: 'server', cost: 2 },
    app: { name: 'Application server', code: 'APP', zone: 'server', cost: 2.4 },
    db: { name: 'Database server', code: 'DATA', zone: 'server', cost: 2.4 },
    print: { name: 'Print server', code: 'PRINT', zone: 'server', cost: 0.8 },
    backup: { name: 'Backup server', code: 'BACKUP', zone: 'server', cost: 0.8 },
    login: { name: 'Login server', code: 'LOGIN', zone: 'vault', cost: 3.2 },
    jewel: { name: 'Crown jewels', code: 'JEWEL', zone: 'vault', cost: 7.2 }
  };

  const SECTOR = {
    business: { name: 'Small business', depts: [['Accounting', 'ACC'], ['Sales', 'SAL'], ['Reception', 'REC'], ['Payroll', 'PAY'], ['Design', 'DES']], jewels: ['Client records', 'Payroll ledger', 'Contract archive'], firms: ['Harbor & Pine', 'Larkfield Books', 'Oakhurst Legal', 'Tern Street Studio', 'Bellwether Travel'] },
    hospital: { name: 'Hospital', depts: [['Emergency', 'ER'], ['Radiology', 'RAD'], ['Pharmacy', 'PHA'], ['Admissions', 'ADM'], ['Laboratory', 'LAB']], jewels: ['Patient records', 'Medication orders', 'Imaging archive'], firms: ['Lakemoor General', 'St. Alder Medical', 'Westbrook Children\'s', 'Cedar Vale Clinic'] },
    power: { name: 'Power company', depts: [['Control room', 'CTL'], ['Field crews', 'FLD'], ['Billing', 'BIL'], ['Maintenance', 'MNT'], ['Trading', 'TRD']], jewels: ['Grid control', 'Turbine controls', 'Substation switching'], firms: ['Northline Power', 'Copper Ridge Electric', 'Tidewater Grid', 'Highmark Energy Co-op'] },
    factory: { name: 'Manufacturer', depts: [['Line one', 'LN1'], ['Line two', 'LN2'], ['Shipping', 'SHP'], ['Engineering', 'ENG'], ['Quality', 'QA']], jewels: ['Design vault', 'Furnace controls', 'Production recipes'], firms: ['Ironvale Works', 'Calder Tooling', 'Pinnacle Castings', 'Redfern Machine'] },
    bank: { name: 'Bank', depts: [['Branches', 'BRN'], ['Lending', 'LND'], ['Trading desk', 'TRD'], ['Fraud team', 'FRD'], ['Call center', 'CAL']], jewels: ['Payment ledger', 'Account vault', 'Transfer system'], firms: ['Fairmont Savings', 'Kestrel Trust', 'Union Quay Bank', 'Summit Mutual'] },
    airport: { name: 'Airport', depts: [['Check-in', 'CHK'], ['Baggage', 'BAG'], ['Gates', 'GAT'], ['Ground crew', 'GRD'], ['Security', 'SEC']], jewels: ['Flight schedule', 'Baggage routing', 'Passenger list'], firms: ['Marrow Bay Airport', 'Eastfield International', 'Port Halden Air'] }
  };

  // ---------- attackers ----------
  const ATTACK = {
    ransom: { name: 'Ransomware', every: 22, loud: true, about: 'Spreads to neighbors and locks machines. Patched machines are immune.' },
    worm: { name: 'Worm', every: 25, loud: true, about: 'Copies itself to every unpatched neighbor at once. Patched machines are immune.' },
    intruder: { name: 'Silent intruder', every: 25, loud: false, about: 'Moves unseen toward the crown jewels. Patching slows it down but does not stop it.' },
    insider: { name: 'Insider', every: 28, loud: false, about: 'Uses a real employee account, so patching does nothing. Isolate and rebuild instead.' }
  };
  const TRAIT = {
    fast: 'Moves faster than usual', backups: 'Goes after the backup server first', backdoor: 'Left a second way in',
    decoy: 'Sends false alarms', deep: 'Had a head start before the first alert', keys: 'Uses stolen keys: patches do not slow it down'
  };
  const SITE = {
    legacy: 'Old systems: some machines cannot be patched', flat: 'Flat network: extra links everywhere', payday: 'Payday: downtime costs 25% more',
    drilled: 'Well-drilled team: every tool is 15% faster', fresh: 'Fresh backups: rebuilds are 30% faster', patched: 'Good housekeeping: a third of the machines are already patched'
  };
  const INVOICE = ['a fake invoice someone opened', 'Remove the fake invoice', 'invoice'], REUSED = ['a reused password', 'Reset the password', 'password'];
  const WAY_IN = {
    pc: [INVOICE, REUSED], wormpc: [INVOICE, ['an infected USB stick', 'Block the USB stick', 'usb']],
    vpn: [['a stolen remote access password', 'Reset the password', 'vpn']], wormvpn: [['an old bug in the remote access server', 'Update the remote access server', 'vpn']],
    web: [['an old bug in the website', 'Fix the website bug', 'web']], mail: [['a mail server that missed an update', 'Update the mail server', 'web']],
    insider: [['a trusted employee account', 'Revoke the account', 'account']]
  };
  const NAME_A = ['Cold', 'Rusted', 'Velvet', 'Hollow', 'Silent', 'Broken', 'Pale', 'Iron', 'Crooked', 'Midnight', 'Glass', 'Copper', 'Static', 'Ashen', 'Second'];
  const NAME_B = ['Heron', 'Viper', 'Lantern', 'Jackal', 'Orchid', 'Magpie', 'Anvil', 'Locust', 'Harbor', 'Wolf', 'Needle', 'Raven', 'Mantis', 'Comet', 'Fox'];

  // ---------- the four tools ----------
  const TOOL = {
    scan: { name: 'Scan', time: 4, about: 'Finds infections here and on every neighbor. On an infected machine, it also finds evidence and shows where the infection came from.' },
    isolate: { name: 'Isolate', time: 2, about: 'Cuts it off so nothing gets in or out. Costs money while it is offline.' },
    patch: { name: 'Patch', time: 6, about: 'Protects against ransomware and worms. On the first infected machine, it closes the way in.' },
    restore: { name: 'Rebuild', time: 15, about: 'Wipes the infection and brings the machine back patched. A third faster once you have named the attacker. It also wipes any evidence.' },
    connect: { name: 'Reconnect', time: 1.2, about: 'Puts an isolated machine back on the network.' },
    tip: { name: 'Interview', time: 10, about: 'Hears out a witness.' }
  };

  // ---------- defenses: placed before the clock starts, paid from a small setup budget ----------
  const DEFENSE = {
    decoy: { name: 'Decoy', cost: 2, short: 'Fools one attacker', about: 'Fools the first attacker that comes for this machine, and shows you where it came from.' },
    wall: { name: 'Wall', cost: 2, short: 'Guards the department', about: 'Stops 6 of 10 attempts to get in or out of this whole department or zone.' },
    copy: { name: 'Backup copy', cost: 1, short: 'One fast rebuild', about: 'The first rebuild here takes a third of the time.' },
    sensor: { name: 'Sensor', cost: 1, short: 'Instant alarm', about: 'Tells you the moment this machine is infected, even by a silent attacker.' }
  };
  // ---------- abilities: bought once in the toolkit. You bring two, and each works once per incident ----------
  const ABILITY = {
    sweep: { name: 'Sweep', cost: 160, about: 'Scans every machine in a department or zone at once.' },
    cutoff: { name: 'Zone cutoff', cost: 240, about: 'Cuts off a whole department or zone at once.' },
    trip: { name: 'Tripwire', cost: 260, about: 'The next attacker to touch this machine freezes for 15 seconds, and its whole trail lights up.' },
    snap: { name: 'Instant restore', cost: 320, about: 'Brings one infected machine back clean and online right away.' }
  };

  // ---------- permanent upgrades (toolkit). Each entry: name, what one level does, cost per level ----------
  const UPGRADE = {
    crew: { name: 'Extra crew', about: 'One more job at a time', cost: [120, 320] },
    scan: { name: 'Faster scans', about: 'Scans finish 18% sooner', cost: [50, 100, 180] },
    wide: { name: 'Wide scan', about: 'Scans reach two steps out', cost: [260] },
    restore: { name: 'Faster rebuilds', about: 'Rebuilds finish 14% sooner', cost: [60, 120, 200] },
    offsite: { name: 'Off-site backups', about: 'Rebuilds stay fast when the backup server is down', cost: [140] },
    budget: { name: 'Cyber insurance', about: 'The company can absorb 12% more losses', cost: [70, 140, 240] },
    vault: { name: 'Vault door', about: 'The crown jewels hold out 8 seconds longer', cost: [110, 220] },
    pause: { name: 'Clear head', about: 'One more planning pause', cost: [80, 160] },
    intel: { name: 'Threat intel', about: 'You know the attacker type from the start', cost: [200] }
  };

  // ---------- building an incident ----------
  // o: { code, level, sector, attackers: [types], traits, site, up, firm, jewel, depts, speed, slack, pace, calls, rival, teach }
  // s.r drives the attack. s.q drives evidence and calls, so those never change where an attack goes.
  // The climb: attackers speed up quickly at first and more slowly later, and bigger incidents come with a slightly bigger budget.
  const EASE = { speed: L => 1 + .035 * Math.min(L - 1, 7) + .02 * Math.max(0, L - 8), money: L => 1 + .015 * Math.max(0, L - 5), many: n => [1, 1, 1.02, 1.36, 1.3][n] || 1.3 };
  const KEEP = ['code', 'level', 'sector', 'attackers', 'traits', 'site', 'up', 'firm', 'jewel', 'depts', 'speed', 'slack', 'pace', 'calls', 'rival', 'teach', 'kit', 'setup'];
  function create(o) {
    const s = { v: 4, walls: [], docs: [], insight: 0, kit: Object.fromEntries((o.kit || []).map(k => [k, 1])), begun: false, n: 0, acc: 0, o: Object.fromEntries(KEEP.filter(k => o[k] !== undefined).map(k => [k, o[k]])), q: { r: hash(o.code + ':story') }, acts: [], said: [], deals: [], call: null, hints: 0, spent: { wrong: 0, calls: 0 }, pace: o.pace || 1, real: 0, code: o.code, r: hash(o.code), level: o.level || 1, up: o.up || {}, t: 0, nodes: [], links: [], attackers: [], jobs: [], queue: [], log: [], trail: [], losses: 0, over: null, orders: 0, pausesUsed: 0, peak: 0 };
    const L = s.level, up = k => s.up[k] || 0;
    s.sector = o.sector || pick(s, Object.keys(SECTOR));
    const sec = SECTOR[s.sector];
    s.firm = o.firm || pick(s, sec.firms);
    s.site = o.site === undefined ? (L > 1 ? pick(s, Object.keys(SITE)) : '') : o.site;

    // machines
    const count = {};
    const add = (kind, group, label) => {
      const k = KIND[kind], key = group || k.code; count[key] = (count[key] || 0) + 1;
      const id = s.nodes.length;
      s.nodes.push({ id, kind, zone: k.zone, group: group || '', name: label || (group ? `${group}-${kind === 'hub' ? 'SW' : 'PC' + (count[key] - 1)}` : `${k.code}-${count[key]}`), cost: k.cost, inf: null, iso: false, patched: false, legacy: false, alert: -99, checked: -99, rebuilt: false, def: {} });
      return id;
    };
    const link = (a, b) => { if (a !== b && !s.links.some(l => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a))) s.links.push([a, b]); };

    const gate = add('gateway');
    const edge = shuffle(s, ['web', 'mail', 'vpn']).slice(0, L < 2 ? 1 : L < 5 ? 2 : 3).map(k => { const id = add(k); link(gate, id); return id; });
    const core = add('core');
    const depts = shuffle(s, sec.depts).slice(0, o.depts || Math.min(5, 2 + Math.floor(L / 3)));
    s.depts = depts;
    const hubs = [], pcs = [];
    for (const [, code] of depts) {
      const hub = add('hub', code); hubs.push(hub); link(hub, gate); link(hub, core);
      for (let i = 0, n = between(s, 2, L < 2 ? 2 : L < 6 ? 3 : 4); i < n; i++) { const pc = add('pc', code); pcs.push(pc); link(pc, hub); if (i && rnd(s) < .3) link(pc, pc - 1); }
    }
    const kinds = ['file', 'app', 'backup', ...shuffle(s, ['db', 'print', 'app', 'file', 'db']).slice(0, Math.min(5, Math.floor((L + 1) / 2)))];
    const servers = kinds.map(k => { const id = add(k); link(core, id); return id; });
    const login = add('login'); link(core, login);
    const jewels = [];
    for (let i = 0; i < (L >= 9 ? 2 : 1); i++) {
      const label = o.jewel && !i ? o.jewel : pick(s, sec.jewels.filter(j => !s.nodes.some(n => n.name === j)));
      const j = add('jewel', '', label); jewels.push(j); link(j, login);
      const near = servers.filter(x => ['app', 'db'].includes(s.nodes[x].kind)); link(j, pick(s, near));
    }
    s.jewels = jewels;
    for (const e of edge) if (s.nodes[e].kind !== 'vpn') link(e, pick(s, servers.filter(x => s.nodes[x].kind !== 'backup'))); else link(e, pick(s, hubs));
    const extra = Math.round(s.nodes.length * (s.site === 'flat' ? .28 : .08));
    for (let i = 0; i < extra; i++) { const a = pick(s, [...pcs, ...servers]), b = pick(s, [...servers, ...hubs]); if (s.nodes[b].kind !== 'backup') link(a, b); }
    s.near = s.nodes.map(() => []); for (const [a, b] of s.links) { s.near[a].push(b); s.near[b].push(a); }

    // site conditions and upgrades
    for (const n of s.nodes) {
      if (n.kind === 'jewel') n.legacy = true;
      else if (s.site === 'legacy' && rnd(s) < .28) n.legacy = true;
      else if (rnd(s) < (s.site === 'patched' ? .36 : .06)) n.patched = true;
      if (s.site === 'payday') n.cost *= 1.25;
    }
    s.crews = 3 + up('crew');
    s.pauses = 3 + up('pause');
    s.budget = Math.round((1350 + s.nodes.length * 27) * (1 + .12 * up('budget')) * (o.slack || 1) * EASE.money(L));
    s.hold = 32 + 8 * up('vault');
    s.breach = 0;

    // attackers
    let types = o.attackers;
    if (!types) {
      const n = L < 4 ? 1 : L < 9 ? (rnd(s) < .55 ? 2 : 1) : L < 14 ? 2 : 3;
      types = shuffle(s, Object.keys(ATTACK)).slice(0, n);
    }
    s.budget = Math.round(s.budget * EASE.many(types.length));
    const speed = (o.speed || 1) * EASE.speed(L) / (types.length > 1 ? 1.22 : 1) / (types.length > 2 ? 1.15 : 1);
    types.forEach((type, i) => {
      let traits = o.traits ? o.traits[i] || [] : L < 2 ? [] : shuffle(s, Object.keys(TRAIT).filter(t => t !== 'keys' && (t !== 'backups' || type === 'ransom'))).slice(0, L < 7 ? 1 : 2);
      let name; do name = `${pick(s, NAME_A)} ${pick(s, NAME_B)}`; while (s.attackers.some(a => a.name === name));
      const back = o.rival && o.rival.at === i; if (back) { traits = o.rival.traits || traits; name = o.rival.name; }
      const a = { id: i, type, name, rival: !!back, order: shuffle(s.q, Object.keys(ATTACK).filter(t => t !== type)), clues: [], not: [], wait: 0, met: up('intel') > 0, named: 0, traits, every: ATTACK[type].every / speed / (traits.includes('fast') ? 1.25 : 1), next: 0, seen: up('intel') > 0, gone: 0, ways: [] };
      s.attackers.push(a);
      const taken = () => s.nodes.filter(n => n.inf).map(n => n.id);
      const spots = (type === 'insider' ? pcs : type === 'intruder' ? [...edge, ...pcs.slice(0, 2)] : [...pcs, ...edge]).filter(x => !taken().includes(x));
      const ways = 1 + (traits.includes('backdoor') ? 1 : 0);
      for (let w = 0; w < ways; w++) {
        const at = pick(s, spots.filter(x => !a.ways.some(y => y.node === x))); if (at === undefined) break;
        const n = s.nodes[at], why = pick(s, WAY_IN[type === 'insider' ? 'insider' : type === 'worm' && WAY_IN['worm' + n.kind] ? 'worm' + n.kind : n.kind]);
        a.ways.push({ node: at, why: why[0], fix: why[1], note: why[2], open: true, found: false, back: 0 }); n.patched = false; n.legacy = false;
        if (!n.inf) infect(s, a, at, -1, true);
      }
      const head = (L < 2 ? 2 : L < 6 ? 3 : 4) - (types.length > 1 ? 1 : 0) + (traits.includes('deep') ? 1 : 0) - (ways > 1 ? 1 : 0);
      for (let h = 0; h < head; h++) spread(s, a, true);
      a.next = a.every * (.8 + .4 * rnd(s)); a.since = 0;
    });
    // machines hit before the clock starts are only a rumor: the player gets one alert, not the whole picture
    for (const n of s.nodes) if (n.inf) { n.inf.t = Math.round(rnd(s) * 160) / 10; n.inf.known = false; }
    s.trail.forEach(x => x.t = 0);
    const first = s.nodes.filter(n => n.inf), shown = first.filter(n => !s.attackers[n.inf.a].ways.some(w => w.node === n.id));
    const lead = pick(s, shown.length ? shown : first);
    s.prep = o.calls === false || o.setup === false || L < 2 ? 0 : L < 4 ? 3 : L < 8 ? 4 : 5; s.prepMax = s.prep;
    s.ring = { next: 22 + rnd(s.q) * 8, left: o.calls === false || L < 2 ? 0 : L < 6 ? 2 : L < 10 ? 3 : 4, used: [] };
    say(s, 'info', `${s.firm}: on-call responder connected. ${s.nodes.length} machines online.`);
    if (ATTACK[s.attackers[lead.inf.a].type].loud) { reveal(s, lead.id); say(s, 'bad', `First alert: ${lead.name} is infected. It did not start there.`, lead.id); }
    else { lead.alert = 0; say(s, 'warn', `First alert: strange activity on ${lead.name}. Scan it.`, lead.id); }
    return s;
  }

  const say = (s, tone, text, node, news) => { s.log.push({ t: s.real || 0, tone, text, node, news }); if (s.log.length > 160) s.log.shift(); };

  // ---------- how attacks move ----------
  const offline = n => n.iso || (n.inf && n.inf.locked) || n.busy === 'restore';
  const foe = (s, a) => a.seen ? a.name : s.attackers.length > 1 ? `Unknown attacker ${a.id + 1}` : 'Unknown attacker';
  const resists = (s, a, n) => (a.type === 'ransom' || a.type === 'worm') && n.patched;
  function infect(s, a, id, from, quiet) {
    const n = s.nodes[id];
    n.inf = { a: a.id, t: s.t, from, known: false, traced: false, locked: false, noise: s.t + 8 + rnd(s) * 10, hide: a.type === 'worm' && rnd(s) < .4 };
    s.trail.push({ t: s.t, a: a.id, from, to: id });
    s.moves = (s.moves || 0) + 1;
    if (!quiet && n.kind === 'jewel') { reveal(s, id); say(s, 'bad', `${a.seen ? a.name : 'The attacker'} reached the crown jewels: ${n.name}. Isolate it now.`, id, 'jewel'); }
    else if (!quiet && n.def.sensor) { reveal(s, id); say(s, 'bad', `Sensor: ${n.name} was just infected.`, id, 'sensor'); }
  }
  function spread(s, a, early) {
    const from = s.nodes.filter(n => n.inf && n.inf.a === a.id && !n.iso && n.busy !== 'restore');
    const open = (x, m) => { const n = s.nodes[m]; return !n.inf && !n.iso && n.busy !== 'restore' && !resists(s, a, n) && !(early && n.kind === 'jewel') && !(n.safe > s.t); };
    if (a.type === 'ransom' || a.type === 'worm') {
      const hits = [];
      for (const n of from) {
        let to = s.near[n.id].filter(m => open(n.id, m)); if (!to.length) continue;
        if (a.type === 'worm') to = to.filter(() => rnd(s) < .42);
        else { if (rnd(s) > .62 && !early) continue; const back = to.filter(m => s.nodes[m].kind === 'backup'); to = [a.traits.includes('backups') && back.length ? back[0] : pick(s, to)]; }
        for (const m of to) if (!hits.some(h => h[1] === m)) hits.push([n.id, m]);
        if (early && hits.length) break;
      }
      for (const [f, m] of early ? hits.slice(0, 1) : hits) if (early || !stopped(s, a, f, m)) infect(s, a, m, f, early);
      return hits.length;
    }
    // intruders and insiders look for the shortest open path to the nearest crown jewel
    const prev = new Map(from.map(n => [n.id, -1])), line = shuffle(s, from.map(n => n.id)); let goal = -1;
    for (let i = 0; i < line.length && goal < 0; i++) for (const m of shuffle(s, s.near[line[i]])) {
      if (prev.has(m) || s.nodes[m].iso || s.nodes[m].busy === 'restore' || (s.nodes[m].inf && s.nodes[m].inf.a !== a.id)) continue;
      prev.set(m, line[i]); line.push(m); if (s.nodes[m].kind === 'jewel' && !s.nodes[m].inf) { goal = m; break; }
    }
    if (goal >= 0) {
      let step = goal; while (prev.get(step) !== -1 && !(s.nodes[prev.get(step)].inf)) step = prev.get(step);
      const f = prev.get(step); if (f === -1 || !open(f, step)) return 0;
      if (a.type === 'intruder' && s.nodes[step].patched && !a.traits.includes('keys') && rnd(s) < .55) { s.nodes[step].alert = s.t; if (!early) say(s, 'warn', `Failed break-in attempt on ${s.nodes[step].name}.`, step); return 0; }
      if (!early && stopped(s, a, f, step)) return 0; infect(s, a, step, f, early); return 1;
    }
    // no way through: dig in somewhere else and wait
    if (rnd(s) < .5) { const opts = from.flatMap(n => s.near[n.id].filter(m => open(n.id, m)).map(m => [n.id, m])); if (opts.length) { const [f, m] = pick(s, opts); if (!early && stopped(s, a, f, m)) return 0; infect(s, a, m, f, early); return 1; } }
    return 0;
  }

  // ---------- departments and zones ----------
  const area = n => n.group || n.zone, members = (s, key) => s.nodes.filter(n => area(n) === key);
  const areaName = (s, key) => (s.depts.find(d => d[1] === key) || [{ edge: 'the internet edge', server: 'the server room', vault: 'the vault' }[key]])[0];
  // Lights up an attacker's trail from one machine back to where it started.
  function trace(s, a, id) { let first = true; for (let k = 0; id >= 0 && k < 40; k++) { const n = s.nodes[id]; if (!n.inf || n.inf.a !== a.id) break; reveal(s, id, true); if (first) { addClue(s, a, id); first = false; } id = n.inf.from; } }
  // Does a tripwire, a decoy or a wall stop this attempt?
  function stopped(s, a, f, m) {
    const n = s.nodes[m], from = f >= 0 ? s.nodes[f] : null, src = from ? ` It came from ${from.name}.` : '';
    if (n.trip) { n.trip = false; a.stun = 15; if (from) trace(s, a, f); say(s, 'good', `The tripwire on ${n.name} went off. The attacker is frozen for 15 seconds, and its trail is open.`, m, 'trap'); return true; }
    if (n.def.decoy) { n.def.decoy = false; a.stun = 6; if (from) { reveal(s, f, true); addClue(s, a, f); } say(s, 'good', `The decoy next to ${n.name} fooled the attacker.${src}`, f >= 0 ? f : m, 'trap'); return true; }
    if (from && area(from) !== area(n)) { const w = s.walls.find(k => k === area(from) || k === area(n)); if (w && rnd(s) < .6) { if (!(from.inf && from.inf.known)) from.alert = s.t; say(s, 'warn', `The wall around ${areaName(s, w)} stopped something coming from ${from.name}.`, f); return true; } }
    return false;
  }
  const canPlace = (s, what, id) => { const n = s.nodes[id], d = DEFENSE[what]; if (!n || !d || s.begun || s.over) return 'Defenses go in before the clock starts.'; if (what === 'wall' ? s.walls.includes(area(n)) : n.def[what]) return ''; if (s.prep < d.cost) return `Needs ${d.cost} points.`; return n.kind === 'jewel' && what === 'decoy' ? 'Put it on a machine that leads here instead.' : ''; };
  // Placing the same defense twice takes it away again.
  function place(s, what, id) {
    const no = canPlace(s, what, id); if (no) return no; const n = s.nodes[id], key = area(n), cost = DEFENSE[what].cost; note(s, { do: 'place', what, node: id });
    if (what === 'wall') { const i = s.walls.indexOf(key); if (i >= 0) { s.walls.splice(i, 1); s.prep += cost; } else { s.walls.push(key); s.prep -= cost; } } else { n.def[what] = !n.def[what]; s.prep += n.def[what] ? -cost : cost; } return '';
  }
  function begin(s) { s.begun = true; for (const n of s.nodes) if (n.def.sensor && n.inf && !n.inf.known) { reveal(s, n.id); say(s, 'bad', `Sensor: ${n.name} is already infected.`, n.id, 'sensor'); } }

  // ---------- abilities ----------
  const canUse = (s, what, id) => { const n = s.nodes[id]; if (!s.kit[what]) return 'Already used.'; if (!n || s.over) return 'Pick a machine first.'; if (what === 'snap' && !(n.inf && n.inf.known)) return 'Only for a machine you know is infected.'; if (what === 'trip' && n.inf && n.inf.known) return 'Too late, this one is infected.'; if (what === 'cutoff' && members(s, area(n)).every(x => x.iso)) return 'Already cut off.'; return ''; };
  function use(s, what, id) {
    const no = canUse(s, what, id); if (no) return no; const n = s.nodes[id], key = area(n), L = members(s, key), where = areaName(s, key); note(s, { do: 'use', what, node: id }); s.kit[what]--; s.used = (s.used || 0) + 1;
    if (what === 'cutoff') { for (const x of L) if (x.busy !== 'restore') x.iso = true; say(s, 'info', `Zone cutoff: ${L.length} machines in ${where} are offline.`, id); }
    if (what === 'trip') { n.trip = true; say(s, 'info', `Tripwire set on ${n.name}.`, id); }
    if (what === 'snap') { const deal = s.deals.find(d => d.id === 'evidence'); if (deal) breakDeal(s, deal, `Legal: ${n.name} was wiped too early. The evidence is gone, and it cost ${cash(deal.lose)}.`); s.jobs = s.jobs.filter(j => j.node !== id); s.queue = s.queue.filter(q => q.node !== id); finish(s, { tool: 'restore', node: id }); }
    if (what === 'sweep') {
      const fresh = L.filter(x => x.inf && !x.inf.known).map(x => x.id); let clue = null; for (const x of L) { x.checked = s.t; const was = x.inf && x.inf.traced; reveal(s, x.id, true); if (x.inf && !was && !clue) clue = addClue(s, s.attackers[x.inf.a], x.id); }
      s.lastScan = { node: id, area: where, fresh, source: '', clue: clue && clue.kind, a: clue ? s.nodes[clue.node].inf.a : -1 }; say(s, fresh.length ? 'bad' : 'good', `Sweep of ${where}: ${fresh.length ? `${fresh.length} infected ${fresh.length === 1 ? 'machine' : 'machines'} found.` : 'nothing new.'}`, id, 'scan');
    }
    assign(s); return '';
  }

  // ---------- what the player finds out ----------
  function reveal(s, id, traced) {
    const n = s.nodes[id]; if (!n.inf) return false;
    const a = s.attackers[n.inf.a], fresh = !n.inf.known;
    n.inf.known = true; if (traced) n.inf.traced = true;
    a.met = true;
    if (traced) for (const w of a.ways) if (w.node === id && !w.found) { w.found = true; w.doc = Papers.entry(w.note, w.why, () => rnd(s.q)); w.doc.node = id; say(s, 'good', `Found a way in: ${n.name}, through ${w.why}. ${w.fix} with Patch.`, id, 'way'); }
    return fresh;
  }
  // Evidence: the first two clues point at different pairs, so together they leave one answer.
  function addClue(s, a, id) {
    if (a.seen || a.clues.length > 2) return null; const other = a.order[a.clues.length], key = Object.keys(Papers.DOC).find(k => { const p = k.split(' '); return p.includes(a.type) && p.includes(other); });
    const c = { ...Papers.clue(key, () => rnd(s.q), s.docs), fits: key.split(' '), node: id }; c.text = c.find; s.docs.push(c.id); a.clues.push(c); a.met = true; return c;
  }
  // Every document the player holds: findings about each attacker, and how it got in.
  const papers = s => s.attackers.flatMap(a => [...a.clues.map((doc, i) => ({ key: `c${a.id}.${i}`, a: a.id, doc })), ...a.ways.flatMap((w, i) => w.doc && w.found ? [{ key: `w${a.id}.${i}`, a: a.id, doc: w.doc, way: true }] : [])]);
  // The player points at a line. Two misses and the answer is shown.
  function read(s, key, row) {
    const p = papers(s).find(x => x.key === key), d = p && p.doc; if (!d || d.read || d.wrong.includes(row)) return ''; note(s, { do: 'read', key, row });
    if (d.bad.includes(row)) { d.read = d.wrong.length + 1; s.insight += d.wrong.length ? 50 : 100; return 'right'; } d.wrong.push(row); if (d.wrong.length > 1) { d.read = 3; return 'shown'; } return 'wrong';
  }
  // Which kinds of attacker are still possible. With seen = true, only documents the player has read count.
  const fits = (a, seen) => a.clues.filter(c => !seen || c.read).reduce((L, c) => L.filter(t => c.fits.includes(t)), Object.keys(ATTACK)).filter(t => !a.not.includes(t));
  const wrongCost = s => Math.round(s.budget * .05 / 5) * 5;
  function identify(s, id, type) {
    const a = s.attackers[id]; if (!a || s.over || a.seen || a.gone || a.not.includes(type)) return 'You already know that.'; if (!a.met) return 'Find an infected machine first.';
    if (s.t < a.wait) return `Your team is still recovering from the last mistake. Try again in ${Math.ceil((a.wait - s.t) / s.pace)} seconds.`;
    note(s, { do: 'name', id, type });
    if (type === a.type) { a.seen = true; a.named = s.real || .1; say(s, 'good', `You named it: ${ATTACK[a.type].name}, code name ${a.name}. Rebuilds are faster now.`, undefined, 'named'); return ''; }
    const cost = wrongCost(s); a.not.push(type); a.wait = s.t + 15; charge(s, cost, 'wrong'); say(s, 'bad', `It is not ${type === 'intruder' ? 'a silent intruder' : type === 'insider' ? 'an insider' : type === 'worm' ? 'a worm' : 'ransomware'}. Following the wrong plan cost ${cash(cost)}.`, undefined, 'wrong'); return '';
  }
  const note = (s, x) => { s.acts.push({ n: s.n, ...x }); };
  const charge = (s, k, why) => { s.losses = Math.min(s.budget, s.losses + k); s.spent[why] += k; };
  const refund = (s, k) => { const x = Math.min(k, s.losses); s.losses -= x; s.spent.calls -= x; };
  const reach = (s, id, steps) => { const got = new Set([id]); for (let i = 0; i < steps; i++) for (const x of [...got]) for (const m of s.near[x]) got.add(m); return [...got]; };

  // ---------- orders ----------
  // Returns '' when the order is allowed, or a short reason when it is not. Never hints at hidden infections.
  function refuse(s, tool, id) {
    const n = s.nodes[id]; if (!n || s.over) return 'The run is over.';
    if (tool === 'isolate' && n.iso) return 'Already isolated.';
    if (tool === 'connect' && !n.iso) return 'Already connected.';
    if (tool === 'restore' && !(n.inf && n.inf.known)) return 'No known infection here. Scan it first.';
    if (tool === 'patch') {
      const way = s.attackers.some(a => a.ways.some(w => w.node === id && w.open));
      if (n.kind === 'jewel') return 'The crown jewels cannot be patched while running.';
      if (n.legacy && !way) return 'This system is too old to patch.';
      if (n.patched && !(way && s.attackers.some(a => a.ways.some(w => w.node === id && w.open && w.found)))) return 'Already patched.';
    }
    return '';
  }
  const duration = (s, tool, id) => {
    const up = k => s.up[k] || 0; let d = TOOL[tool].time;
    if (tool === 'scan') d *= 1 - .18 * up('scan');
    if (tool === 'restore') { d *= 1 - .14 * up('restore'); if (s.site === 'fresh') d *= .7; const b = s.nodes.find(n => n.kind === 'backup'); if (b && !up('offsite') && (offline(b) || (b.inf && b.inf.known))) d *= 1.7; const f = id >= 0 && s.nodes[id].inf; if (f && s.attackers[f.a].seen) d *= .67; if (id >= 0 && s.nodes[id].def.copy) d *= .35; }
    return d * (s.site === 'drilled' ? .85 : 1);
  };
  // Giving the same order twice takes it off the waiting list.
  function order(s, tool, id) {
    const at = s.queue.findIndex(q => q.tool === tool && q.node === id);
    if (at >= 0) { note(s, { do: 'order', tool, node: id, off: 1 }); s.queue.splice(at, 1); return 'removed'; }
    if (s.jobs.some(j => j.tool === tool && j.node === id)) return 'A crew is already doing that.';
    const no = refuse(s, tool, id); if (no) return no;
    const f = s.nodes[id].inf; note(s, { do: 'order', tool, node: id, ...(f && f.known ? { k: 1 } : {}), ...(s.attackers.some(a => a.ways.some(w => w.node === id && w.found && w.open)) ? { w: 1 } : {}) });
    s.queue.push({ tool, node: id }); s.orders++; assign(s); return '';
  }
  function assign(s) {
    for (let i = 0; i < s.queue.length && s.jobs.length < s.crews; i++) {
      const q = s.queue[i]; if (s.jobs.some(j => j.node === q.node)) continue;      // one crew per machine
      s.queue.splice(i--, 1); if (refuse(s, q.tool, q.node)) continue;
      const d = duration(s, q.tool, q.node), deal = s.deals.find(x => x.id === 'evidence'); if (q.tool === 'restore' && deal) breakDeal(s, deal, `Legal: ${s.nodes[q.node].name} was rebuilt too early. The evidence is gone, and it cost ${cash(deal.lose)}.`);
      s.jobs.push({ tool: q.tool, node: q.node, t: 0, time: d }); s.nodes[q.node].busy = q.tool;
    }
  }
  function finish(s, job) {
    if (job.tool === 'tip') { const a = s.attackers[job.a], c = addClue(s, a, -1); say(s, 'info', c ? `The witness brought a document: ${c.kind.toLowerCase()}.` : 'The witness had nothing new.', undefined, c ? 'tip' : ''); return job; }
    const n = s.nodes[job.node]; n.busy = '';
    if (job.tool === 'isolate') { n.iso = true; say(s, 'info', `${n.name} is isolated.`, n.id); }
    if (job.tool === 'connect') { n.iso = false; say(s, 'info', `${n.name} is back online.`, n.id); }
    if (job.tool === 'patch') {
      n.patched = true; let shut = '';
      for (const a of s.attackers) for (const w of a.ways) if (w.node === n.id && w.open) { w.open = false; w.found = true; a.met = true; shut = w.why; }
      say(s, 'good', shut ? `Way in closed on ${n.name}: ${shut}.` : `${n.name} is patched.`, n.id);
    }
    if (job.tool === 'restore') {
      if (n.inf) { const a = s.attackers[n.inf.a]; for (const w of a.ways) if (w.node === n.id) w.back = s.t + 26; }
      n.inf = null; n.iso = false; n.rebuilt = true; n.def.copy = false; if (!n.legacy) n.patched = true; n.safe = s.t + 10; say(s, 'good', `${n.name} is rebuilt and clean.`, n.id);
    }
    if (job.tool === 'scan') {
      const all = reach(s, n.id, 1 + (s.up.wide ? 1 : 0)), traced = n.inf && n.inf.traced; let found = 0; const fresh = all.filter(x => s.nodes[x].inf && !s.nodes[x].inf.known);
      for (const x of all) { s.nodes[x].checked = s.t; if (reveal(s, x, x === n.id)) found++; }
      const source = n.inf && !traced && n.inf.from >= 0 ? s.nodes[n.inf.from].name : ''; const f = n.inf, clue = f && !traced ? addClue(s, s.attackers[f.a], n.id) : null; s.lastScan = { node: n.id, fresh, source, clue: clue && clue.kind, a: f ? f.a : -1 };
      if (f && !traced) for (const d of [...s.deals]) if (d.id === 'evidence' && ++d.got >= d.need) { s.deals.splice(s.deals.indexOf(d), 1); refund(s, d.gain); settle(s, d, -d.gain); say(s, 'good', `Legal has what it needs. Insurance paid back ${cash(d.gain)}.`); }
      if (clue) say(s, 'info', `Evidence from ${n.name}: ${clue.kind.toLowerCase()}.`, n.id);
      say(s, found ? 'bad' : source ? 'warn' : 'good', `Scan from ${n.name}: ${found ? `${found} infected ${found === 1 ? 'machine' : 'machines'} found.` : source ? `infected by ${source}.` : 'nothing new.'}`, n.id, found || source || clue ? 'scan' : '');
    }
    return job;
  }

  // ---------- calls from the business: each one looks at the incident and returns a question, or nothing if it does not fit ----------
  const R5 = k => Math.round(k / 5) * 5, secs = (s, t) => Math.round(t / (s.pace || 1)), firstFoe = (s, ok) => s.attackers.find(a => !a.gone && ok(a));
  const CALL = {
    online: s => {
      const n = s.nodes.filter(x => offline(x) && x.busy !== 'restore' && !['pc', 'jewel', 'print', 'backup'].includes(x.kind)).sort((a, b) => b.cost - a.cost)[0]; if (!n) return null;
      const [who, text] = URGENT[s.sector], win = R5(s.budget * .03), lose = R5(s.budget * .08), no = R5(s.budget * .03);
      return { who, node: n.id, win, lose, no, text: text(n.name).replace('#', secs(s, 60)), opts: [['Promise it', `Online when the time is up: ${cash(win)} back. If not: lose ${cash(lose)}.`], ['Say no', `Lose ${cash(no)} now.`]] };
    },
    ransom: s => {
      const a = firstFoe(s, x => x.type === 'ransom' && x.seen), shut = a && s.nodes.filter(n => n.inf && n.inf.a === a.id && n.inf.locked); if (!a || !shut.length) return null; const pay = R5(s.budget * .14);
      return { who: 'Chief executive', a: a.id, pay, text: `They want ${cash(pay)} to unlock our machines. Do we pay?`, opts: [['Pay the ransom', `Lose ${cash(pay)} now. The key may not work, and they will know you pay.`], ['Refuse', 'Costs nothing now. They will hit back right away.']] };
    },
    evidence: s => {
      if (s.nodes.filter(n => n.inf && n.inf.known && !n.inf.traced && n.busy !== 'restore').length < 2 || s.jobs.some(j => j.tool === 'restore')) return null; const gain = R5(s.budget * .05), lose = R5(s.budget * .05), no = R5(s.budget * .02);
      return { who: 'Legal', gain, lose, no, text: 'We need proof of what happened. Please do not wipe anything until you have saved evidence.', opts: [['Agree', `Scan 2 infected machines before you rebuild any: ${cash(gain)} back from insurance. Rebuild too early: lose ${cash(lose)}.`], ['Say no', `Insurance pays less. Lose ${cash(no)} now.`]] };
    },
    press: s => {
      if (s.nodes.filter(n => n.inf && n.inf.known).length < 3) return null; const now = R5(s.budget * .03), leak = R5(s.budget * .09);
      return { who: 'Press office', now, leak, text: 'A reporter heard that something is wrong. Do we tell our customers now?', opts: [['Tell them now', `Lose ${cash(now)} now, and it is settled.`], ['Say nothing yet', `If this is not over in ${secs(s, 60)} seconds, the story breaks and costs ${cash(leak)}.`]] };
    },
    hire: s => { if (s.crews > 5) return null; const cost = R5(s.budget * .06); return { who: 'Outside response team', cost, text: 'We can have a crew on your network in a moment. Do you want us?', opts: [['Hire them', `Lose ${cash(cost)} now. One more crew until this is over.`], ['No thanks', `You keep working with ${s.crews} crews.`]] }; },
    plug: s => {
      const d = s.depts.find(([, g]) => { const L = s.nodes.filter(n => n.group === g); return L.filter(n => n.inf && n.inf.known).length > 1 && L.filter(n => !offline(n)).length > 1; }); if (!d) return null;
      const L = s.nodes.filter(n => n.group === d[1] && !offline(n)), rate = L.reduce((c, n) => c + n.cost, 0) * (s.pace || 1);
      return { who: 'Chief executive', group: d[1], text: `${d[0]} is a mess. I want the whole department cut off right now.`, opts: [['Cut it off', `${L.length} machines go offline at once. Costs ${cash(rate)} a second until you reconnect them.`], ['Keep it running', 'No cost now, but the infection can keep moving there.']] };
    },
    tip: s => { const a = firstFoe(s, x => x.met && !x.seen && x.clues.length < 2); return a ? { who: 'Help desk', a: a.id, text: 'Someone here noticed something odd just before this started. Can you spare a crew to hear them out?', opts: [['Send a crew', 'One crew is busy for 10 seconds. You get one more clue.'], ['No time', 'Every crew keeps working. No clue.']] } : null; }
  };
  function ringUp(s) {
    const L = [...new Set([...(s.o.calls || []), ...shuffle(s.q, Object.keys(CALL))])].filter(k => !s.ring.used.includes(k));
    for (const id of L) { const c = CALL[id](s); if (!c) continue; s.call = { id, ...c }; s.ring.used.push(id); s.ring.left--; s.ring.next = s.t + 32 + rnd(s.q) * 16; say(s, 'warn', `Call from ${c.who}: ${c.text}`, c.node); return; }
    s.ring.next = s.t + 5;
  }
  const settle = (s, d, cost) => { const x = s.said.find(y => y.id === d.id); if (x) x.cost = (x.cost || 0) + cost; };
  function breakDeal(s, d, text) { s.deals.splice(s.deals.indexOf(d), 1); charge(s, d.lose, 'calls'); settle(s, d, d.lose); say(s, 'bad', text, undefined, 'deal'); }
  function due(s, d) {
    if (d.id === 'press') return breakDeal(s, d, `The story is out before you told anyone. It cost ${cash(d.lose)}.`);
    const n = s.nodes[d.node]; if (offline(n)) return breakDeal(s, d, `${n.name} was not online in time. The broken promise cost ${cash(d.lose)}.`);
    s.deals.splice(s.deals.indexOf(d), 1); refund(s, d.win); settle(s, d, -d.win); say(s, 'good', `${n.name} was online in time. You kept your promise and saved ${cash(d.win)}.`, n.id);
  }
  function answer(s, i) {
    const c = s.call; if (!c || s.over) return; note(s, { do: 'answer', i }); s.call = null; const yes = i === 0, me = { id: c.id, who: c.who, i, label: c.opts[i][0], t: s.real, cost: 0 }; s.said.push(me);
    const pay = k => { charge(s, k, 'calls'); me.cost += k; }; say(s, 'info', `Your answer to ${c.who}: ${c.opts[i][0]}.`);
    if (c.id === 'online') yes ? s.deals.push({ id: 'online', node: c.node, due: s.t + 60, win: c.win, lose: c.lose }) : pay(c.no);
    if (c.id === 'evidence') yes ? s.deals.push({ id: 'evidence', need: 2, got: 0, gain: c.gain, lose: c.lose }) : pay(c.no);
    if (c.id === 'press') yes ? pay(c.now) : s.deals.push({ id: 'press', due: s.t + 60, lose: c.leak });
    if (c.id === 'hire' && yes) { pay(c.cost); s.crews++; }
    if (c.id === 'tip' && yes) s.jobs.push({ tool: 'tip', node: -1, a: c.a, t: 0, time: TOOL.tip.time });
    if (c.id === 'plug' && yes) for (const n of s.nodes) if (n.group === c.group && n.busy !== 'restore') n.iso = true;
    if (c.id === 'ransom') {
      const a = s.attackers[c.a];
      if (!yes) a.next = Math.min(a.next, s.t + 3);
      else { pay(c.pay); a.every *= .8; if (rnd(s.q) < .7) { a.next = s.t + 30; for (const n of s.nodes) if (n.inf && n.inf.a === a.id && n.inf.locked) { n.inf.locked = false; n.inf.t = s.t + 10; } say(s, 'warn', 'The key worked. The machines are open again, but still infected.'); } else say(s, 'bad', 'The key did not work. The money is gone.', undefined, 'deal'); }
    }
    assign(s);
  }

  // ---------- one step of time ----------
  const lossRate = s => .8 + s.nodes.reduce((c, n) => c + (offline(n) ? n.cost : n.inf && n.inf.known && s.attackers[n.inf.a].type === 'worm' ? n.cost * .25 : 0), 0);
  // Time always moves in equal ticks. That makes a run repeatable, which is how the debrief can test other choices.
  const TICK = .1;
  function step(s, dt) { s.acc += dt; while (s.acc >= TICK && !s.over && !s.call) { s.acc -= TICK; tick(s); } if (s.over || s.call) s.acc = 0; }
  function tick(s) {
    if (s.over || s.call) return; if (!s.begun) begin(s); const dt = TICK, pace = s.pace || 1; s.n++; s.t += dt; s.real = (s.real || 0) + dt / pace;
    for (let i = 0; i < s.jobs.length; i++) { const j = s.jobs[i]; j.t += dt / pace; if (j.t >= j.time) { s.jobs.splice(i--, 1); finish(s, j); s.done = (s.done || 0) + 1; s.lastTool = j.tool; s.lastNode = j.node; } }
    assign(s);

    for (const n of s.nodes) if (n.inf) {
      const f = n.inf, a = s.attackers[f.a], loud = ATTACK[a.type].loud;
      if (loud && !f.known && s.t - f.t > (a.type === 'ransom' ? 3 : 5) && !f.hide) { reveal(s, n.id); say(s, 'bad', `${n.name} is infected.`, n.id); }
      if (a.type === 'ransom' && !f.locked && s.t - f.t > 26 && !n.iso && !(s.o.teach && !a.seen)) { f.locked = true; reveal(s, n.id); say(s, 'bad', `${n.name} is locked by ransomware.`, n.id); if (!a.seen) { a.seen = true; say(s, 'info', `It left a ransom note, so now everyone knows: Ransomware, code name ${a.name}.`); } }
      if (!f.known && s.t > f.noise && !n.iso) {
        f.noise = s.t + 20 + rnd(s) * 12; const m = rnd(s) < .68 ? n.id : pick(s, s.near[n.id]); s.nodes[m].alert = s.t;
        say(s, 'warn', pick(s, loud ? ['Strange traffic from %.', 'Unknown program running on %.'] : ['Unusual login on %.', 'Files copied at an odd hour on %.']).replace('%', s.nodes[m].name), m);
      }
    }
    for (const a of s.attackers) {
      if (a.gone) continue;
      if (a.traits.includes('decoy') && rnd(s) < dt / 28) { const n = pick(s, s.nodes.filter(x => x.kind !== 'jewel')); n.alert = s.t; say(s, 'warn', `Unusual login on ${n.name}.`, n.id); }
      if (s.t >= a.next) { spread(s, a); a.since = s.t; a.next = s.t + a.every * (.8 + .4 * rnd(s)) + (a.stun || 0); a.stun = 0; }
      for (const w of a.ways) {
        const n = s.nodes[w.node]; if (!w.open || n.inf || n.iso || n.busy === 'restore') continue;
        if (!w.back) w.back = s.t + 26;
        if (s.t >= w.back) { w.back = 0; if (stopped(s, a, -1, n.id)) continue; infect(s, a, n.id, -1); w.found = true; reveal(s, n.id, true); say(s, 'bad', `${a.seen ? a.name : 'The attacker'} came back through ${n.name}. Close the way in with Patch.`, n.id, 'back'); }
      }
      if (!a.ways.some(w => w.open) && !s.nodes.some(n => n.inf && n.inf.a === a.id)) { a.gone = s.real; a.seen = true; say(s, 'good', `${a.name} is out of the network.`, undefined, 'gone'); }
    }
    const hit = s.jewels.map(j => s.nodes[j]).filter(n => n.inf && !n.iso && n.busy !== 'restore');
    if (hit.length) s.breach += dt;
    const rate = lossRate(s); s.losses += rate * dt; s.peak = Math.max(s.peak, s.nodes.filter(n => n.inf).length);

    if (s.breach >= s.hold) end(s, false, `${hit[0].name} was stolen.`, 'jewel');
    else if (s.losses >= s.budget) { s.losses = s.budget; end(s, false, 'The company ran out of money.', 'money'); }
    else if (s.attackers.every(a => a.gone)) end(s, true, 'Every attacker is out and every way in is closed.', 'win');
    else { for (const d of [...s.deals]) if (d.due && s.t >= d.due) due(s, d); if (s.t >= s.ring.next && s.ring.left > 0 && !hit.length) ringUp(s); }
  }
  function end(s, won, why, how) { if (won) for (const d of [...s.deals]) if (d.id === 'online') due(s, d); s.deals = []; s.over = { won, why, how, t: s.real }; for (const n of s.nodes) if (n.inf) n.inf.known = true; for (const a of s.attackers) { a.seen = true; for (const w of a.ways) w.found = true; } s.jobs = []; s.queue = []; s.over.score = score(s); s.over.grade = grade(s); }
  // machines the attackers could reach next, as far as the player can tell
  const atRisk = (s, id) => { const n = s.nodes[id]; if (!n.inf || !n.inf.known || offline(n)) return []; const a = s.attackers[n.inf.a]; return s.near[id].filter(m => { const x = s.nodes[m]; return !(x.inf && x.inf.known) && !offline(x) && !(a.seen && resists(s, a, x)); }); };
  const score = s => {
    const kept = Math.max(0, 1 - s.losses / s.budget);
    if (!s.over || !s.over.won) return Math.max(0, Math.round(Math.min(1500, s.t * 4) + s.attackers.filter(a => a.gone).length * 600 + s.insight + s.attackers.filter(a => a.named).length * 300 - s.hints * 100));
    return Math.round((2000 + s.insight + s.attackers.filter(a => a.named).length * 300 - s.hints * 100 + kept * 6000 + Math.max(0, 420 - s.real) * 3 + (s.pauses - s.pausesUsed) * 150 + (s.level - 1) * 250) * (1 + ((s.pace || 1) - 1) * .4));
  };
  const grade = s => { if (!s.over.won) return 'F'; const k = 1 - s.losses / s.budget; return k > .82 ? 'S' : k > .68 ? 'A' : k > .48 ? 'B' : k > .22 ? 'C' : 'D'; };

  const ALERT = 24;                                      // seconds an alert stays on the map
  root.Sim = { ALERT, TICK, CALL, cash, create, step, tick, order, answer, identify, fits, foe, papers, read, place, canPlace, use, canUse, area, areaName, members, DEFENSE, ABILITY, wrongCost, atRisk, refuse, duration, lossRate, offline, hash, rnd, pick, shuffle, reach, KIND, SECTOR, ATTACK, TRAIT, SITE, TOOL, UPGRADE };
  if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window === 'undefined' ? globalThis : window);
