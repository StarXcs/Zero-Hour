// story.js: the words behind the rules. Evidence, business calls, real-world notes and the rival.
// Technique names and IDs come from MITRE ATT&CK v20 (attack.mitre.org). Response steps follow NIST SP 800-61 Rev. 3.
(function (root) {
  'use strict';

  // ---------- the signs each kind of attacker leaves. The documents in evidence.js match these ----------
  const SIGN = {
    ransom: 'Runs by itself once it is started. Switches off security software, uses remote control tools, opens or changes files by the thousand, and deletes backups.',
    worm: 'Runs by itself. Looks for known bugs and open doors nearby, or travels on a USB stick. Does not need the internet.',
    intruder: 'A person far away. Uses stolen accounts, normal admin tools and remote control. Switches off security software, and looks for bugs and open doors.',
    insider: 'An employee. Uses a real account, normal admin tools and USB sticks, and never needs the internet. Opens, changes or deletes a lot of files.'
  };

  // ---------- who is on the phone when a machine has to come back online ----------
  const URGENT = {
    business: ['Payroll', n => `Payroll goes out in # seconds and it needs ${n} online.`],
    hospital: ['Operating room', n => `A patient is on the table and we need ${n} online in # seconds.`],
    power: ['Control room', n => `We need ${n} back in # seconds to keep the grid balanced.`],
    factory: ['Plant manager', n => `The line stops in # seconds unless ${n} is back online.`],
    bank: ['Payments desk', n => `Payments close in # seconds and they all go through ${n}.`],
    airport: ['Gate control', n => `Two flights are boarding and they need ${n} online in # seconds.`]
  };

  // ---------- real-world notes, unlocked by meeting each thing in the game ----------
  const NIST = 'https://csrc.nist.gov/projects/incident-response', CISA = 'https://www.cisa.gov/stopransomware/ransomware-guide';
  const NOTE = {
    ransom: { group: 'Attackers', title: 'Ransomware', tech: ['T1486', 'Data Encrypted for Impact'], real: 'Real ransomware scrambles files and asks for money. Many crews also steal a copy first, so good backups do not end the problem alone.', act: 'Respond: cut off every affected machine first, then find out how far it got.' },
    worm: { group: 'Attackers', title: 'Worm', tech: ['T1210', 'Exploitation of Remote Services'], real: 'Nobody has to click anything. A worm uses a bug in a network service to copy itself to every machine it can reach.', act: 'Respond: block its path, and patch machines it has not reached yet.' },
    intruder: { group: 'Attackers', title: 'Silent intruder', tech: ['T1021', 'Remote Services'], real: 'A person moves between machines with remote access and stolen logins. Little of it looks like malware, so it can go unnoticed for weeks.', act: 'Detect: look for logins at odd hours and between machines that never talk to each other.' },
    insider: { group: 'Attackers', title: 'Insider', tech: ['T1078', 'Valid Accounts'], real: 'The account is real and so is its access. Nothing is broken into, so the clue is behavior: odd hours, odd files, odd amounts.', act: 'Respond: disable the account, and bring in HR and legal early.' },
    invoice: { group: 'Ways in', title: 'A fake invoice', tech: ['T1566.001', 'Spearphishing Attachment'], real: 'An attached file does the damage once someone opens it. The email is written to look like normal work.', act: 'Respond: remove the message from every mailbox, not only the one that reported it.' },
    password: { group: 'Ways in', title: 'A reused password', tech: ['T1078', 'Valid Accounts'], real: 'Passwords stolen from one website get tried everywhere else. If one was reused, the attacker simply logs in.', act: 'Respond: reset it and end every open session. Then turn on a second login step.' },
    usb: { group: 'Ways in', title: 'An infected USB stick', tech: ['T1091', 'Replication Through Removable Media'], real: 'A USB stick can carry an infection past every network defense, even into a network with no internet.', act: 'Protect: block unknown USB sticks, and give people a safe way to share files.' },
    vpn: { group: 'Ways in', title: 'Remote access', tech: ['T1133', 'External Remote Services'], real: 'Remote access is built to let people in from anywhere. With a stolen password or an unpatched bug, that includes attackers.', act: 'Protect: require a second login step, and patch these systems first.' },
    web: { group: 'Ways in', title: 'A website or mail bug', tech: ['T1190', 'Exploit Public-Facing Application'], real: 'Anything facing the internet gets tested by strangers all day. One missed update is enough.', act: 'Respond: patch it, then check what was reached while it was open.' },
    account: { group: 'Ways in', title: 'A trusted account', tech: ['T1078.002', 'Domain Accounts'], real: 'A company login opens many machines at once. In the wrong hands it looks exactly like normal work.', act: 'Protect: give each account only the access its job needs.' },
    backups: { group: 'Tricks', title: 'Going for the backups', tech: ['T1490', 'Inhibit System Recovery'], real: 'Attackers delete or encrypt backups first, because a company that can restore has no reason to pay.', act: 'Protect: keep one copy offline, and practice restoring from it.', link: CISA },
    backdoor: { group: 'Tricks', title: 'A second way in', tech: ['T1505.003', 'Web Shell'], real: 'A small hidden page on a server can let an attacker back in after the first hole is closed.', act: 'Respond: finding one way in is not the end. Keep looking until the evidence stops.' },
    keys: { group: 'Tricks', title: 'Stolen keys', tech: ['T1550', 'Use Alternate Authentication Material'], real: 'Computers remember a login with a token. Whoever steals the token is in, with no password and no bug needed.', act: 'Respond: end sessions and replace the keys. A patch does not help here.' },
    scan: { group: 'Response', title: 'Scan', real: 'Finding out what happened and how far it went comes first. Fix only what you can see and the rest comes back.', act: 'Detect: this is the first of the three response steps in NIST SP 800-61 Rev. 3.', link: NIST },
    isolate: { group: 'Response', title: 'Isolate', real: 'Cutting a machine off stops the spread and keeps it running, so what is in its memory can still be studied.', act: 'Respond: contain first. It buys time for everything else.', link: NIST },
    patch: { group: 'Response', title: 'Patch', real: 'Removing an attacker without closing the hole invites them back through the same door.', act: 'Respond: close the way in before you bring machines back.', link: NIST },
    restore: { group: 'Response', title: 'Rebuild', real: 'After a serious infection, teams often wipe a machine and rebuild it from a clean copy, because cleaning can miss something.', act: 'Recover: check that it is clean, then bring back the most important systems first.', link: NIST },
    decoy: { group: 'Defenses', title: 'Decoys', real: 'A decoy, often called a honeypot, looks like a real machine but does no real work. Nobody has a reason to touch it, so anyone who does is worth a look.', act: 'Detect: put decoys where an attacker would look first, and send their alerts straight to a person.' },
    wall: { group: 'Defenses', title: 'Walls between departments', real: 'Splitting a network into zones means one infected machine cannot reach everything else. MITRE lists it as mitigation M1030.', act: 'Protect: start with the systems you can least afford to lose, and allow only the traffic they need.', link: 'https://attack.mitre.org/mitigations/M1030/', name: 'M1030 Network Segmentation' },
    copy: { group: 'Defenses', title: 'Backup copies', real: 'Backups only help if the attacker cannot reach them and they really work. MITRE lists them as mitigation M1053.', act: 'Protect: keep a copy off the network, and practice restoring from it.', link: 'https://attack.mitre.org/mitigations/M1053/', name: 'M1053 Data Backup' },
    logins: { group: 'Evidence', title: 'Login logs', real: 'Windows writes event 4624 for a login that worked and 4625 for one that failed. The time and the place often say more than the result.', act: 'Detect: know what normal looks like for each account, so the odd login stands out.' },
    programs: { group: 'Evidence', title: 'Program lists', real: 'Windows can log every program that starts, as event 4688. It is often switched off, so check before you need it.', act: 'Detect: look at who started a program and from where, not only at its name.' },
    services: { group: 'Evidence', title: 'New services', real: 'Windows event 7045 marks a newly installed service, and 1102 means someone cleared the security log. Both deserve a question.', act: 'Detect: send logs to another machine, so clearing them on one does not erase the story.' },
    devices: { group: 'Evidence', title: 'Device logs', real: 'Windows can write event 6416 when it sees a new external device, such as a USB stick.', act: 'Protect: decide which devices are allowed, and log the rest.', link: 'https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/event-6416', name: 'Microsoft: event 6416' },
    header: { group: 'Evidence', title: 'Email headers', real: 'The name you see on an email is only text. The hidden header shows where replies go and whether the sender passed the checks, called SPF, DKIM and DMARC.', act: 'Respond: check the reply address and those results before trusting an unexpected invoice.' },
    pay: { group: 'Hard calls', title: 'Paying the ransom', real: 'The FBI does not support paying. Some victims paid and never got a working key, and some were attacked again.', act: 'Respond: report it to the authorities, whatever the company decides.', link: CISA },
    evidence: { group: 'Hard calls', title: 'Saving evidence', real: 'Wiping a machine also wipes the proof of what happened. Insurers, lawyers and police may all ask for it.', act: 'Respond: copy the disk and memory before you rebuild.', link: CISA },
    press: { group: 'Hard calls', title: 'Telling people', real: 'Many laws set a deadline for reporting an attack. The European NIS2 rules ask for a first warning within 24 hours.', act: 'Respond: decide who says what before an incident, not during one.' }
  };
  // Which note belongs to which kind of document.
  const PAGE = { 'Login log': 'logins', 'Remote access log': 'logins', 'Badge and computer': 'logins', 'Running programs': 'programs', 'Startup list': 'programs', 'Started programs': 'programs', 'Service changes': 'services', 'Installed software': 'services', 'Connected devices': 'devices', 'Email': 'header' };
  const techLink = id => `https://attack.mitre.org/techniques/${id.replace('.', '/')}/`;

  // ---------- the rival: one attacker who comes back in the career and prepares for the way you play ----------
  const RIVAL = {
    name: 'Tin Sparrow',
    learns: {
      iso: { habit: 'You cut infected machines off before anything else.', plan: 'it plants a second way in', trait: 'backdoor' },
      scan: { habit: 'You scan first and act second.', plan: 'it sends false alarms to waste your scans', trait: 'decoy' },
      patch: { habit: 'You patch healthy machines before they are hit.', plan: 'it carries stolen keys, so patches do not slow it down', trait: 'keys' },
      rush: { habit: 'You rebuild machines without scanning them first.', plan: 'it digs in deeper before the first alert', trait: 'deep' }
    }
  };
  // How the player worked in one run, each from 0 to 1.
  function habits(s) {
    const first = {}, seen = {}; let patch = 0, rush = 0, wipes = 0;
    for (const a of s.acts) if (a.do === 'order') {
      if (a.k && !first[a.node] && a.tool !== 'connect') first[a.node] = a.tool;
      if (a.tool === 'patch' && !a.k && !a.w) patch++;
      if (a.tool === 'scan') seen[a.node] = 1; if (a.tool === 'restore') { wipes++; if (!seen[a.node]) rush++; }
    }
    const L = Object.values(first), n = L.length; if (!n) return null;
    return { iso: L.filter(t => t === 'isolate').length / n, scan: L.filter(t => t === 'scan').length / n, patch: Math.min(1, patch / 4), rush: wipes ? rush / wipes * .9 : 0 };
  }
  const mixHabits = (old, now) => !now ? old : !old ? now : Object.fromEntries(Object.keys(now).map(k => [k, old[k] * .5 + now[k] * .5]));
  const topHabits = h => h ? Object.keys(h).filter(k => h[k] > .2).sort((a, b) => h[b] - h[a]) : [];

  root.Story = { SIGN, URGENT, NOTE, RIVAL, PAGE, techLink, habits, mixHabits, topHabits };
  if (typeof module !== 'undefined') module.exports = root.Story;
})(typeof window === 'undefined' ? globalThis : window);
