// The plate a title sits on, 360 by 60: its metal says how hard the title was. Only the ends
// are ornate, since the app stretches the middle to the words (features/people/titlePlate.css
// cuts it 58 in from each side).
import { at, brush, dot, f, gem, group, leaf, path, range, shard, sheet, spark, star4 } from './kit.mjs';

const W = 360; const H = 60; const GOLD = ['#8a4b1c', '#e8a53a', '#ffe7a6'];
// line, dark, mid, light, then the inside, top to bottom
const INKS = {
  copper: ['#4a1f14', '#a9552f', '#dd8c58', '#ffd9b8', '#6a3324', '#3f1c18'], silver: ['#232c42', '#7f8fae', '#c3cfe4', '#ffffff', '#46557a', '#252f4c'], gold: ['#5a2f0c', '#c87f20', '#f8c554', '#fff3c2', '#7a4a16', '#46260c'],
  superconductor: ['#1c1250', '#6a4df0', '#a98bff', '#f6e6ff', '#3f2f9a', '#1f1658'], jade: ['#0d3a38', '#1f9488', '#7be0c8', '#f0fff8', '#1f5f5a', '#0f3634'], rose: ['#4a123a', '#c0407a', '#ff9fc0', '#fff0f6', '#7a2458', '#42122f'],
  road: ['#2a1c50', '#8a6ad0', '#ffd98a', '#fffbe6', '#4a3a8a', '#261c54'],
};
/** One end's ornament, about its middle at 0 0, pointing left. `k` is -1 for the right one. */
const ENDS = {
  copper: (s, [line, dark, mid, light]) => [path('M-20 0L-6 -14H14V14H-6Z', s.lin([light, mid, dark]), line, 2.4), dot(0, 0, 6, s.rad([light, dark], 0.4, 0.35, 0.8), line, 2), path('M-3 -2L3 2', null, line, 1.7)],
  silver: (s, [line, dark, mid, light]) => [...range(2).map((i) => path(brush([[6, -8 + i * 8, 5], [-10, -14 + i * 12, 8], [-24, -18 + i * 16, 0.5]]), s.lin([light, mid, dark]), line, 1.9)), path('M-16 0L-2 -15L14 -13V13L-2 15Z', s.lin([light, mid, dark]), line, 2.4), path(star4(0, 0, 10, 0.44), '#fff', line, 1.7)],
  gold: (s, [line, dark, mid, light]) => [...range(3).map((i) => path(brush([[6, -10 + i * 9, 5], [-12, -19 + i * 15, 9], [-29, -23 + i * 21, 0.5]]), s.lin(i % 2 ? [mid, dark] : [light, mid, dark]), line, 1.9)), path('M-17 0L-2 -17L14 -14V14L-2 17Z', s.lin([light, mid, dark]), line, 2.4), gem(0, 0, 10, ['#b8284a', '#ff6f8a', '#ffe0e8', line], [line, mid, light])],
  superconductor: (s, [line, dark, mid, light]) => [...[[-64, 27], [-90, 30], [-116, 27], [-38, 20], [-142, 20]].map(([a, l]) => shard(...at(2, 0, 8, a), l, l * 0.42, a, ['#4a5cf0', '#8fd0ff', '#f2fbff', line])), path('M-15 0L0 -18L15 -14V14L0 18Z', s.lin([light, mid, dark]), line, 2.4), gem(1, 0, 11, ['#c23f9a', '#ff9fe0', '#fff0fa', line], [line, mid, light])],
  jade: (s, [line, dark, mid, light]) => [path('M-28 9Q-32 -2 -21 -3Q-19 -14 -8 -10Q0 -18 10 -11V12Q-10 17 -28 9Z', s.lin(['#ffffff', '#c8f4e6', mid]), line, 2.2), path('M-20 4Q-16 -2 -10 1M-6 -4Q0 -9 5 -4', null, dark, 1.7, ' opacity=".7"'), path(star4(2, 1, 12, 0.44), GOLD[2], GOLD[0], 2)],
  rose: (s, [line, dark, mid, light]) => [...[-150, -122, -90, -58, -30].map((a) => leaf(...at(2, 0, 7, a), 21, 9, a, [dark, mid, light, line])), dot(2, 0, 11, s.lin([light, mid, dark]), line, 2.2), path(star4(2, 0, 9, 0.44), GOLD[2], GOLD[0], 1.6)],
  road: (s, [line, , mid, light]) => [...[-128, -52].map((a) => leaf(...at(2, 4, 8, a), 24, 9, a, ['#3f9a5a', '#8fdc8a', '#f0ffc0', '#1b5a3a'])), path('M-11 16V-4Q-11 -20 2 -20T15 -4V16Z', s.lin([light, mid, GOLD[1]]), line, 2.4), path('M-11 -5Q-10 -20 2 -20T15 -5Z', s.lin(['#b8a0ff', '#6a4df0']), line, 1.9), path(star4(2, 5, 8.4, 0.44), '#fff', line, 1.6)],
};
const plate = (id) => () => {
  const s = sheet(W, H, `${id} title plate`); const inks = INKS[id]; const [line, dark, mid, light, top, foot] = inks;
  const body = (i) => `M${22 + i} ${8 + i}H${W - 22 - i}L${W - 8 - i} 30L${W - 22 - i} ${52 - i}H${22 + i}L${8 + i} 30Z`;
  const art = s.done([
    path(body(0), s.lin([light, mid, dark]), line, 2.4), path(body(4.4), s.lin([top, foot]), line, 1.7), path(`M30 15.6H${W - 30}`, null, light, 1.3, ' opacity=".45"'), path(`M30 45H${W - 30}`, null, mid, 1.3, ' opacity=".4"'),
    ...[1, -1].map((k) => group(ENDS[id](s, inks), `transform="translate(${k > 0 ? 31 : W - 31} 30) scale(${f(k * 1)} 1)"`)), id === 'gold' || id === 'superconductor' || id === 'road' ? [[50, 9, 4.4], [W - 50, 51, 4.4]].map((d) => spark(...d, '#fff')) : '',
  ]);
  return art.replace('<svg ', `<svg width="${W}" height="${H}" `); // a border image is cut in the picture's own pixels
};
export const plates = Object.fromEntries(Object.keys(INKS).map((id) => [id, plate(id)]));
