// Pictures to choose from, 240 across and shown in a circle: six young engineers, one for
// each field, and three small companions. All drawn for this app.
import { at, brush, curve, dice, dot, f, flower, gem, glow, group, leaf, move, oval, path, poly, range, sheet, spark, star4 } from './kit.mjs';

const GOLD = ['#8a4b1c', '#e8a53a', '#ffe7a6'];
const SKIN = { fair: ['#fff0e2', '#ffd9c2', '#f0a790', '#8a4636'], warm: ['#ffe0c0', '#f8c096', '#d98a66', '#7a3a2a'], brown: ['#eeb58a', '#d79266', '#ac6544', '#5a2a20'] };

/** A large eye: lash, iris lit from below, two lights. `side` is -1 for the left one. */
function eye(s, x, y, [dark, mid, light], line, side, { w = 27, h = 31, tilt = 0 } = {}) {
  const shape = `M${f(x - w / 2)} ${f(y - h * 0.12)}Q${f(x - w * 0.42)} ${f(y - h * 0.52)} ${x} ${f(y - h * 0.52)}Q${f(x + w * 0.42)} ${f(y - h * 0.52)} ${f(x + w / 2)} ${f(y - h * 0.12)}Q${f(x + w * 0.44)} ${f(y + h * 0.46)} ${x} ${f(y + h * 0.48)}Q${f(x - w * 0.44)} ${f(y + h * 0.46)} ${f(x - w / 2)} ${f(y - h * 0.12)}Z`;
  const ix = x - side * 0.8;
  return group([
    path(shape, '#fff'), s.clip(`<path d="${shape}"/>`)([
      oval(ix, y + 0.6, w * 0.41, h * 0.5, s.lin([dark, dark, mid, light]), dark, 1.6), oval(ix, y - 0.5, w * 0.19, h * 0.25, dark), oval(ix, y + h * 0.29, w * 0.25, h * 0.13, light, null, 0, 0, ' opacity=".85"'),
      path(`M${x - w} ${y - h}h${w * 2}v${f(h * 0.68)}q-${w} -${f(h * 0.12)} -${w * 2} 0z`, '#3a2a66', null, 0, ' opacity=".22"'),
    ]),
    oval(ix - w * 0.15, y - h * 0.2, w * 0.13, h * 0.15, '#fff'), oval(ix + w * 0.17, y + h * 0.17, w * 0.065, h * 0.07, '#fff'),
    path(brush([[x - side * w * 0.5, y - h * 0.13, 1.6], [x - side * w * 0.28, y - h * 0.44, 4.4], [x + side * w * 0.12, y - h * 0.54, 5.6], [x + side * w * 0.46, y - h * 0.3, 5.4], [x + side * w * 0.68, y - h * 0.24, 0.6]]), line),
    path(`M${f(x + side * w * 0.42)} ${f(y + h * 0.27)}Q${f(x + side * w * 0.3)} ${f(y + h * 0.44)} ${f(x + side * w * 0.08)} ${f(y + h * 0.5)}`, null, line, 1.6), path(`M${f(x - side * w * 0.26)} ${f(y - h * 0.7)}Q${f(x + side * w * 0.14)} ${f(y - h * 0.78)} ${f(x + side * w * 0.42)} ${f(y - h * 0.62)}`, null, line, 1.1, ' opacity=".55"'),
  ], tilt ? `transform="rotate(${tilt * side} ${x} ${y})"` : '');
}

/** Hair over the brow: from one temple round the crown to the other, then the locks, each [tip, next root]. */
const fringe = (left, right, top, locks) => {
  let d = `M${left[0]} ${left[1]}C${f(left[0] - 8)} ${f(top + 34)} ${f(120 - 44)} ${top} 120 ${top}C${f(120 + 44)} ${top} ${f(right[0] + 8)} ${f(top + 34)} ${right[0]} ${right[1]}`; let from = right;
  for (const [tip, root] of locks) { d += `Q${f(from[0] * 0.45 + tip[0] * 0.55 + (from[0] > tip[0] ? 5 : -5))} ${f(from[1] * 0.35 + tip[1] * 0.65)} ${tip[0]} ${tip[1]}Q${f(tip[0] * 0.55 + root[0] * 0.45 - 1)} ${f(tip[1] * 0.35 + root[1] * 0.65)} ${root[0]} ${root[1]}`; from = root; }
  return `${d}Z`;
};
const FACE = 'M71 112C70 144 82 164 102 176Q120 186 138 176C158 164 170 144 169 112C168 76 72 76 71 112Z';
/** The shine that runs round the crown, broken where the locks part, and a few strands. */
const shine = (s, hair, y, color, line) => s.clip(`<path d="${hair}"/>`)([
  ...[-46, -30, -16, 0, 14, 30, 45].map((x) => path(`M${120 + x * 0.16} ${y - 44}Q${f(120 + x * 0.9)} ${y - 24} ${f(120 + x * 1.22)} ${f(y + 30)}`, null, line, 1.3, ' opacity=".28"')),
  ...[[-50, 9, 20], [-38, 11, 27], [-25, 10, 21], [-12, 12, 28], [2, 11, 22], [15, 12, 27], [28, 9, 20], [40, 10, 24], [51, 7, 16]].map(([x, w, h]) => { const top = y - 6 + (x / 50) ** 2 * 17; const cx = 120 + x * 1.06; return path(`M${f(cx - w / 2)} ${f(top + 5)}Q${f(cx)} ${f(top - 3)} ${f(cx + w / 2)} ${f(top + 5)}Q${f(cx + w * 0.42 + x * 0.03)} ${f(top + h * 0.6)} ${f(cx + x * 0.09)} ${f(top + h)}Q${f(cx - w * 0.42 + x * 0.03)} ${f(top + h * 0.6)} ${f(cx - w / 2)} ${f(top + 5)}Z`, color, null, 0, ' opacity=".36"'); }),
]);

function person(s, { skin, line, hair, back, front, eyes, brow = 0, mouth, clothes, under = '', over = '', shineAt = 72, shineInk, lash, blush = '#ff8f8f', eyeSize }) {
  const [light, mid, dark, edge] = SKIN[skin]; const face = s.span([light, light, mid], 100, 80, 140, 182); const locks = s.span(hair, 120, 30, 120, 168);
  const ear = (x, k) => [oval(x, 136, 9, 12, mid, edge, 2), path(`M${x + k * 3} 130q${-k * 5} 5 ${-k * 1} 11`, null, dark, 1.6)];
  return [
    back(s), path('M106 168V196Q120 206 134 196V168Z', dark, edge, 2), clothes(s), path('M107 172Q120 192 133 172L134 188Q120 200 106 188Z', dark), ear(70, -1), ear(170, 1), path(FACE, face, edge, 2.4),
    s.clip(`<path d="${FACE}"/>`)([group(path(front, dark, null, 0, ' opacity=".5"'), 'transform="translate(2 8)"'), oval(86, 156, 13, 6.5, blush, null, 0, 0, ' opacity=".38"'), oval(154, 156, 13, 6.5, blush, null, 0, 0, ' opacity=".38"')]),
    path('M81 153l-3 5M87 154l-3 5M153 154l-3 5M159 153l-3 5', null, blush, 1.5, ' opacity=".8"'),
    eye(s, 95, 137, eyes, lash || line, -1, eyeSize), eye(s, 145, 137, eyes, lash || line, 1, eyeSize), path('M119 154.6q1.6 1.6 3 0.2', null, dark, 1.8), mouth(edge),
    under, path(front, locks, line, 2.6), shine(s, front, shineAt, shineInk || hair[0], line), path(brush([[84, 112 - brow, 1], [94, 107 - brow * 0.4, 3.4], [105, 110 + brow, 1.6]]), line, null, 0, ' opacity=".8"'), path(brush([[156, 112 - brow, 1], [146, 107 - brow * 0.4, 3.4], [135, 110 + brow, 1.6]]), line, null, 0, ' opacity=".8"'), over,
  ];
}
const SMILE = (edge) => path('M112 165Q120 172 128 165', null, edge, 2.2);
const OPEN = (edge) => [path('M111 163Q120 165 129 163Q128 175 120 175.4Q112 175 111 163Z', '#a8324a', edge, 2), path('M115 171.6Q120 168.6 125 171.6Q123 175 120 175Q117 175 115 171.6Z', '#ff9aa0')];
const GRIN = (edge) => [path('M109 163.6Q122 168 131 161.4Q129 172.6 120 173Q112 172.6 109 163.6Z', '#fff', edge, 2), path('M129.6 160l3.4-1.6', null, edge, 2)];
const CAT = (edge) => path('M110 164Q115 169.6 120 164.6Q125 169.6 130 164', null, edge, 2.2);
const tuft = (pts, fill, line, w = 2.4) => path(brush(pts), fill, line, w);
const backdrop = (s, stops, body) => [path('M0 0H240V240H0Z', s.lin(stops)), body];

/** Mathematics: long lilac hair, a drafting star for a hairpin. */
function mathematician() {
  const s = sheet(240, 240, 'Mathematician'); const line = '#35246e'; const hair = ['#e6d4ff', '#a98bf0', '#6446c4'];
  const front = fringe([60, 138], [180, 138], 36, [[[172, 150], [163, 108]], [[150, 122], [143, 98]], [[128, 120], [122, 92]], [[108, 124], [98, 98]], [[86, 126], [78, 106]], [[68, 152], [60, 138]]]);
  return s.done([backdrop(s, ['#2a1f6b', '#6b4bd0', '#ffb8e0'], [
    path(poly([at(120, 118, 104, 0), at(120, 118, 104, 120), at(120, 118, 104, 240)]), null, '#c9b0ff', 1.6, ' opacity=".55"'), ...[104, 78].map((r) => dot(120, 118, r, 'none', '#e4d4ff', 1.4, ' opacity=".5"')), path(poly(range(6).map((i) => at(120, 118, 104, 30 + i * 60))), null, '#c9b0ff', 1.3, ' opacity=".45"'), ...[[34, 52, 7], [206, 44, 9], [212, 122, 5], [26, 128, 5], [60, 22, 4], [176, 18, 5]].map((d) => spark(...d)),
  ]),
  person(s, { skin: 'fair', line, hair, front, eyes: ['#3a1f8a', '#8a5cf0', '#ffc2f2'], mouth: SMILE,
    back: () => [tuft([[68, 96, 40], [42, 146, 46], [36, 196, 44], [54, 250, 30]], s.lin([hair[1], hair[2], '#ff9fd8']), line), tuft([[172, 96, 40], [198, 146, 46], [204, 196, 44], [186, 250, 30]], s.lin([hair[1], hair[2], '#ff9fd8']), line), path('M58 120C50 60 84 34 120 34S190 60 182 120L182 196Q160 194 150 172H90Q80 194 58 196Z', hair[2], line, 2.4)],
    clothes: () => [path('M52 244C54 210 78 198 104 192L120 206L136 192C162 198 186 210 188 244Z', s.lin(['#ffffff', '#d9d2f6']), line, 2.6), path('M104 191L84 203L112 230L120 207L128 230L156 203L136 191L120 207Z', s.lin(['#6b4bd0', '#3a2a90']), line, 2.4), path('M88 204L111 226M152 204L129 226', null, GOLD[2], 2.2), gem(120, 214, 9, ['#c24fa0', '#ff8fd0', '#ffe0f4', line], [line, GOLD[1], GOLD[2]])],
    over: [tuft([[66, 118, 12], [60, 150, 13], [66, 188, 1]], s.lin([hair[1], '#ff9fd8']), line, 2.2), tuft([[174, 118, 12], [180, 150, 13], [174, 188, 1]], s.lin([hair[1], '#ff9fd8']), line, 2.2), tuft([[116, 40, 7], [128, 22, 7], [146, 24, 1]], hair[1], line, 2.2), move(166, 82, 18, 1, [path(star4(0, 0, 22, 0.34), s.lin([GOLD[2], GOLD[1]]), GOLD[0], 2.2), dot(0, 0, 11, 'none', GOLD[0], 3.6), dot(0, 0, 11, 'none', GOLD[2], 1.6), gem(0, 0, 6, ['#6446c4', '#a98bf0', '#fff', line])])] }),
  ]);
}

/** Thermodynamics: hair like a lit coal, goggles pushed up. */
function firekeeper() {
  const s = sheet(240, 240, 'Thermal engineer'); const line = '#5a1626'; const hair = ['#ffcf6b', '#f0553a', '#a81f38'];
  const front = fringe([62, 130], [178, 130], 46, [[[176, 146], [160, 104]], [[152, 128], [141, 96]], [[126, 126], [124, 94]], [[106, 130], [96, 98]], [[80, 128], [76, 104]], [[62, 146], [62, 130]]]);
  const spikes = [[66, 112, 22, 124, 34, 8], [66, 92, 14, 82, 40, 10], [80, 68, 30, 34, 46, 12], [100, 52, 74, 2, 42, 10], [126, 48, 134, -2, 44, -8], [150, 56, 186, 14, 46, -10], [168, 80, 224, 54, 44, -10], [174, 104, 226, 104, 36, -8]].map(([x, y, u, v, w, bend]) => brush([[x, y, w], [(x + u) / 2 + bend * 0.5, (y + v) / 2 - Math.abs(bend), w * 0.66], [u, v, 0.4]]));
  const mane = 'M60 124C52 64 86 44 120 44S188 64 180 124L184 170L168 164L160 180L146 166H94L80 180L72 164L56 170Z'; const heat = s.span(['#fff0a0', hair[0], hair[1], hair[2]], 120, 0, 120, 150);
  return s.done([backdrop(s, ['#5a1a4a', '#d9483a', '#ffc25a'], [dot(120, 128, 92, '#ffe08a', null, 0, ' opacity=".5"'), dot(120, 128, 72, '#fff2c0', null, 0, ' opacity=".5"'), path('M0 196Q30 168 52 186T104 180T160 190T240 168V240H0Z', '#7a1f3a', null, 0, ' opacity=".8"'), ...[[30, 70, 5], [208, 60, 6], [48, 34, 3], [196, 104, 3.4], [22, 118, 3], [218, 138, 4]].map(([x, y, r]) => path(star4(x, y, r * 1.6, 0.5, 1.3), '#fff0b0'))]),
  person(s, { skin: 'brown', line, hair, front, eyes: ['#7a2410', '#f08a1e', '#fff0a0'], brow: -4, mouth: GRIN, shineAt: 84,
    back: () => [...[...spikes, mane].map((d) => path(d, line, line, 5.2)), path(mane, hair[2]), ...spikes.map((d) => path(d, heat)), ...[[60, 84, 26, 80], [84, 58, 42, 38], [104, 44, 82, 12], [130, 40, 134, 8], [156, 48, 180, 22], [176, 78, 212, 60]].map(([x, y, u, v]) => path(brush([[x, y, 1], [(x + u) / 2, (y + v) / 2, 5], [u, v, 0.4]]), '#fff6c0', null, 0, ' opacity=".7"'))],
    clothes: () => [path('M50 244C52 212 78 200 102 194H138C162 200 188 212 190 244Z', s.lin(['#3b3558', '#221d3a']), line, 2.6), path('M60 218L84 206L92 244H58ZM180 218L156 206L148 244H182Z', '#f0a23a', line, 2.2), path('M82 196C92 184 148 184 158 196C164 208 150 218 120 218S76 208 82 196Z', s.lin(['#ff7a4a', '#c9303e']), line, 2.6), path('M90 200Q120 212 150 200M98 209Q120 216 144 209', null, '#ffc08a', 2), path('M138 212L166 226L158 244H138Z', s.lin(['#ff7a4a', '#c9303e']), line, 2.4)],
    over: [path('M56 92Q120 62 184 92L182 104Q120 76 58 104Z', '#3b3558', line, 2.4), ...[[92, 80, -11], [148, 80, 11]].map(([x, y, t]) => move(x, y, t, 1, [oval(0, 0, 25, 17, s.lin([GOLD[2], GOLD[1], '#b8682a']), line, 2.6), oval(0, 0, 18.6, 11.4, s.lin(['#a9f0ff', '#3aa0d8', '#2a5aa8']), line, 2.2), path('M-11 -2Q-7 -8 1 -8M5 -8l3 1', null, '#fff', 2.6)])), dot(120, 75, 5, GOLD[1], line, 2)] }),
  ]);
}

/** Fluid mechanics: a short bob the colour of shallow water. */
function navigator() {
  const s = sheet(240, 240, 'Fluids engineer'); const line = '#17456a'; const hair = ['#e6fffb', '#6fd6e0', '#2a86c0'];
  const front = fringe([58, 150], [182, 150], 38, [[[176, 172], [166, 112]], [[156, 124], [150, 100]], [[136, 126], [128, 94]], [[112, 122], [104, 94]], [[84, 128], [76, 108]], [[64, 172], [58, 150]]]);
  return s.done([backdrop(s, ['#bff4ff', '#4fb8ee', '#1f62b8'], [path('M0 150Q40 122 76 146T150 142T240 128V240H0Z', '#2f8fdc'), path('M0 176Q44 150 88 172T168 166T240 156V240H0Z', '#1c5cab'), path('M0 150Q40 122 76 146T150 142T240 128', null, '#eafffd', 3), ...[[30, 60, 9], [212, 84, 11], [200, 38, 6], [44, 104, 5], [222, 128, 5], [22, 26, 5]].map(([x, y, r]) => [dot(x, y, r, '#fff', '#fff', 1.6, ' fill-opacity=".25"'), dot(x - r * 0.35, y - r * 0.35, r * 0.22, '#fff')])]),
  person(s, { skin: 'warm', line, hair, front, eyes: ['#123a7a', '#2fa0e0', '#a8fff0'], mouth: OPEN, shineAt: 74,
    back: () => path('M54 126C46 62 82 34 120 34S194 62 186 126C188 160 184 184 168 192Q152 176 120 176T72 192C56 184 52 160 54 126Z', s.lin([hair[1], hair[2]]), line, 2.6),
    clothes: () => [path('M54 244C56 212 80 200 104 194H136C160 200 184 212 186 244Z', '#f7fcff', line, 2.6), path('M100 192L74 204Q72 222 92 230L120 212L148 230Q168 222 166 204L140 192L120 210Z', s.lin(['#2f7fd0', '#1c4f98']), line, 2.4), path('M81 208Q80 218 93 223M159 208Q160 218 147 223', null, '#fff', 2.2), path('M120 210L104 222Q102 232 110 234L120 220L130 234Q138 232 136 222Z', '#ff8a7a', '#8a2f3a', 2.2), dot(120, 215, 4.4, '#ffc0a8', '#8a2f3a', 1.8)],
    over: [tuft([[120, 42, 8], [106, 22, 8], [88, 26, 1]], hair[1], line, 2.2), move(74, 90, -18, 1, [path('M0 13C-18 10 -20 -8 -11 -14C-7 -18 -3 -16 0 -13C3 -16 7 -18 11 -14C20 -8 18 10 0 13Z', s.lin(['#fff6ee', '#ffb0a0']), '#a84a52', 2.2), path('M0 11V-11M-3 11L-10 -11M3 11L10 -11', null, '#e8807a', 1.6), dot(0, 13, 4, '#fff', '#a84a52', 1.6)]), path('M170 122q9 6 6 16q-10 -2 -6 -16z', '#a8f0ff', line, 1.8)] }),
  ]);
}

/** Chemistry: round spectacles, a sprout that won't lie down. */
function alchemist() {
  const s = sheet(240, 240, 'Chemical engineer'); const line = '#1b4a3a'; const hair = ['#d8f5a0', '#5fbf7a', '#22805f'];
  const front = fringe([62, 134], [178, 134], 42, [[[172, 148], [160, 108]], [[142, 126], [140, 100]], [[122, 116], [112, 94]], [[88, 130], [80, 106]], [[66, 150], [62, 134]]]);
  const hex = (x, y, r, o) => path(poly(range(6).map((i) => at(x, y, r, i * 60))), '#fff', '#eaffd8', 2, ` fill-opacity="${o}" opacity=".8"`);
  return s.done([backdrop(s, ['#f2ffc0', '#6fd69a', '#17705f'], [hex(38, 54, 24, 0.25), hex(38, 97, 24, 0.12), hex(75, 32, 24, 0.12), hex(204, 60, 22, 0.25), hex(204, 100, 22, 0.1), hex(170, 41, 22, 0.1), hex(222, 138, 14, 0.3)]),
  person(s, { skin: 'fair', line, hair, front, eyes: ['#0f5a4a', '#2fb884', '#eaff9a'], mouth: SMILE, shineAt: 76, brow: 2, eyeSize: { w: 25, h: 28 },
    back: () => [path('M56 122C48 62 84 40 120 40S192 62 184 122L184 172Q160 180 148 164H92Q80 180 56 172Z', hair[2], line, 2.6), tuft([[66, 130, 20], [54, 156, 16], [44, 168, 1]], hair[2], line), tuft([[174, 130, 20], [186, 156, 16], [196, 168, 1]], hair[2], line)],
    clothes: () => [path('M50 244C52 212 78 200 104 194H136C162 200 188 212 190 244Z', s.lin(['#ffffff', '#d6ece4']), line, 2.6), path('M104 192L120 214L136 192L128 188H112Z', '#2f6f78', line, 2.2), path('M104 192L88 200L104 244H112L120 214ZM136 192L152 200L136 244H128L120 214Z', '#fff', line, 2.4), path('M116 212H124L127 240H113Z', s.lin(['#ffd76a', '#e88a3a']), '#7a3a1c', 2), path('M160 218H176V236H160Z', '#e8f7f0', line, 1.8), path('M164 222V212M169 222V210', null, '#e8554e', 3)],
    over: [...[95, 145].map((x) => [dot(x, 138, 21, '#e8fff8', line, 3.4, ' fill-opacity=".16"'), dot(x, 138, 21, 'none', GOLD[1], 1.4), path(`M${x - 13} 130l8 -8M${x - 11} 137l14 -14`, null, '#fff', 2.4, ' opacity=".75"')]), path('M116 136Q120 132 124 136M74 134L66 130M166 134L174 130', null, line, 3), path('M120 46C118 36 120 28 122 22', null, line, 5), path('M120 46C118 36 120 28 122 22', null, '#8fd66a', 2.4), leaf(122, 24, 26, 10, -58, ['#4f9f4a', '#8fd66a', '#e4ffa8', line]), leaf(122, 24, 28, 11, 52, ['#4f9f4a', '#8fd66a', '#e4ffa8', line])] }),
  ]);
}

/** Electricity: white hair with one live streak. */
function stormcaller() {
  const s = sheet(240, 240, 'Electrical engineer'); const line = '#2a1f52'; const hair = ['#ffffff', '#cfcdf0', '#8a86cc'];
  const front = fringe([58, 146], [182, 146], 38, [[[178, 164], [164, 106]], [[158, 130], [146, 98]], [[132, 122], [124, 94]], [[104, 134], [98, 98]], [[82, 124], [74, 106]], [[62, 164], [58, 146]]]);
  const zig = (pts, w, c, o = 1) => path(`M${pts.map((q) => q.join(' ')).join('L')}`, null, c, w, ` opacity="${o}"`); const b1 = [[210, 0], [190, 40], [206, 44], [182, 92]]; const b2 = [[22, 10], [44, 46], [30, 52], [48, 96]];
  return s.done([backdrop(s, ['#1d1440', '#4a2f9a', '#c08af0'], [path('M0 60Q30 34 62 50T130 40T196 54T240 40V0H0Z', '#120c2c', null, 0, ' opacity=".6"'), ...[b1, b2].flatMap((b) => [zig(b, 11, '#a07bff', 0.4), zig(b, 5, '#e2d4ff'), zig(b, 2, '#fff')]), ...[[20, 140, 5], [222, 130, 6], [204, 176, 4]].map((d) => spark(...d, '#ffe9a8'))]),
  person(s, { skin: 'warm', line, hair, front, eyes: ['#4a1f8a', '#a45cf5', '#ffe07a'], mouth: CAT, shineAt: 74, lash: '#3a2a6e',
    back: () => [path('M56 122C48 58 84 34 120 34S192 58 184 122L180 192Q158 188 148 170H92Q82 188 60 192Z', hair[2], line, 2.6), tuft([[70, 70, 30], [30, 108, 34], [22, 168, 28], [40, 222, 1]], s.lin([hair[1], hair[2], '#ffd257']), line), tuft([[170, 70, 30], [210, 108, 34], [218, 168, 28], [200, 222, 1]], s.lin([hair[1], hair[2], '#ffd257']), line)],
    clothes: () => [path('M50 244C52 212 78 200 104 194H136C162 200 188 212 190 244Z', s.lin(['#3b2f6e', '#1d1740']), line, 2.6), path('M98 192L84 214L112 226L120 210L128 226L156 214L142 192L120 206Z', s.lin(['#ffd86a', '#e89a30']), line, 2.4), path('M66 214L78 244M174 214L162 244', null, '#ffd86a', 3), path('M112 226H128V244H112Z', '#efeaff', line, 2), path('M122 228l-7 9h5l-2 7 7 -9h-5z', '#a45cf5')],
    over: [tuft([[146, 44, 13], [158, 76, 13], [156, 112, 1]], s.lin(['#fff3b0', '#ffc93c']), line, 2.2), tuft([[122, 40, 8], [138, 20, 8], [154, 28, 1]], hair[1], line, 2.2), ...[[62, 74, -26], [178, 74, 26]].map(([x, y, t]) => move(x, y, t, 1, [path(poly([[0, -17], [13, -7], [13, 8], [0, 17], [-13, 8], [-13, -7]]), s.lin(['#6b55c8', '#2f2270']), line, 2.4), path('M2 -10L-6 2H0L-2 10L7 -2H1Z', '#ffe07a', '#ffe07a', 1)]))] }),
  ]);
}

/** Mechanics: a flower behind the ear, a gear for a monocle. */
function machinist() {
  const s = sheet(240, 240, 'Mechanical engineer'); const line = '#3a1f38'; const hair = ['#b98aa8', '#5f3a5e', '#38213f'];
  const front = fringe([62, 132], [178, 132], 44, [[[172, 150], [158, 100]], [[138, 124], [132, 92]], [[96, 128], [92, 100]], [[78, 126], [74, 108]], [[64, 148], [62, 132]]]);
  const roll = dice(4);
  return s.done([backdrop(s, ['#ffe3f0', '#ffb0c4', '#f08a7a'], [dot(178, 70, 40, '#fff6d8', null, 0, ' opacity=".9"'), ...range(16).map(() => { const [x, y, t] = [roll() * 240, roll() * 190, roll() * 360]; return move(x, y, t, 0.7 + roll() * 0.7, path('M0 0Q-6 -7 0 -13Q6 -7 0 0Z', '#fff', null, 0, ' opacity=".85"')); }), path(poly(range(48).map((i) => at(44, 176, i % 4 < 2 ? 54 : 44, i * 7.5))), '#e0708a', null, 0, ' opacity=".35"')]),
  person(s, { skin: 'brown', line, hair, front, eyes: ['#4a2440', '#b0688a', '#ffd9a0'], mouth: SMILE, shineAt: 78, brow: -1,
    back: () => [path('M58 122C50 64 86 42 120 42S190 64 182 122L178 174Q160 176 148 162H92Q80 176 62 174Z', hair[2], line, 2.6), tuft([[160, 150, 26], [186, 176, 24], [188, 206, 14], [178, 226, 1]], s.lin([hair[1], hair[2]]), line), path('M172 184L190 176', null, '#ff8fa8', 6)],
    clothes: () => [path('M50 244C52 212 78 200 104 194H136C162 200 188 212 190 244Z', s.lin(['#fff7ea', '#f0d6bc']), line, 2.6), path('M80 202L92 198L104 244H82ZM160 202L148 198L136 244H158Z', s.lin(['#a8564a', '#6f2f3a']), line, 2.4), path('M104 193L120 212L136 193L144 200L126 222L120 214L114 222L96 200Z', '#fff', line, 2.2), dot(94, 224, 4, GOLD[1], line, 1.8), dot(146, 224, 4, GOLD[1], line, 1.8)],
    over: [move(145, 138, 0, 1, [dot(0, 0, 20, '#fff3cf', '#6a3a18', 6.4, ' fill-opacity=".14"'), dot(0, 0, 20, 'none', GOLD[1], 3.4), ...range(8).map((i) => { const [x, y] = at(0, 0, 23.4, i * 45); return path(poly([at(x, y, 4, i * 45 - 45), at(x, y, 4, i * 45 + 45), at(x, y, 4, i * 45 + 135), at(x, y, 4, i * 45 + 225)]), GOLD[1], '#6a3a18', 1.6); }), path('M-12 -6Q-9 -13 -2 -14', null, '#fff', 2.6)]), path('M164 148Q178 168 170 192', null, '#6a3a18', 3), path('M164 148Q178 168 170 192', null, GOLD[2], 1.4), flower(68, 96, 19, ['#e0668f', '#ffb7cf', '#fff0f6', '#a8436c'], '#ffd76a', 8), flower(56, 118, 10, ['#e0668f', '#ffb7cf', '#fff0f6', '#a8436c'], '#ffd76a', 40), leaf(76, 80, 20, 8, 40, ['#4f8f4a', '#8fcf6a', '#dcf7a8', '#3a5a34'])] }),
  ]);
}

// ---------- companions ----------
/** A tarsier who stayed up reading the stars. */
function tarsier() {
  const s = sheet(240, 240, 'Tarsier'); const line = '#4a2a2c'; const fur = s.span(['#f0c89a', '#b9805a'], 120, 50, 120, 200); const [x1, x2, y] = [84, 156, 122];
  const big = (x, k) => [dot(x, y, 38, '#fff6dc', line, 3), dot(x + k, y, 32, s.rad([['#fff2a0', 0], ['#ffb52e', 0.62], ['#c9641e', 1]], 0.5, 0.72, 0.75), '#7a3a18', 2), dot(x + k, y - 1, 17, '#2a1630'), oval(x + k - 9, y - 13, 8, 10, '#fff', null, 0, 24), dot(x + k + 11, y + 11, 4, '#fff'), path(curve([[x + k - 20, y + 14], [x + k, y + 25], [x + k + 20, y + 14]]), null, '#fff6b8', 3.4, ' opacity=".8"')];
  const earOf = (k) => { const m = (v) => 120 + k * v; return [path(`M${m(48)} 78C${m(58)} 26 ${m(104)} 26 ${m(104)} 62C${m(104)} 92 ${m(84)} 112 ${m(66)} 110Z`, fur, line, 3), path(`M${m(60)} 78C${m(68)} 44 ${m(94)} 42 ${m(94)} 64C${m(94)} 82 ${m(82)} 96 ${m(70)} 98Z`, s.lin(['#ffc9b8', '#e88f8a'])), path(`M${m(70)} 90L${m(82)} 62`, null, '#c9686a', 2)]; };
  return s.done([backdrop(s, ['#1c1f5a', '#5a4ac0', '#ffb68a'], [dot(188, 52, 26, '#fff3c0'), dot(178, 45, 23, '#4540a0'), ...[[34, 40, 7], [64, 22, 4], [120, 18, 5], [222, 108, 5], [18, 100, 4], [210, 20, 3]].map((d) => spark(...d)), path('M0 214Q60 178 120 206T240 196V240H0Z', '#3a2a7a')]),
    path('M66 244C62 196 88 176 120 176S178 196 174 244Z', fur, line, 3), path('M92 244C90 208 104 194 120 194S150 208 148 244Z', '#fff0d2'), earOf(-1), earOf(1), path('M120 46C176 46 198 88 196 126C194 164 160 184 120 184S46 164 44 126C42 88 64 46 120 46Z', fur, line, 3), path('M104 50Q120 74 136 50Q128 46 120 46T104 50Z', '#fff0d2'), path('M96 150Q120 132 144 150Q148 178 120 180T96 150Z', '#fff0d2'),
    big(x1, 4), big(x2, -4), path('M113 146Q120 142 127 146Q125 153 120 154Q115 153 113 146Z', '#7a3a3a', line, 1.6), path('M120 154V160M120 160Q112 168 105 162M120 160Q128 168 135 162', null, line, 2.6), oval(66, 160, 11, 5.5, '#ff8f7a', null, 0, 0, ' opacity=".6"'), oval(174, 160, 11, 5.5, '#ff8f7a', null, 0, 0, ' opacity=".6"'),
    path('M74 198L118 208V240H70ZM166 198L122 208V240H170Z', s.lin(['#6b8cf5', '#33449a']), '#1f2a66', 2.6), path(star4(95, 222, 10, 0.3), GOLD[2]), path(star4(146, 222, 10, 0.3), GOLD[2]), ...[[78, 206, -14], [162, 206, 14]].map(([x, yy, t]) => oval(x, yy, 12, 9, fur, line, 2.6, t)),
  ]);
}

/** A Philippine eagle, not yet grown into its crest. */
function eagle() {
  const s = sheet(240, 240, 'Philippine eagle'); const line = '#4a2a22'; const cream = s.span(['#ffffff', '#f3dcc0'], 120, 60, 120, 220); const crest = (a, b, c) => tuft([a, b, c], s.lin(['#ffd9a0', '#b8703c', '#7a4028']), line, 2.6);
  return s.done([backdrop(s, ['#5fc0ff', '#bfeaff', '#fff2d0'], [path('M-10 176Q20 146 52 162Q70 138 100 156Q124 146 138 168H-10Z', '#fff', null, 0, ' opacity=".9"'), path('M118 200Q140 172 170 186Q192 160 222 178Q244 172 250 192V210H118Z', '#fff', null, 0, ' opacity=".9"'), path('M0 240V196Q60 176 120 198T240 190V240Z', '#7fce9a'), path('M0 240V214Q70 198 130 214T240 210V240Z', '#4fa87f')]),
    path('M52 244C46 190 76 164 120 164S194 190 188 244Z', s.lin(['#b8794a', '#7a4630']), line, 3), path('M84 244C80 204 98 186 120 186S160 204 156 244Z', cream), ...[[96, 210], [120, 216], [144, 210], [108, 230], [132, 230]].map(([x, y]) => path(`M${x - 8} ${y}Q${x} ${y + 9} ${x + 8} ${y}`, null, '#d9a878', 2.4)),
    crest([96, 70, 24], [66, 50, 22], [34, 54, 1]), crest([82, 88, 24], [52, 78, 20], [24, 92, 1]), crest([144, 70, 24], [174, 50, 22], [206, 54, 1]), crest([158, 88, 24], [188, 78, 20], [216, 92, 1]), crest([106, 60, 24], [92, 34, 22], [68, 18, 1]), crest([134, 60, 24], [148, 34, 22], [172, 18, 1]), crest([120, 60, 26], [120, 32, 22], [124, 8, 1]),
    path('M120 48C168 48 188 88 184 126C180 166 152 184 120 184S60 166 56 126C52 88 72 48 120 48Z', cream, line, 3), path('M84 62Q92 82 102 62Q110 84 120 60Q130 84 138 62Q148 82 156 62Q140 46 120 46T84 62Z', '#e0a468'),
    eye(s, 89, 122, ['#16407a', '#3f9be0', '#b0f4ff'], line, -1, { w: 34, h: 38 }), eye(s, 151, 122, ['#16407a', '#3f9be0', '#b0f4ff'], line, 1, { w: 34, h: 38 }), path(brush([[70, 96, 1], [86, 90, 5], [106, 100, 2]]), line), path(brush([[170, 96, 1], [154, 90, 5], [134, 100, 2]]), line),
    path('M102 136Q120 120 138 136Q142 150 130 156Q127 172 119 176Q114 168 112 156Q98 150 102 136Z', s.lin(['#ffe08a', '#f0a83c', '#8a6a7a']), line, 2.6), path('M103 143Q120 152 137 143', null, line, 2.2), path('M110 134Q118 128 126 131', null, '#fff8d8', 2.6), dot(113, 138, 1.6, line), dot(127, 138, 1.6, line), oval(72, 150, 11, 5.5, '#ff9f8a', null, 0, 0, ' opacity=".55"'), oval(168, 150, 11, 5.5, '#ff9f8a', null, 0, 0, ' opacity=".55"'),
    path('M76 188Q120 214 164 188L168 202Q120 230 72 202Z', s.lin(['#ff6f6a', '#c22f4a']), '#6a1a2c', 2.6), path('M150 206L176 224L166 244L146 232Z', s.lin(['#ff6f6a', '#c22f4a']), '#6a1a2c', 2.6), path('M82 196Q120 218 158 196', null, '#ffc0a8', 2),
  ]);
}

/** A carabao calf home from the paddies. */
function carabao() {
  const s = sheet(240, 240, 'Carabao calf'); const line = '#2f2a4a'; const hide = s.span(['#a9b2d8', '#6a70a0'], 120, 60, 120, 210); const horn = (k) => { const m = (v) => 120 + k * v; return [path(brush([[m(40), 72, 26], [m(72), 60, 24], [m(94), 36, 15], [m(92), 12, 1]]), s.lin(['#fff6dc', '#d9b890']), line, 3), path(curve([[m(58), 72], [m(62), 58]]), null, '#b08a68', 2.4), path(curve([[m(76), 62], [m(76), 48]]), null, '#b08a68', 2.4)]; };
  const ear = (k) => { const m = (v) => 120 + k * v; return [path(`M${m(58)} 96C${m(82)} 82 ${m(108)} 92 ${m(110)} 110C${m(92)} 124 ${m(72)} 124 ${m(56)} 116Z`, hide, line, 3), path(`M${m(66)} 102C${m(82)} 94 ${m(98)} 100 ${m(100)} 109C${m(88)} 116 ${m(76)} 116 ${m(64)} 111Z`, '#f0a0b0')]; };
  return s.done([backdrop(s, ['#ffb87a', '#ffe0a0', '#d6f0b8'], [dot(120, 108, 88, '#fff6cf', null, 0, ' opacity=".6"'), ...range(5).map((i) => path(`M0 ${172 + i * 15}Q60 ${160 + i * 15} 120 ${172 + i * 15}T240 ${168 + i * 15}V240H0Z`, ['#9fd68a', '#6fbf7a', '#8fcf6a', '#4fa86a', '#378a5a'][i])), ...[[24, 46], [210, 150], [30, 134]].map(([x, y]) => spark(x, y, 6))]),
    path('M50 244C46 200 78 176 120 176S194 200 190 244Z', hide, line, 3), horn(-1), horn(1), ear(-1), ear(1), path('M120 50C162 50 180 82 178 116C176 142 170 168 156 178Q140 192 120 192T84 178C70 168 64 142 62 116C60 82 78 50 120 50Z', hide, line, 3),
    path('M120 142C152 142 166 156 164 172C162 192 142 198 120 198S78 192 76 172C74 156 88 142 120 142Z', s.lin(['#f3e6f2', '#c9b0cc']), line, 2.8), ...[104, 136].map((x) => oval(x, 162, 5, 6.4, '#5a4468', null, 0, x < 120 ? 14 : -14)), path('M106 180Q120 190 134 180', null, line, 2.8),
    eye(s, 90, 120, ['#2a1f52', '#6a5ac0', '#ffc2d8'], line, -1, { w: 31, h: 36 }), eye(s, 150, 120, ['#2a1f52', '#6a5ac0', '#ffc2d8'], line, 1, { w: 31, h: 36 }), oval(74, 146, 11, 5.5, '#ff8fa0', null, 0, 0, ' opacity=".6"'), oval(166, 146, 11, 5.5, '#ff8fa0', null, 0, 0, ' opacity=".6"'),
    path(brush([[100, 58, 16], [104, 78, 14], [98, 96, 1]]), '#4a4880', line, 2.4), path(brush([[122, 54, 18], [122, 78, 15], [126, 100, 1]]), '#4a4880', line, 2.4), path(brush([[140, 58, 14], [140, 76, 12], [146, 92, 1]]), '#4a4880', line, 2.4), flower(74, 78, 17, ['#e8b44a', '#fff6dc', '#ffffff', '#a87a3a'], '#ffcf5a', 6), leaf(60, 90, 18, 7, 238, ['#4f8f4a', '#8fcf6a', '#dcf7a8', '#3a5a34']),
    path('M78 200Q120 224 162 200L166 212Q120 238 74 212Z', s.lin(['#e8554e', '#a82a44']), '#5a1626', 2.6), path('M106 218C106 206 134 206 134 218L138 234H102Z', s.lin([GOLD[2], GOLD[1]]), GOLD[0], 2.4), dot(120, 236, 4, GOLD[0]), path('M112 216Q114 212 120 212', null, '#fff', 2.2),
  ]);
}

export const avatars = { 'avatar-mathematics': mathematician, 'avatar-thermodynamics': firekeeper, 'avatar-fluid-mechanics': navigator, 'avatar-chemistry': alchemist, 'avatar-electricity': stormcaller, 'avatar-mechanics': machinist, 'avatar-tarsier': tarsier, 'avatar-eagle': eagle, 'avatar-carabao': carabao };
