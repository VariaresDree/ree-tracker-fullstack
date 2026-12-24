// Four more banners that are everyone's, 640 by 200. Lighter than the earned ones, with the subject
// at the right: the Leaderboard fades a banner out to the left, under the name.
import { at, brush, curve, dice, dot, f, glow, mix, move, oval, path, poly, range, sheet, spark } from './kit.mjs';
import { cloud, ground, hill, rays, sky } from './scenes.mjs';

const W = 640; const H = 200;

/** Wind: a row of turbines along a beach in the north, late in the day. */
function windmills() {
  const s = sheet(W, H, 'Wind on the shore'); const line = '#2a4a6e';
  const mill = (x, y, k, turn, ink = line) => { const blade = (a) => move(0, -96, a, 1, path('M-2.4 0Q-5 -18 -1 -54Q0.6 -58 1.4 -54Q3.4 -20 2.4 0Z', '#ffffff', ink, 1.8 / Math.max(0.6, k)));
    return move(x, y, 0, k, [path('M-4 0L-2 -96H2L4 0Z', s.lin(['#ffffff', '#cfe0f2'], 90), ink, 1.8 / Math.max(0.6, k)), blade(turn), blade(turn + 120), blade(turn + 240), dot(0, -96, 4.6, '#ffe7a6', ink, 1.8)]); };
  return s.done([sky(s, ['#2f7fc4', '#7cc4ea', '#ffe2b8', '#ffc08a']), dot(360, 116, 92, s.rad([['#fffbe0', 0, 1], ['#ffe6a0', 0.35, 0.7], ['#ffd08a', 1, 0]])), rays(s, 360, 116, [[-66, 3], [-40, 4], [-14, 2], [16, 4], [44, 3], [70, 3]], '#fff6d8'), dot(360, 116, 17, '#fffbe8'),
    cloud(s, 86, 74, 46, 5, ['#8fb0dc', '#e4f0fb', '#ffffff']), cloud(s, 230, 52, 28, 12, ['#9cbce4', '#eef6ff', '#ffffff']), cloud(s, 590, 70, 40, 17, ['#a0a8d8', '#ffdcc8', '#fff6ec']),
    path('M0 128H640V200H0Z', s.lin(['#58b8d8', '#2f86b8', '#1f6aa0'])), ...range(26).map((i) => { const y = 131 + (i % 9) * 5; const x = 360 + Math.sin(i * 2.3) * (14 + (i % 9) * 6); return path(`M${f(x - 10)} ${y}h${10 + (i % 4) * 7}`, null, '#fff2c8', 1.8, ' opacity=".7"'); }),
    mill(300, 132, 0.3, 12, '#6a90b8'), mill(338, 134, 0.38, 48, '#5a82ae'), mill(384, 138, 0.52, 84, '#4a72a0'), mill(440, 144, 0.72, 20, '#3a6090'),
    ...[[152, 5, '#d8f4fb', 0.7], [162, 4, '#ffffff', 0.9]].map(([y, a, c, o]) => path(curve(range(17).map((i) => [i * 42 - 16, y + a * Math.sin(i * 1.1)])), null, c, 2.4, ` opacity="${o}"`)),
    ground(hill(172, 7, 2.6), s.lin(['#ffe9c0', '#e8b67a'])), path(curve(hill(171, 7, 2.6)), null, '#ffffff', 3.4), mill(506, 166, 1.02, 66), mill(588, 182, 1.42, 6),
    ...[[470, 184, 8], [430, 192, 6], [548, 194, 9]].map(([x, y, r]) => [path(`M${x} ${y}Q${x - r} ${y - r * 1.6} ${x - r * 1.6} ${y - r * 0.6}M${x} ${y}Q${x} ${y - r * 2} ${x + r * 0.4} ${y - r * 2.2}M${x} ${y}Q${x + r} ${y - r * 1.4} ${x + r * 1.6} ${y - r * 0.5}`, null, '#5f9a5a', 2.2)]),
    ...[[176, 42, 1], [194, 34, 0.8], [210, 46, 0.7]].map(([x, y, k]) => move(x, y, 0, k, path('M-9 -3Q-4 -7 0 0Q4 -7 9 -3', null, '#4a6a90', 2)))]);
}

/** Mechanics: a steel arch over a strait, before anyone is on it. */
function bridge() {
  const s = sheet(W, H, 'The long bridge'); const line = '#4a2a58'; const deck = 118;
  const arch = (x0, x1, rise, ink, w) => { const y = (x) => deck - rise * (1 - ((2 * (x - x0)) / (x1 - x0) - 1) ** 2); const xs = range(15).map((i) => mix(x0, x1, i / 14)); const top = xs.map((x) => [x, y(x)]); const low = xs.map((x) => [x, y(x) + 11 * (1 - Math.abs((2 * (x - x0)) / (x1 - x0) - 1) ** 3)]);
    const web = xs.slice(0, -1).map((x, i) => `M${f(top[i][0])} ${f(top[i][1])}L${f(low[i + 1][0])} ${f(low[i + 1][1])}L${f(top[i + 1][0])} ${f(top[i + 1][1])}`).join(''); const hang = xs.slice(1, -1).map((x, i) => `M${f(x)} ${f(low[i + 1][1])}V${deck}`).join('');
    return [path(hang, null, ink[0], w * 0.6), path(web, null, ink[0], w * 0.6), path(curve(low), null, line, w + 1.8), path(curve(low), null, ink[1], w), path(curve(top), null, line, w + 3.4), path(curve(top), null, ink[1], w + 1.2), path(curve(top.slice(2, 9)), null, ink[2], w * 0.5)]; };
  const pier = (x, w) => [path(`M${x - w} ${deck + 6}L${x - w * 1.3} 160H${x + w * 1.3}L${x + w} ${deck + 6}Z`, s.lin(['#f0c8d8', '#8a6aa8'], 90), line, 2)];
  const INK = ['#c94a6a', '#ff7f8a', '#ffd6cc'];
  return s.done([sky(s, ['#5a4ab0', '#c07ac8', '#ffa8b0', '#ffe0b0']), dot(250, 122, 110, s.rad([['#fffbe0', 0, 1], ['#ffe0a8', 0.35, 0.65], ['#ffc0a0', 1, 0]])), dot(250, 122, 20, '#fff8e0'), cloud(s, 70, 76, 52, 3, ['#8a68c0', '#f0a8c8', '#ffe0dc']), cloud(s, 400, 40, 36, 8, ['#9a78cc', '#f4b0cc', '#ffe8e0']), cloud(s, 600, 62, 50, 23, ['#8a68c0', '#f0a8c8', '#ffe0dc']),
    ground(hill(124, 9, 0.4), s.lin(['#9a78c4', '#7a5aa8'])), ground(hill(132, 7, 2.2), s.lin(['#7f60b0', '#5f468f'])), path('M0 140H640V200H0Z', s.lin(['#e8a0b8', '#8a70c0', '#4a4a98'])),
    ...range(30).map((i) => { const y = 143 + (i % 10) * 5.4; const x = 250 + Math.sin(i * 1.9) * (16 + (i % 10) * 7); return path(`M${f(x - 12)} ${f(y)}h${12 + (i % 5) * 7}`, null, '#ffe9c8', 1.8, ' opacity=".65"'); }),
    pier(356, 7), pier(566, 9), arch(150, 356, 30, INK, 2.4), arch(356, 566, 88, INK, 3.4), arch(566, 720, 34, INK, 2.8), path(`M-10 ${deck}H650V${deck + 7}H-10Z`, s.lin(['#fff0e4', '#c98aa8']), line, 2), path(range(22).map((i) => `M${i * 31} ${deck}v-6`).join(''), null, line, 1.4),
    ...[356, 566].map((x) => path(`M${x - 13} 160Q${x} 166 ${x + 13} 160`, null, '#ffffff', 2.4, ' opacity=".8"')), ...[[440, 152, 0.9], [474, 158, 0.7]].map(([x, y, k]) => move(x, y + 10, 0, k, [path('M-26 0H26L18 9H-18Z', '#fff4ec', line, 2), path('M-2 0V-24L18 -3Z', '#ffd98a', line, 1.8), path('M-34 2H34', null, line, 1.6)])),
    ...[[300, 60, 1], [318, 52, 0.8]].map(([x, y, k]) => move(x, y, 0, k, path('M-9 -3Q-4 -7 0 0Q4 -7 9 -3', null, line, 2)))]);
}

/** Mathematics: a proof left on the board after class. */
function chalkboard() {
  const s = sheet(W, H, 'Left on the board'); const roll = dice(139); const [cx, cy, r] = [446, 88, 62]; const WHITE = '#f4fbf4'; const [GOLD, BLUE, ROSE] = ['#ffe08a', '#9fdcff', '#ffb0c4'];
  const chalk = (d, c = WHITE, w = 2.4) => [path(d, null, c, w), path(d, null, '#1f5a4a', 0.7, ' stroke-dasharray="1 5" opacity=".8"')]; const ring = (x, y, q) => `M${f(x - q)} ${y}a${q} ${q} 0 1 0 ${q * 2} 0a${q} ${q} 0 1 0 ${-q * 2} 0`;
  const [A, B, C] = [200, 118, 330].map((a) => at(cx, cy, r, a)); const foot = [mix(A[0], B[0], 0.44), mix(A[1], B[1], 0.44)]; const wave = (x) => 132 - 40 * Math.sin((x - 214) / 26) * Math.exp(-((x - 270) ** 2) / 5200);
  const area = range(9).map((i) => 222 + i * 9);
  return s.done([sky(s, ['#2a7a62', '#1f6450', '#174c40']), ...range(14).map(() => path(brush([[roll() * W, roll() * 170, 1], [roll() * W, roll() * 170, 26], [roll() * W, roll() * 170, 1]]), '#ffffff', null, 0, ' opacity=".025"')),
    path(`${poly([A, B, C])}`, s.lin([['#ffe08a', 0, 0.3], ['#ff9fb4', 1, 0.16]])), chalk(ring(cx, cy, r)), chalk(poly([A, B, C]), GOLD, 3), chalk(`M${C.map(f).join(' ')}L${foot.map(f).join(' ')}`, ROSE, 2.2), chalk(ring(cx, cy, 25), BLUE, 2), dot(cx, cy, 3, WHITE), ...[A, B, C].map(([x, y]) => dot(x, y, 4.4, GOLD)),
    chalk(`M${f(at(...C, 20, 146)[0])} ${f(at(...C, 20, 146)[1])}A20 20 0 0 1 ${f(at(...C, 20, 184)[0])} ${f(at(...C, 20, 184)[1])}`, BLUE, 2), chalk(`M${cx + r} ${cy - 74}V${cy + 74}`, WHITE, 1.8), chalk('M556 40L604 118M604 118L530 118ZM556 40L530 118', BLUE, 2.4), chalk('M548 118A20 20 0 0 0 538 98', ROSE, 2),
    path(`M222 132L${area.map((x) => `${x} ${f(wave(x))}`).join('L')}L294 132Z`, '#9fdcff', null, 0, ' opacity=".28"'), chalk('M206 152V46M196 132H352M206 46L201 55M206 46L211 55M352 132L343 127M352 132L343 137', WHITE, 2.2), chalk(curve(range(18).map((i) => [212 + i * 8, wave(212 + i * 8)])), GOLD, 3), chalk('M176 64Q168 54 164 66L152 122Q148 136 140 126', WHITE, 3.4), chalk('M30 60H96M30 78H80M30 96H104M30 114H66', WHITE, 2, 0), chalk('M88 114h18M88 120h18', ROSE, 2),
    path('M0 176H640V186H0Z', s.lin(['#e8b070', '#a8683c']), '#5a3420', 2), path('M0 186H640V200H0Z', s.lin(['#8a5030', '#5a3020'])), ...[[372, '#fff', 34], [416, GOLD, 26], [452, ROSE, 30]].map(([x, c, w]) => path(`M${x} 170h${w}q4 3 0 6h${-w}z`, c, '#5a3420', 1.6)), path('M520 176V160H584V176Z', s.lin(['#e8dccf', '#a8988c']), '#5a3420', 2), path('M520 164H584', null, '#3f7a9a', 7), path('M520 160H584', null, '#5a3420', 2), ...[[490, 174], [506, 172], [470, 175]].map(([x, y]) => dot(x, y, 1.6, '#ffffff'))]);
}

/** Electromagnetism: a small world, and the lines that hold on to it. */
function fieldLines() {
  const s = sheet(W, H, 'Field lines'); const roll = dice(151); const [cx, cy] = [446, 104]; const tilt = 14;
  const loop = (L, side) => range(25).map((i) => { const t = (8 + (164 * i) / 24) * (Math.PI / 180); const q = L * Math.sin(t) ** 2; return at(cx, cy, q, side * ((t * 180) / Math.PI) + tilt); });
  const veil = (y, amp, seed, ink, o) => { const pts = range(17).map((i) => [i * 42 - 16, y + amp * Math.sin(i * 0.7 + seed) + 6 * Math.sin(i * 1.7 + seed)]); return path(`${curve(pts)}V-20H-20Z`, s.span([[ink, 0, 0], [ink, 0.7, o * 0.5], [ink, 1, o]], 0, 0, 0, y + amp)); };
  return s.done([sky(s, ['#0c1240', '#1d2a72', '#3a3f9a', '#6a4aa8']), ...range(120).map(() => dot(roll() * W, roll() * H, 0.5 + roll() ** 4 * 1.8, roll() > 0.8 ? '#bff4ff' : '#fff', null, 0, ` opacity="${f(0.35 + roll() * 0.6)}"`)), veil(84, 20, 1.2, '#4affc4', 0.5), veil(58, 16, 3.4, '#7ae0ff', 0.45), veil(38, 14, 5.1, '#c98aff', 0.45),
    glow(s, cx, cy, 150, '#7ac8ff', 0.55), ...[[74, 3], [104, 2.6], [144, 2.2], [200, 1.8], [280, 1.5]].flatMap(([L, w], i) => [1, -1].map((side) => [path(curve(loop(L, side)), null, ['#ffb0f0', '#c9a0ff', '#8fc8ff', '#7affe0', '#a8ffd8'][i], w + 3, ' opacity=".22"'), path(curve(loop(L, side)), null, ['#ffd0f6', '#dcc0ff', '#b4dcff', '#a8ffec', '#c8ffe8'][i], w)])),
    ...[[104, 1, 9], [144, -1, 13], [200, 1, 14], [200, -1, 10], [280, -1, 16]].map(([L, side, i]) => { const [x, y] = loop(L, side)[i]; return [glow(s, x, y, 11, '#ffffff', 0.9), dot(x, y, 2.8, '#ffffff')]; }),
    dot(cx, cy, 33, s.rad(['#fff6c8', '#ffc06a', '#e0567a', '#7a2f8a'], 0.36, 0.3, 0.8), '#3a1658', 2.4), s.clip(`<circle cx="${cx}" cy="${cy}" r="32"/>`)([oval(cx, cy - 10, 36, 6, '#fff3c0', null, 0, tilt, ' opacity=".45"'), oval(cx, cy + 6, 38, 5, '#b83a7a', null, 0, tilt, ' opacity=".5"'), oval(cx + 4, cy + 19, 30, 4, '#ffd08a', null, 0, tilt, ' opacity=".4"')]),
    move(cx, cy, tilt, 1, [path('M0 -50V-34M0 34V50', null, '#3a1658', 5), path('M0 -50V-34M0 34V50', null, '#ffe7a6', 2.4), dot(0, -52, 4, '#ff8fa8', '#3a1658', 1.8), dot(0, 52, 4, '#8fd0ff', '#3a1658', 1.8)]), path('M424 86Q430 78 440 76', null, '#fff', 3.4), ...[[60, 40, 8], [214, 150, 6], [280, 34, 9], [590, 30, 7], [612, 166, 8]].map((d) => spark(...d))]);
}

export const starters = { windmills, bridge, chalkboard, 'field-lines': fieldLines };
