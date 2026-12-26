// The road across the top of Progress › Achievements, 1280 by 340: from a town gate before
// dawn to a summit in full light. The app stands the markers on it (roadStops.js).
import { ROAD_SIZE, STOPS } from '../../src/features/achievements/roadStops.js';
import { at, curve, dice, dot, f, flower, glow, leaf, mix, move, path, poly, range, sheet, spark, star4 } from './kit.mjs';

const [W, H] = ROAD_SIZE; const GOLD = ['#8a4b1c', '#e8a53a', '#ffe7a6']; const line = '#33285a';
const puff = (s, x, y, k, [shade, mid, lit]) => move(x, y, 0, k, [path('M-78 14Q-92 -10 -62 -18Q-58 -46 -28 -40Q-14 -66 16 -52Q44 -60 52 -34Q84 -34 80 -8Q90 12 66 14Z', s.lin([lit, mid, shade])), path('M-54 -12Q-46 -30 -28 -26M-12 -36Q2 -50 20 -40M36 -24Q50 -30 60 -18', null, '#fff', 4, ' opacity=".6"')]);
const land = (pts, fill, more = '') => path(`${curve(pts)}V${H + 20}H${pts[0][0]}Z`, fill, null, 0, more);
const tree = (x, y, k, [a, b, c]) => move(x, y, 0, k, [path('M-3 0L-2 -18H3L4 0Z', '#8a5a4a', line, 1.8), dot(0, -32, 18, b, line, 2.2), dot(-13, -24, 12, b), dot(13, -24, 12, b), dot(-5, -36, 11, a), dot(9, -28, 6, a), dot(-14, -20, 5, c)]);
const pine = (x, y, k, [a, b]) => move(x, y, 0, k, [path('M0 -44L12 -24H7L16 -4H-16L-7 -24H-12Z', b, line, 2), path('M0 -44L-12 -24H-7L-16 -4H-5Z', a)]);
const house = (x, y, k, wall, roof, more = '') => move(x, y, 0, k, [path('M-22 0V-24H22V0Z', wall, line, 2), path('M-30 -22L0 -46L30 -22Z', roof, line, 2.2), path('M-5 0V-14H6V0Z', '#7a4a4a', line, 1.6), path('M-18 -18h8v8h-8zM11 -18h8v8h-8z', '#ffe08a', line, 1.5), more]);
const nipa = (x, y, k) => move(x, y, 0, k, [path('M-18 0V-14M18 0V-14M0 0V-14', null, line, 5), path('M-18 0V-14M18 0V-14M0 0V-14', null, '#a8703f', 2.4), path('M-24 -14V-34H24V-14Z', '#e8b878', line, 2), path('M-20 -30V-18M-13 -30V-18M13 -30V-18M20 -30V-18', null, '#a8703f', 1.6), path('M-7 -14V-30H7V-14Z', '#ffe08a', line, 1.7), path('M-36 -30Q-20 -44 -13 -58H13Q20 -44 36 -30Q0 -24 -36 -30Z', '#c98a4a', line, 2.3), path('M-26 -33L-10 -54M-12 -31L-4 -56M4 -30V-56M18 -31L8 -55M28 -33L13 -52', null, '#8a5a34', 1.6)]);
const pylon = (x, y, k, ink) => move(x, y, 0, k, path('M-9 0L-3 -44L-2 -62H2L3 -44L9 0M-7.6 -10H7.6L-5.6 -25H5.6L-3.8 -40H3.8M-9 0L7.6 -10M9 0L-7.6 -10M-7.6 -10L5.6 -25M7.6 -10L-5.6 -25M-15 -44H15L3 -50H-3ZM-12 -54H12L2 -60H-2Z', null, ink, 1.7));

export function road() {
  const s = sheet(W, H, 'The road'); const roll = dice(2026);
  const day = (stops) => s.span(stops, 0, 0, W, 0); // everything goes from night, at the left, to morning
  const over = [[-30, 300], ...STOPS.map((p) => p.at), [1240, 66]]; const wide = curve(over);
  return s.done([
    path(`M0 0H${W}V${H}H0Z`, day(['#1c1c5a', '#3a3a9a', '#6f6ad0', '#c89ae0', '#ffc4b8', '#ffe6b0', '#fff6dc'])), path(`M0 0H${W}V${H}H0Z`, s.lin([['#120f3f', 0, 0.35], ['#120f3f', 0.5, 0], ['#fff0d0', 1, 0.3]])),
    ...range(70).map(() => { const x = roll() ** 1.5 * 640; return dot(x, roll() * 150, 0.8 + roll() ** 4 * 2, '#fff', null, 0, ` opacity="${f(0.9 - x / 900)}"`); }), ...[[60, 50, 8], [180, 92, 6], [300, 40, 8], [430, 84, 6], [540, 34, 6]].map((d) => spark(...d)), dot(150, 62, 24, '#fff6d0'), dot(141, 56, 21, '#26266c'),
    dot(1130, 120, 210, s.rad([['#fffbe0', 0, 1], ['#ffe6a0', 0.35, 0.6], ['#ffe0a0', 1, 0]])), dot(1130, 120, 34, '#fffef4'), ...range(9).map((i) => { const a = -100 + i * 22; return path(poly([[1130, 120], at(1130, 120, 560, a - 3), at(1130, 120, 560, a + 3)]), '#fffbe0', null, 0, ' opacity=".13"'); }),
    puff(s, 420, 130, 0.6, ['#5a56b8', '#8f86dc', '#c4b8f4']), puff(s, 660, 88, 0.72, ['#9a7ad0', '#d8a8e0', '#ffd8ec']), puff(s, 880, 70, 0.6, ['#e0a0c8', '#ffd0d8', '#fff0ec']),
    // far hills
    land([[-20, 196], [120, 168], [260, 192], [420, 160], [580, 188], [740, 150], [880, 176], [1000, 130], [1120, 170], [1300, 140]], day(['#2a2a78', '#4a48a8', '#8a78cc', '#c8a0d8', '#ffc8c8'])), land([[-20, 230], [140, 204], [280, 226], [440, 196], [600, 226], [760, 184], [900, 206], [1040, 150], [1160, 190], [1300, 200]], day(['#23306e', '#3a5a98', '#5f8fae', '#9fb8c8', '#ffd8bc'])),
    // the mountain at the end
    path('M930 344L1016 196L1084 152L1140 122L1188 88L1222 98L1262 150L1300 200V344Z', s.lin(['#b8a8f4', '#8a78d8', '#6a5ab8']), line, 2.8), path('M1188 84L1222 98L1262 150L1300 200V344H1210L1180 220L1200 150Z', '#33206f', null, 0, ' opacity=".2"'), path('M1084 152L1140 122L1188 88L1222 98L1262 150L1240 146L1226 128L1212 146L1196 122L1176 148L1160 134L1138 158L1116 146Z', '#fff', line, 2),
    // the sea
    path('M500 344V244Q560 232 640 240T760 262V344Z', s.lin(['#7fd0f0', '#3f8fd0', '#2f6ab0'])), ...range(16).map(() => path(`M${f(520 + roll() * 210)} ${f(250 + roll() * 80)}h${f(10 + roll() * 22)}`, null, '#fff', 2.4, ' opacity=".6"')),
    // near ground, in stretches
    land([[-20, 262], [80, 250], [180, 224], [290, 250], [340, 262], [430, 222], [500, 240], [530, 300], [560, 350]], day(['#2f5a6a', '#4f9a72', '#8fd07a', '#8fd07a', '#8fd07a'])), path(`${curve([[700, 350], [716, 262], [760, 214], [850, 232], [930, 196], [1000, 210], [1040, 260], [1080, 350]])}Z`, s.lin(['#a8e08a', '#5fb87a', '#3f8a6a'])),
    ...range(4).map((i) => path(curve([[118 + i * 6, 258 + i * 12], [170, 246 + i * 13], [230, 254 + i * 12], [280 - i * 6, 268 + i * 11]]), null, '#d8ffb0', 2.4, ' opacity=".65"')), ...range(20).map(() => { const [x, y] = [130 + roll() * 150, 262 + roll() * 44]; return path(`M${f(x)} ${f(y)}q-3 -7 -6 -8M${f(x)} ${f(y)}v-9M${f(x)} ${f(y)}q3 -7 6 -8`, null, '#e8ffa8', 1.8); }),
    path(`${curve([[-20, 318], [100, 306], [220, 316], [360, 304], [470, 312], [540, 340]])}V${H + 20}H-20Z`, day(['#1f3f5a', '#2f6a5a', '#3f8a5a', '#3f8a5a', '#3f8a5a'])),
    // a stream, under the footbridge
    path('M300 226Q340 244 318 272T350 344H306Q276 300 296 270T278 226Z', s.lin(['#a8ecff', '#4fa8e0']), '#2a5a8a', 2), path('M302 240Q322 256 308 276T326 330', null, '#fff', 2.6, ' opacity=".7"'),
    // the road itself
    path(wide, null, line, 25), path(wide, null, day(['#8a80b0', '#d8b8a8', '#ffe0b0', '#ffe8c4', '#fff6e4']), 19), path(wide, null, '#fff', 2.4, ' opacity=".75" stroke-dasharray="11 12"'),
    path('M286 268Q318 238 356 270L354 280Q318 250 288 280Z', s.lin(['#e0a060', '#a8643a']), line, 2.4), path('M288 262Q318 230 356 264M296 268V254M308 258V244M322 254V240M336 258V246M348 266V254', null, line, 3), path('M288 262Q318 230 356 264', null, GOLD[1], 1.6),
    // the gate, the hut, the fields
    move(28, 292, 0, 0.94, [path('M-26 0V-70H-14V0ZM30 0V-70H42V0Z', s.lin(['#d8cce8', '#8a7ab0']), line, 2.4), path('M-34 -70H50V-84Q8 -104 -34 -84Z', s.lin(['#ff9f8a', '#c23a5a']), line, 2.4), path(star4(8, -84, 9, 0.44), GOLD[2], line, 1.6), glow(s, -20, -48, 22, '#ffd87a', 0.9), dot(-20, -48, 5, '#fff3b0', line, 1.8), glow(s, 36, -48, 22, '#ffd87a', 0.9), dot(36, -48, 5, '#fff3b0', line, 1.8)]), nipa(152, 214, 0.86), glow(s, 152, 196, 34, '#ffd87a', 0.55), tree(262, 224, 0.7, ['#8fd08a', '#4f9a72', '#3a7a62']), tree(104, 224, 0.62, ['#6fae9a', '#3a7a78', '#2f5f6a']),
    move(238, 300, 0, 0.66, [path('M-34 0V-14Q-38 -32 -16 -34Q8 -38 22 -30Q36 -36 42 -26Q46 -16 36 -14Q30 -12 26 -14L24 0H16V-12H-20V0Z', '#6a649a', line, 2.8), path('M26 -32Q14 -46 2 -42Q16 -40 22 -28ZM38 -32Q50 -44 58 -36Q48 -36 42 -26Z', '#f0e0cc', line, 2.2)]),
    // the market
    ...[[398, 206, 0.86, ['#ffd0a8', '#e8907a'], '#c23a5a'], [440, 194, 0.74, ['#c8d8ff', '#8f9ce0'], '#4a4aa8']].map(([x, y, k, wall, roof]) => house(x, y, k, s.lin(wall), roof)), move(500, 226, 0, 0.9, [path('M-24 0V-26H24V0Z', '#fff0cc', line, 2), path('M-30 -24L-24 -38H24L30 -24Q24 -16 18 -24Q12 -16 6 -24Q0 -16 -6 -24Q-12 -16 -18 -24Q-24 -16 -30 -24Z', '#3fa8a0', line, 2), ...[-15, -5, 5, 15].map((x, i) => dot(x, -8, 4, ['#ff7a6a', '#ffd06a', '#9fdc7a', '#ff9fc0'][i], line, 1.4)), path('M-24 -4H24', null, line, 2.2)]), ...range(9).map((i) => { const t = i / 8; const [x, y] = [mix(372, 528, t), 168 + 18 * Math.sin(Math.PI * t) + t * 14]; return path(`M${f(x - 5)} ${f(y)}h10l-5 11z`, ['#ff8fa0', '#ffe08a', '#8fe6ff', '#b8f0a8'][i % 4], line, 1.4); }), path(curve([[366, 164], [410, 180], [450, 188], [500, 190], [534, 180]]), null, line, 1.6),
    // the harbour
    path('M556 300H640V310H556ZM566 310V330M598 310V332M630 310V330', '#c98a5a', line, 2.4), move(668, 296, 0, 0.86, [path('M0 0V-54', null, line, 4), path('M4 -50Q34 -34 30 -6H4ZM-4 -44Q-26 -28 -26 -6H-4Z', '#fff', line, 2.4), path('M-34 0H40Q34 20 18 20H-18Q-30 20 -34 0Z', '#e8604a', line, 2.6), path('M-28 7H34', null, '#ffd0b0', 2.4)]), move(560, 232, 0, 0.84, [path('M-9 0L-6 -46H6L9 0Z', '#fff', line, 2.2), path('M-8 -14H8L7 -28H-7Z', '#e8455e', line, 1.7), path('M-8 -46H8V-56H-8Z', '#ffe08a', line, 2), path('M-10 -56L0 -66L10 -56Z', '#e8455e', line, 2)]),
    // the tower line
    path('M664 140Q700 168 742 166M742 166Q790 176 826 150M664 146Q700 176 742 172M742 172Q790 184 826 156', null, '#5a4a9a', 1.8), pylon(664, 208, 1.1, '#5a4a9a'), pylon(744, 218, 0.94, '#5a4a9a'), pine(688, 212, 0.66, ['#8fd08a', '#3f8a6a']), pine(782, 214, 0.6, ['#8fd08a', '#3f8a6a']),
    // the observatory
    move(872, 214, 0, 0.92, [path('M-32 0V-20H32V0Z', s.lin(['#fff', '#d8c8f0']), line, 2.2), path('M-37 -20H37L32 -28H-32Z', GOLD[1], line, 2.2), path('M-26 -28C-26 -62 26 -62 26 -28Z', s.lin(['#ffffff', '#a890e0'], 60), line, 2.4), path('M0 -52L14 -46L8 -28H-4Z', '#241660', line, 1.7), move(4, -38, 38, 1, path('M-5 4L-6 -28H6L5 4Z', GOLD[2], line, 2)), path('M-20 -4v-9h7v9zM13 -4v-9h7v9z', '#ffe08a', line, 1.5)]), pine(916, 204, 0.62, ['#a8e08a', '#4f9a72']), tree(804, 226, 0.62, ['#ffd8e8', '#ff9fc4', '#e87aa8']), tree(912, 250, 0.52, ['#ffd8e8', '#ff9fc4', '#e87aa8']),
    // the pass and the ridge
    puff(s, 978, 230, 0.78, ['#d8a8dc', '#ffd8e4', '#fffaf6']), puff(s, 1066, 208, 0.62, ['#d8a8dc', '#ffd8e4', '#fffaf6']), puff(s, 1236, 232, 0.86, ['#d0a0e0', '#ffd8e4', '#fffaf6']), puff(s, 1120, 300, 1.05, ['#c898dc', '#ffd0e0', '#fffaf6']), puff(s, 920, 316, 0.7, ['#c0a0d8', '#f8d0e4', '#fff6f4']), puff(s, 1250, 320, 1, ['#c898dc', '#ffd0e0', '#fffaf6']), puff(s, 1010, 340, 0.8, ['#c898dc', '#ffd0e0', '#fffaf6']),
    move(1102, 134, 6, 0.74, [path('M0 0V-46', null, line, 5), path('M0 0V-46', null, GOLD[1], 2.4), path('M2 -44Q14 -50 24 -43T44 -44V-24Q32 -18 22 -25T2 -24Z', '#6f9cf4', line, 2.2)]),
    // the summit's arch
    move(1232, 78, 0, 0.86, [glow(s, 0, -34, 60, '#fff6c8', 0.9), path('M-34 6V-38Q-34 -70 0 -70T34 -38V6H18V-36Q18 -52 0 -52T-18 -36V6Z', s.lin(['#fffaf0', '#dcc8e8', '#a88ac8'], 30), line, 2.7), path('M-7 -32Q-7 -44 0 -44T7 -32L10 -29H-10Z', GOLD[1], line, 2), path('M0 -52V-44', null, line, 2.4), dot(0, -27, 2.4, GOLD[2], line, 1.4)]),
    ...[[1150, 40, 1], [1172, 30, 0.8], [1010, 60, 0.9], [1030, 50, 0.7]].map(([x, y, k]) => move(x, y, 0, k, path('M-9 -3Q-4 -7 0 0Q4 -7 9 -3', null, '#fff', 2.8))), ...[[60, 318], [412, 300], [476, 292], [186, 322]].map(([x, y], i) => flower(x, y, 7, [['#e0668f', '#ffb7cf', '#fff0f6', '#a8436c'], ['#e0a03a', '#ffe08a', '#fffbe0', '#8a5a2a']][i % 2], '#fff', i * 20)), leaf(20, 322, 20, 8, 20, ['#2f7a5a', '#5fae7a', '#b8e08a', '#1f4a4a']),
  ]);
}
