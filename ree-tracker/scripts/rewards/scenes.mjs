// Banners, 640 by 200: painted places. The lower left is kept quiet, since the picture sits there.
import { at, brush, curve, dice, dot, f, flower, group, mix, move, oval, path, poly, range, sheet, spark, star4 } from './kit.mjs';

const W = 640; const H = 200;
const sky = (s, stops) => path(`M0 0H${W}V${H}H0Z`, s.lin(stops));
/** A cumulus: a heap of puffs, shaded below and lit from one side. */
function cloud(s, x, y, size, seed, [shade, mid, lit], more = '') {
  const roll = dice(seed); const puffs = range(13).map((i) => { const t = i / 12; const hill = Math.sin(Math.PI * t); return [x + (t - 0.5) * size * 2.3, y - hill * size * (0.35 + roll() * 0.4), size * (0.2 + hill * 0.2 + roll() * 0.1)]; }).concat(range(5).map(() => [x + (roll() - 0.5) * size, y - size * (0.55 + roll() * 0.42), size * (0.17 + roll() * 0.14)]));
  const clip = s.clip(`<path d="M0 -200H${W}V${f(y + size * 0.1)}H0Z"/>`); const fill = s.span([lit, mid, shade], x, y - size * 1.2, x, y + size * 0.12);
  const soft = s.rad([[lit, 0, 1], [lit, 0.45, 0.6], [lit, 1, 0]], 0.42, 0.34, 0.6);
  return group(clip([...puffs.map(([a, b, r]) => dot(a, b, r, shade)), ...puffs.map(([a, b, r]) => dot(a - r * 0.05, b - r * 0.08, r * 0.95, fill)), ...puffs.map(([a, b, r]) => dot(a - r * 0.05, b - r * 0.08, r * 0.95, soft))]), more);
}
const hill = (y, amp, seed, step = 40) => range(W / step + 1).map((i) => [i * step, y + amp * (Math.sin(i * step * 0.011 + seed) + 0.4 * Math.sin(i * step * 0.031 + seed * 2.1))]);
const ground = (pts, fill, more = '') => path(`${curve(pts)}V${H}H0Z`, fill, null, 0, more);
const rays = (s, x, y, list, color) => list.map(([a, w]) => { const [x1, y1] = at(x, y, 520, a - w); const [x2, y2] = at(x, y, 520, a + w); return path(`M${x} ${y}L${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}Z`, s.rad([[color, 0, 0.34], [color, 0.7, 0.05], [color, 1, 0]], 0.5, 0, 1)); });
const petals = (n, seed, color, line) => { const roll = dice(seed); return range(n).map(() => move(roll() * W, roll() * H, roll() * 360, 0.5 + roll() * 0.9, path('M0 0Q-5 -6 0 -11Q5 -6 0 0Z', color, line, line ? 1 : 0, ' opacity=".9"'))); };

/** Morning on the terraces: towers walking up the valley, a sky full of weather. */
function terraces() {
  const s = sheet(W, H, 'Morning on the terraces');
  const tower = (x, y, k, ink) => move(x, y, 0, k, [path('M-9 0L-3 -44L-2 -62H2L3 -44L9 0M-7.6 -10H7.6L-5.6 -25H5.6L-3.8 -40H3.8M-9 0L7.6 -10M9 0L-7.6 -10M-7.6 -10L5.6 -25M7.6 -10L-5.6 -25M-15 -44H15L3 -50H-3ZM-12 -54H12L2 -60H-2Z', null, ink, 1.5)]);
  const wire = (a, b, k1, k2, ink) => [[-15, -44], [15, -44], [-12, -54], [12, -54]].map(([u, v]) => path(`M${f(a[0] + u * k1)} ${f(a[1] + v * k1)}Q${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2 + (v * (k1 + k2)) / 2 + 9 * k2)} ${f(b[0] + u * k2)} ${f(b[1] + v * k2)}`, null, ink, 0.55 * (k1 + k2)));
  const steps = range(9).map((i) => hill(118 + i * 9.5 + i * i * 0.35, 13 - i * 0.8, 0.6 + i * 0.12, 20)); const roll = dice(23);
  const water = s.span(['#fff6d6', '#ffd9b0', '#8fd6f5'], 440, 0, 120, 0); const T = [[330, 120, 0.62], [410, 128, 0.86], [512, 146, 1.24], [628, 186, 1.9]];
  return s.done([sky(s, ['#2f7fe0', '#69b8f5', '#c4ecff', '#fff0d0']), dot(452, 84, 74, s.rad([['#fffbe0', 0, 1], ['#fff0b8', 0.35, 0.7], ['#ffe6a8', 1, 0]])), rays(s, 452, 84, [[-70, 3], [-48, 2], [-22, 4], [18, 3], [44, 2], [68, 4]], '#fffbe6'),
    cloud(s, 560, 104, 74, 5, ['#9cc4ee', '#e4f3ff', '#ffffff']), cloud(s, 90, 96, 86, 11, ['#8fbbea', '#deefff', '#ffffff']), cloud(s, 292, 108, 50, 3, ['#a8ccf0', '#eef8ff', '#ffffff']), path('M150 34Q200 26 262 32T360 30Q300 40 240 39T150 34Z', '#fff', null, 0, ' opacity=".7"'),
    ground(hill(112, 11, 2.2), s.lin(['#8fb6e0', '#b9dcd8'])), ground(hill(120, 9, 4.5), s.lin(['#6fae9f', '#8fce9a'])), wire(T[0], T[1], T[0][2], T[1][2], '#5d7fa8'), tower(...T[0], '#5d7fa8'), tower(...T[1], '#4a6a94'),
    ...steps.map((pts, i) => { const next = steps[i + 1]; const g = ['#8fdc7c', '#5fbf6c', '#a4e680', '#4fae68', '#86d673', '#3f9a62', '#74cc6c', '#33875a', '#2a744f'][i]; const plots = next ? range(9).filter(() => roll() > 0.38).map(() => { const a = Math.floor(roll() * 28); const n = 2 + Math.floor(roll() * 4); return path(poly([...pts.slice(a, a + n + 1).map(([x, y]) => [x, y + 1.6]), ...next.slice(a, a + n + 1).toReversed().map(([x, y]) => [x - 3, y - 2.4])]), water, null, 0, ' opacity=".92"'); }) : ''; return [ground(pts, g), plots, path(curve(pts), null, '#2f7a52', 2.6), path(curve(pts.map(([x, y]) => [x, y - 1.2])), null, '#e9ffb0', 1.2)]; }),
    wire(T[1], T[2], T[1][2], T[2][2], '#3c5680'), tower(...T[2], '#33496f'), wire(T[2], T[3], T[2][2], T[3][2], '#2a3b5e'), tower(...T[3], '#24324f'), ...[[214, 66, 1], [232, 58, 0.8], [250, 68, 0.7], [380, 48, 0.8]].map(([x, y, k]) => move(x, y, 0, k, path('M-9 -3Q-4 -7 0 0Q4 -7 9 -3Q4 -4 0 3Q-4 -4 -9 -3Z', '#fff'))), petals(9, 31, '#fffbe0')]);
}

/** Mathematics: an observatory under a sky someone has started to measure. */
function observatory() {
  const s = sheet(W, H, 'The observatory'); const roll = dice(17); const [cx, cy] = [430, 112];
  const ring = (r, o, n) => [dot(cx, cy, r, 'none', '#ffe7b0', 1.3, ` opacity="${o}"`), path(range(n).map((i) => { const [x1, y1] = at(cx, cy, r, (i * 360) / n); const [x2, y2] = at(cx, cy, r + (i % 5 ? 3 : 7), (i * 360) / n); return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`; }).join(''), null, '#ffe7b0', 1, ` opacity="${o}"`)];
  const orb = (r, a, z, ink) => { const [x, y] = at(cx, cy, r, a); return [dot(x, y, z * 2.6, s.rad([[ink, 0, 0.6], [ink, 1, 0]])), dot(x, y, z, s.rad(['#ffffff', ink], 0.35, 0.3, 0.8))]; };
  const spiral = range(40).map((i) => { const t = i / 39; return at(cx, cy, 6 + 150 * t ** 1.6, 200 + t * 620); });
  return s.done([sky(s, ['#120e3a', '#2f2378', '#7a4bc0', '#ff9fb4', '#ffd9a0']), path(brush([[-20, 60, 10], [120, 30, 60], [300, 44, 74], [480, 12, 60], [660, -20, 20]]), s.lin([['#b9a0ff', 0, 0], ['#b9a0ff', 0.5, 0.3], ['#b9a0ff', 1, 0]])), path(brush([[40, 48, 4], [180, 34, 26], [330, 38, 30], [520, 4, 10]]), s.lin([['#ffe0f8', 0, 0], ['#ffe0f8', 0.5, 0.4], ['#ffe0f8', 1, 0]])),
    ...range(110).map(() => { const y = roll() ** 1.6 * 130; return dot(roll() * W, y, 0.5 + roll() ** 4 * 1.8, roll() > 0.8 ? '#ffe7b0' : '#fff', null, 0, ` opacity="${f(0.4 + roll() * 0.6)}"`); }), ...[[70, 30, 8], [196, 62, 6], [300, 22, 9], [586, 44, 9], [540, 86, 5], [250, 92, 5]].map((d) => spark(...d)),
    ring(48, 0.8, 40), ring(82, 0.6, 60), ring(122, 0.4, 90), path(curve(spiral), null, '#fff3cf', 1.8, ' opacity=".8"'), path(poly(range(5).map((i) => at(cx, cy, 82, i * 144))), null, '#ffe7b0', 0.9, ' opacity=".5"'), orb(48, 300, 5, '#8fe6ff'), orb(82, 72, 6, '#ffb0e0'), orb(122, 318, 5, '#ffe08a'), orb(82, 216, 3.4, '#c9b0ff'),
    path(brush([[214, 8, 0.4], [176, 28, 2.4], [150, 42, 3.4]]), '#fff'), spark(148, 43, 9), path(brush([[560, 6, 0.4], [534, 20, 1.6], [516, 29, 2.4]]), '#fff'),
    cloud(s, 60, 168, 56, 9, ['#8a5ac0', '#e58fc4', '#ffd3d8']), cloud(s, 250, 176, 50, 21, ['#8a5ac0', '#e58fc4', '#ffcfd0']), cloud(s, 610, 160, 58, 6, ['#8a5ac0', '#e58fc4', '#ffd3d8']), ground(hill(168, 9, 1.2), s.lin(['#5a3a9a', '#3a2570'])), ground(hill(182, 8, 3.4), '#2a1a58'),
    // the building
    move(430, 178, 0, 1.12, [path('M-46 0V-24H46V0Z', s.lin(['#f4e4ff', '#a98ad8'], 60), '#33206f', 2), path('M-52 -24H52L46 -32H-46Z', '#e8a53a', '#33206f', 2), path('M-36 -32C-36 -78 36 -78 36 -32Z', s.lin(['#ffffff', '#cdb6f5', '#7a5ac8'], 60), '#33206f', 2.2), path('M2 -66L18 -60L12 -32H-4Z', '#241660', '#33206f', 1.6), move(6, -46, 34, 1, [path('M-5 6L-7 -34H7L5 6Z', s.lin([['#ffe7a6', 0], ['#e8a53a', 1]], 90), '#6a3a18', 2), path('M-8.6 -40H8.6V-32H-8.6Z', '#ffe7a6', '#6a3a18', 2)]), path('M-28 -36C-28 -60 -14 -66 -4 -67', null, '#fff', 2.6, ' opacity=".9"'), ...[-34, -20, 20, 34].map((x) => path(`M${x - 4} -4V-14Q${x} -20 ${x + 4} -14V-4Z`, '#ffe08a', '#6a3a18', 1.4)), path('M-7 0V-14Q0 -22 7 -14V0Z', '#fff2b8', '#6a3a18', 1.6)]),
    ...[[330, 186, 1], [346, 190, 0.8], [540, 184, 1.1], [560, 188, 0.8], [180, 190, 0.8]].map(([x, y, k]) => move(x, y, 0, k, [path('M0 -34L9 -18H5L12 -6H-12L-5 -18H-9Z', '#2f1d66', '#1d1048', 1.6), path('M0 -34L-9 -18H-5L-12 -6H-5Z', '#5a3a9a')]))]);
}

/** Engineering sciences: islands that shouldn't float, and water that falls into cloud. */
function islands() {
  const s = sheet(W, H, 'The floating laboratory'); const line = '#2f4a7a';
  const island = (x, y, k, body) => move(x, y, 0, k, [path('M-62 0C-54 22 -36 28 -26 46C-18 60 -8 66 0 84C8 66 14 54 26 42C40 28 56 20 62 0Z', s.lin(['#c99a86', '#8a6a9a', '#5f5aa0']), line, 2), path('M-46 8L-24 30L-14 52M-8 10L0 40L4 70M30 8L20 30M46 10L36 24', null, '#fff', 1.6, ' opacity=".35"'), path('M-64 0C-60 -10 -40 -14 0 -14S60 -10 64 0C54 10 40 4 28 9S6 5 -6 10S-34 4 -44 9S-60 6 -64 0Z', s.lin(['#d8f58a', '#6fcf7c']), line, 2), body]);
  const tree = (x, y, k, inks) => move(x, y, 0, k, [path('M-2 0L-1 -14H2L3 0Z', '#7a4a4a', line, 1.4), dot(0, -24, 13, inks[1], line, 1.8), dot(-9, -18, 9, inks[1]), dot(9, -18, 9, inks[1]), dot(-3, -28, 8, inks[0]), dot(6, -23, 5, inks[0])]);
  const PINK = ['#ffe3ee', '#ff9fbe']; const GREEN = ['#d6f79a', '#6fcb74'];
  const cog = (x, y, r, n, fill) => path(poly(range(n * 4).map((i) => at(x, y, i % 4 < 2 ? r : r * 0.8, ((i + 0.5) * 360) / (n * 4)))), fill, line, 1.8) + dot(x, y, r * 0.52, '#fff3cf', line, 1.6) + dot(x, y, r * 0.2, fill, line, 1.4);
  const fall = (x, y, h, w) => [path(`M${x - w} ${y}Q${x - w - 2} ${y + h * 0.5} ${x - w * 1.8} ${y + h}H${x + w * 1.8}Q${x + w + 2} ${y + h * 0.5} ${x + w} ${y}Z`, s.lin([['#eafcff', 0, 1], ['#a8e6ff', 0.6, 0.9], ['#ffffff', 1, 0]])), path(`M${x - w * 0.3} ${y + 3}V${y + h * 0.6}M${x + w * 0.4} ${y + 6}V${y + h * 0.5}`, null, '#fff', 1.6, ' opacity=".9"')];
  return s.done([sky(s, ['#3a62d8', '#7fa6f5', '#ffc0d0', '#ffe3b0']), dot(170, 128, 78, s.rad([['#fffbe0', 0, 1], ['#ffe0a0', 0.4, 0.7], ['#ffc890', 1, 0]])), rays(s, 170, 128, [[-60, 3], [-34, 4], [-8, 2], [22, 4], [50, 3], [74, 4]], '#fff6d8'),
    cloud(s, 60, 120, 62, 7, ['#b58fd8', '#ffc3d3', '#fff3ec']), cloud(s, 600, 96, 80, 13, ['#a58fe0', '#f3c0de', '#fff0f2']), cloud(s, 330, 74, 40, 19, ['#a9a6ee', '#ffd6e2', '#fff']),
    island(284, 98, 0.52, [tree(-24, -10, 1, GREEN), tree(-4, -13, 1.2, PINK), cog(30, -26, 15, 9, '#e8a53a')]), fall(300, 100, 78, 3),
    island(452, 92, 1.06, [ // the laboratory
      cog(-40, -28, 19, 10, '#e8a53a'), cog(-20, -14, 10, 8, '#b99ae0'), path('M-14 -12V-44H24V-12Z', s.lin(['#ffffff', '#d9cdf0'], 60), line, 2), path('M-19 -44L5 -64L29 -44Z', s.lin(['#ff9f8a', '#d9566a']), line, 2), path('M2 -12V-26Q6 -32 10 -26V-12Z', '#7a5aa8', line, 1.6), dot(5, -48, 5, '#fff2b8', line, 1.6), ...[-7, 17].map((x) => path(`M${x - 4} -26h8v-9h-8z`, '#ffe08a', line, 1.5)), path('M34 -12V-34C28 -38 28 -48 38 -50C48 -48 48 -38 42 -34V-12Z', s.lin(['#dffff4', '#7fe0c0']), line, 1.8), path('M34 -22H42V-12H34Z', '#ffd76a'), path('M38 -50V-58', null, line, 2), dot(38, -62, 3, '#fff', line, 1.2), dot(43, -70, 2, '#fff', line, 1), tree(54, -8, 0.7, PINK)]),
    fall(478, 96, 92, 5), island(572, 150, 0.6, [tree(-20, -11, 1.1, PINK), tree(8, -13, 1.4, GREEN), tree(32, -10, 0.9, PINK)]),
    path('M336 92Q380 110 402 90', null, line, 2.6), path('M336 92Q380 110 402 90', null, '#ffe7a6', 1.2), ...range(8).map((i) => { const t = (i + 0.5) / 8; return path(`M${f(mix(336, 402, t))} ${f(92 + 13 * Math.sin(Math.PI * t) - 3)}v6`, null, line, 1.3); }),
    cloud(s, 150, 204, 74, 29, ['#c9a0dc', '#ffd0d8', '#fff8f0']), cloud(s, 330, 212, 78, 31, ['#c0a0e4', '#ffd0de', '#ffffff']), cloud(s, 520, 210, 82, 37, ['#b8a0e8', '#f8cfe6', '#ffffff']), cloud(s, 640, 206, 58, 41, ['#c0a0e4', '#ffd0de', '#fff']), petals(16, 43, '#ffd0de', '#e88fb0'), ...[[110, 40, 6], [224, 40, 5], [540, 30, 7], [386, 34, 5]].map((d) => spark(...d))]);
}

/** December: a river, parols on every line, and the giant lantern across the water. */
function lanternNight() {
  const s = sheet(W, H, 'Lantern night'); const roll = dice(53); const [cx, cy] = [446, 92];
  const parol = (x, y, r, [a, b], sway = 0) => move(x, y, sway, 1, [dot(0, 0, r * 2.1, s.rad([[b, 0, 0.7], [b, 1, 0]])), ...range(5).flatMap((i) => { const t = at(0, 0, r, i * 72); return [path(poly([t, at(0, 0, r * 0.42, i * 72 - 36), [0, 0]]), a), path(poly([t, at(0, 0, r * 0.42, i * 72 + 36), [0, 0]]), b)]; }), path(poly(range(10).map((i) => at(0, 0, i % 2 ? r * 0.42 : r, i * 36))), null, '#4a1a3a', 1.6), dot(0, 0, r * 0.2, '#fffbe0'), ...[-1, 1].map((k) => path(`M${f(k * r * 0.5)} ${f(r * 0.8)}l${k * 2} ${f(r * 0.8)}m${-k * 4} ${f(-r * 0.76)}l${-k} ${f(r * 0.7)}`, null, a, 2))]);
  const ring = (n, r1, r2, inks) => range(n).map((i) => { const a = (i * 360) / n; const w = 180 / n; const q = (r, d) => at(cx, cy, r, a + d).map(f).join(' '); return path(`M${q(r1, -w * 0.9)}Q${q(r2, -w)} ${q(r2 + 2, 0)}Q${q(r2, w)} ${q(r1, w * 0.9)}Z`, inks[i % inks.length], '#4a1a5a', 1.3) + dot(...at(cx, cy, r1 + (r2 - r1) * 0.62, a), (r2 - r1) * 0.13, '#fffbe0'); });
  const burst = (x, y, r, n, ink) => range(n).map((i) => { const a = (i * 360) / n; const k = i % 2 ? 0.7 : 1; return path(brush([[...at(x, y, r * 0.25, a), 0.4], [...at(x, y, r * 0.65 * k, a), 2.2], [...at(x, y, r * k, a), 0.6]]), ink) + dot(...at(x, y, r * k * 1.12, a), 1.4, '#fff'); });
  const house = (x, w, h, ink) => [path(`M${x} 150V${150 - h}L${x + w / 2} ${150 - h - w * 0.36}L${x + w} ${150 - h}V150Z`, ink), ...range(Math.floor(w / 14)).map((i) => path(`M${x + 6 + i * 13} ${150 - h * 0.55}h6v8h-6z`, roll() > 0.3 ? '#ffd76a' : '#ff9f6a'))];
  const string = (x1, y1, x2, y2, sag, n) => { const q = (t) => [mix(x1, x2, t), mix(y1, y2, t) + sag * 4 * t * (1 - t)]; return [path(curve(range(12).map((i) => q(i / 11))), null, '#1d1040', 1.6), ...range(n).map((i) => { const [x, y] = q((i + 0.5) / n); const ink = ['#ffd76a', '#ff8fb0', '#8fe6ff', '#b6f08a'][i % 4]; return [dot(x, y + 3, 6, s.rad([[ink, 0, 0.8], [ink, 1, 0]])), dot(x, y + 3, 2.2, ink)]; })]; };
  return s.done([sky(s, ['#150f3e', '#3a2280', '#8a3f9a', '#ff8f7a']), ...range(60).map(() => dot(roll() * W, roll() * 90, 0.5 + roll() * 1, '#fff', null, 0, ` opacity="${f(0.3 + roll() * 0.6)}"`)), burst(262, 46, 34, 16, '#ffd76a'), burst(326, 26, 20, 12, '#ff9fc4'), burst(584, 36, 28, 14, '#8fe6ff'),
    dot(cx, cy, 108, s.rad([['#ffe7a0', 0, 0.75], ['#ff9f7a', 0.5, 0.35], ['#ff9f7a', 1, 0]])), ...[[0, 54, '#3a1f6a'], [60, 40, '#2f1a5c'], [104, 62, '#3a1f6a'], [170, 44, '#2f1a5c'], [220, 56, '#3a1f6a'], [286, 42, '#2f1a5c'], [336, 50, '#3a1f6a'], [506, 52, '#3a1f6a'], [562, 40, '#2f1a5c'], [606, 58, '#3a1f6a']].map(([x, h, ink], i) => house(x, [58, 42, 64, 48, 62, 48, 40, 54, 42, 50][i], h * 0.62, ink)),
    ring(20, 44, 62, ['#ff5f7a', '#ffc24a']), ring(16, 26, 45, ['#3fc79a', '#ff9f5a', '#8f6af0', '#ffe08a']), ring(8, 8, 28, ['#ffd76a', '#ff6f8a']), dot(cx, cy, 8, '#fffbe0', '#4a1a5a', 1.6), path('M440 154L434 176H458L452 154Z', '#2a1550'),
    path('M0 150H640V200H0Z', s.lin(['#6a2f8a', '#2a1a62', '#150f3e'])), ...range(64).map(() => { const x = cx + (roll() - 0.5) * 200 * roll() ** 0.5; const y = 153 + roll() * 44; return path(`M${f(x - 9)} ${f(y)}h${f(6 + roll() * 16)}`, null, ['#ffd76a', '#ff7f9a', '#8ff0c4', '#fff3cf'][Math.floor(roll() * 4)], 1 + roll() * 1.8, ` opacity="${f(0.35 + roll() * 0.55)}"`); }), ...range(34).map(() => path(`M${f(roll() * W)} ${f(154 + roll() * 42)}h${f(4 + roll() * 12)}`, null, '#ffb68a', 1.1, ' opacity=".4"')),
    string(-10, 40, 200, 30, 12, 9), string(200, 30, 380, 6, 10, 7), string(540, 0, 660, 40, 8, 5), parol(66, 74, 20, ['#ff5f7a', '#ffc24a'], -6), parol(150, 66, 14, ['#3fc79a', '#e4ff9a'], 5), parol(214, 78, 11, ['#8f6af0', '#ffb0e0'], -4), parol(606, 74, 17, ['#ff8f4a', '#ffe08a'], 7), path('M66 44V54M150 41V52M214 38V67M606 26V57', null, '#1d1040', 1.6),
    move(250, 178, 0, 1, [path('M-44 0Q0 16 44 0L34 12Q0 20 -34 12Z', '#7a3a4a', '#2a1550', 2), path('M-14 2Q-14 -18 4 -18T22 2Z', '#c9864a', '#2a1550', 2), dot(30, -8, 9, s.rad([['#ffe08a', 0, 0.9], ['#ffe08a', 1, 0]])), dot(30, -8, 3, '#fffbe0'), path('M30 -5V2', null, '#2a1550', 1.8)])]);
}

export const scenes = { 'banner-terraces': terraces, 'banner-observatory': observatory, 'banner-floating-laboratory': islands, 'banner-lantern-night': lanternNight };
