// Pictures to choose from, 240 across and shown in a circle: six young engineers, one for
// each field, and three small companions. All drawn for this app.
import { at, brush, curve, dice, dot, f, flower, gem, glow, group, leaf, move, oval, path, poly, range, sheet, spark, star4 } from './kit.mjs';

export const GOLD = ['#8a4b1c', '#e8a53a', '#ffe7a6'];
export const SKIN = { fair: ['#fff0e2', '#ffd9c2', '#f0a790', '#8a4636'], warm: ['#ffe0c0', '#f8c096', '#d98a66', '#7a3a2a'], brown: ['#eeb58a', '#d79266', '#ac6544', '#5a2a20'] };

/** A large eye: lash, iris lit from below, two lights. `side` is -1 for the left one. */
export function eye(s, x, y, [dark, mid, light], line, side, { w = 27, h = 31, tilt = 0 } = {}) {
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
export const fringe = (left, right, top, locks) => {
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

export function person(s, { skin, line, hair, back, front, eyes, brow = 0, mouth, clothes, under = '', over = '', shineAt = 72, shineInk, lash, blush = '#ff8f8f', eyeSize, lean = 0 }) {
  const leans = (body) => (lean ? [group(body, `transform="rotate(${lean} 120 190)"`)] : body);
  const [light, mid, dark, edge] = SKIN[skin]; const face = s.span([light, light, mid], 100, 80, 140, 182); const locks = s.span(hair, 120, 30, 120, 168);
  const ear = (x, k) => [oval(x, 136, 9, 12, mid, edge, 2), path(`M${x + k * 3} 130q${-k * 5} 5 ${-k * 1} 11`, null, dark, 1.6)];
  return [
    leans(back(s)), path('M106 168V196Q120 206 134 196V168Z', dark, edge, 2), clothes(s), path('M107 172Q120 192 133 172L134 188Q120 200 106 188Z', dark), leans([ear(70, -1), ear(170, 1), path(FACE, face, edge, 2.4),
    s.clip(`<path d="${FACE}"/>`)([group(path(front, dark, null, 0, ' opacity=".5"'), 'transform="translate(2 8)"'), oval(86, 156, 13, 6.5, blush, null, 0, 0, ' opacity=".38"'), oval(154, 156, 13, 6.5, blush, null, 0, 0, ' opacity=".38"')]),
    path('M81 153l-3 5M87 154l-3 5M153 154l-3 5M159 153l-3 5', null, blush, 1.5, ' opacity=".8"'),
    eye(s, 95, 137, eyes, lash || line, -1, eyeSize), eye(s, 145, 137, eyes, lash || line, 1, eyeSize), path('M119 154.6q1.6 1.6 3 0.2', null, dark, 1.8), mouth(edge),
    under, path(front, locks, line, 2.6), shine(s, front, shineAt, shineInk || hair[0], line), path(brush([[84, 112 - brow, 1], [94, 107 - brow * 0.4, 3.4], [105, 110 + brow, 1.6]]), line, null, 0, ' opacity=".8"'), path(brush([[156, 112 - brow, 1], [146, 107 - brow * 0.4, 3.4], [135, 110 + brow, 1.6]]), line, null, 0, ' opacity=".8"'), over]),
  ];
}
export const SMILE = (edge) => path('M112 165Q120 172 128 165', null, edge, 2.2);
export const OPEN = (edge) => [path('M111 163Q120 165 129 163Q128 175 120 175.4Q112 175 111 163Z', '#a8324a', edge, 2), path('M115 171.6Q120 168.6 125 171.6Q123 175 120 175Q117 175 115 171.6Z', '#ff9aa0')];
export const GRIN = (edge) => [path('M109 163.6Q122 168 131 161.4Q129 172.6 120 173Q112 172.6 109 163.6Z', '#fff', edge, 2), path('M129.6 160l3.4-1.6', null, edge, 2)];
export const CAT = (edge) => path('M110 164Q115 169.6 120 164.6Q125 169.6 130 164', null, edge, 2.2);
export const tuft = (pts, fill, line, w = 2.4) => path(brush(pts), fill, line, w);
export const backdrop = (s, stops, body) => [path('M0 0H240V240H0Z', s.lin(stops)), body];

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

// ---------- four more people ----------
/** Trigonometry in the field: a teal hijab and a compass pin. */
function surveyor() {
  const s = sheet(240, 240, 'Surveyor'); const line = '#14444e'; const hair = ['#c8fff0', '#4fc4b8', '#1f7f8c'];
  // The hood, with an opening for the face (wound the other way, so it stays open).
  const front = 'M50 132C44 60 82 32 120 32S196 60 190 132C192 172 170 200 120 206C70 200 48 172 50 132ZM120 72C90 72 79 94 79 122C79 150 96 170 120 175C144 170 161 150 161 122C161 94 150 72 120 72Z';
  const fold = (pts, o = 0.5) => path(curve(pts), null, line, 1.8, ` opacity="${o}"`);
  return s.done([backdrop(s, ['#ffe9b8', '#ffc4a0', '#7fc4b8'], [dot(184, 60, 30, '#fffbe0', null, 0, ' opacity=".9"'), path('M-6 176L44 96L88 156L132 84L186 160L214 126L250 176V240H-6Z', '#4fa69c'), path('M44 96L88 156L132 84L186 160L214 126M44 96L132 84L214 126M88 156L186 160', null, '#fff6d8', 1.8, ' opacity=".8"'), ...[[44, 96], [132, 84], [214, 126], [88, 156], [186, 160]].map(([x, y]) => dot(x, y, 4, '#fff', line, 1.8)), path('M0 196Q60 176 120 192T240 186V240H0Z', '#2f8078')]),
  person(s, { skin: 'brown', line, hair, front, eyes: ['#0f3f4a', '#2f9ab0', '#c8fff0'], mouth: SMILE, shineAt: 56, brow: 1,
    back: () => path('M50 132C44 60 82 32 120 32S196 60 190 132C194 184 182 214 170 236H70C58 214 46 184 50 132Z', hair[2], line, 2.6),
    clothes: () => [path('M46 244C48 210 76 196 104 192H136C164 196 192 210 194 244Z', s.lin(['#ffe0a8', '#e8a55a']), line, 2.6), path('M66 214L78 244M174 214L162 244', null, '#a8642a', 2.4)],
    over: [path('M66 176C84 204 156 204 174 176C184 200 176 222 150 230C120 238 84 232 70 214C62 202 62 188 66 176Z', s.lin([hair[1], hair[2]]), line, 2.6), fold([[78, 194], [112, 212], [158, 196]]), fold([[86, 210], [116, 222], [148, 214]]), fold([[64, 96], [58, 128], [66, 164]], 0.4), fold([[176, 96], [182, 128], [174, 164]], 0.4), path(curve([[74, 74], [94, 52], [118, 46]]), null, '#fff', 4, ' opacity=".6"'),
      move(154, 214, 0, 1, [dot(0, 0, 13, s.lin([GOLD[2], GOLD[1]]), GOLD[0], 2.2), dot(0, 0, 8.6, '#eafffb', GOLD[0], 1.6), move(0, 0, 38, 1, [path('M0 -7.6L2.6 0H-2.6Z', '#e8455e'), path('M0 7.6L2.6 0H-2.6Z', '#33506a')])])] }),
  ]);
}

/** Programming and numerical methods: headphones, a hood and too little sleep. */
function programmer() {
  const s = sheet(240, 240, 'Programmer'); const line = '#141c3a'; const hair = ['#8a9ac8', '#3f4a7a', '#232a52'];
  const front = fringe([62, 132], [178, 132], 44, [[[176, 148], [162, 106]], [[150, 132], [146, 98]], [[134, 118], [122, 96]], [[104, 134], [100, 98]], [[86, 122], [78, 104]], [[62, 150], [62, 132]]]);
  const roll = dice(29); const glyphs = range(9).flatMap((c) => range(7).map((r) => (roll() > 0.35 ? path(`M${c * 28 + 8} ${r * 34 + 18}h${f(5 + roll() * 13)}`, null, ['#5ff0c0', '#8fb8ff', '#ffe08a'][Math.floor(roll() * 3)], 4, ` opacity="${f(0.25 + roll() * 0.5)}"`) : '')));
  return s.done([backdrop(s, ['#0f1a3a', '#1c3a5e', '#2f8a8a'], [glyphs, dot(120, 128, 96, s.rad([['#5ff0c0', 0, 0.35], ['#5ff0c0', 1, 0]]))]),
  person(s, { skin: 'warm', line, hair, front, eyes: ['#123a4a', '#2fb89a', '#d6fff0'], mouth: CAT, shineAt: 80, shineInk: '#b8c8f0', brow: 2,
    back: () => [path('M46 188C40 120 60 92 120 92S200 120 194 188L186 226H54Z', s.lin(['#5f6fe0', '#33408f']), line, 2.6), path('M60 122C52 62 86 42 120 42S188 62 180 122L176 160H64Z', hair[2], line, 2.6), ...[[92, 50, 74, 26, 20], [124, 44, 122, 16, 20], [152, 52, 172, 30, 20]].map(([x, y, u, v, w]) => tuft([[x, y, w], [(x + u) / 2, (y + v) / 2, w * 0.7], [u, v, 1]], hair[1], line))],
    clothes: () => [path('M48 244C50 210 78 198 104 194H136C162 198 190 210 192 244Z', s.lin(['#6f80f0', '#3a479f']), line, 2.6), path('M78 200C92 224 148 224 162 200L170 212C152 240 88 240 70 212Z', s.lin(['#8f9cff', '#4a58b8']), line, 2.4), path('M104 224V240M136 224V240', null, '#fff', 3), dot(104, 242, 3, '#ffe08a'), dot(136, 242, 3, '#ffe08a')],
    over: [path('M56 126C48 52 82 26 120 26S192 52 184 126', null, line, 13), path('M56 126C48 52 82 26 120 26S192 52 184 126', null, '#ff9f5a', 8), path('M66 74C76 48 96 34 118 33', null, '#ffe0b0', 3), ...[[58, 134, 1], [182, 134, -1]].map(([x, y, k]) => [path(`M${x - 12} ${y - 20}Q${x - 14} ${y - 26} ${x - 6} ${y - 26}H${x + 6}Q${x + 14} ${y - 26} ${x + 12} ${y - 20}V${y + 20}Q${x + 14} ${y + 26} ${x + 6} ${y + 26}H${x - 6}Q${x - 14} ${y + 26} ${x - 12} ${y + 20}Z`, s.lin(['#ffb87a', '#d9603a']), line, 2.6), path(`M${x - k * 4} ${y - 14}V${y + 8}`, null, '#fff2d8', 3, ' opacity=".8"')]), path('M62 158Q70 178 98 170', null, line, 5), path('M62 158Q70 178 98 170', null, '#ff9f5a', 2.4), dot(100, 169.6, 4.6, '#ff9f5a', line, 2)] }),
  ]);
}

/** Someone who has marked a great many papers: a silver bun held by a pencil. */
function professor() {
  const s = sheet(240, 240, 'Professor'); const line = '#3a2f4e'; const hair = ['#ffffff', '#d4d2e4', '#9a94b8'];
  const front = fringe([62, 126], [178, 126], 46, [[[180, 140], [168, 104]], [[150, 106], [132, 84]], [[96, 112], [82, 104]], [[60, 140], [62, 126]]]);
  const roll = dice(37); const shelf = (y) => { let x = -4; const out = []; while (x < 240) { const w = 9 + roll() * 9; const h = 34 + roll() * 16; out.push(path(`M${f(x)} ${y}v${f(-h)}h${f(w)}v${f(h)}z`, ['#b8485a', '#d98a4a', '#4a7a9a', '#6a5a9a', '#5a9a7a'][Math.floor(roll() * 5)], '#4a2a2a', 1.4), path(`M${f(x + 2)} ${f(y - h + 8)}h${f(w - 4)}`, null, '#ffe7a6', 1.6)); x += w + 0.6; } return [out, path(`M-2 ${y}H242V${y + 8}H-2Z`, '#8a5534', '#4a2a2a', 1.8)]; };
  return s.done([backdrop(s, ['#ffdfa8', '#d99a5a', '#8a5534'], [shelf(66), shelf(134), shelf(202), dot(120, 120, 120, s.rad([['#fff3c8', 0, 0.6], ['#fff3c8', 1, 0]]))]),
  person(s, { skin: 'warm', line, hair, front, eyes: ['#3a2a5a', '#7a6ac0', '#ffe0c8'], mouth: SMILE, shineAt: 72, shineInk: '#ffffff', eyeSize: { w: 25, h: 26 },
    back: () => [dot(120, 34, 26, s.rad([hair[0], hair[1], hair[2]], 0.4, 0.3, 0.85), line, 2.6), path(curve([[104, 24], [118, 18], [134, 28], [128, 44], [112, 44]]), null, line, 1.6, ' opacity=".5"'), move(120, 34, 62, 1, [path('M-3.6 -44H3.6V34L0 44L-3.6 34Z', s.lin(['#ffd75a', '#e89a2c'], 90), '#7a4312', 2.2), path('M-3.6 -44H3.6V-36H-3.6Z', '#ff8fa0', '#7a4312', 1.8), path('M-1.4 38L0 44L1.4 38Z', '#33233a')]), path('M58 124C50 62 84 42 120 42S190 62 182 124L178 158H62Z', hair[2], line, 2.6)],
    clothes: () => [path('M48 244C50 210 78 198 104 194H136C162 198 190 210 192 244Z', s.lin(['#8a5ac0', '#54307f']), line, 2.6), path('M100 192L84 210L108 244H132L156 210L140 192L120 212Z', '#fff7ea', line, 2.4), path('M90 206L108 244M150 206L132 244', null, '#d9b8f5', 3), gem(120, 218, 9, ['#1f9488', '#7be0c8', '#f0fff8', line], [line, GOLD[1], GOLD[2]])],
    over: [...[95, 145].map((x) => [path(`M${x - 21} 128Q${x - 22} 120 ${x - 14} 120H${x + 14}Q${x + 22} 120 ${x + 21} 128Q${x + 20} 154 ${x} 156Q${x - 20} 154 ${x - 21} 128Z`, '#fff', '#8a3a4a', 3.6, ' fill-opacity=".16"'), path(`M${x - 13} 128l7 -5`, null, '#fff', 2.6, ' opacity=".9"')]), path('M116 128Q120 124 124 128', null, '#8a3a4a', 3.4), path('M82 170q4 4 9 5M158 170q-4 4 -9 5', null, '#c98a6a', 1.8)] }),
  ]);
}

/** Up the pole before the storm is over: a helmet with its lamp lit. */
function lineworker() {
  const s = sheet(240, 240, 'Lineworker'); const line = '#3f2214'; const hair = ['#a8764a', '#5f3a22', '#3a2214'];
  const front = fringe([64, 128], [176, 128], 60, [[[176, 146], [164, 106]], [[148, 122], [138, 98]], [[122, 118], [112, 96]], [[92, 122], [82, 104]], [[64, 146], [64, 128]]]);
  return s.done([backdrop(s, ['#33306f', '#c0567a', '#ffb45a'], [dot(120, 190, 90, s.rad([['#fff0a8', 0, 0.9], ['#ffb45a', 1, 0]])), ...[[34, 1], [206, 1]].map(([x]) => path(`M${x} 240V70M${x - 26} 92H${x + 26}M${x - 20} 118H${x + 20}`, null, '#2a1f4a', 6)), ...[92, 118].map((y) => path(`M-10 ${y + 8}Q34 ${y + 22} 60 ${y}M8 ${y}Q120 ${y + 44} 232 ${y}`, null, '#2a1f4a', 2.2)), ...[[70, 34, 5], [168, 26, 6], [120, 14, 4]].map((d) => spark(...d, '#ffe7a6'))]),
  person(s, { skin: 'brown', line, hair, front, eyes: ['#4a2410', '#c0702a', '#ffe08a'], mouth: GRIN, shineAt: 84, brow: -3,
    back: () => [path('M60 122C54 70 86 50 120 50S186 70 180 122L178 168Q160 172 150 160H90Q80 172 62 168Z', hair[2], line, 2.6), tuft([[66, 150, 20], [56, 176, 18], [62, 204, 1]], hair[1], line), tuft([[174, 150, 20], [184, 176, 18], [178, 204, 1]], hair[1], line)],
    clothes: () => [path('M48 244C50 210 78 198 104 194H136C162 198 190 210 192 244Z', s.lin(['#4a6ab8', '#2a3a78']), line, 2.6), path('M72 206L92 199L100 244H74ZM168 206L148 199L140 244H166Z', s.lin(['#ffd75a', '#f08a2c']), line, 2.4), path('M76 224H98M142 224H164', null, '#fff', 5), path('M104 194L120 210L136 194L142 202L126 218H114L98 202Z', '#7f9ae8', line, 2.2)],
    over: [path('M52 100C50 44 82 18 120 18S190 44 188 100Z', s.lin(['#fff0a0', '#ffc93c', '#e8902a']), line, 3), path('M104 20Q108 60 106 96M136 20Q132 60 134 96', null, line, 2, ' opacity=".45"'), path('M44 98Q120 78 196 98Q202 112 192 114Q120 92 48 114Q38 112 44 98Z', s.lin(['#ffe07a', '#e8902a']), line, 2.8), path('M66 78C68 52 82 36 98 30', null, '#fff', 5, ' opacity=".85"'), glow(s, 120, 62, 40, '#fffbe0', 0.95), dot(120, 62, 15, '#4a4a6a', line, 2.6), dot(120, 62, 10, s.rad(['#ffffff', '#fff6b0', '#ffd75a']), line, 1.8), path('M62 116Q66 172 104 182M178 116Q174 172 136 182', null, '#33233a', 4)] }),
  ]);
}

// ---------- five more companions ----------
/** A pawikan hatchling, on its way down the beach. */
function pawikan() {
  const s = sheet(240, 240, 'Pawikan hatchling'); const line = '#1d4a4a'; const skin = s.span(['#c9f7bd', '#5cc795'], 120, 60, 120, 200);
  return s.done([backdrop(s, ['#8fe6ff', '#4fb8ee', '#2f7fd0'], [path('M0 150Q40 134 80 148T160 146T240 140V240H0Z', '#2a6fc0'), path('M0 150Q40 134 80 148T160 146T240 140', null, '#fff', 4), path('M0 206Q80 184 160 200T240 194V240H0Z', '#ffe0a8'), path('M0 206Q80 184 160 200T240 194', null, '#fffbe6', 5), ...[[30, 50, 8], [206, 40, 10], [196, 96, 5], [36, 108, 5]].map(([x, y, r]) => [dot(x, y, r, '#fff', '#fff', 1.6, ' fill-opacity=".25"'), dot(x - r * 0.35, y - r * 0.35, r * 0.24, '#fff')])]),
    ...[-1, 1].map((k) => path(`M${120 + k * 56} 176Q${120 + k * 104} 162 ${120 + k * 112} 204Q${120 + k * 88} 220 ${120 + k * 54} 208Z`, skin, line, 3)), path('M48 206C44 150 78 124 120 124S196 150 192 206Q120 234 48 206Z', s.lin(['#ffe7a0', '#f2a944', '#c96a34']), '#6a2e24', 3.2), path('M120 126V222M84 138L96 176L70 214M156 138L144 176L170 214M96 176H144', null, '#9a4a2b', 2.6), path('M62 176Q68 148 94 138', null, '#fff8d8', 4), 
    path('M120 38C164 38 184 70 182 104C180 142 152 160 120 160S60 142 58 104C56 70 76 38 120 38Z', skin, line, 3), path('M96 48Q100 62 92 72M120 42V62M144 48Q140 62 148 72M106 78Q120 72 134 78', null, '#3aa67a', 3), eye(s, 90, 106, ['#0f3a5a', '#2f8ad0', '#c8fff0'], line, -1, { w: 34, h: 40 }), eye(s, 150, 106, ['#0f3a5a', '#2f8ad0', '#c8fff0'], line, 1, { w: 34, h: 40 }), path('M112 132Q120 139 128 132', null, line, 2.8), dot(114, 122, 1.8, line), dot(126, 122, 1.8, line), oval(70, 132, 11, 6, '#ff9f9a', null, 0, 0, ' opacity=".7"'), oval(170, 132, 11, 6, '#ff9f9a', null, 0, 0, ' opacity=".7"'), path(curve([[76, 68], [90, 52], [110, 46]]), null, '#fff', 4, ' opacity=".7"'),
  ]);
}

/** A butanding: spots like a night sky, and no hurry at all. */
function butanding() {
  const s = sheet(240, 240, 'Butanding'); const line = '#152a5a'; const roll = dice(61); const body = s.span(['#7fa0f0', '#3a55b0', '#2a3a86'], 120, 40, 120, 190);
  const head = 'M22 122C24 66 66 44 120 44S216 66 218 122C218 164 176 186 120 186S22 164 22 122Z';
  return s.done([backdrop(s, ['#5fd0f5', '#2a80d0', '#163a86'], [path('M60 0L20 240H70L96 0ZM150 0L140 240H190L176 0Z', '#fff', null, 0, ' opacity=".12"'), ...[[34, 40, 8], [208, 54, 10], [186, 24, 5], [24, 84, 4], [218, 96, 4]].map(([x, y, r]) => [dot(x, y, r, '#fff', '#fff', 1.6, ' fill-opacity=".22"'), dot(x - r * 0.35, y - r * 0.35, r * 0.24, '#fff')])]),
    path('M120 40Q124 10 148 6Q144 30 150 48Z', body, line, 3), ...[-1, 1].map((k) => path(`M${120 + k * 70} 160Q${120 + k * 118} 176 ${120 + k * 116} 218Q${120 + k * 78} 214 ${120 + k * 52} 184Z`, body, line, 3)), path('M56 170C60 210 84 244 120 244S180 210 184 170Z', '#eaf4ff', line, 3), path(head, body, line, 3.2), s.clip(`<path d="${head}"/>`)([path('M10 144Q120 112 230 144V200H10Z', '#eaf4ff'), ...range(40).map(() => { const [x, y] = [24 + roll() * 192, 46 + roll() * 66]; return dot(x, y, 2 + roll() * 2.6, '#dff0ff', null, 0, ' opacity=".85"'); })]), path('M10 144', null), path('M46 146Q120 124 194 146Q190 170 120 172T46 146Z', '#7a2f5a', line, 2.8), path('M58 152Q120 138 182 152Q176 164 120 165T58 152Z', '#ff9fb0'),
    ...[[54, 122, -1], [186, 122, 1]].map(([x, y, k]) => [dot(x, y, 13, '#fff', line, 2.6), dot(x + k * -1.5, y + 1, 9, '#152a5a'), dot(x - 4, y - 4, 3.4, '#fff'), dot(x + 3, y + 4, 1.6, '#8fd8ff')]), oval(78, 134, 10, 5, '#ff9fb0', null, 0, 0, ' opacity=".7"'), oval(162, 134, 10, 5, '#ff9fb0', null, 0, 0, ' opacity=".7"'), path(curve([[46, 88], [70, 66], [104, 56]]), null, '#fff', 4.4, ' opacity=".6"'),
  ]);
}

/** A street cat who adopted the workshop. */
function puspin() {
  const s = sheet(240, 240, 'Workshop cat'); const line = '#4a2a1c'; const fur = s.span(['#ffd9a0', '#f0a050'], 120, 50, 120, 200); const ear = (k) => { const m = (v) => 120 + k * v; return [path(`M${m(26)} 62L${m(70)} 12Q${m(82)} 50 ${m(72)} 96Z`, fur, line, 3), path(`M${m(42)} 62L${m(66)} 32Q${m(70)} 56 ${m(66)} 82Z`, '#ff9fa8')]; };
  return s.done([backdrop(s, ['#8fd8c8', '#d6f0b8', '#fff0c0'], [path(poly(range(44).map((i) => at(52, 74, i % 4 < 2 ? 46 : 37, i * 8.18))), '#fff', null, 0, ' opacity=".45"'), dot(52, 74, 16, '#a8e0c8'), path(poly(range(36).map((i) => at(206, 128, i % 4 < 2 ? 34 : 27, i * 10))), '#fff', null, 0, ' opacity=".4"'), dot(206, 128, 11, '#d6f0b8')]),
    path('M62 244C58 196 86 178 120 178S182 196 178 244Z', fur, line, 3), path('M96 244C94 212 106 196 120 196S146 212 144 244Z', '#fff6e4'), ear(-1), ear(1), path('M120 46C168 46 190 80 188 116C186 156 156 176 120 176S54 156 52 116C50 80 72 46 120 46Z', fur, line, 3), path('M120 48L112 78L120 72L128 78ZM96 52L94 74M144 52L146 74M54 108L76 112M56 126L76 124M186 108L164 112M184 126L164 124', '#c9682a', '#c9682a', 5), path('M86 146Q104 126 120 138Q136 126 154 146Q152 172 120 174T86 146Z', '#fff6e4'),
    eye(s, 90, 116, ['#1f4a2a', '#5fc05a', '#f0ffb0'], line, -1, { w: 32, h: 36 }), eye(s, 150, 116, ['#1f4a2a', '#5fc05a', '#f0ffb0'], line, 1, { w: 32, h: 36 }), path('M112 140H128L120 149Z', '#ff8f9a', line, 2), path('M120 149V154M120 154Q111 163 103 156M120 154Q129 163 137 156', null, line, 2.8), path('M78 146L46 140M78 154L48 158M162 146L194 140M162 154L192 158', null, line, 1.8),
    path('M52 84Q120 50 188 84L186 96Q120 64 54 96Z', '#5a4a7a', line, 2.4), ...[[90, 72, -12], [150, 72, 12]].map(([x, y, t]) => move(x, y, t, 1, [oval(0, 0, 23, 15.6, s.lin([GOLD[2], GOLD[1], '#b8682a']), line, 2.6), oval(0, 0, 17, 10.4, s.lin(['#c8f6ff', '#4fb0e0', '#2a5aa8']), line, 2), path('M-10 -2Q-6 -7 1 -7', null, '#fff', 2.4)])), path('M78 186Q120 212 162 186L166 200Q120 226 74 200Z', s.lin(['#5f9af0', '#2a4ac0']), '#15286a', 2.6), dot(120, 212, 9, s.lin([GOLD[2], GOLD[1]]), GOLD[0], 2.2), path('M112 212H128', null, GOLD[0], 1.8),
  ]);
}

/** An aspin on his first day at the substation. */
function aspin() {
  const s = sheet(240, 240, 'Site dog'); const line = '#4a2c20'; const coat = s.span(['#e8b888', '#b87848'], 120, 60, 120, 200);
  const ear = (k) => { const m = (v) => 120 + k * v; return path(`M${m(56)} 76C${m(84)} 60 ${m(104)} 78 ${m(102)} 112C${m(100)} 138 ${m(84)} 146 ${m(74)} 134C${m(68)} 118 ${m(64)} 104 ${m(54)} 96Z`, s.lin(['#a8683c', '#7a4628']), line, 3); };
  return s.done([backdrop(s, ['#7fd0ff', '#c8ecff', '#fff3c8'], [path('M0 190L40 150H90L120 176L160 140H210L240 172V240H0Z', '#9fd0a8'), ...[[28, 0.8], [212, 0.9]].map(([x, k]) => move(x, 176, 0, k * 1.6, path('M-9 0L-3 -44L-2 -62H2L3 -44L9 0M-7.6 -10H7.6L-5.6 -25H5.6L-3.8 -40H3.8M-15 -44H15L3 -50H-3ZM-12 -54H12L2 -60H-2Z', null, '#5d7fa8', 1.6))), path('M0 204Q80 188 150 202T240 198V240H0Z', '#6fbf7a')]),
    path('M58 244C54 200 84 178 120 178S186 200 182 244Z', coat, line, 3), path('M92 244C90 212 104 196 120 196S150 212 148 244Z', '#fff2dc'), ear(-1), ear(1), path('M120 58C162 58 182 88 178 122C174 160 150 184 120 184S66 160 62 122C58 88 78 58 120 58Z', coat, line, 3), path('M110 60Q106 104 92 130Q88 172 120 182Q152 172 148 130Q134 104 130 60Z', '#fff2dc'), path('M118 176Q112 200 122 204Q132 200 126 176Z', '#ff8f9a', '#a83a4a', 2.2),
    eye(s, 90, 120, ['#3a1f14', '#8a5030', '#ffd9a0'], line, -1, { w: 30, h: 34 }), eye(s, 150, 120, ['#3a1f14', '#8a5030', '#ffd9a0'], line, 1, { w: 30, h: 34 }), path('M106 144Q120 134 134 144Q134 156 120 160Q106 156 106 144Z', '#3a2430', line, 2), oval(114, 144, 4, 2.4, '#fff', null, 0, -14, ' opacity=".9"'), path('M120 160V168M120 168Q108 182 96 172M120 168Q132 182 144 172', null, line, 2.8), oval(72, 146, 10, 5.4, '#ff9f8a', null, 0, 0, ' opacity=".6"'), oval(168, 146, 10, 5.4, '#ff9f8a', null, 0, 0, ' opacity=".6"'),
    path('M62 82C62 34 90 20 120 20S178 34 178 82Z', s.lin(['#ffffff', '#ffd75a', '#f0962c']), line, 3), path('M52 82Q120 62 188 82Q194 94 184 96Q120 78 56 96Q46 94 52 82Z', s.lin(['#ffe07a', '#e8902a']), line, 2.8), path('M108 21V70M132 21V70', null, line, 2, ' opacity=".4"'), path('M72 64Q76 42 92 33', null, '#fff', 4.6, ' opacity=".9"'), path('M122 34L112 52H119L115 66L130 47H122Z', '#e8455e', '#7a1830', 1.6), path('M76 192Q120 216 164 192L167 205Q120 230 73 205Z', s.lin(['#ff7a5a', '#c9303e']), '#6a1a2c', 2.6),
  ]);
}

/** Built from spare parts, and very pleased about it. */
function robot() {
  const s = sheet(240, 240, 'Workbench robot'); const line = '#26305e'; const shell = s.span(['#ffffff', '#cfdcf8', '#8fa4dc'], 80, 50, 160, 190); const gold = s.lin([GOLD[2], GOLD[1], '#c9762b'], 20);
  const lens = (x) => [dot(x, 118, 27, gold, line, 2.8), dot(x, 118, 21, s.rad([['#eafffb', 0], ['#5fe0e8', 0.45], ['#1f6ac0', 1]], 0.45, 0.65, 0.75), line, 2.4), dot(x, 120, 9, '#16285e'), dot(x - 8, 109, 6.4, '#fff'), dot(x + 8, 127, 3, '#fff')];
  return s.done([backdrop(s, ['#3a2a7a', '#8a4fb8', '#ff9fa8'], [path(range(9).map((i) => `M${i * 30} 0V240M0 ${i * 30}H240`).join(''), null, '#fff', 1, ' opacity=".12"'), ...[[34, 52, 8], [206, 40, 7], [214, 150, 5], [22, 140, 5]].map((d) => spark(...d, '#ffe7a6'))]),
    path('M58 244V218Q58 196 82 194H158Q182 196 182 218V244Z', shell, line, 3), path('M94 206H146V244H94Z', '#33408f', line, 2.4), path(curve(range(14).map((i) => [98 + i * 3.4, 226 + 9 * Math.sin(i * 0.96)])), null, '#8ff0d0', 3), path('M106 178H134V198H106Z', '#7a86b8', line, 2.6), path('M106 185H134M106 191H134', null, line, 1.6),
    path('M120 44V22', null, line, 6), path('M120 44V22', null, '#cfdcf8', 2.6), glow(s, 120, 17, 24, '#ffe07a', 0.95), dot(120, 17, 8, s.rad(['#fff', '#ffe07a', '#f0902c'], 0.4, 0.3, 0.8), line, 2.4), ...[[44, -1], [196, 1]].map(([x, k]) => [path(`M${x - 10} 96H${x + 10}V146H${x - 10}Z`, gold, line, 2.8), path(`M${x - 10} 108H${x + 10}M${x - 10} 121H${x + 10}M${x - 10} 134H${x + 10}`, null, line, 1.8), dot(x + k * 12, 121, 5, '#ff8f9a', line, 2)]),
    path('M78 48H162Q188 48 188 76V152Q188 180 162 180H78Q52 180 52 152V76Q52 48 78 48Z', shell, line, 3.2), path('M66 82Q70 60 92 58', null, '#fff', 6), path('M68 90H172Q178 90 178 98V142Q178 150 172 150H68Q62 150 62 142V98Q62 90 68 90Z', '#3f4c94', line, 2.6), lens(92), lens(148), path('M98 164Q120 176 142 164', null, line, 3.6), oval(72, 162, 9, 5, '#ff8f9a', null, 0, 0, ' opacity=".7"'), oval(168, 162, 9, 5, '#ff8f9a', null, 0, 0, ' opacity=".7"'), ...[[64, 62], [176, 62], [64, 168], [176, 168]].map(([x, y]) => dot(x, y, 2.6, '#7a86b8', line, 1.2)), path('M112 60L104 74H112L108 84L122 68H114Z', '#ffc93c', '#7a4312', 1.6),
  ]);
}

export const avatars = { 'mathematics': mathematician, 'thermodynamics': firekeeper, 'fluid-mechanics': navigator, 'chemistry': alchemist, 'electricity': stormcaller, 'mechanics': machinist, 'tarsier': tarsier, 'eagle': eagle, 'carabao': carabao, surveyor, programmer, professor, lineworker, pawikan, butanding, puspin, aspin, robot };
