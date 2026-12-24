// Picture frames, 240 across; the picture fills a circle of radius 78 in the middle.
// Each has one large ornament at the lower left, a smaller one at the upper right, and
// wisps that leave the ring, so no two outlines are the same.
import { at, band, brush, curve, dice, dot, f, flower, gem, glow, group, leaf, lick, mix, move, oval, path, poly, range, shard, sheet, spark, star4 } from './kit.mjs';

const C = 120; const HOLE = 78;
const GOLD = ['#8a4b1c', '#e8a53a', '#ffe7a6'];
const p = (r, a) => at(C, C, r, a);

/** The plain ring under everything: outline, body, a line of light and a line of shade. */
const ring = (s, { line, body, light, shade, r = HOLE + 7, w = 12 }) => [
  dot(C, C, r, 'none', line, w + 4.5), dot(C, C, r, 'none', s.span(body, 30, 210, 210, 30), w),
  dot(C, C, r - w / 2 + 1.8, 'none', shade, 2.6, ' opacity=".55"'), dot(C, C, r + w / 2 - 2, 'none', light, 1.5, ' opacity=".75"'),
];
/** Graduations, like a protractor's. */
const scale = (r1, r2, a, b, n, color, w = 1.2) => path(range(n + 1).map((i) => { const d = mix(a, b, i / n); const [x1, y1] = p(i % 5 ? r1 + (r2 - r1) * 0.45 : r1, d); const [x2, y2] = p(r2, d); return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`; }).join(''), null, color, w);
/** A plate of armour on the ring's outside. */
const plate = (a, b, r1, r2, fill, line, notch = 3) => { const m = (a + b) / 2; const pts = [p(r1, a), p(r2 - 3, a + 1.5), p(r2, a + 5), ...[0.3, 0.5, 0.7].map((t) => p(r2, mix(a, b, t))), p(r2, b - 5), p(r2 - notch, b - 1.5), p(r1, b), ...[0.75, 0.5, 0.25].map((t) => p(r1, mix(a, b, t)))]; return path(poly(pts), fill, line, 2) + path(curve([0.15, 0.35, 0.6].map((t) => p(r2 - 2.4, mix(a, b, t)))), null, '#fff', 1.3, ' opacity=".8"') + (m ? '' : ''); };
const dust = (list, color = '#fff') => list.map(([r, a, z]) => (z > 3 ? spark(...p(r, a), z, color) : dot(...p(r, a), z, color)));

// ---------- Mathematics ----------
/** A golden spiral in a shell of light, a drafting star, and an integral drawn as a ribbon. Grows with its level. */
export function mathematics(level = 4) {
  const s = sheet(240, 240, 'Mathematics'); const line = '#33206f';
  const skin = [[['#8a86a8', '#cfcbe2', '#f1eefc']], [['#7d8fd8', '#b9c6ff', '#eef2ff']], [['#7a5af0', '#b79bff', '#f3dcff']], [['#5b3fe0', '#a583ff', '#ffd3f4']]][level - 1][0];
  const body = s.span(skin, 40, 210, 205, 25); const pale = s.lin(['#ffffff', skin[2], skin[1]], 30); const gold = s.lin([GOLD[2], GOLD[1], '#c9762b'], 20);
  const spiral = range(26).map((i) => { const t = i / 25; const r = 27 * Math.exp(-2.6 * t); return at(0, 0, r, 40 - t * 780); });
  const heart = move(50, 187, 0, 1, [
    level > 2 ? glow(s, 0, 0, 49, '#c9a6ff', 0.75) : '',
    level > 2 ? path(star4(0, 0, 47, 0.2, 1.05), pale, line, 2.4) + path(`M0 -49.3Q2 -6 0 0Q-6 2 -47 0Q-6 -2 0 -49.3Z`, '#fff', null, 0, ' opacity=".55"') : '',
    dot(0, 0, 30, line), dot(0, 0, 27.6, s.rad([['#fff7fd', 0], ['#dcc6ff', 0.45], [skin[0], 1]], 0.36, 0.32, 0.8)),
    path(curve(spiral), null, line, 6), path(curve(spiral), null, gold, 3.4), dot(...spiral.at(-1), 2.6, '#fff'),
    dot(0, 0, 30, 'none', gold, 2.4), ...range(12).map((i) => dot(...at(0, 0, 30, i * 30), 1.5, line)),
    path(curve([[-20, -14], [-13, -20], [-4, -23]]), null, '#fff', 2.4, ' opacity=".9"'),
    level > 1 ? [oval(0, 0, 43, 13, null, line, 4.6, -28), oval(0, 0, 43, 13, null, gold, 2.4, -28), path(`M-26.5 -14A30 30 0 0 1 26.5 -14L23 -10A27 27 0 0 0 -23 -10Z`, 'none')] : '',
    level > 1 ? [dot(38, -20.2, 4.6, '#fff', line, 2), dot(-38, 20.2, 3.4, GOLD[2], line, 1.8)] : '',
  ]);
  const integral = (x, y, k) => move(x, y, 24, k, [path(brush([[15, -23, 2], [10, -31, 7], [3, -27, 9.6], [1, -12, 11.4], [-1, 4, 11.4], [-3, 19, 9.6], [-10, 26, 7], [-16, 19, 2]]), gold, line, 2.2), path(curve([[3.6, -26], [2.4, -14], [0.6, 2], [-1.4, 16]]), null, '#fffbe6', 1.6), dot(14.6, -22, 5, GOLD[1], line, 2.2), dot(-15, 17.6, 5, GOLD[1], line, 2.2)]);
  return s.done([
    level > 3 ? [path(band(C, C, 103, -78, 22, (t) => 9 * Math.sin(Math.PI * t) + 0.4, (t) => 5 * Math.sin(Math.PI * t)), s.span([['#8de3ff', 0, 0.9], ['#d79bff', 1, 0.15]], 20, 90, 150, 10)), path(band(C, C, 103, 100, 196, (t) => 9 * Math.sin(Math.PI * t) + 0.4, (t) => 5 * Math.sin(Math.PI * t)), s.span([['#ffb3ea', 0, 0.9], ['#8d7bff', 1, 0.2]], 220, 120, 110, 226))] : '',
    level > 1 ? [plate(-62, -24, 90, 103, pale, line), plate(108, 146, 90, 103, pale, line)] : '', level > 2 ? [plate(-18, 6, 90, 99, body, line), plate(78, 102, 90, 99, body, line)] : '',
    ring(s, { line, body: skin, light: '#fff', shade: line }), scale(80, 89.4, -150, 20, 34, '#fff'), path(band(C, C, 85, 150, 300, (t) => 5 * Math.sin(Math.PI * t) + 12), body, line, 2), scale(80.4, 90, 158, 292, 30, '#fff', 1),
    level > 2 ? [path(band(C, C, 92.6, 160, 290, (t) => 3.4 * Math.sin(Math.PI * t)), gold, line, 1.4)] : '',
    level > 3 ? [glow(s, 193, 47, 32, '#ffe9a8', 0.8), integral(193, 47, 1.05), ...dust([[106, 72, 8], [100, 38, 5], [112, 58, 2], [104, -88, 6], [98, -96, 2.2], [109, 172, 7], [101, 182, 2.4]], '#fff')] : level > 2 ? gem(...p(87, 45), 10, ['#7a5af0', '#b79bff', '#fff', line], [line, GOLD[1], GOLD[2]]) : level > 1 ? path(star4(...p(87, 45), 13, 0.3), '#fff', line, 2) : '',
    heart, level > 2 ? [path(star4(88, 219, 11, 0.3), '#fff', line, 2), path(star4(20, 146, 9, 0.3), '#bfe9ff', line, 2)] : '',
  ]);
}

// ---------- Thermodynamics ----------
/** Two reservoirs in one ring: frost that climbs one side, a wing of fire down the other. */
export function thermodynamics() {
  const s = sheet(240, 240, 'Thermodynamics'); const [cold, hot] = ['#1f3f8a', '#7c1d2a'];
  const ICE = ['#4f8fe6', '#9fdcff', '#f2fdff', cold]; const roll = dice(7);
  const fire = (a, sweep, rise, w, inks, line) => path(lick(C, C, 88, a, sweep, rise, w, 4), s.span(inks, 236, 200, 150, 10), line, line ? 2 : 0);
  return s.done([
    glow(s, 192, 120, 47, '#ff9a3d', 0.55), glow(s, 40, 176, 40, '#7fd4ff', 0.6),
    ...[[186, -62, 25, 23], [158, -58, 27, 25], [128, -56, 27, 25], [98, -54, 26, 23], [68, -50, 24, 19], [40, -46, 20, 15]].map(([a, sw, r, w]) => fire(a, sw, r, w, ['#e23b34', '#ff7a2e', '#ffb43a'], hot)),
    dot(C, C, 85, 'none', '#2a1a4a', 16.5), dot(C, C, 85, 'none', s.span(['#5fb2ff', '#a9d8ff', '#f4c9e8', '#ff9a4a', '#ff5a3c'], 32, 120, 208, 120), 12), dot(C, C, 80.4, 'none', '#3a1c5c', 2.4, ' opacity=".45"'),
    ...[[180, -56, 13, 14], [150, -54, 15, 16], [118, -52, 15, 16], [86, -50, 14, 14], [56, -44, 11, 11]].map(([a, sw, r, w]) => fire(a, sw, r, w, ['#ff8a2b', '#ffc443', '#fff0a8'])),
    ...[[168, -44, 5, 6], [136, -42, 6, 7], [104, -40, 6, 7], [74, -36, 5, 6]].map(([a, sw, r, w]) => fire(a, sw, r, w, ['#fff3b8', '#ffffff'])),
    // frost
    ...range(9).map((i) => { const a = 208 + i * 14; const big = [16, 25, 34, 24, 30, 19, 23, 13, 9][i]; const [x, y] = p(85, a); return shard(x, y, big, big * 0.46, a + (roll() - 0.5) * 34, ICE); }),
    path(band(C, C, 83, 198, 330, (t) => 7 * Math.sin(Math.PI * t) + 1), s.lin(['#ffffff', '#bfe9ff']), cold, 1.8), scale(80, 85, 206, 322, 20, '#6bb4f5', 1),
    move(48, 188, 0, 1, [glow(s, 0, 0, 40, '#bff0ff', 0.9), ...range(6).map((i) => group([path('M-3.4 -4L-4.4 -19L0 -33L4.4 -19L3.4 -4Z', s.lin(['#ffffff', '#7cc6ff']), cold, 2), path('M-3 -15L-13 -23L-10.6 -13.4L-3.4 -8ZM3 -15L13 -23L10.6 -13.4L3.4 -8Z', '#c8f0ff', cold, 1.8), path('M0 -5V-29', null, '#fff', 1.6)], `transform="rotate(${i * 60})"`)), path(star4(0, 0, 13, 0.7), '#fff', cold, 2), path(star4(0, 0, 7, 0.6), '#67b7ff')]),
    // the ember
    move(...p(88, 43), 0, 1, [glow(s, 0, 0, 30, '#ffe08a', 0.95), path(star4(0, 0, 21, 0.42, 1.15), s.lin(['#fff3b8', '#ffb93c', '#f0602c']), hot, 2.2), path(star4(0, 0, 10, 0.5, 1.15), '#fff')]),
    ...dust([[110, 20, 2], [105, 30, 5], [113, 66, 2.6], [107, 150, 2], [110, 176, 5]], '#ffd36b'), ...dust([[104, 300, 5], [110, 268, 2.4], [104, 200, 2.2], [98, 336, 2]], '#e8fbff'),
  ]);
}

// ---------- Fluid mechanics ----------
/** One long wave that runs round the ring and breaks, with a small sea turtle riding it. */
export function fluids() {
  const s = sheet(240, 240, 'Fluid mechanics'); const line = '#12406e';
  const deep = s.span(['#1f6fd0', '#2aa9e0', '#7fe6e4'], 200, 30, 50, 210); const light = s.span(['#8df0f0', '#e9fffb'], 200, 30, 40, 200);
  const curl = (x, y, k, turn) => move(x, y, turn, k, [path('M-30 14C-32 -8 -14 -25 6 -22C20 -20 25 -6 17 3C11 9 1 7 1 -1C1 -5 5 -7 8 -5C4 -11 -6 -9 -8 0C-10 10 -4 18 8 20Z', deep, line, 2.4), path('M-25 10C-26 -8 -11 -20 6 -18C15 -16 19 -8 14 -1', null, '#eafffd', 3.4), path('M-19 14C-20 0 -10 -10 -1 -11', null, '#a9f3f0', 2)]);
  const drop = (r, a, z) => { const [x, y] = p(r, a); return [dot(x, y, z, s.rad(['#f4ffff', '#7fdcf2', '#2f93d8'], 0.35, 0.3, 0.8), line, 1.4), dot(x - z * 0.3, y - z * 0.35, z * 0.25, '#fff')]; };
  return s.done([
    glow(s, 50, 186, 50, '#8af0ff', 0.55), path(band(C, C, 104, 292, 408, (t) => 7 * Math.sin(Math.PI * t) + 0.3, (t) => 6 * Math.sin(Math.PI * t)), s.span([['#c8fbff', 0, 0.95], ['#6fd3ff', 1, 0.1]], 20, 120, 170, 20)),
    path(lick(C, C, 90, 190, -72, 24, 18, 2), deep, line, 2.2), path(lick(C, C, 90, 246, 74, 23, 17, 2), deep, line, 2.2),
    ring(s, { line, body: ['#155aa8', '#2a9be0', '#9af2ec'], light: '#eafffd', shade: '#0d3b75' }),
    path(band(C, C, 88, 120, 330, (t) => 21 * Math.sin(Math.PI * t) ** 0.8 + 1, (t) => 2 * Math.sin(t * 9)), deep, line, 2.2), path(band(C, C, 91, 130, 322, (t) => 8 * Math.sin(Math.PI * t) ** 0.8 + 0.4, (t) => 3 * Math.sin(t * 9 + 0.6)), light), path(band(C, C, 84, 150, 312, (t) => 2.6 * Math.sin(Math.PI * t), (t) => 2 * Math.sin(t * 11 + 2)), '#e9fffb', null, 0, ' opacity=".8"'),
    path(band(C, C, 87, -36, 92, (t) => 3 * Math.sin(Math.PI * t) + 0.3, (t) => 1.6 * Math.sin(t * 12)), '#e9fffb', null, 0, ' opacity=".85"'),
    curl(188, 47, 0.98, 32), curl(206, 78, 0.55, 74), curl(148, 214, 0.62, -160),
    move(54, 186, -12, 1.04, [ // the pawikan
      path('M-20 8C-34 6 -42 16 -40 25C-29 24 -20 20 -13 14ZM15 14C20 25 30 30 38 27C37 17 29 9 20 6Z', s.lin(['#a8ecb0', '#48b98d']), '#175a55', 2.2), path('M20 -10C32 -20 44 -14 44 -3C44 8 33 13 21 7Z', s.lin(['#c9f7bd', '#5cc795']), '#175a55', 2.2),
      path('M-28 10C-30 -16 -10 -31 6 -28C22 -25 29 -8 25 9C10 19 -14 19 -28 10Z', s.lin(['#ffe7a0', '#f2a944', '#c96a34'], 14), '#6a2e24', 2.4), path('M-8 -25L-14 -9L-26 -4M-14 -9L-6 6L-10 15M-6 6H12L17 14M12 6L19 -9L27 -4M19 -9L12 -25M-14 -9L3 -14L19 -9M3 -14L2 -28', null, '#9a4a2b', 1.7), path('M-21 -8C-18 -18 -9 -24 1 -25', null, '#fff8d8', 2.4),
      oval(35, -4, 4.4, 5.6, '#1d2a4d'), dot(36.6, -6.2, 1.8, '#fff'), dot(33.8, -1.6, 0.9, '#8fd8ff'), path('M39 4.4Q41.4 5.4 43 3.4', null, '#175a55', 1.6), oval(29.4, 3, 2.8, 1.7, '#ff9f9a', null, 0, 0, ' opacity=".8"'),
    ]),
    ...[[111, 262, 4], [105, 284, 2.6], [111, 224, 3], [112, 60, 3.6], [108, 104, 5], [112, 122, 2.8], [108, 8, 2.6], [109, 196, 4]].map((d) => drop(...d)), ...dust([[104, 322, 6], [112, 40, 4], [103, 150, 5]]),
  ]);
}

// ---------- Chemistry ----------
/** A flask of light, a chain of atoms, and leaves that took to it. */
export function chemistry() {
  const s = sheet(240, 240, 'Chemistry'); const line = '#17483f'; const LEAF = ['#1f7a5a', '#46b97f', '#b9f0a4', line];
  const atom = (r, a, z, inks) => { const [x, y] = p(r, a); return [dot(x, y, z, s.rad(['#ffffff', inks[0], inks[1]], 0.34, 0.3, 0.8), line, 1.9), oval(x - z * 0.32, y - z * 0.4, z * 0.26, z * 0.16, '#fff', null, 0, -30)]; };
  const [MINT, GOLDEN, ROSE] = [['#8df0c4', '#22a07a'], ['#ffe08a', '#e8902c'], ['#ffb3d0', '#d8548f']];
  const hex = (x, y, r, fill, w = 2) => path(poly(range(6).map((i) => at(x, y, r, i * 60))), fill, line, w);
  const chain = [[97, 300, 6, MINT], [103, 316, 4.4, GOLDEN], [96, 331, 5.4, ROSE], [102, 346, 4, MINT], [95, 0, 5.6, GOLDEN]];
  return s.done([
    glow(s, 52, 184, 52, '#b6ff9a', 0.6), ...[[196, 40, 118], [172, 32, 150], [98, 30, 60], [118, 26, 160], [142, 30, 96], [282, 28, 316]].map(([a, l, t]) => leaf(...p(88, a), l, l * 0.42, t, LEAF)),
    ring(s, { line, body: ['#1c8c6c', '#5fd6a0', '#f5f0a8'], light: '#f4ffe6', shade: '#0f4a44' }),
    path(band(C, C, 86, 96, 214, (t) => 9 * Math.sin(Math.PI * t) + 4, (t) => 1.6 * Math.sin(t * 14)), s.lin(['#c98f4a', '#7d4b2a']), '#4a2a20', 2), path(band(C, C, 88.5, 104, 206, (t) => 1.8 * Math.sin(Math.PI * t), (t) => 1.6 * Math.sin(t * 14)), '#ffd89a'),
    path(curve(chain.map(([r, a]) => p(r, a))), null, line, 5), path(curve(chain.map(([r, a]) => p(r, a))), null, '#dfffe9', 2.2), ...chain.map((c) => atom(...c)),
    // honeycomb glass
    glow(s, 192, 50, 38, '#fff2a0', 0.8), ...[[196, 40, 15], [181.6, 64.4, 13.4], [207, 66, 11.6], [174, 40, 8.6]].flatMap(([x, y, r], i) => [hex(x, y, r, s.lin([['#fffbd6', '#ffd65c'], ['#e8ffe0', '#6fe0a4'], ['#fff0fa', '#ff9ec8'], ['#fff', '#ffe08a']][i], 30), 2.2), path(poly([at(x, y, r * 0.74, -60), at(x, y, r * 0.74, 0), at(x, y, r * 0.3, 0), at(x, y, r * 0.3, -60)]), '#fff', null, 0, ' opacity=".75"')]),
    ...[[150, 24, 210, 14], [128, 20, 300, 10], [168, 22, 190, 11]].map(([a, l, t, w]) => leaf(...p(92, a), l, w, t, LEAF)), flower(...p(94, 134), 13, ['#e8b0c8', '#ffe6f0', '#ffffff', '#8a4a6a'], '#ffcf5a', 10), flower(...p(97, 154), 9, ['#e8b0c8', '#ffe6f0', '#ffffff', '#8a4a6a'], '#ffcf5a', 40),
    move(54, 180, -14, 1, [ // the flask
      path('M-9 -44V-20C-28 -13 -37 1 -34 17C-30 35 -14 42 0 42S30 35 34 17C37 1 28 -13 9 -20V-44Z', s.rad([['#ffffff', 0, 0.55], ['#c9fff0', 0.7, 0.45], ['#7fe0d0', 1, 0.8]], 0.4, 0.4, 0.7), line, 2.8),
      s.clip('<path d="M-9 -44V-20C-28 -13 -37 1 -34 17C-30 35 -14 42 0 42S30 35 34 17C37 1 28 -13 9 -20V-44Z"/>')([path('M-40 4Q-20 -5 0 4T40 4V46H-40Z', s.lin(['#ffe978', '#7be87f', '#17a08a'])), path('M-40 4Q-20 -5 0 4T40 4', null, '#fffde0', 2.6), dot(-12, 20, 5, '#fff', null, 0, ' opacity=".5"'), dot(8, 13, 3.2, '#fff', null, 0, ' opacity=".7"'), dot(15, 27, 4.2, '#fff', null, 0, ' opacity=".45"'), dot(-2, 31, 2.4, '#fff', null, 0, ' opacity=".7"')]),
      path('M-27 14C-28 2 -21 -7 -12 -11', null, '#fff', 3.6), path('M-13 -46H13V-39H-13Z', s.lin([GOLD[2], GOLD[1]]), '#6a3a18', 2.2), path(star4(5, 20, 12, 0.24), '#fff', null, 0, ' opacity=".95"'),
      dot(0, -56, 4, '#f4ffb0', line, 1.6), dot(8, -66, 2.8, '#fff', line, 1.4), dot(-6, -69, 2, '#fff', line, 1.2),
    ]), ...dust([[107, 262, 5], [104, 200, 2.4], [112, 24, 5], [108, 78, 2.2], [109, 100, 5]], '#fdffd8'),
  ]);
}

// ---------- Mechanics ----------
/** Newton's garden: a branch in flower, a golden apple about to fall, gears under the roots. */
export function mechanics() {
  const s = sheet(240, 240, 'Mechanics'); const line = '#5a2440'; const bark = '#4a2333'; const PINK = ['#e0668f', '#ffb7cf', '#fff0f6', '#a8436c']; const LEAF = ['#4f8f4a', '#8fcf6a', '#dcf7a8', '#3a5a34'];
  const cog = (x, y, r, n, inks) => { const pts = range(n * 4).map((i) => at(x, y, i % 4 < 2 ? r : r * 0.82, ((i + 0.5) * 360) / (n * 4))); return [path(poly(pts), s.lin(inks), '#6a3a18', 2.4), dot(x, y, r * 0.6, '#fff3cf', '#6a3a18', 2), ...range(5).map((i) => { const [x1, y1] = at(x, y, r * 0.2, i * 72); const [x2, y2] = at(x, y, r * 0.6, i * 72); return path(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`, null, '#6a3a18', r * 0.2) + path(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`, null, inks[1], r * 0.1); }), dot(x, y, r * 0.24, inks[1], '#6a3a18', 2), path(curve([at(x, y, r * 0.7, -60), at(x, y, r * 0.71, -35), at(x, y, r * 0.7, -10)]), null, '#fffbe0', 2)]; };
  const roll = dice(11); const cloud = range(26).map((i) => { const a = -98 + i * 5.4; return [...p(93 + roll() * 15, a), 8 + roll() * 7]; });
  return s.done([
    glow(s, 80, 40, 39, '#ffc2dc', 0.5), ring(s, { line, body: ['#c98a5a', '#f1c58f', '#ffe9d8'], light: '#fffaf0', shade: '#8a4a3a' }),
    path(band(C, C, 87, 190, 420, (t) => 15 * Math.sin(Math.PI * (0.12 + t * 0.88)) ** 0.7 + 1, (t) => 2.4 * Math.sin(t * 15)), s.span(['#7a4336', '#b8745a', '#8f4f45'], 40, 40, 200, 200), bark, 2.4), path(band(C, C, 90, 200, 400, (t) => 2.8 * Math.sin(Math.PI * t), (t) => 2.4 * Math.sin(t * 15 * 0.87 + 0.7)), '#e9b08a'),
    path(brush([[...p(90, 292), 7], [...p(101, 284), 5], [...p(112, 282), 1]]), '#8f4f45', bark, 2), path(brush([[...p(90, 46), 6], [...p(100, 52), 4.4], [...p(103, 62), 2]]), '#8f4f45', bark, 2),
    ...cloud.map(([x, y, r]) => dot(x, y, r + 1.8, line)), ...cloud.map(([x, y, r]) => dot(x, y, r, s.rad(['#fff5fa', '#ffc7dc', '#ef8bb0'], 0.4, 0.3, 0.85))), ...cloud.filter((_, i) => i % 2).map(([x, y, r]) => dot(x - r * 0.2, y - r * 0.3, r * 0.5, '#fff', null, 0, ' opacity=".6"')),
    ...[[96, -84, 13, 0], [104, -52, 14, 20], [95, -26, 12, 50], [104, -2, 12, 10], [96, 20, 10, 30], [90, -66, 8, 40]].map(([r, a, z, t]) => flower(...p(r, a), z, PINK, '#ffd76a', t)), leaf(...p(98, 30), 20, 9, 96, LEAF), leaf(...p(94, -100), 22, 9, 214, LEAF),
    // the apple
    move(...p(101, 62), 8, 1, [glow(s, 0, 14, 32, '#ffe28a', 0.9), path('M0 0C-1 -5 1 -9 4 -12', null, bark, 3), leaf(3, -4, 15, 6, 66, LEAF), path('M0 3C-6 -3 -18 -1 -18 13C-18 26 -8 33 0 30C8 33 18 26 18 13C18 -1 6 -3 0 3Z', s.rad(['#fffbd8', '#ffd25a', '#ee9430'], 0.36, 0.3, 0.85), '#8a4b1c', 2.4), path('M-12 7C-13 13 -12 18 -9 22', null, '#fff', 3.2), path(star4(7, 16, 6, 0.24), '#fff')]),
    cog(50, 188, 33, 12, [GOLD[2], GOLD[1], '#c4702a']), cog(88, 212, 17, 9, ['#f4e6ff', '#b99ae0', '#7d5bb5']), flower(33, 164, 12, PINK, '#ffd76a', 12), flower(24, 180, 8, PINK, '#ffd76a', 44), leaf(28, 168, 20, 8, 300, LEAF), leaf(72, 206, 18, 7, 158, LEAF),
    ...[[108, 96, 30], [111, 118, 80], [104, 140, 10], [112, 158, 140], [104, 176, 60]].map(([r, a, t]) => move(...p(r, a), t, 1, path('M0 0Q-5 -6 0 -11Q5 -6 0 0Z', '#ffc7dc', '#c9668f', 1.4))), ...dust([[106, 106, 5], [110, 248, 5], [108, 168, 2.2], [112, 128, 2]], '#fff6d8'),
  ]);
}

// ---------- Electricity ----------
/** Storm light held in a dark crown: amethyst, gold and one long arc. */
export function electricity() {
  const s = sheet(240, 240, 'Electricity'); const line = '#1d1440'; const AMETHYST = ['#5a2fc0', '#a06bff', '#f0dcff', line]; const gold = s.lin([GOLD[2], GOLD[1], '#b8682a'], 20);
  const bolt = (from, to, r, jag, n, seed) => { const roll = dice(seed); return range(n + 1).map((i) => p(r + (i % 2 ? jag : -jag) * (0.5 + roll() * 0.7) * (i && i < n ? 1 : 0), mix(from, to, i / n))); };
  const arc1 = bolt(-78, 34, 104, 7, 13, 5); const arc2 = bolt(104, 206, 104, 6, 11, 9); const zig = (pts, w) => [path(`M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`, null, '#7d5bff', w * 3.4, ' opacity=".35"'), path(`M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`, null, '#c9b0ff', w * 1.6), path(`M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`, null, '#fff', w * 0.7)];
  const wing = (a, sweep, rise, w) => path(lick(C, C, 90, a, sweep, rise, w, 3), s.span(['#3b2a86', '#6f55d8', '#b9a4ff'], 60, 220, 190, 20), line, 2.2);
  return s.done([
    glow(s, 52, 186, 52, '#b48aff', 0.6), zig(arc1, 2.2), zig(arc2, 1.9), wing(238, 58, 20, 15), wing(262, 54, 21, 15), wing(290, 46, 17, 12), wing(70, 50, 19, 14), wing(94, 46, 17, 12),
    ring(s, { line, body: ['#3a2a80', '#5b46b8', '#8f7bea'], light: '#dccfff', shade: '#150e34' }), ...[[-40, -6], [118, 158], [68, 92]].map(([a, b]) => plate(a, b, 80, 98, gold, line)), ...[[-34, -12], [124, 152]].map(([a, b]) => path(band(C, C, 88, a, b, () => 5), '#3a2a80', line, 1.6)),
    path(band(C, C, 87, 176, 316, (t) => 13 * Math.sin(Math.PI * t) + 5), s.lin(['#6f55d8', '#2f2270']), line, 2.4), path(band(C, C, 92, 186, 308, (t) => 3.2 * Math.sin(Math.PI * t)), gold), scale(80, 86, 184, 310, 24, '#b9a4ff', 1),
    ...[[196, 24, 190], [214, 34, 212], [250, 38, 258], [268, 28, 274], [282, 18, 290]].map(([a, l, t]) => shard(...p(90, a), l, l * 0.44, t, AMETHYST)),
    move(50, 188, 0, 1, [path(star4(0, 0, 43, 0.34, 1.05), gold, line, 2.6), path(star4(0, 0, 34, 0.32, 1.05), '#fff3cf', null, 0, ' opacity=".7"'), group([shard(0, 21, 46, 25, 0, AMETHYST)]), path(brush([[7, -20, 1], [-5, -3, 7], [3, 0, 7.4], [-7, 20, 0.6]]), '#fff', '#8a5cf0', 1.6), ...[45, 135, 225, 315].map((a) => dot(...at(0, 0, 25, a), 3.4, '#c9b0ff', line, 1.8))]),
    move(...p(91, 42), 42, 1, [glow(s, 0, 0, 30, '#d9c2ff', 0.9), path('M0 -23L9 -8L22 -4L10 5L7 20L0 11L-7 20L-10 5L-22 -4L-9 -8Z', gold, line, 2.4), gem(0, -1, 10, AMETHYST)]),
    ...dust([[108, 60, 6], [111, 82, 2.4], [109, 98, 5], [110, 222, 2.4], [112, 306, 5], [106, 200, 2]], '#f3eaff'),
  ]);
}

export const frames = { 'frame-mathematics-1': () => mathematics(1), 'frame-mathematics-2': () => mathematics(2), 'frame-mathematics-3': () => mathematics(3), 'frame-mathematics-4': () => mathematics(4), 'frame-thermodynamics': thermodynamics, 'frame-fluid-mechanics': fluids, 'frame-chemistry': chemistry, 'frame-mechanics': mechanics, 'frame-electricity': electricity };
