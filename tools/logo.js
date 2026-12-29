// Draws the logo and every icon as SVG. Then turns them into PNG and ICO files if rsvg-convert and ImageMagick are installed.
// Run it with: npm run logo
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), at = (...p) => path.join(root, ...p), n = v => +v.toFixed(2);
const GREEN = '#33ff88', RED = '#ff4545', INK = '#eafff2', BACK = '#020a06';

// The mark: machines around a clock face. The hand has reached twelve, and that machine is infected.
function dial(cx, cy, r, w, count, gap, c = { ring: GREEN, hit: RED, hand: INK }, thin = .42) {
  const pt = (a, d) => `${n(cx + Math.sin(a) * d)} ${n(cy - Math.cos(a) * d)}`, step = Math.PI * 2 / count, g = gap / r / 2;
  const seg = i => `M${pt(i * step - step / 2 + g, r)}A${n(r)} ${n(r)} 0 0 1 ${pt(i * step + step / 2 - g, r)}`;
  const ring = [...Array(count - 1)].map((_, i) => seg(i + 1)).join('');
  return `<g fill="none" stroke-width="${n(w)}"><path stroke="${c.ring}" d="${ring}"/><path stroke="${c.hit}" d="${seg(0)}"/><path stroke="${c.hand}" stroke-width="${n(w * thin)}" d="M${n(cx)} ${n(cy + r * .3)}V${n(cy - r + w * .82)}"/></g>${thin < .5 ? `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(w * .46)}" fill="${c.hand}"/>` : ''}`;
}
// The letters: one pen stroke each, 48 wide and 60 high, with cut corners like a badge.
const LETTER = { Z: 'M-5 0H48V8L0 52V60H53', E: 'M53 0H0V60H53M0 30H44', R: 'M0 65V0H38L48 10V25L38 35H0M34 35L48 48V65', O: 'M10 0H38L48 10V50L38 60H10L0 50V10Z', H: 'M0 -5V65M48 -5V65M0 30H48', U: 'M0 -5V50L10 60H38L48 50V-5' };
const word = (text, x, y, color, gap = 24) => [...text].map((k, i) => k === ' ' ? '' : `<path transform="translate(${x + i * (48 + gap)} ${y})" fill="none" stroke="${color}" stroke-width="10" d="${LETTER[k]}"/>`).join('');
const svg = (w, h, body, title = 'Zero Hour') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}">${body}</svg>\n`;
const tile = (size, round, body) => `<rect width="${size}" height="${size}" rx="${round}" fill="${BACK}"/>${body}`;

// ZER, the dial, then HOUR. In the stacked version the two words sit on top of each other.
const line = c => word('ZER', 5, 11, c.ink) + dial(254, 41, 34, 12, 12, 5, c) + word('HOUR', 338, 11, c.ink);
const stack = c => word('ZER', 5, 11, c.ink) + dial(254, 41, 34, 12, 12, 5, c) + word('HOUR', 5, 101, c.ink, 30.67);
const dark = { ink: INK, ring: GREEN, hit: RED, hand: INK }, light = { ink: '#07301c', ring: '#0b8f4b', hit: '#d92626', hand: '#07301c' }, menu = { ink: 'currentColor', ring: 'var(--main)', hit: 'var(--bad)', hand: 'currentColor' };
const OUT = {
  'logo/logo.svg': svg(607, 82, line(dark)), 'logo/logo-light.svg': svg(607, 82, line(light)), 'logo/logo-stacked.svg': svg(294, 167, stack(dark)),
  'logo/mark.svg': svg(100, 100, dial(50, 50, 40, 13, 12, 5.5)),
  // small icons get fewer, thicker machines so they stay clear
  'favicon/favicon.svg': svg(32, 32, tile(32, 7, dial(16, 16, 11.5, 4.4, 6, 2.4, undefined, .72))), 'favicon/icon.svg': svg(512, 512, tile(512, 112, dial(256, 256, 168, 54, 12, 22))), 'favicon/icon-square.svg': svg(512, 512, tile(512, 0, dial(256, 256, 160, 51, 12, 21)))
};
if (require.main === module) {
  for (const [f, s] of Object.entries(OUT)) fs.writeFileSync(at(f), s);
  // the menu title: the same logo in the player's own colors
  const page = at('game/index.html'), html = fs.existsSync(page) && fs.readFileSync(page, 'utf8'), title = svg(607, 82, line(menu)).trim().replace(' xmlns="http://www.w3.org/2000/svg"', '');
  if (html) fs.writeFileSync(page, html.replace(/<h1>[\s\S]*?<\/h1>/, `<h1>${title}</h1>`));
  const png = (from, to, w) => execFileSync('rsvg-convert', ['-w', String(w), at(from), '-o', at(to)]);
  try {
    png('logo/logo.svg', 'logo/logo.png', 1821); png('logo/logo-light.svg', 'logo/logo-light.png', 1821); png('logo/logo-stacked.svg', 'logo/logo-stacked.png', 1176); png('logo/mark.svg', 'logo/mark.png', 1024);
    for (const s of [16, 32, 48]) png('favicon/favicon.svg', `favicon/favicon-${s}.png`, s);
    png('favicon/icon.svg', 'favicon/icon-192.png', 192); png('favicon/icon.svg', 'favicon/icon-512.png', 512); png('favicon/icon-square.svg', 'favicon/apple-touch-icon.png', 180);
    execFileSync('convert', [...[16, 32, 48].map(s => at(`favicon/favicon-${s}.png`)), at('favicon/favicon.ico')]);
    for (const f of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png']) fs.copyFileSync(at('favicon', f), at('game', f)); console.log('Logo and icons written.');
  } catch (e) { console.log('The SVG files are written. For PNG and ICO files, install rsvg-convert and ImageMagick, then run this again.\n' + e.message); }
}
module.exports = { OUT, dial, word };
