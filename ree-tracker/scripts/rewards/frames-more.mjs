// The frames of 2026-12-26, 240 across like the first ones (frames.mjs): three that are
// free, six that grow with a badge, and four earned once.
import { at, band, brush, curve, dice, dot, f, flower, gem, glow, group, leaf, lick, mix, move, oval, path, poly, range, shard, sheet, spark, star4 } from './kit.mjs';
import { C, GOLD, HOLE, dust, p, plate, ring, scale } from './frames.mjs';

const goldOf = (s) => s.lin([GOLD[2], GOLD[1], '#b8682a'], 20);
const BRASS = '#5a3014';
const LEAF = ['#2f8f5a', '#7fd68a', '#e8ffc0', '#1b5a3a'];
const cog = (s, x, y, r, n, inks, line, turn = 0, hub = '#fff3cf') => { const pts = range(n * 4).map((i) => at(x, y, i % 4 < 2 ? r : r * 0.8, turn + ((i + 0.5) * 360) / (n * 4))); return [path(poly(pts), s.lin(inks), line, 2.2), dot(x, y, r * 0.58, hub, line, 1.8), ...range(5).map((i) => { const [a, b] = [at(x, y, r * 0.2, turn + i * 72), at(x, y, r * 0.6, turn + i * 72)]; const d = `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`; return path(d, null, line, r * 0.22) + path(d, null, inks[1], r * 0.1); }), dot(x, y, r * 0.22, inks[1], line, 1.8), path(curve([at(x, y, r * 0.7, -60), at(x, y, r * 0.71, -35), at(x, y, r * 0.7, -10)]), null, '#fffbe0', 1.8)]; };
/** Two faint arcs that leave the ring, for the highest level. */
const orbits = (s, c1, c2, c3, c4) => [path(band(C, C, 104, -76, 24, (t) => 8 * Math.sin(Math.PI * t) + 0.3, (t) => 5 * Math.sin(Math.PI * t)), s.span([[c1, 0, 0.9], [c2, 1, 0.2]], 20, 110, 160, 10)), path(band(C, C, 104, 98, 194, (t) => 8 * Math.sin(Math.PI * t) + 0.3, (t) => 5 * Math.sin(Math.PI * t)), s.span([[c3, 0, 0.9], [c4, 1, 0.2]], 226, 110, 110, 230))];
const cloud = (s, x, y, k, inks, line, turn = 0) => move(x, y, turn, k, [path('M-28 9Q-33 -3 -20 -6Q-16 -19 -3 -14Q7 -23 16 -12Q29 -11 27 2Q26 9 17 9Z', s.lin(inks), line, 2.2), path('M-18 -3Q-11 -10 -4 -7M5 -10Q11 -15 17 -7', null, '#fff', 2)]);

// ---------- free ----------
/** A garland: buds on a string, three open flowers and the tassel at the end. */
function sampaguita() {
  const s = sheet(240, 240, 'Sampaguita'); const line = '#2f5a4a'; const W = ['#cfe6c8', '#f2faf0', '#ffffff', '#4a7a66'];
  const bud = (a, r, z, t) => move(...p(r, a), a + t, z, [path('M0 5C-7 3 -7 -7 0 -13C7 -7 7 3 0 5Z', s.lin(['#ffffff', '#f4fbea', '#c4e4b4'], 180), line, 1.7), path('M-4 3Q0 -2 4 3Q0 8 -4 3Z', '#7fc46a', line, 1.4), path('M-2 -8Q-3 -3 -2 0', null, '#fff', 1.4)]);
  const bloom = (x, y, r, t) => [...range(7).map((i) => leaf(x, y, r, r * 0.42, t + i * 51.4, W)), ...range(6).map((i) => leaf(x, y, r * 0.66, r * 0.34, t + 26 + i * 60, W)), dot(x, y, r * 0.17, '#fff0a0', '#a8843a', 1.4)];
  return s.done([
    glow(s, 52, 184, 44, '#fffbd0', 0.5), dot(C, C, 85, 'none', line, 9), dot(C, C, 85, 'none', '#6fb86a', 5), path(band(C, C, 86, -120, 40, () => 1.2), '#d8f5a8'),
    ...range(34).map((i) => bud(i * 10.6 + 4, 87 + (i % 2 ? 3.4 : -0.6), i % 2 ? 0.86 : 0.98, i % 2 ? 40 : -34)),
    leaf(...p(92, 30), 25, 10, 66, LEAF), leaf(...p(92, 58), 23, 9, 108, LEAF), bloom(...p(93, 44), 19, 10), leaf(38, 164, 32, 12, 318, LEAF), leaf(66, 208, 32, 12, 150, LEAF), leaf(30, 184, 28, 11, 268, LEAF),
    path('M44 206Q40 218 42 228', null, line, 4), path('M44 206Q40 218 42 228', null, '#8fcf6a', 2), ...[[-16, 34], [0, 38], [15, 33]].map(([a, l]) => leaf(42, 214, l * 0.7, 5.5, 180 + a, ['#b8a83a', '#e8dc6a', '#fdf8b8', '#6a6a2a'])), bloom(66, 196, 19, 20), bloom(37, 172, 17, 40), bloom(48, 194, 25, 0),
    ...dust([[108, 84, 5], [110, 300, 5], [106, 150, 4.4], [104, 334, 2.2], [109, 200, 2.2]], '#fff'),
  ]);
}
/** A bezel off a good instrument: brass, six screws, a wheel and a nut. */
function brass() {
  const s = sheet(240, 240, 'Brass'); const line = BRASS; const gold = goldOf(s);
  const screw = (a) => { const [x, y] = p(85.5, a); return [dot(x, y, 5.2, s.rad(['#fff3cf', '#d8953a'], 0.4, 0.35, 0.8), line, 1.8), path(`M${f(x - 3)} ${f(y - 1.4)}L${f(x + 3)} ${f(y + 1.4)}`, null, line, 1.6)]; };
  return s.done([
    dot(C, C, 92, 'none', line, 9), dot(C, C, 92, 'none', s.span(['#8a4b1c', '#c98a3a', '#ffe2a0'], 40, 210, 205, 30), 5), ...range(48).map((i) => (i % 2 ? '' : path(poly([p(93, i * 7.5 - 2), p(97, i * 7.5 - 1.6), p(97, i * 7.5 + 1.6), p(93, i * 7.5 + 2)]), '#ffe7a6', line, 1.1))),
    ring(s, { line, body: ['#9a5a24', '#e8a94a', '#fff0c0'], light: '#fffbe6', shade: '#5a3014' }), path(band(C, C, 86, 60, 200, (t) => 3 * Math.sin(Math.PI * t)), '#7a4218', null, 0, ' opacity=".35"'),
    ...[0, 90, 120, 150, 280, 320].map(screw), cog(s, 87, 213, 15, 8, ['#e4ecff', '#a8b8dc', '#6a7aa8'], '#2f3a5a', 12), cog(s, 52, 188, 31, 11, [GOLD[2], GOLD[1], '#b8682a'], line, 6),
    move(...p(90, 44), 20, 1, [path(poly(range(6).map((i) => at(0, 0, 17, i * 60))), gold, line, 2.4), path(poly([at(0, 0, 17, -60), at(0, 0, 17, 0), at(0, 0, 9, 0), at(0, 0, 9, -60)]), '#fffbe0', null, 0, ' opacity=".7"'), dot(0, 0, 8.6, '#5a3014'), dot(0, 0, 8.6, 'none', '#ffe7a6', 1.4)]), ...dust([[106, 74, 5], [108, 240, 4.6], [106, 340, 5]], '#fff6d0'),
  ]);
}
/** The circle somebody drew first, with the marks of how. */
function chalk() {
  const s = sheet(240, 240, 'Chalk line'); const line = '#123a30'; const ink = '#f4fbf2'; const roll = dice(23);
  const rough = (r, a, b, w, o = 1) => path(curve(range(40).map((i) => p(r + (roll() - 0.5) * 1.3, mix(a, b, i / 39)))), null, ink, w, ` opacity="${o}"`);
  const tick = (a, n) => range(n).map((i) => path(`M${p(80, a + i * 3).map(f).join(' ')}L${p(91, a + i * 3).map(f).join(' ')}`, null, '#ffe08a', 2));
  return s.done([
    dot(C, C, 86, 'none', line, 20), dot(C, C, 86, 'none', s.span(['#1f5a48', '#2f7a60', '#4f9f7c'], 40, 210, 205, 30), 15.6), ...range(26).map(() => { const a = roll() * 360; return path(band(C, C, 80 + roll() * 12, a, a + 8 + roll() * 16, () => 1.4), '#fff', null, 0, ' opacity=".13"'); }),
    rough(86, -170, 186, 2.8), rough(83.4, 20, 150, 1.1, 0.7), rough(88.8, 190, 330, 1.1, 0.7), tick(-4, 2), tick(116, 2), ...range(12).map((i) => path(`M${p(90, i * 30 + 15).map(f).join(' ')}L${p(93.4, i * 30 + 15).map(f).join(' ')}`, null, ink, 1.8, ' opacity=".8"')),
    move(...p(93, 45), 0, 1, [path('M-19 13L14 -16V13Z', '#2f7a60', line, 6), path('M-19 13L14 -16V13Z', '#3f8f70', ink, 2.4), path('M14 6H7V13', null, '#ffe08a', 2), path('M-10 13A10 10 0 0 0 -12 6', null, '#ff9fae', 2)]),
    // the compass that did it
    move(54, 184, -24, 1, [glow(s, 0, 0, 44, '#c8ffe0', 0.5), path('M-3 -26L-19 26L-22 40L-14 29L4 -22Z', s.lin(['#ffffff', '#b8c8e0', '#6a7aa8'], 90), '#24304e', 2.4), path('M3 -26L17 22L10 26L-4 -22Z', s.lin(['#dfe8f8', '#8a9cc4'], 90), '#24304e', 2.4), path('M9 22L20 18L27 40L18 43Z', s.lin(['#fff6dc', '#f0d8a0']), '#6a4a2a', 2.2), path('M18 43L27 40L25 48Z', ink, '#6a4a2a', 1.8), path('M-12 4Q2 10 13 3', null, '#24304e', 3.4), path('M-12 4Q2 10 13 3', null, GOLD[1], 1.6), dot(0, -28, 9, goldOf(s), BRASS, 2.4), dot(0, -28, 3, '#fff3cf', BRASS, 1.6), path('M-3 -37H3V-46H-3Z', goldOf(s), BRASS, 2)]),
    ...[[106, 78, 1.8], [108, 92, 1.3], [105, 246, 1.6], [109, 262, 2.1], [107, 170, 1.5], [104, 330, 1.7], [109, 318, 1.2]].map(([r, a, z]) => dot(...p(r, a), z, '#dff5e6', line, 0.9)),
  ]);
}

// ---------- Clockwork: the focus timer ----------
/** A watch opened from the back. More of the movement shows at each level. */
function clockwork(level = 4) {
  const s = sheet(240, 240, 'Clockwork'); const line = '#2b2140'; const gold = goldOf(s); const STEEL = ['#eef3ff', '#a9b6dc', '#5f6c9c'];
  const body = [['#77728a', '#b0abc0', '#e8e4f0'], ['#4a5a94', '#8fa2dc', '#e6eeff'], ['#2f3f7a', '#6f86d0', '#dfe8ff'], ['#2a2a6a', '#5f6fd0', '#f0d8a0']][level - 1];
  const watch = move(50, 188, -12, level > 1 ? 1 : 0.84, [level > 1 ? glow(s, 0, 0, 48, '#ffe0a0', 0.65) : '', path('M-6 -34H6V-42H-6Z', gold, line, 2.2), dot(0, -48, 7.4, 'none', line, 5.4), dot(0, -48, 7.4, 'none', GOLD[1], 2.6), dot(0, 0, 34, gold, line, 2.8), dot(0, 0, 27.4, s.rad([['#ffffff', 0], ['#fff6e0', 0.6], ['#e8d0a8', 1]], 0.42, 0.36, 0.8), line, 2.2),
    ...range(12).map((i) => path(`M${at(0, 0, i % 3 ? 22.6 : 20, i * 30).map(f).join(' ')}L${at(0, 0, 25, i * 30).map(f).join(' ')}`, null, line, i % 3 ? 1.5 : 2.8)), level > 2 ? [dot(7, 9, 8, '#2f3f7a', line, 1.6), ...cog(s, 7, 9, 7.4, 8, [GOLD[2], GOLD[1], '#b8682a'], line, 8)] : '',
    path(brush([[-1, 3, 5.4], [-6, -8, 4], [-9, -15, 0.5]]), line), path(brush([[-1, 1, 4.4], [7, -10, 3.4], [13, -18, 0.5]]), '#c2304e', line, 1.2), dot(0, 0, 3.6, GOLD[1], line, 1.6), path(curve([at(0, 0, 30.6, -78), at(0, 0, 30.8, -45), at(0, 0, 30.6, -10)]), null, '#fffbe0', 2.8)]);
  const glass = (k) => move(...p(94, 45), 24, k, [glow(s, 0, 0, 32, '#ffe9a8', 0.8), path('M-12 -20Q-12 -7 -3 0Q-12 7 -12 20H12Q12 7 3 0Q12 -7 12 -20Z', '#eaf4ff', line, 2.4), path('M-8 -11Q-6 -5 0 -1Q6 -5 8 -11ZM-10 18Q-6 8 0 7Q6 8 10 18Z', s.lin(['#ffe9a0', '#f0a03a'])), path('M-16 -25H16V-19H-16ZM-16 19H16V25H-16Z', gold, line, 2.2), path('M-8 -16Q-7 -9 -3 -5', null, '#fff', 2)]);
  return s.done([
    level > 3 ? orbits(s, '#9fb8ff', '#ffe0a0', '#ffd08a', '#8f9fff') : '',
    level > 1 ? [cog(s, ...p(96, 300), level > 2 ? 21 : 17, 12, STEEL, line, 4, '#c8d2f0')] : '', level > 2 ? [cog(s, ...p(98, 330), 13, 9, [GOLD[2], GOLD[1], '#b8682a'], line, 10), cog(s, ...p(98, 118), 19, 11, [GOLD[2], GOLD[1], '#b8682a'], line, 0), cog(s, ...p(99, 146), 13, 9, STEEL, line, 8, '#c8d2f0')] : '', level > 3 ? [cog(s, ...p(97, 80), 15, 10, STEEL, line, 3, '#c8d2f0'), cog(s, ...p(98, 358), 11, 8, STEEL, line, 3, '#c8d2f0')] : '',
    ring(s, { line, body, light: '#fff', shade: '#1c1838' }), ...range(60).map((i) => { const a = i * 6; return path(`M${p(i % 5 ? 85.6 : 82.6, a).map(f).join(' ')}L${p(90, a).map(f).join(' ')}`, null, i % 5 ? '#fff' : GOLD[2], i % 5 ? 1 : 2.6, i % 5 ? ' opacity=".7"' : ''); }),
    level > 1 ? [plate(-30, 6, 82, 95, gold, line), plate(166, 194, 82, 95, gold, line)] : '', level > 2 ? plate(62, 92, 82, 95, gold, line) : '', level > 3 ? glass(1) : level > 2 ? glass(0.82) : level > 1 ? path(star4(...p(87, 45), 13, 0.4), GOLD[2], line, 2) : '',
    watch, level > 2 ? dust([[110, 64, 5], [112, 100, 2.2], [109, 216, 4.6], [110, 276, 5], [107, 180, 2.2]], '#fff3c8') : '',
  ]);
}

// ---------- Library: lessons read ----------
/** Carved wood with ivy growing up it, books at its foot, and an owl who moved in. */
function library(level = 4) {
  const s = sheet(240, 240, 'Library'); const line = '#33201c'; const gold = goldOf(s);
  const body = [['#7d6a60', '#ab9a8e', '#ddd2c8'], ['#6a3a2a', '#a8664a', '#e8b08a'], ['#5a2f2a', '#9a5644', '#e0a07a'], ['#4a2430', '#8f4650', '#f0b088']][level - 1];
  const book = (x, y, w, h, t, inks) => move(x, y, t, 1, [path(`M${-w} ${-h}H${w}Q${w + 6} 0 ${w} ${h}H${-w}Z`, s.lin(inks), line, 2.3), path(`M${w - 2} ${-h + 3}H${-w + 5}V${h - 3}H${w - 2}Q${w + 2} 0 ${w - 2} ${-h + 3}Z`, '#fff6e2', line, 1.5), path(`M${w - 4} -1.4H${-w + 7}M${w - 4} 2H${-w + 7}`, null, '#d8b890', 1.1), path(`M${-w} ${-h}Q${-w - 5} 0 ${-w} ${h}`, null, GOLD[2], 1.8)]);
  const owl = move(47, 163, -6, 0.86, [path('M-24 -30L-28 -47L-10 -38Q0 -41 10 -38L28 -47L24 -30Q32 -12 26 12Q20 30 0 30Q-20 30 -26 12Q-32 -12 -24 -30Z', s.lin(['#d8a87a', '#8a5444', '#5f3636']), line, 2.8), path('M-13 0Q0 -8 13 0Q17 26 0 28Q-17 26 -13 0Z', '#ffe9c8', line, 1.6), path('M-7 7l3.5 4.6 3.5 -4.6 3.5 4.6 3.5 -4.6M-7 15l3.5 4.6 3.5 -4.6 3.5 4.6 3.5 -4.6', null, '#c08a5a', 1.8), path('M-26 -8Q-36 12 -23 25Q-15 13 -17 -2ZM26 -8Q36 12 23 25Q15 13 17 -2Z', '#7a4840', line, 2.2),
    ...[-1, 1].map((k) => [dot(k * 11.5, -17, 13, '#fff6e0', line, 2.2), dot(k * 11.5, -17, 9.2, s.rad(['#fff0a0', '#f0a02a'], 0.5, 0.7, 0.8), GOLD[0], 1.4), dot(k * 10.5, -17, 5, '#2a1420'), dot(k * 10.5 - 2, -19.4, 2, '#fff')]), path('M-4 -11L0 -3L4 -11Z', '#ffb43a', '#7a3a12', 1.6), level > 3 ? [path('M-22 -36L0 -50L22 -36L0 -24Z', s.lin(['#6a78e0', '#2f3a9a']), line, 2.2), path('M0 -37Q15 -34 18 -29V-20', null, GOLD[1], 2.4), dot(18, -18, 3, GOLD[1], BRASS, 1.4)] : '']);
  const ivy = (from, to, n, big) => { const dir = Math.sign(to - from); return [path(curve(range(12).map((i) => p(90 + Math.sin(i * 1.4) * 4, mix(from, to, i / 11)))), null, '#1b5a3a', 4), path(curve(range(12).map((i) => p(90 + Math.sin(i * 1.4) * 4, mix(from, to, i / 11)))), null, '#6fb86a', 1.8), ...range(n).map((i) => { const a = mix(from, to, (i + 0.4) / n); const out = i % 2; return leaf(...p(out ? 94 : 87, a), big * (0.75 + 0.3 * Math.sin(i * 2.1) ** 2), big * 0.46, a + dir * (out ? 34 : 118), level > 3 && i % 4 === 1 ? ['#c4781e', '#f5b945', '#fff0a8', '#6a3a14'] : LEAF); })]; };
  const moon = [glow(s, ...p(94, 45), 32, '#fff3c0', 0.85), path('M193 32A20 20 0 1 0 207 62A16 16 0 1 1 193 32Z', s.lin(['#fffbe0', '#ffd86a', '#f0a03a']), BRASS, 2.4), path(star4(202, 46, 8, 0.36), '#fff', BRASS, 1.4)];
  return s.done([
    level > 3 ? [orbits(s, '#ffe0a0', '#c8a0ff', '#ffb890', '#ffe0a0'), ...[[108, 88, 20], [111, 112, -14], [106, 140, 40]].map(([r, a, t], i) => move(...p(r, a), t, [0.9, 0.7, 0.8][i], [path('M-9 -11Q-2 -14 9 -10V11Q-2 8 -9 11Z', '#fffaf0', line, 1.9), path('M-5 -5Q0 -7 5 -4.6M-5 0Q0 -2 5 0.4M-5 5Q0 3 5 5.4', null, '#c9a27a', 1.4)]))] : '',
    ring(s, { line, body, light: '#ffe8d0', shade: '#2a1618', w: 13 }), path(band(C, C, 85, 20, 330, () => 1.6), GOLD[1]), ...range(level > 1 ? 14 : 8).map((i) => path(star4(...p(85, 30 + i * (level > 1 ? 21 : 40)), 4.4, 0.5), GOLD[2], line, 1.1)),
    level > 1 ? ivy(248, level > 2 ? 386 : 338, level > 2 ? 14 : 9, 23) : '', level > 2 ? ivy(196, 128, 7, 19) : '', level > 2 ? moon : level > 1 ? path(star4(...p(87, 45), 13, 0.4), GOLD[2], line, 2) : '',
    level > 1 ? glow(s, 52, 192, 46, '#ffcf8a', 0.55) : '', level > 1 ? path('M72 196L78 232L69 226L62 234L62 198Z', s.lin(['#ff7a8a', '#b8284a']), '#5a1230', 2.2) : '',
    level > 2 ? [book(52, 212, 31, 8, -4, ['#6a8af0', '#2f3f9a']), book(49, 197, 26, 7.4, 5, ['#ff9a8a', '#b83048']), owl] : level > 1 ? [book(52, 206, 31, 8.6, -4, ['#6a8af0', '#2f3f9a']), book(48, 190, 27, 8, 6, ['#ff9a8a', '#b83048']), book(52, 175, 22, 7, -8, ['#8fdca0', '#2a8a5a']), path(star4(44, 156, 11, 0.36), GOLD[2], BRASS, 1.8)] : [book(52, 198, 27, 8.6, -6, ['#8f9cc8', '#4a5688']), book(50, 182, 22, 7.6, 8, ['#c89a94', '#8a5058'])],
    level > 2 ? dust([[110, 66, 5], [109, 214, 4], [112, 300, 5], [104, 268, 2.2], [112, 152, 2]], '#fff6d0') : '',
  ]);
}

// ---------- Voyager: topics explored ----------
/** A ship's wheel. The handles come first, then the compass, the ropes and the ship itself. */
function voyager(level = 4) {
  const s = sheet(240, 240, 'Voyager'); const line = '#17324e'; const gold = goldOf(s); const wood = [['#8f8478', '#c4b8a8', '#efe6da'], ['#8a5430', '#cf8f58', '#ffe0b4'], ['#7a4426', '#c27f48', '#ffdca8'], ['#7a3a2a', '#d08a50', '#ffe6b8']][level - 1];
  const spots = { 1: [0, 90, 180, 270], 2: range(8).map((i) => i * 45 + 10), 3: range(10).map((i) => i * 36 + 4), 4: range(10).map((i) => i * 36 + 4) }[level].filter((a) => level < 2 || ((a < 26 || a > 62) && (a < 200 || a > 252)));
  const grip = (a) => move(...p(88, a), a, 1, [path('M-5 6V-14H5V6Z', wood[0], line, 2), path('M-5.4 -9Q-9.4 -18 -5.4 -25Q0 -30.5 5.4 -25Q9.4 -18 5.4 -9Z', s.lin([wood[2], wood[1], wood[0]], 60), line, 2), path('M-7.4 -11H7.4V-5H-7.4Z', gold, line, 1.7), path('M-3 -15Q-5 -19 -2.6 -23', null, '#fff', 1.8)]);
  const rose = move(51, 187, 8, level > 1 ? 1 : 0.84, [level > 1 ? glow(s, 0, 0, 50, '#9fe8ff', 0.6) : '', dot(0, 0, 33, gold, line, 2.8), dot(0, 0, 26, s.rad([['#ffffff', 0], ['#d4f2ff', 0.6], ['#7fc4ea', 1]], 0.4, 0.35, 0.8), line, 2), ...range(24).map((i) => path(`M${at(0, 0, 27.4, i * 15).map(f).join(' ')}L${at(0, 0, i % 6 ? 29.6 : 32, i * 15).map(f).join(' ')}`, null, line, 1.3)),
    ...range(4).map((i) => group([path('M0 0L-5 -5L0 -17Z', '#8fb8dc', line, 1.2), path('M0 0L5 -5L0 -17Z', '#3a6a9c', line, 1.2)], `transform="rotate(${45 + i * 90})"`)), ...range(4).map((i) => group([path('M0 0L-6.4 -6.4L0 -40Z', i ? '#ffffff' : '#ff9fae', line, 1.6), path('M0 0L6.4 -6.4L0 -40Z', i ? '#4a7ab0' : '#d8304e', line, 1.6)], `transform="rotate(${i * 90})"`)), dot(0, 0, 4.4, GOLD[1], line, 1.8)]);
  const ship = (k) => move(...p(97, 44), 8, k, [glow(s, 0, 0, 36, '#c8f4ff', 0.8), path('M1 8V-31', null, line, 4), path('M3 -28Q24 -20 22 4H3Z', s.lin(['#ffffff', '#ffe0c0']), line, 2.2), path('M-2 -23Q-18 -14 -18 4H-2Z', s.lin(['#ffffff', '#c8e4ff']), line, 2.2), path('M1 -31L14 -35L1 -39Z', '#e8405a', '#6a1230', 1.6), path('M-23 8H27Q24 22 12 23H-10Q-20 22 -23 8Z', s.lin([wood[2], wood[1], wood[0]]), line, 2.4), path('M-18 13H22', null, GOLD[2], 2), path('M-28 24Q-20 17 -13 24T2 24T17 24T31 23Q24 32 2 32T-28 24Z', s.lin(['#d8fbff', '#4fb0e8']), line, 2)]);
  const rope = (a, b) => [path(band(C, C, 95.6, a, b, () => 7, (t) => 2 * Math.sin(t * Math.PI * 2)), '#f4dcae', line, 1.8), ...range(Math.round((b - a) / 5)).map((i) => path(`M${p(92.6, a + i * 5 + 1).map(f).join(' ')}L${p(98.6, a + i * 5 + 3.4).map(f).join(' ')}`, null, '#a8763e', 1.7))];
  return s.done([
    level > 3 ? orbits(s, '#9ff0ff', '#ffe0b0', '#8fd0ff', '#c8a8ff') : '', ...spots.map(grip), ring(s, { line, body: wood, light: '#fff6e4', shade: '#3a1e18', w: 13 }), path(band(C, C, 85, 0, 359.9, () => 1.8), GOLD[1], null, 0), ...range(10).map((i) => dot(...p(85, i * 36 + 22), 2.6, GOLD[2], line, 1.2)),
    level > 2 ? [rope(276, 338), rope(78, 128)] : level > 1 ? rope(286, 326) : '', level > 2 ? [[[...p(94, 338)], 20], [[...p(94, 128)], 0]].map(([[x, y], t]) => move(x, y, t, 1, [oval(-5, 3, 4, 6.6, 'none', line, 4.4, 30), oval(-5, 3, 4, 6.6, 'none', '#f4dcae', 2, 30), path('M0 0L7 12M0 0L1 14', null, line, 4.4), path('M0 0L7 12M0 0L1 14', null, '#f4dcae', 2)])) : '',
    level > 2 ? ship(level > 3 ? 1 : 0.84) : level > 1 ? path(star4(...p(87, 45), 13, 0.36), '#fff', line, 2) : '',
    level > 3 ? [[262, 108, 1], [304, 110, 0.8]].map(([a, r, k]) => { const [x, y] = p(r, a); return path(`M${f(x - 11 * k)} ${f(y - 3)}Q${f(x - 5 * k)} ${f(y - 8 * k)} ${f(x)} ${f(y)}Q${f(x + 5 * k)} ${f(y - 8 * k)} ${f(x + 11 * k)} ${f(y - 3)}`, null, line, 4.6) + path(`M${f(x - 11 * k)} ${f(y - 3)}Q${f(x - 5 * k)} ${f(y - 8 * k)} ${f(x)} ${f(y)}Q${f(x + 5 * k)} ${f(y - 8 * k)} ${f(x + 11 * k)} ${f(y - 3)}`, null, '#fff', 2.2); }) : '',
    rose, level > 2 ? dust([[110, 70, 4.6], [111, 146, 5], [109, 222, 2.4], [112, 176, 4], [109, 282, 2.2]], '#e8fbff') : '',
  ]);
}

// ---------- Plume: battles won ----------
/** The sarimanok's feathers, one more row each level, and at last the bird. */
function plume(level = 4) {
  const s = sheet(240, 240, 'Plume'); const line = '#3a123a'; const gold = goldOf(s);
  const INKS = [['#fff0a0', '#ff9a3a', '#d8304a'], ['#a8ffe0', '#1fa8a0', '#1a4a8a'], ['#ffd0f0', '#e0509a', '#6a2a9a'], ['#fff6b0', '#8fc83a', '#1f7a5a']]; const pale = [['#e8e0d8', '#b8a8a8', '#7a6a78']]; const inks = level > 1 ? INKS : pale;
  const feather = (a, l, w, i, r = 88) => { const [x, y] = p(r, a); const dark = inks[i % inks.length][2]; return move(x, y, a + (a < 60 ? -34 : 34), 1, [path(`M0 6C${-w} ${f(-l * 0.3)} ${-w} ${f(-l * 0.78)} 0 ${-l}C${w} ${f(-l * 0.78)} ${w} ${f(-l * 0.3)} 0 4Z`, s.lin(inks[i % inks.length]), line, 2.1), path(`M0 2V${f(-l * 0.9)}M0 ${f(-l * 0.2)}L${f(-w * 0.5)} ${f(-l * 0.42)}M0 ${f(-l * 0.2)}L${f(w * 0.5)} ${f(-l * 0.42)}`, null, line, 1.2, ' opacity=".55"'), oval(0, -l * 0.68, w * 0.46, l * 0.15, dark, line, 1.3), oval(0, -l * 0.69, w * 0.24, l * 0.08, GOLD[2]), path(`M${f(-w * 0.42)} ${f(-l * 0.3)}Q${f(-w * 0.62)} ${f(-l * 0.6)} ${f(-w * 0.3)} ${f(-l * 0.84)}`, null, '#fff', 1.6, ' opacity=".8"')]); };
  const fan = range([0, 6, 11, 13][level - 1]).map((i) => (level === 2 ? -84 : -88) + i * 9.6); const low = range([0, 0, 6, 8][level - 1]).map((i) => 156 - i * 10);
  const curl = (a, sweep, rise, w, c) => path(lick(C, C, 92, a, sweep, rise, w, 6), s.lin(c), line, 2);
  const head = move(50, 178, 0, 1, [glow(s, 0, 0, 50, '#ffd08a', 0.65), ...[[-22, -34, -38, ['#fff0a0', '#ff9a3a']], [-6, -46, -14, ['#a8ffe0', '#1fa8a0']], [12, -44, 12, ['#ffd0f0', '#e0509a']]].map(([x, y, t, c]) => [path(brush([[2, -18, 5], [x * 0.55, y * 0.75, 4], [x, y, 3]]), s.lin(c), line, 1.8), move(x, y, t, 1, [oval(0, -5, 5, 8, c[1], line, 1.8), oval(0, -4, 2, 3.4, c[0])])]),
    path('M-26 38Q-34 6 -20 -10Q-10 -24 8 -20Q24 -16 24 -2Q22 8 12 12Q16 30 28 40Q0 50 -26 38Z', s.lin(['#ffd76a', '#f0603a', '#c22a5a']), line, 2.8), ...[[-18, 12], [-8, 14], [2, 16], [-20, 24], [-9, 27], [3, 29], [14, 30]].map(([x, y]) => path(`M${x - 5} ${y}Q${x} ${y + 9} ${x + 5} ${y}`, '#ffe08a', line, 1.4)), path('M21 -10Q38 -8 42 6Q30 6 22 2Z', gold, BRASS, 2.2), path('M23 -2Q32 0 41 5', null, BRASS, 1.5), path('M14 8Q12 20 20 22Q25 16 21 6Z', '#e0305a', line, 1.8), dot(10, -6, 7.4, '#fff', line, 2), dot(11, -6, 4.2, '#1a1030'), dot(9.6, -8, 1.7, '#fff'), path('M0 -14Q8 -20 18 -15', null, line, 2.4), path('M-18 -4Q-12 -14 -2 -16', null, '#fff6c8', 2.6)]);
  return s.done([
    level > 3 ? [curl(172, 34, 20, 11, INKS[0]), curl(190, 26, 16, 9, INKS[2])] : '', ...fan.map((a, i) => feather(a, (level > 2 ? 37 : 30) * (0.74 + 0.34 * Math.sin(Math.PI * (i + 1) / (fan.length + 1))), 12, i, 86)).reverse(), ...low.map((a, i) => feather(a, (level > 3 ? 31 : 26) * (0.76 + 0.32 * Math.sin(Math.PI * (i + 1) / (low.length + 1))), 10, i + 1, 86)).reverse(),
    ring(s, { line, body: [['#8a7a88', '#b8a8b0', '#e8dcd8'], ['#7a2a6a', '#d05a7a', '#ffc08a'], ['#6a1f6a', '#d8486a', '#ffc46a'], ['#5a1a6a', '#e0485a', '#ffd86a']][level - 1], light: '#fff', shade: '#2a0c2e' }), ...range(18).map((i) => path(star4(...p(85, i * 20 + 6), i % 3 ? 2.6 : 4.6, 0.6), '#fff6d8', null, 0, ' opacity=".85"')),
    level > 2 ? move(...p(92, 46), 45, level > 3 ? 1 : 0.82, [glow(s, 0, 0, 30, '#ffe9a8', 0.8), ...[-34, 0, 34].map((t, i) => group(path('M0 4C-7 -6 -6 -20 0 -27C6 -20 7 -6 0 4Z', s.lin(INKS[[1, 0, 2][i]]), line, 2), `transform="rotate(${t})"`)), gem(0, 5, 10, ['#b8284a', '#ff7a8a', '#ffe0e6', line], [line, GOLD[1], GOLD[2]])]) : level > 1 ? path(star4(...p(87, 45), 13, 0.4), GOLD[2], line, 2) : '',
    level > 2 ? head : move(50, 186, -40, level > 1 ? 1 : 0.86, [level > 1 ? glow(s, 0, 0, 44, '#ffd08a', 0.6) : '', ...[-40, 40, 0].map((t, i) => group([path('M0 24C-13 6 -11 -22 0 -36C11 -22 13 6 0 24Z', s.lin(level > 1 ? INKS[i] : pale[0]), line, 2.3), oval(0, -14, 5, 7, level > 1 ? INKS[i][2] : '#7a6a78', line, 1.4), oval(0, -14, 2.4, 3.6, GOLD[2]), path('M0 20V-28', null, line, 1.3, ' opacity=".5"')], `transform="rotate(${t} 0 22)"`)), gem(0, 24, 11, ['#b8284a', '#ff7a8a', '#ffe0e6', line], [line, GOLD[1], GOLD[2]])]),
    level > 2 ? dust([[111, 68, 5], [112, 170, 4.6], [110, 216, 2.2], [113, 84, 2.2], [110, 288, 2.2]], '#fff6d0') : '',
  ]);
}

// ---------- Bakunawa: the hard ones ----------
/** The sea serpent that swallows moons, wound round the ring. It wakes up as the level rises. */
function bakunawa(level = 4) {
  const s = sheet(240, 240, 'Bakunawa'); const line = '#101f4a'; const gold = goldOf(s);
  const skin = [['#5a6480', '#96a2bc', '#d8e0ec'], ['#1f4a8a', '#3f9ac8', '#a8f0e8'], ['#1a3a8a', '#2f8fd0', '#8ff0e0'], ['#241f7a', '#2f86d8', '#8ffbe0']][level - 1]; const body = s.span(skin, 40, 215, 205, 25);
  const width = (t) => 5 + 13 * Math.sin(Math.PI * (0.1 + t * 0.9)) ** 0.8; const [from, to] = [232, 232 + (level > 1 ? 318 : 300)]; const lift = (t) => 2.6 * Math.sin(t * 17);
  const along = (t, out) => p(87 + lift(t) + out * width(t) * 0.5, mix(from, to, t));
  const spine = level > 1 ? range(level > 2 ? 21 : 15).map((i) => { const t = 0.1 + i * (level > 2 ? 0.041 : 0.054); const a = mix(from, to, t); const l = (level > 2 ? 22 : 17) * (0.6 + 0.5 * Math.sin(Math.PI * t)) * (i % 2 ? 0.7 : 1); const [x, y] = along(t, 0.5); return path(poly([at(x, y, 9, a - 96), at(x, y, l, a - 30), at(x, y, 9, a + 96)]), level > 3 && i % 2 ? '#ffd76a' : '#ff9a5a', line, 1.8); }) : '';
  const scales = range(level > 1 ? 34 : 22).map((i) => { const t = 0.05 + i * (level > 1 ? 0.0268 : 0.041); const a = mix(from, to, t); const [x, y] = p(87 + lift(t) + 1.5, a); const w = width(t) * 0.34; return path(`M${at(x, y, w, a).map(f).join(' ')}Q${at(x, y, w * 1.3, a + 90).map(f).join(' ')} ${at(x, y, w, a + 180).map(f).join(' ')}`, null, line, 1.3, ' opacity=".5"'); });
  const moon = (x, y, r) => [glow(s, x, y, r * 1.7, '#fff0b8', 0.85), dot(x, y, r, s.rad([['#ffffff', 0], ['#fff3c0', 0.55], ['#ffc860', 1]], 0.38, 0.32, 0.8), BRASS, 2.4), dot(x - r * 0.25, y + r * 0.32, r * 0.2, '#ffdf90'), dot(x + r * 0.32, y + r * 0.1, r * 0.13, '#ffdf90'), dot(x + r * 0.05, y - r * 0.35, r * 0.1, '#ffdf90'), path(curve([at(x, y, r * 0.74, -80), at(x, y, r * 0.76, -45), at(x, y, r * 0.74, -12)]), null, '#fff', 2.4)];
  const head = move(66, 168, 0, 1, [
    level > 3 ? [path(brush([[-6, -20, 9], [-20, -34, 8], [-22, -54, 0.5]]), gold, BRASS, 2), path(brush([[8, -22, 9], [4, -42, 8], [14, -60, 0.5]]), gold, BRASS, 2)] : [path(brush([[-6, -18, 8], [-18, -28, 6], [-20, -42, 0.5]]), '#ffe0a0', line, 2), path(brush([[8, -20, 8], [6, -34, 6], [13, -48, 0.5]]), '#ffe0a0', line, 2)],
    ...[[10, -14, 34, 30], [17, -4, 62, 34], [18, 8, 92, 34], [14, 20, 122, 29]].map(([x, y, a, l], i) => [path(brush([[...at(x, y, 0, a), 15], [...at(x, y, l * 0.55, a - 8), 12], [...at(x, y, l, a + 6), 0.6]]), s.lin(i % 2 ? ['#ffe08a', '#ff8a4a'] : ['#ffb07a', '#e8486a']), line, 2), path(`M${at(x, y, 6, a).map(f).join(' ')}L${at(x, y, l * 0.8, a).map(f).join(' ')}`, null, line, 1.2, ' opacity=".5"')]),
    path('M24 -10C18 -26 -6 -30 -18 -16C-30 -2 -26 18 -10 24L-22 30L-46 34Q-50 40 -42 42L-16 42Q12 40 20 22Q28 8 24 -10Z', s.lin([skin[2], skin[1], skin[0]], 200), line, 2.8), path('M-46 34L-22 30L-10 24Q-4 30 -12 34L-40 38Z', '#7a1f44', line, 1.8), path('M-40 34l2 6 4 -7 2 6 4 -7 3 5', '#fff', line, 1), path('M-18 -2Q-34 8 -48 26Q-52 32 -45 33L-20 28Q-8 24 -4 14Z', s.lin([skin[2], skin[1]]), line, 2.4), path('M-42 33l2 -6 4 5 2 -6 5 5 2 -6', '#fff', line, 1), dot(-42, 24, 2, line),
    path('M-14 2Q-6 -8 6 -4Q4 8 -8 9Z', '#fff6a0', line, 2.2), path('M-3 -4L-1 7', null, '#5a1230', 3.4), path('M-18 0Q-8 -14 10 -9', null, line, 3.6), path('M4 -20Q14 -18 18 -8', null, '#fff', 2.6), level > 3 ? [path(curve([[-44, 26], [-58, 14], [-54, -4], [-62, -16]]), null, line, 4), path(curve([[-44, 26], [-58, 14], [-54, -4], [-62, -16]]), null, GOLD[1], 1.8), path(curve([[-34, 42], [-40, 54], [-28, 62]]), null, line, 4), path(curve([[-34, 42], [-40, 54], [-28, 62]]), null, GOLD[1], 1.8)] : '',
  ]);
  const tail = move(...p(88, to - 360 + 2), to - 360 + 96, 1, [path('M0 5C-4 -6 -22 -8 -20 -26C-10 -20 -4 -16 0 -30C4 -16 10 -20 20 -26C22 -8 4 -6 0 5Z', s.lin(['#ffd08a', '#ff7a5a']), line, 2.2), path('M0 0V-20M-3 -4L-13 -17M3 -4L13 -17', null, line, 1.3, ' opacity=".6"')]);
  return s.done([
    level > 3 ? [orbits(s, '#8fe8ff', '#b8a0ff', '#9ffbe0', '#6f8fff'), cloud(s, ...p(104, 96), 0.72, ['#ffffff', '#c8d8ff', '#7f9ae8'], line, 8), cloud(s, ...p(105, 150), 0.6, ['#ffffff', '#c8d8ff', '#7f9ae8'], line, -8)] : '',
    dot(C, C, 85, 'none', line, 14.5), dot(C, C, 85, 'none', s.span(level > 1 ? ['#1a1f5a', '#2f3f94', '#6f7ad8'] : ['#4a5068', '#767e98', '#a8b0c6'], 40, 210, 205, 30), 10), spine, path(band(C, C, 87, from, to, width, lift, 60), body, line, 2.5), ...scales, path(band(C, C, 84, from + 6, to - 20, (t) => width(t) * 0.26, lift, 50), level > 1 ? '#ffe9b8' : '#eef2f8', null, 0, ' opacity=".9"'), path(band(C, C, 90.4, from + 20, from + 200, (t) => 2.2 * Math.sin(Math.PI * t), lift, 40), '#fff', null, 0, ' opacity=".75"'),
    level > 1 ? tail : '', level > 2 ? [moon(...p(94, 43), level > 3 ? 21 : 18), level > 3 ? cloud(s, ...p(105, 56), 0.58, ['#ffffff', '#d8e0ff', '#8fa6ec'], line, 4) : ''] : level > 1 ? path(star4(...p(87, 45), 13, 0.36), '#fff', line, 2) : '',
    level > 2 ? head : [moon(50, 186, level > 1 ? 28 : 24), ...(level > 1 ? [[-1, 1].map((k) => path(brush([[50 + k * 34, 200, 1], [50 + k * 25, 212, 9], [50 + k * 8, 217, 7], [50 - k * 3, 215, 0.6]]), s.lin(['#ffb07a', '#e8486a']), line, 1.9))] : [])], level > 2 ? dust([[110, 72, 5], [112, 124, 2.4], [110, 176, 5], [112, 292, 5], [110, 316, 2.2], [104, 206, 2.4]], '#eafaff') : '',
  ]);
}

// ---------- Comet: questions answered ----------
/** A night sky with one comet in it. The tail grows until it goes all the way round. */
function comet(level = 4) {
  const s = sheet(240, 240, 'Comet'); const line = '#1a1650'; const roll = dice(31); const sky = [['#4a4a6a', '#74749a', '#a8a8c8'], ['#1c2060', '#3f3f9c', '#7f6fd0'], ['#161a5a', '#3a359c', '#8f6fe0'], ['#120f4a', '#3a2a98', '#b06fe0']][level - 1];
  const TAIL = [['#d8e8f8', '#a8b8d8'], ['#8ff4ff', '#3f9af0'], ['#8ff4ff', '#5a7af8'], ['#9ffcff', '#6a7aff']][level - 1];
  const tail = (r, sweep, w, inks, o = 1) => path(band(C, C, r, 228, 228 + sweep, (t) => w * (1 - t) ** 0.8 * (0.75 + 0.25 * Math.sin(t * 9)) + 0.4, (t) => 7 * Math.sin(t * Math.PI) + 3 * Math.sin(t * 11), 44), s.span([[inks[0], 0], [inks[1], 0.55], [inks[2] || inks[1], 1]], 40, 200, 200, 40), line, 1.9, ` opacity="${o}"`);
  const core = move(51, 187, 0, level > 1 ? 1 : 0.84, [glow(s, 0, 0, 52, TAIL[0], 0.85), path(star4(0, 0, 45, 0.24, 1.04), s.lin(['#ffffff', TAIL[0], TAIL[1]], 20), line, 2.5), group(path(star4(0, 0, 27, 0.32), '#fff6c8', line, 1.8), 'transform="rotate(45)"'), path(star4(0, 0, 31, 0.32), '#fff', null, 0, ' opacity=".85"'), dot(0, 0, 12.4, s.rad(['#ffffff', '#fff0a0', '#ffb84a'], 0.4, 0.35, 0.8), BRASS, 2.2), path('M-6 -4Q-4 -8 1 -8', null, '#fff', 2.4)]);
  const planet = (a, r, z, inks, belt) => { const [x, y] = p(r, a); return [glow(s, x, y, z * 1.9, inks[0], 0.55), dot(x, y, z, s.rad([['#ffffff', 0], [inks[0], 0.45], [inks[1], 1]], 0.36, 0.3, 0.85), line, 2.2), belt ? path(`M${f(x - z * 0.9)} ${f(y - z * 0.2)}Q${f(x)} ${f(y + z * 0.35)} ${f(x + z * 0.95)} ${f(y - z * 0.1)}M${f(x - z * 0.8)} ${f(y + z * 0.4)}Q${f(x)} ${f(y + z * 0.85)} ${f(x + z * 0.8)} ${f(y + z * 0.45)}`, null, '#fff', 1.8, ' opacity=".6"') : '']; };
  const figure = [[293, 107], [306, 100], [318, 110], [331, 101], [346, 108]].map(([a, r]) => p(r, a));
  return s.done([
    level > 3 ? [tail(98, 300, 17, ['#ffe0ff', '#ff8fe0', '#8f6fff'], 0.85), tail(103, 196, 12, ['#fff6b0', '#ffb0c8', '#c88fff'], 0.95)] : level > 2 ? tail(97, 214, 14, ['#ffd8ff', '#d890ff', '#7f7fff'], 0.85) : '',
    dot(C, C, 86, 'none', line, 18), dot(C, C, 86, 'none', s.span(sky, 30, 215, 210, 25), 13.6), ...range(level > 1 ? 40 : 18).map(() => dot(...p(81 + roll() * 10, roll() * 360), 0.6 + roll() * 1.1, '#fff', null, 0, ' opacity=".85"')), ...[20, 78, 134, 176, 300, 344].map((a) => spark(...p(86, a), 4.4)), dot(C, C, 79.6, 'none', '#e4d8ff', 1.3, ' opacity=".6"'),
    tail(90, [70, 120, 178, 236][level - 1], [12, 16, 19, 22][level - 1], [TAIL[0], TAIL[1], level > 1 ? '#8f8fff' : '#8f9cc0']), path(band(C, C, 90, 232, 228 + [46, 84, 120, 160][level - 1], (t) => [3, 4, 5, 6][level - 1] * (1 - t) + 0.3, (t) => 7 * Math.sin((t * [46, 84, 120, 160][level - 1]) / [70, 120, 178, 236][level - 1] * Math.PI)), '#fff', null, 0, ' opacity=".85"'),
    level > 2 ? [planet(45, 94, level > 3 ? 17 : 15, ['#ffc88a', '#d8486a'], true), planet(112, 98, 9, ['#a8ffe0', '#1f9aa0'])] : level > 1 ? path(star4(...p(87, 45), 13, 0.36), '#fff', line, 2) : '', level > 3 ? [planet(152, 101, 6.6, ['#ffe08a', '#d87a2a']), path(`M${figure.map((q) => q.map(f).join(' ')).join('L')}`, null, '#fff', 1.3, ' opacity=".7"'), ...figure.map(([x, y], i) => path(star4(x, y, i % 2 ? 7.4 : 5.4, 0.36), '#fff', line, 1.2))] : '',
    core, level > 2 ? dust([[110, 74, 5], [112, 88, 2.2], [109, 200, 4.6], [112, 262, 2.4], [111, 182, 2]], '#fff') : '',
  ]);
}

// ---------- earned once ----------
/** One strip of paper, folded all the way round. */
function origami() {
  const s = sheet(240, 240, 'Origami'); const line = '#4a2a5a'; const INKS = [['#ffe6ee', '#ffb0c8', '#f07aa0'], ['#e6f0ff', '#a8c8ff', '#6a90ec'], ['#e8fff0', '#a0ecc4', '#4fbc94'], ['#fff8d8', '#ffdc8a', '#f0a84a']];
  const n = 32; const outer = range(n).map((i) => p(i % 2 ? 93 : 97, (i * 360) / n)); const inner = range(n).map((i) => p(79, ((i + 0.5) * 360) / n));
  const crane = (x, y, k, t) => move(x, y, t, k, [glow(s, 0, 0, 48, '#ffd0e4', 0.6), path('M2 4L-46 -10L-8 -14Z', '#ffffff', line, 2.2), path('M2 4L-46 -10L-26 8Z', '#ffc0d4', line, 2.2), path('M-4 10L-10 -44L22 -4Z', s.lin(['#ffffff', '#ffd0e0']), line, 2.4), path('M22 -4L-10 -44L34 -26Z', '#ff9ab8', line, 2.4), path('M-26 8L2 4L22 -4L16 24L-6 26Z', s.lin(['#ffe6ee', '#ff9ab8']), line, 2.4), path('M22 -4L34 26L16 24Z', '#e0608c', line, 2.2), path('M16 6L44 -30L34 4L18 20Z', '#ffffff', line, 2.2), path('M44 -30L56 -20L40 -16Z', '#ff7a9c', line, 2), path('M-6 26L16 24L4 38Z', '#e0608c', line, 2)]);
  const star = (r, a, z, inks) => { const [x, y] = p(r, a); const pts = range(10).map((i) => at(x, y, i % 2 ? z * 0.52 : z, i * 36 + a)); return [path(poly(pts), inks[1], line, 1.8), ...range(5).map((i) => path(poly([[x, y], pts[i * 2], pts[i * 2 + 1]]), i % 2 ? inks[0] : inks[2], null, 0, ' opacity=".8"'))]; };
  return s.done([
    dot(C, C, 86, 'none', line, 17), ...range(n).flatMap((i) => { const inks = INKS[Math.floor(i / 8)]; const j = (i + 1) % n; return [path(poly([outer[i], outer[j], inner[i]]), i % 2 ? inks[0] : inks[1], line, 1.5), path(poly([outer[j], inner[i], inner[j]]), i % 2 ? inks[2] : inks[1], line, 1.5)]; }),
    star(103, 90, 10, INKS[1]), star(105, 116, 7, INKS[3]), star(104, 306, 9, INKS[2]), star(106, 330, 6, INKS[0]), star(103, 166, 8, INKS[0]),
    move(...p(98, 42), -8, 1, [glow(s, 0, 0, 36, '#c8e0ff', 0.7), path('M-32 6L30 -20L2 20L-6 8Z', s.lin(['#ffffff', '#c8dcff']), line, 2.4), path('M-6 8L30 -20L-2 24Z', '#7aa0f0', line, 2.2), path('M-2 24L2 20L-6 8Z', '#4a70c8', line, 1.8), path('M-38 14q-7 5 -12 4M-34 22q-6 6 -12 7', null, line, 3.6), path('M-38 14q-7 5 -12 4M-34 22q-6 6 -12 7', null, '#fff', 1.6)]),
    crane(50, 188, 0.94, -6), ...dust([[109, 72, 5], [108, 212, 4.4], [110, 268, 5], [108, 142, 2.2]], '#fff'),
  ]);
}
/** White light goes in at one corner and everything comes out. */
function prism() {
  const s = sheet(240, 240, 'Prism'); const line = '#2a2a5a'; const BANDS = ['#ff6a7a', '#ffa04a', '#ffe06a', '#7fe08a', '#5ac8f8', '#8a7af8'];
  return s.done([
    glow(s, 50, 186, 50, '#ffffff', 0.55), ...BANDS.map((c, i) => path(band(C, C, 101 - i * 3.1, 244, 244 + 150 - i * 7, (t) => 3.6 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) + 0.2, (t) => 9 * Math.sin(Math.PI * t) * (1 - i * 0.12)), c, null, 0, ' opacity=".95"')), ...BANDS.map((c, i) => path(band(C, C, 100 - i * 2.4, 206, 206 - 74 + i * 6, (t) => 2.8 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) + 0.2, (t) => 7 * Math.sin(Math.PI * t) * (1 - i * 0.12)), c, null, 0, ' opacity=".8"')),
    dot(C, C, 85, 'none', line, 16), dot(C, C, 85, 'none', s.span(['#b8d8ff', '#ffffff', '#e4d4ff', '#ffe0ec'], 30, 210, 210, 30), 12), ...range(24).map((i) => path(poly([p(79.4, i * 15), p(90.6, i * 15 + 4), p(90.6, i * 15 + 9), p(79.4, i * 15 + 6)]), ['#ffd0dc', '#fff0c8', '#d0ffe4', '#d0ecff', '#e0d4ff'][i % 5], null, 0, ' opacity=".75"')), path(band(C, C, 88.6, -66, 40, (t) => 2.6 * Math.sin(Math.PI * t)), '#fff'),
    path('M4 232L34 200', null, line, 7), path('M4 232L34 200', null, '#fff', 3.6),
    move(52, 184, 10, 1, [path('M0 -40L38 26L-38 26Z', s.lin([['#ffffff', 0, 0.95], ['#c8dcff', 0.55, 0.92], ['#ffd0ec', 1, 0.95]], 20), line, 3), path('M0 -40L8 8L38 26Z', '#a8b8ff', null, 0, ' opacity=".55"'), path('M-38 26L8 8L38 26Z', '#ffb0d8', null, 0, ' opacity=".5"'), path('M0 -40L8 8L38 26M8 8L-38 26', null, line, 1.8, ' opacity=".7"'), path('M-20 12L-3 -24', null, '#fff', 4), ...BANDS.map((c, i) => path(`M-22 10L${f(18 + i * 0.6)} ${f(-6 + i * 4)}`, null, c, 1.7, ' opacity=".9"'))]),
    move(...p(94, 44), 0, 1, [glow(s, 0, 0, 30, '#d8f0ff', 0.8), ...[[0, ['#ffffff', '#a8d8ff']], [120, ['#ffd0b0', '#ff7a5a']], [240, ['#a8ecff', '#3a8ae0']]].map(([a, c]) => { const [x, y] = at(0, 0, 11, a); return [dot(x, y, 10, s.rad(['#ffffff', ...c], 0.36, 0.3, 0.85), line, 2.2), oval(x - 3, y - 4, 2.8, 1.9, '#fff', null, 0, -30)]; }), path(star4(0, 0, 8, 0.4), '#fff', line, 1.5)]),
    ...dust([[108, 72, 6], [110, 88, 2.4], [104, 122, 5], [112, 300, 5], [112, 326, 2.4], [106, 190, 4.4]], '#fff'),
  ]);
}
/** Night at one end of the ring, morning at the other, and somebody already singing. */
function daybreak() {
  const s = sheet(240, 240, 'Daybreak'); const line = '#2a2450'; const [sx, sy] = p(90, 48);
  return s.done([
    glow(s, sx, sy, 52, '#ffd06a', 0.8), ...range(13).map((i) => { const a = -62 + i * 18; return path(poly([at(sx, sy, 18, a - 7), at(sx, sy, i % 2 ? 31 : 42, a), at(sx, sy, 18, a + 7)]), s.lin(['#ffe9a0', '#ff9a4a']), BRASS, 1.7); }), dot(sx, sy, 21, s.rad(['#ffffff', '#ffe58a', '#ff9f3a'], 0.4, 0.34, 0.85), BRASS, 2.4),
    ring(s, { line, body: ['#1c2462', '#5a4ab0', '#ff8f9a', '#ffe08a'], light: '#fff4e0', shade: '#1c1440', w: 13 }), ...range(9).map((i) => (i % 3 ? dot(...p(85, 196 + i * 13), 1.4, '#fff') : spark(...p(85, 196 + i * 13), 4.6))), cloud(s, ...p(94, 78), 0.72, ['#ffffff', '#ffe0d0', '#ff9fae'], line, 6), cloud(s, ...p(95, 14), 0.62, ['#ffffff', '#ffe0d8', '#f0a0c0'], line, -4), cloud(s, ...p(96, 116), 0.5, ['#ffffff', '#f0d8f0', '#a890d8'], line, -6),
    path(brush([[14, 214, 5], [44, 206, 8], [78, 214, 7], [106, 222, 1]]), '#8a5a44', '#3f2418', 2.2), path(brush([[70, 212, 5], [84, 202, 4], [96, 200, 0.6]]), '#8a5a44', '#3f2418', 1.8), leaf(96, 200, 18, 8, 60, LEAF), leaf(104, 221, 20, 8, 104, LEAF), leaf(20, 212, 18, 8, 290, LEAF), flower(86, 214, 9, ['#e0668f', '#ffb7cf', '#fff0f6', '#a8436c'], '#ffd76a', 10),
    // the bird
    move(46, 180, 0, 1.06, [glow(s, 0, 0, 44, '#ffe0b0', 0.5), path('M-14 14L-40 34L-32 10Z', s.lin(['#3a4ab0', '#1f2a70']), line, 2.4), path('M-20 18Q-30 -10 -8 -22Q-6 -40 12 -40Q28 -38 27 -22Q32 4 14 18Q-4 28 -20 18Z', s.lin(['#7fc0ff', '#3f62d0', '#2a3a9a']), line, 2.7), path('M23 -14Q28 8 10 20Q-2 22 -6 16Q0 -4 14 -14Z', s.lin(['#fff3d8', '#ffc08a']), line, 1.6), path('M-14 0Q4 -10 10 4Q0 20 -22 16Q-20 6 -14 0Z', s.lin(['#5a7ae8', '#2f3fa8']), line, 2.2), path('M-12 8Q-2 4 6 8M-14 13Q-4 10 2 13', null, '#a8c8ff', 1.6), path('M26 -32L42 -38L29 -24ZM28 -25L40 -21L27 -18Z', '#ffb43a', BRASS, 1.9), dot(16, -29, 4.4, '#fff', line, 1.6), dot(17, -29, 2.8, '#1a1030'), dot(15.8, -30.4, 1.1, '#fff'), path('M-2 -28Q0 -35 8 -37', null, '#fff', 2.4), path('M0 22v7M8 21v7', null, '#e8963a', 3)]),
    ...[[88, 128, 1], [97, 146, 0.8]].map(([x, y, k]) => move(x, y, 8, k, [oval(-3, 6, 5, 3.8, '#fff6d0', line, 1.6, -20), path('M1.6 5V-9L9 -12', null, line, 4), path('M1.6 5V-9L9 -12', null, '#fff6d0', 1.8)])), ...dust([[108, 262, 5], [110, 284, 2.4], [106, 312, 5], [109, 140, 4.4]], '#fff6d8'),
  ]);
}
/** The end of the road: every metal it passed through, the last stone, and the flag. */
function summit() {
  const s = sheet(240, 240, 'Summit'); const line = '#3a2468'; const gold = goldOf(s);
  const wing = (k, n) => range(n).map((i) => { const a = k * (22 + i * 13); return path(brush([[...p(90, a), 8], [...p(104 + i * 1.4, a + k * 8), 13], [...p(114 - i * 2.4, a + k * 21), 0.6]]), s.lin(i % 2 ? ['#ffffff', '#d8c8ff', '#9a80f0'] : ['#fffbe6', GOLD[2], GOLD[1]]), line, 2.1); }).reverse();
  const peak = (x, y, w, h, inks) => [path(`M${x - w} ${y}L${x - w * 0.24} ${y - h * 0.62}L${x} ${y - h}L${x + w * 0.3} ${y - h * 0.56}L${x + w} ${y}Z`, s.lin(inks), line, 2.4), path(`M${x} ${y - h}L${x - w * 0.24} ${y - h * 0.62}L${x - w * 0.34} ${y - h * 0.5}L${x - w * 0.1} ${y - h * 0.56}L${x} ${y - h * 0.42}L${x + w * 0.14} ${y - h * 0.56}L${x + w * 0.38} ${y - h * 0.46}L${x + w * 0.3} ${y - h * 0.56}Z`, '#fff', line, 1.6)];
  return s.done([
    glow(s, 120, 36, 35, '#ffe9a8', 0.8), glow(s, 58, 190, 48, '#d8c0ff', 0.6), path(band(C, C, 108, 64, 148, (t) => 7 * Math.sin(Math.PI * t) + 0.3, (t) => 4 * Math.sin(Math.PI * t)), s.span([['#ffe08a', 0, 0.9], ['#c890ff', 1, 0.2]], 226, 80, 150, 226)), path(band(C, C, 108, 252, 298, (t) => 7 * Math.sin(Math.PI * t) + 0.3), s.span([['#c8a8ff', 0, 0.9], ['#ffe08a', 1, 0.3]], 14, 160, 40, 60)), wing(1, 4), wing(-1, 4),
    ...[[-40, 30], [-24, 20], [24, 20], [40, 30]].map(([a, l]) => shard(...p(92, 118 + a * 0.5), l, l * 0.42, 118 + a * 0.6, ['#6a4df0', '#b8a0ff', '#fff', line])),
    ring(s, { line, body: ['#6a4df0', '#c8a8ff', '#fff3d0', '#f8c554'], light: '#fff', shade: '#2a1660', w: 14 }), path(band(C, C, 85, 0, 359.9, () => 2), GOLD[1]), ...range(20).map((i) => (i % 5 ? dot(...p(85, i * 18), 2, '#fff', line, 1) : gem(...p(85, i * 18 + 9), 5.4, ['#c2304e', '#ff8fa0', '#fff', line]))),
    // the crown
    path(range(5).map((i) => { const a = -20 + i * 10; const [x, y] = at(120, 52, i === 2 ? 48 : i % 2 ? 30 : 38, a * 2.1); return `${i ? 'L' : 'M'}${f(at(120, 52, 22, (a - 5) * 2.1)[0])} ${f(at(120, 52, 22, (a - 5) * 2.1)[1])}L${f(x)} ${f(y)}`; }).join('') + `L${at(120, 52, 22, 52).map(f).join(' ')}Q120 40 ${at(120, 52, 22, -52).map(f).join(' ')}Z`, gold, line, 2.4), gem(120, 27, 9.4, ['#2f6ad8', '#8fd0ff', '#fff', line], [line, GOLD[1], GOLD[2]]),
    peak(92, 226, 34, 42, ['#9a88f0', '#5a42c0']), peak(28, 224, 30, 34, ['#b8a8ff', '#6a52d0']), cloud(s, 108, 222, 0.6, ['#ffffff', '#e4dcff', '#b0a0f0'], line), cloud(s, 18, 220, 0.5, ['#ffffff', '#e4dcff', '#b0a0f0'], line),
    move(54, 186, -4, 1, [path('M22 34V-16Q22 -36 4 -39Q28 -40 31 -16V28Z', '#a8641e', line, 2.2), path('M-24 34V-14Q-24 -38 0 -38T24 -14V34Z', s.lin(['#fff6d0', '#f8c554', '#d48a24'], 20), line, 2.8), path('M-22 -16Q-20 -36 0 -36T22 -16Z', s.lin(['#b8a0ff', '#6a4df0']), line, 2.2), path(star4(0, -25, 8, 0.44), '#fff', line, 1.4), path('M-8 -6L-3 -10V18M-9 18H3', null, line, 6), path('M-8 -6L-3 -10V18M-9 18H3', null, '#fff', 2.8), path('M12 4Q18 4 18 -2Q18 -9 12 -9T6 -2V11Q6 18 12 18T18 11V-2', null, line, 6), path('M12 -9Q6 -9 6 -2V11Q6 18 12 18T18 11V-2Q18 -9 12 -9Z', null, '#fff', 2.8), path('M-19 -20Q-16 -31 -6 -33', null, '#fff', 3), path('M-34 36Q-20 28 0 32T36 34Q30 44 0 44T-34 36Z', s.lin(['#a8ec9a', '#3f9a5a']), '#1b5a3a', 2.2)]),
    move(...p(93, 58), 8, 0.82, [path('M-2 26V-22', null, line, 5), path('M-2 26V-22', null, GOLD[1], 2.4), dot(-2, -25, 4, GOLD[2], line, 1.8), path('M0 -21Q12 -27 21 -20T38 -21V-3Q29 3 20 -3T0 -3Z', s.lin(['#ff9f9a', '#d8304e']), '#6a1230', 2.3), path(star4(18, -12, 6, 0.42), '#fff')]), ...dust([[113, 34, 5], [112, 92, 5], [110, 130, 2.4], [114, 300, 6], [112, 244, 2.4], [110, 196, 5]], '#fffbe0'),
  ]);
}

const levels = (id, draw) => Object.fromEntries([1, 2, 3, 4].map((n) => [`${id}-${n}`, () => draw(n)]));
export const moreFrames = { sampaguita, brass, chalk, ...levels('clockwork', clockwork), ...levels('library', library), ...levels('voyager', voyager), ...levels('plume', plume), ...levels('bakunawa', bakunawa), ...levels('comet', comet), origami, prism, daybreak, summit };
