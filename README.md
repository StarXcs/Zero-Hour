<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="logo/logo.svg"><img src="logo/logo-light.svg" alt="Zero Hour" width="520"></picture></p>

Zero Hour is a cybersecurity incident response game that runs in the browser. Someone is inside a company's network. You find where they got in, work out who they are, and clean every infected machine before the money runs out.

![A hospital network under attack, seen as a city of servers](screenshots/city.jpg)

## Play it

Open `game/index.html` in a browser. There is nothing to install. Start with **Career**: the first mission teaches the tools.

## How an incident works

1. **Get ready.** Spend a few points on a decoy, a wall around a department, a backup copy or a sensor.
2. **Respond.** Scan, isolate, patch and rebuild machines while the attack spreads. The clock stops for important news, and you can pause to plan.
3. **Read the evidence.** Scans bring back login logs, emails, program lists and other documents. Find the line that doesn't belong.
4. **Name the attacker.** Ransomware, a worm, a silent intruder or an insider: each leaves different signs.
5. **Answer the phone.** The business calls with hard choices, such as paying a ransom or telling the press.
6. **Learn from it.** The debrief replays your run and looks for the decision that mattered most.

There is a career of 10 missions with a rival who learns your habits, a daily incident that is the same for everyone, and endless mode.

| Read the evidence | Get ready |
|---|---|
| ![A list of programs with one suspicious line marked](screenshots/evidence.jpg) | ![Choosing defenses before the clock starts](screenshots/setup.jpg) |
| **Constellation view** | **Floors view, glass machines** |
| ![The network as rings around the vault](screenshots/constellation.jpg) | ![The network as stacked floors](screenshots/floors.jpg) |

## The security behind it

The 28 field notes unlock as you play and explain the real version of each attack, defense and log. They use MITRE ATT&CK techniques and mitigations, the NIST SP 800-61 Rev. 3 response steps, CISA's ransomware guide and Windows event IDs.

The companies, people and attacks are made up. The game teaches ideas, and it is not a response plan.

## How it's built

- Plain JavaScript, HTML and CSS. No framework, no libraries and no build step.
- The 3D map is drawn by its own WebGL2 renderer. All machines, icons and sounds are made in code.
- The rules run separately from the screen, and the same case always starts the same way. That lets the debrief replay a run exactly, and lets the tests play hundreds of incidents.
- Six color themes, movable panels, an old terminal look, keyboard controls, a phone layout and a reduced motion setting.

| Path | Contents |
|---|---|
| `game/sim.js` | The rules: network, attackers, tools, defenses, abilities, scoring |
| `game/evidence.js` | The documents a scan brings back |
| `game/story.js` | Attacker signs, field notes and the rival |
| `game/debrief.js` | Replays a run to find the decision that mattered |
| `game/map3d.js`, `game/gear.js` | The 3D map and its machines |
| `game/game.js`, `game/style.css` | Interface, missions, saving and sound |
| `tests/` | Automated checks and a small local server |
| `logo/`, `favicon/`, `screenshots/` | Images. `tools/logo.js` draws the logo and icons |

## Put it online

Upload the `game` folder to any static host. For GitHub Pages, open the repository's **Settings**, then **Pages**, and deploy from the main branch and the root folder. The game is then at `https://YOUR-NAME.github.io/YOUR-REPOSITORY/game/`.

## Test it

You need a current version of [Node.js](https://nodejs.org).

```
npm test
```

This checks the documents and that every debrief replays its run exactly. `npm run test:balance` lets automated players of three skill levels play every mission and prints how often they win. The browser tests also need Google Chrome:

```
npm install
npm run test:browser
```

`npm start` serves the game at `http://localhost:8123/game/`.

## Good to know

- Progress is saved in the player's own browser (`localStorage`, key `zerohour.v1`). Clearing site data erases it.
- The map needs WebGL2, which current browsers have. Without it, the game is still playable from the **All machines** panel.
- The fonts load from Google Fonts. Offline, the game uses standard fonts.
