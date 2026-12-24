// Draws the rewards (docs/superpowers/specs/2026-12-24-achievements-rewards-and-look.md).
//   node scripts/rewards/draw.mjs [out folder]
// Every piece is an object from the trade or from home, in flat inks with one dark
// outline, like an enamel pin or a screen print: no gradients, no glow. Geometry that
// repeats (turns, strands, slots, lamps) is worked out here, so it is exact.
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = process.argv[2] || '../docs/design/rewards';
const INK = '#1b1a22';
const COPPER = ['#7a3a1c', '#c26a35', '#f0a66c'];
const SILVER = ['#5b636e', '#a9b3bf', '#e9eef2'];
const GOLD = ['#7d5410', '#d49a2a', '#f8d988'];
const COLD = ['#3a3f8f', '#8ea2f2', '#eaf0ff'];
const PORCELAIN = ['#4a2219', '#7f3f2b', '#c98a69'];
const STEEL = ['#2c333d', '#4d5764', '#8b97a5'];
const PHASES = ['#d6453d', '#e9b93a', '#2f6fb5']; // red, yellow, blue
const CREAM = '#f6ead0';

const f = (n) => +n.toFixed(1);
const rad = (d) => (d * Math.PI) / 180;
const at = (cx, cy, r, d) => [f(cx + r * Math.cos(rad(d - 90))), f(cy + r * Math.sin(rad(d - 90)))]; // 0 is up, clockwise
const range = (n) => Array.from({ length: n }, (_, i) => i);
const svg = (w, h, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><title>${title}</title>${body}</svg>\n`;
const arc = (cx, cy, r, a, b) => { const [x1, y1] = at(cx, cy, r, a); const [x2, y2] = at(cx, cy, r, b); return `M${x1} ${y1}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2} ${y2}`; };
const lines = (d, stroke, width, cap = 'round') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const circle = (x, y, r, fill, stroke = '', w = 0) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ''}/>`;

// ---------- frames: 120 across, the picture fills the 42-radius hole ----------
const C = 60;

/** Copper: magnet wire wound on a toroid, its two leads brought out at the foot. */
function toroid() {
  const turns = 46; const from = 200; const step = 320 / (turns - 1);
  const turn = (i, lean, r1, r2) => { const a = from + i * step; const [x1, y1] = at(C, C, r1, a - lean); const [x2, y2] = at(C, C, r2, a + lean); return `M${x1} ${y1}L${x2} ${y2}`; };
  const all = (r1, r2) => range(turns).map((i) => turn(i, 1.6, r1, r2)).join('');
  const lead = (s) => { const [x, y] = at(C, C, 50, 180 + s * 19); return `M${x} ${y}Q${f(C - s * 10)} 109 ${C - s * 10} 114`; };
  return svg(120, 120, [
    circle(C, C, 50, 'none', INK, 17), circle(C, C, 50, 'none', STEEL[1], 12), circle(C, C, 46.5, 'none', STEEL[2], 1.5),
    lines(all(43, 57.4), INK, 4.6), lines(all(43.6, 56.8), COPPER[1], 3), lines(all(50.5, 55.6), COPPER[2], 1.1),
    lines(lead(1) + lead(-1), INK, 5.6), lines(lead(1) + lead(-1), COPPER[1], 3), circle(50, 115, 3.4, COPPER[2], INK, 1.6), circle(70, 115, 3.4, COPPER[2], INK, 1.6),
  ].join(''), 'Copper winding');
}

/** Silver: stranded overhead conductor, laid in a ring. */
function conductor() {
  const n = 34; const step = 360 / n;
  const strand = (i) => {
    const a = i * step; const p = (r, d) => at(C, C, r, a + d).join(' ');
    return `<path d="M${p(43.4, 0)}Q${p(46.5, 8)} ${p(50.5, 11)}T${p(57, 21)}L${p(57, 21 + step)}Q${p(54, 13 + step)} ${p(50.5, 11 + step)}T${p(43.4, step)}Z" fill="${i % 2 ? SILVER[1] : SILVER[2]}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;
  };
  return svg(120, 120, [circle(C, C, 50.2, 'none', INK, 17), ...range(n).map(strand), circle(C, C, 42.6, 'none', INK, 2), circle(C, C, 58, 'none', INK, 2)].join(''), 'Stranded conductor');
}

/** Gold: the bezel of a panel meter, scale and all, reading past the pass mark. */
function meter() {
  const scale = (list, r1, r2) => list.map((v) => { const a = -130 + v * 2.6; const [x1, y1] = at(C, C, r1, a); const [x2, y2] = at(C, C, r2, a); return `M${x1} ${y1}L${x2} ${y2}`; }).join('');
  const knurl = range(72).map((i) => { const [x1, y1] = at(C, C, 55.6, i * 5); const [x2, y2] = at(C, C, 58.6, i * 5); return `M${x1} ${y1}L${x2} ${y2}`; }).join('');
  const [nx, ny] = at(C, C, 53.4, 78); const [l, lt] = at(C, C, 45.5, 72.5); const [r, rt] = at(C, C, 45.5, 83.5);
  return svg(120, 120, [
    circle(C, C, 50.5, 'none', INK, 18), circle(C, C, 56.9, 'none', GOLD[1], 4), lines(knurl, GOLD[0], 1.4, 'butt'), circle(C, C, 55, 'none', GOLD[2], 1.2),
    circle(C, C, 48.6, 'none', CREAM, 10.4), lines(arc(C, C, 45.6, 52, 130), PHASES[0], 2.6, 'butt'),
    lines(scale(range(51).map((i) => i * 2), 50.6, 53), INK, 0.8, 'butt'), lines(scale(range(11).map((i) => i * 10), 47.6, 53), INK, 1.7, 'butt'),
    `<path d="M${nx} ${ny}L${l} ${lt}L${r} ${rt}Z" fill="${INK}"/>`, circle(C, 113, 3, GOLD[1], INK, 1.6), lines('M58.2 113.9L61.8 112.1', INK, 1.2),
  ].join(''), 'Panel meter');
}

/** Superconductor: a cooled ring, and a magnetic field that has to go around it. */
function levitation() {
  const field = [0, 1, 2].map((k) => [-1, 1].map((s) => { const x = C + s * (3.5 + k * 8); const r = C + s * (52.4 + k * 3.1); const y = 3 + k * 1.2; return `M${x} ${f(y)}C${x} ${f(y + 1.4)} ${f(r)} ${f(12 + k * 3)} ${f(r)} 60S${x} ${f(118.6 - y)} ${x} ${f(120 - y)}`; }).join(''));
  const frost = range(40).map((i) => { const long = i % 5 === 0; const [x1, y1] = at(C, C, 43.2, i * 9); const [x2, y2] = at(C, C, long ? 47.6 : 45.4, i * 9); return `M${x1} ${y1}L${x2} ${y2}`; }).join('');
  return svg(120, 120, [
    ...field.toReversed().map((d) => lines(d, INK, 3.6) + lines(d, COLD[1], 1.8)),
    circle(C, C, 46.4, 'none', INK, 10), circle(C, C, 46.4, 'none', COLD[1], 6.4), circle(C, C, 48.7, 'none', COLD[2], 1.8), circle(C, C, 43.9, 'none', COLD[0], 1.6), lines(frost, COLD[2], 1.3),
  ].join(''), 'Superconductor');
}

/** EE: a stator, 24 slots, wound for three phases. */
function stator() {
  const slot = (i) => {
    const a = i * 15; const p = (r, d) => at(C, C, r, a + d).join(' ');
    return `<path d="M${p(43, -2.6)}L${p(51, -3.9)}Q${p(53.4, 0)} ${p(51, 3.9)}L${p(43, 2.6)}Z" fill="${PHASES[Math.floor(i / 2) % 3]}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
  };
  const keys = [45, 135, 225, 315].map((d) => { const [x, y] = at(C, C, 56, d); return circle(x, y, 1.9, INK); }).join('');
  return svg(120, 120, [circle(C, C, 50.6, 'none', INK, 17.4), circle(C, C, 50.6, 'none', STEEL[1], 13.4), circle(C, C, 57, 'none', STEEL[2], 1.2), ...range(24).map(slot), keys].join(''), 'Three-phase stator');
}

/** Battle nights: the rim of a San Fernando giant lantern, every lamp lit. */
function lantern() {
  const petals = range(16).map((i) => {
    const a = i * 22.5; const p = (r, d) => at(C, C, r, a + d).join(' ');
    return `<path d="M${p(43, -10.4)}Q${p(58, -11)} ${p(59, 0)}Q${p(58, 11)} ${p(43, 10.4)}Z" fill="${['#c93a4c', '#f0b23c', '#2f8f7a', '#e9763a'][i % 4]}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
  });
  const lamps = range(16).flatMap((i) => [[54.4, 0, 1.9], [49.2, -4.6, 1.3], [49.2, 4.6, 1.3], [46, 0, 1.3]].map(([r, d, s]) => { const [x, y] = at(C, C, r, i * 22.5 + d); return circle(x, y, s, CREAM); }));
  return svg(120, 120, [...petals, ...lamps, circle(C, C, 42.6, 'none', INK, 2.2)].join(''), 'Giant lantern');
}

// ---------- badges: 96 across ----------
/** Studs along the foot say the level, so colour isn't the only sign of it. */
const studs = (n, metal, y = 89) => range(4).map((i) => circle(48 + (i - 1.5) * 9, y, 2.9, i < n ? metal[1] : 'none', i < n ? INK : '#8b97a5', 1.5)).join('');

/** Days in a row: an insulator string. A level adds a disc and changes the glaze: brown and
    grey porcelain, then green and blue glass, as on real lines. */
function insulators(level) {
  const n = level + 2; const metal = [COPPER, SILVER, GOLD, COLD][level - 1]; const h = 56 / n; const w = 27 - level;
  const [dark, body, shine] = [PORCELAIN, ['#4a525c', '#8d98a3', '#dfe6ea'], ['#1c5a48', '#3fa07f', '#b9ecd2'], ['#1d4f80', '#4a96d2', '#cdeaff']][level - 1];
  const disc = (i) => {
    const y = 11 + i * h; const lip = y + h * 0.78;
    return `<path d="M42.5 ${f(y - 1.5)}h11v${f(h * 0.5)}h-11z" fill="${metal[1]}" stroke="${INK}" stroke-width="1.8"/>`
      + `<path d="M${48 - w} ${f(lip)}Q48 ${f(lip + h * 0.42)} ${48 + w} ${f(lip)}Q48 ${f(lip - h * 0.2)} ${48 - w} ${f(lip)}Z" fill="${dark}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`
      + `<path d="M${48 - w} ${f(lip)}Q${48 - w + 3} ${f(y + h * 0.3)} 41 ${f(y + h * 0.18)}H55Q${48 + w - 3} ${f(y + h * 0.3)} ${48 + w} ${f(lip)}Q48 ${f(lip + h * 0.2)} ${48 - w} ${f(lip)}Z" fill="${body}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`
      + lines(`M${48 - w + 5} ${f(lip - h * 0.14)}Q${48 - w + 8} ${f(y + h * 0.42)} 38 ${f(y + h * 0.34)}`, shine, 2);
  };
  return svg(96, 96, [
    circle(48, 5.4, 4, 'none', INK, 5), circle(48, 5.4, 4, 'none', metal[1], 2.4), ...range(n).map(disc).toReversed(),
    `<path d="M43 ${f(11 + n * h - 1)}h10l3 6.4H40z" fill="${metal[1]}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`, lines('M4 74Q48 80 92 74', INK, 6), lines('M4 74Q48 80 92 74', metal[1], 3.4), lines('M7 73.6Q48 79 89 73.6', metal[2], 0.9), studs(level, metal, 88),
  ].join(''), 'Days in a row');
}

/** Days studied: an energy meter, the count on its register. */
function energyMeter(level, reading) {
  const metal = [COPPER, SILVER, GOLD, COLD][level - 1]; const digits = String(reading).padStart(4, '0').split('');
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  const seg = (d, x, y) => [...SEG[d]].map((s) => ({ a: 'M0 0h4.6', b: 'M4.6 0v4.4', c: 'M4.6 4.4v4.4', d: 'M0 8.8h4.6', e: 'M0 4.4v4.4', f: 'M0 0v4.4', g: 'M0 4.4h4.6' })[s].replace(/^M([\d.]+) ([\d.]+)/, (_, a, b) => `M${f(x + +a)} ${f(y + +b)}`)).join('');
  return svg(96, 96, [
    `<path d="M22 66h52v14q0 3-3 3H25q-3 0-3-3z" fill="${STEEL[1]}" stroke="${INK}" stroke-width="2.2"/>`,
    circle(48, 40, 34, metal[1], INK, 2.4), circle(48, 40, 28.6, CREAM, INK, 1.8),
    ...digits.map((_, i) => `<path d="M${26.6 + i * 10.9} 24.6h10.2v15.4h-10.2z" fill="${i === 3 ? PHASES[0] : INK}"/>`), lines(digits.map((d, i) => seg(d, 29.4 + i * 10.9, 27.9)).join(''), CREAM, 1.7),
    `<path d="M26 50.6h44l-3.4 5H29.4z" fill="${STEEL[2]}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`, `<path d="M52 50.6h5.4l-1 5h-5z" fill="${INK}"/>`, lines('M48 46.4v4', INK, 1.8),
    lines('M32 13.6Q22 20 18 31', metal[2], 2.4), ...[31, 65].map((x) => circle(x, 74.6, 2.6, metal[1], INK, 1.5)), studs(level, metal, 90.4),
  ].join(''), 'Days studied');
}

/** Balanced weeks: three equal phasors, 120° apart, and the line voltages that close them. */
function balanced(level) {
  const metal = [COPPER, SILVER, GOLD, COLD][level - 1]; const [cx, cy] = [48, 50];
  const tip = (d, r) => at(cx, cy, r, d);
  const phasor = (d, color) => { const [x, y] = tip(d, 30); const [tx, ty] = tip(d, 41); const [lx, ly] = at(x, y, 6.6, d - 90); const [rx, ry] = at(x, y, 6.6, d + 90); const line = `M${cx} ${cy}L${x} ${y}`; return lines(line, INK, 8.6) + `<path d="M${tx} ${ty}L${lx} ${ly}L${rx} ${ry}Z" fill="${color}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>` + lines(line, color, 4.4); };
  const delta = [0, 120, 240].map((d, i) => `${i ? 'L' : 'M'}${tip(d, 41).join(' ')}`).join('') + 'Z';
  return svg(96, 96, [
    `<path d="${delta}" fill="#262938" stroke="${INK}" stroke-width="8.4" stroke-linejoin="round"/><path d="${delta}" fill="#262938" stroke="${metal[1]}" stroke-width="4.6" stroke-linejoin="round"/>`,
    ...[0, 120, 240].map((d) => lines(arc(cx, cy, 14, d + 24, d + 96), CREAM, 1.5)),
    phasor(240, PHASES[2]), phasor(120, PHASES[1]), phasor(0, PHASES[0]), circle(cx, cy, 5, CREAM, INK, 2.2), studs(level, metal, 87),
  ].join(''), 'Balanced weeks');
}

/** EE: a core-type transformer in section, wound. */
function transformer(level) {
  const metal = [COPPER, SILVER, GOLD, COLD][level - 1];
  const coil = (x, n, h, w) => range(n).map((i) => { const y = 25 + (i * h) / n; return `<path d="M${x} ${f(y)}h${w}a${f(h / n / 2)} ${f(h / n / 2)} 0 0 1 0 ${f(h / n)}h-${w}a${f(h / n / 2)} ${f(h / n / 2)} 0 0 1 0 -${f(h / n)}z" fill="${i % 2 ? metal[1] : metal[2]}" stroke="${INK}" stroke-width="1.5"/>`; }).join('');
  return svg(96, 96, [
    `<path d="M12 7h72v66H12zM30 26v32h36V26z" fill="${STEEL[2]}" fill-rule="evenodd" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`,
    lines('M14 19.6h68M14 23.2h68M14 60.4h68M14 72h68', STEEL[1], 1.2, 'butt'),
    coil(12.6, 6, 34, 16.8), coil(66.6, 10, 34, 16.8), lines('M8 27.6H3M8 56.4H3M88 26.6h5M88 57.4h5', INK, 4.4), lines('M8 27.6H3M8 56.4H3M88 26.6h5M88 57.4h5', metal[1], 2.2),
    circle(37, 31.4, 2.6, PHASES[0], INK, 1.4), circle(59, 31.4, 2.6, PHASES[0], INK, 1.4), lines('M36 13.4H58M60 67H38', INK, 5.4), lines('M36 13.4H58M60 67H38', CREAM, 2.4), `<path d="M57 8.4l8.4 5-8.4 5zM39 62l-8.4 5 8.4 5z" fill="${CREAM}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`, studs(level, metal, 86),
  ].join(''), 'EE');
}

/** Battle nights: a parol. */
function parol(level) {
  const metal = [COPPER, SILVER, GOLD, COLD][level - 1]; const cy = 41;
  const star = range(5).flatMap((i) => {
    const [px, py] = at(48, cy, 35, i * 72); const [lx, ly] = at(48, cy, 14.6, i * 72 - 36); const [rx, ry] = at(48, cy, 14.6, i * 72 + 36);
    return [`<path d="M${px} ${py}L${lx} ${ly}L48 ${cy}Z" fill="#c93a4c"/>`, `<path d="M${px} ${py}L${rx} ${ry}L48 ${cy}Z" fill="#f0b23c"/>`, lines(`M48 ${cy}L${px} ${py}`, INK, 1.4)];
  });
  const rim = range(10).map((i) => `${i ? 'L' : 'M'}${at(48, cy, i % 2 ? 14.6 : 35, i * 36).join(' ')}`).join('') + 'Z';
  const tail = (x) => range(5).map((i) => lines(`M${x + (i - 2) * 1.6} 70L${x + (i - 2) * 3.4} 83`, i % 2 ? '#f0b23c' : '#c93a4c', 2)).join('');
  const lamps = range(20).map((i) => { const [x, y] = at(48, cy, 27, i * 18); return circle(x, y, i % 4 === 0 ? 0 : 1.7, CREAM, INK, 0.9); }).filter((s) => !s.includes('r="0"'));
  return svg(96, 96, [
    circle(48, cy, 27, 'none', INK, 5), circle(48, cy, 27, 'none', metal[1], 2.6), tail(27), tail(69), ...star, lines(rim, INK, 2.2), ...lamps, circle(48, cy, 6.4, CREAM, INK, 2), circle(48, cy, 2.4, metal[1], INK, 1.2), studs(level, metal, 91),
  ].join(''), 'Battle nights');
}

/** Mock boards: a panel meter, the needle past 70. */
function passMeter(level) {
  const metal = [COPPER, SILVER, GOLD, COLD][level - 1]; const [cx, cy] = [48, 60];
  const tick = (v, r1, r2) => { const a = -60 + v * 1.2; return `M${at(cx, cy, r1, a).join(' ')}L${at(cx, cy, r2, a).join(' ')}`; };
  return svg(96, 96, [
    `<path d="M10 14q0-5 5-5h66q5 0 5 5v58q0 5-5 5H15q-5 0-5-5z" fill="${metal[1]}" stroke="${INK}" stroke-width="2.4"/>`, `<path d="M16 15h64v41H16z" fill="${CREAM}" stroke="${INK}" stroke-width="1.8"/>`,
    lines(arc(cx, cy, 33.4, 24, 60), '#2f8f7a', 4.4, 'butt'), lines(range(11).map((i) => tick(i * 10, 30, 37)).join(''), INK, 1.7, 'butt'), lines(range(20).map((i) => tick(5 * i + 2.5, 34, 37)).join(''), INK, 0.9, 'butt'),
    lines(`M${cx} ${cy}L${at(cx, cy, 36, 38).join(' ')}`, INK, 4.6), lines(`M${cx} ${cy}L${at(cx, cy, 36, 38).join(' ')}`, PHASES[0], 2.2),
    `<path d="M16 56h64v15H16z" fill="${STEEL[0]}" stroke="${INK}" stroke-width="1.8"/>`, circle(cx, 63.5, 5, metal[1], INK, 1.8), lines('M45.4 65L50.6 62', INK, 1.6), ...[[14.4, 13], [81.6, 13], [14.4, 73], [81.6, 73]].map(([x, y]) => circle(x, y, 1.5, INK)), studs(level, metal, 87),
  ].join(''), 'Mock boards');
}

// ---------- banners: 640 × 200 ----------
const tower = (x, foot, h, ink, w) => {
  const y = (t) => f(foot - h * t); const half = (t) => h * (0.17 * (1 - t) ** 1.6 + 0.022); const L = (t) => f(x - half(t)); const R = (t) => f(x + half(t));
  const steps = [0, 0.2, 0.37, 0.52, 0.64, 0.76, 0.88, 1];
  const brace = steps.slice(0, -1).map((t, i) => `M${L(t)} ${y(t)}L${R(steps[i + 1])} ${y(steps[i + 1])}M${R(t)} ${y(t)}L${L(steps[i + 1])} ${y(steps[i + 1])}`).join('');
  const arms = [[0.64, 0.17], [0.78, 0.145], [0.92, 0.12]].map(([t, s]) => `M${f(x - h * s)} ${y(t)}H${f(x + h * s)}M${f(x - h * s)} ${y(t)}L${L(t + 0.06)} ${y(t + 0.06)}M${f(x + h * s)} ${y(t)}L${R(t + 0.06)} ${y(t + 0.06)}`).join('');
  return { art: lines(`M${steps.map((t) => `${L(t)} ${y(t)}`).join('L')}M${steps.map((t) => `${R(t)} ${y(t)}`).join('L')}${brace}${arms}`, ink, w), ends: [[0.64, 0.17], [0.78, 0.145], [0.92, 0.12]].flatMap(([t, s]) => [[x - h * s, foot - h * t + h * 0.035], [x + h * s, foot - h * t + h * 0.035]]) };
};
const spans = (a, b, ink, w, sag) => lines(a.ends.map(([x, y], i) => { const [u, v] = b.ends[i]; return `M${f(x)} ${f(y)}Q${f((x + u) / 2)} ${f((y + v) / 2 + sag)} ${f(u)} ${f(v)}`; }).join(''), ink, w);

/** The line over the terraces: a four-ink print. */
function terraces() {
  const wave = (x, seed) => Math.sin(x * 0.0125 + seed) + 0.45 * Math.sin(x * 0.034 + seed * 2.3);
  const ridge = (y, amp, seed, step = 20) => range(Math.floor(640 / step) + 1).map((i) => [i * step, f(y + amp * wave(i * step, seed))]);
  const smooth = (p) => `M${p[0].join(' ')}` + p.slice(1).map(([x, y], i) => { const [a, b] = p[i]; return `Q${a} ${b} ${f((a + x) / 2)} ${f((b + y) / 2)}`; }).join('') + `L${p.at(-1).join(' ')}`;
  const band = (p, fill) => `<path d="${smooth(p)}V200H0Z" fill="${fill}"/>`;
  // Paddies: each step of the hill is cut into plots, some flooded and holding the sky.
  const tops = range(9).map((i) => ridge(112 + i * 9.4 + i * i * 0.35, 15 - i * 1.1, 0.7 + i * 0.13));
  const inks = ['#5e8f63', '#3f7355', '#79a765', '#2f5f4c', '#8fb56b', '#3f7355', '#5e8f63', '#24503f', '#1c4236'];
  const plots = tops.slice(0, 8).map((top, i) => {
    const low = tops[i + 1]; const cuts = range(9).map((k) => (k * 4 + ((i * 7) % 5)) % 33).sort((a, b) => a - b);
    return cuts.slice(0, -1).map((a, k) => {
      const b = cuts[k + 1]; if ((i * 3 + k * 5) % 7 > 2 || b - a < 2) return '';
      const up = top.slice(a, b + 1); const down = low.slice(a, b + 1).toReversed();
      return `<path d="M${[...up, ...down].map((q) => q.join(' ')).join('L')}Z" fill="${['#f2a65a', '#fbd07e'][(i + k) % 2]}"/>`;
    }).join('') + cuts.map((a) => (top[a] && low[a] ? lines(`M${top[a].join(' ')}L${f(low[a][0] - 5)} ${low[a][1]}`, '#1c4236', 1.3) : '')).join('');
  });
  const steps = tops.map((p, i) => band(p, inks[i]) + (plots[i] || '') + lines(smooth(p), '#1c4236', 2.6) + lines(smooth(p.map(([x, y]) => [x, f(y - 1)])), '#f7e3a6', 1.1));
  const t = [tower(30, 112, 50, '#7a2f3b', 1), tower(150, 116, 76, '#5b2433', 1.3), tower(338, 132, 112, '#3d1b2b', 1.8), tower(584, 164, 154, '#2a1424', 2.3), tower(900, 200, 210, '#2a1424', 2.6)];
  return svg(640, 200, [
    '<path d="M0 0h640v200H0z" fill="#f2a65a"/>', '<path d="M0 0h640v46Q470 62 330 48T0 58z" fill="#d9634c"/>', '<path d="M0 0h640v20Q430 38 260 22T0 30z" fill="#a83f4e"/>',
    circle(450, 78, 34, '#fbe3a4'), band(ridge(98, 13, 2.2), '#9c4d55'), band(ridge(106, 8, 4.4), '#6b3a4c'),
    spans(t[0], t[1], '#5b2433', 0.9, 8), t[0].art, t[1].art, ...steps.slice(0, 2), spans(t[1], t[2], '#3d1b2b', 1.2, 14), t[2].art, ...steps.slice(2, 5), spans(t[2], t[3], '#2a1424', 1.6, 22), spans(t[3], t[4], '#2a1424', 1.9, 30), t[3].art, ...steps.slice(5),
  ].join(''), 'The line over the terraces');
}

/** A giant lantern rising: rings of lamps, as the rotors would light them. */
function giantLantern() {
  const [cx, cy] = [320, 214];
  const ring = (n, r1, r2, inks, off = 0) => range(n).map((i) => {
    const s = 360 / n; const a = i * s + off; if (Math.abs(((a + 180) % 360) - 180) > 100) return '';
    const p = (r, d) => at(cx, cy, r, a + d).join(' ');
    return `<path d="M${p(r1, -s * 0.46)}Q${p(r2, -s * 0.5)} ${p(r2 + 2, 0)}Q${p(r2, s * 0.5)} ${p(r1, s * 0.46)}Z" fill="${inks[i % inks.length]}" stroke="#17142b" stroke-width="2.2" stroke-linejoin="round"/>`;
  }).join('');
  const lamps = (n, r, size, ink, off = 0) => range(n).map((i) => { const a = (i * 360) / n + off; if (Math.abs(((a + 180) % 360) - 180) > 100) return ''; const [x, y] = at(cx, cy, r, a); return y < 203 && x > -4 && x < 644 ? circle(x, y, size, ink) : ''; }).join('');
  return svg(640, 200, [
    '<path d="M0 0h640v200H0z" fill="#17142b"/>', lamps(120, 330, 1.5, '#4b437a'), lamps(108, 300, 1.8, '#6a5da0'), lamps(96, 272, 2, '#8d79c4'),
    ring(40, 190, 246, ['#c93a4c', '#f0b23c']), lamps(40, 230, 3.4, '#fdf0c8'), lamps(80, 206, 1.8, '#fdf0c8', 2.25),
    ring(32, 136, 194, ['#2f8f7a', '#e9763a', '#2f8f7a', '#f6d77a']), lamps(32, 177, 3.2, '#17142b'), lamps(64, 154, 1.8, '#fdf0c8', 2.8),
    ring(24, 82, 140, ['#f0b23c', '#c93a4c', '#6b4fa8', '#c93a4c']), lamps(24, 123, 3.2, '#fdf0c8'), lamps(48, 102, 1.7, '#fdf0c8', 3.75),
    ring(12, 26, 86, ['#e9763a', '#fbe3a4']), lamps(12, 66, 4, '#c93a4c'),
  ].join(''), 'Giant lantern');
}

/** A one-line diagram, drawn as a station's mimic board. */
function mimic() {
  const board = '#2f4f49'; const [hv, mv, lv] = ['#d6453d', '#e9b93a', '#8fd3e8'];
  const w = (d, c) => lines(d, '#1a2f2b', 7.6, 'square') + lines(d, c, 4.2, 'square');
  const breaker = (x, y, c, open = false) => `<path d="M${x - 8} ${y - 8}h16v16h-16z" fill="${open ? board : c}" stroke="#1a2f2b" stroke-width="2.4"/>` + (open ? lines(`M${x - 8} ${y - 8}h16v16h-16z`, c, 1.6) : '');
  const tx = (x, y, a, b) => circle(x, y - 8, 11, 'none', '#1a2f2b', 7.4) + circle(x, y + 8, 11, 'none', '#1a2f2b', 7.4) + circle(x, y - 8, 11, 'none', a, 4) + circle(x, y + 8, 11, 'none', b, 4);
  const feeder = (x) => w(`M${x} 151V188`, lv) + `<path d="M${x - 8} 184h16l-8 14z" fill="${lv}" stroke="#1a2f2b" stroke-width="2.2"/>` + breaker(x, 166, lv, x === 400);
  const grid = range(40).map((i) => `M${i * 16} 0V200`).join('') + range(13).map((i) => `M0 ${i * 16}H640`).join('');
  return svg(640, 200, [
    `<path d="M0 0h640v200H0z" fill="${board}"/>`, lines(grid, '#375b54', 1, 'butt'),
    w('M120 0V34M320 0V34M520 0V34', hv), w('M56 34H584', hv), ...[120, 320, 520].map((x) => breaker(x, 16, hv)),
    ...[200, 440].map((x) => w(`M${x} 34V63`, hv) + breaker(x, 50, hv) + w(`M${x} 99V104`, mv) + tx(x, 81, hv, mv)), w('M88 107H296M344 107H552', mv), w('M296 107H312M328 107H344', mv), breaker(320, 107, mv, true),
    ...[144, 496].map((x) => w(`M${x} 107V116`, mv) + tx(x, 131, mv, lv)), w('M40 151H290', lv), w('M350 151H600', lv), ...[64, 112, 208, 256, 400, 448, 544, 592].map(feeder),
  ].join(''), 'Mimic board');
}

mkdirSync(OUT, { recursive: true });
const pieces = {
  'frame-copper-winding': toroid(), 'frame-silver-conductor': conductor(), 'frame-gold-meter': meter(), 'frame-superconductor': levitation(), 'frame-ee-stator': stator(), 'frame-giant-lantern': lantern(),
  'badge-days-in-a-row-copper': insulators(1), 'badge-days-in-a-row-gold': insulators(3), 'badge-days-studied-silver': energyMeter(2, 10), 'badge-balanced-weeks-gold': balanced(3), 'badge-ee-copper': transformer(1), 'badge-battle-nights-gold': parol(3), 'badge-mock-boards-silver': passMeter(2), 'badge-days-in-a-row-superconductor': insulators(4),
  'banner-terraces': terraces(), 'banner-giant-lantern': giantLantern(), 'banner-mimic-board': mimic(),
};
let total = 0;
for (const [name, art] of Object.entries(pieces)) { writeFileSync(`${OUT}/${name}.svg`, art); total += art.length; console.log(name, art.length); }
console.log('total', total);
