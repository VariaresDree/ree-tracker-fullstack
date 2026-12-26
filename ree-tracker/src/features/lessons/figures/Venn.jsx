// src/features/lessons/figures/Venn.jsx
//
// Two or three overlapping groups in a box, each region with its count.
//
//   { type: 'venn', alt, sets: ['Physics', 'Chemistry'],
//     counts: { a: 20, b: 15, ab: 10, none: 5 } }           // three: a, b, c, ab, ac, bc, abc, none
import { GUIDE, MUTED, SERIES, textColourOf } from './figureMath';
import { Svg, Text } from './kit';

const W = 320;
const TWO = { height: 200, circles: [[122, 108, 66], [198, 108, 66]], names: [[92, 28], [228, 28]], regions: { a: [90, 108], ab: [160, 108], b: [230, 108] } };
const THREE = {
  height: 262,
  circles: [[124, 104, 62], [196, 104, 62], [160, 164, 62]],
  names: [[72, 34], [248, 34], [160, 240]],
  regions: { a: [98, 88], b: [222, 88], c: [160, 194], ab: [160, 82], ac: [122, 144], bc: [198, 144], abc: [160, 122] },
};

export default function Venn({ alt, sets, counts }) {
  const { height, circles, names, regions } = sets.length === 3 ? THREE : TWO;
  return (
    <Svg alt={alt} width={W} height={height}>
      <rect x="1" y="1" width={W - 2} height={height - 2} rx="8" fill="none" stroke={GUIDE} strokeWidth="1.25" />
      {circles.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={SERIES[i]} fillOpacity="0.14" stroke={SERIES[i]} strokeWidth="2" />)}
      {sets.map((name, i) => <Text key={name} x={names[i][0]} y={names[i][1]} size={12} colour={textColourOf(i)} weight={700}>{name}</Text>)}
      {Object.entries(regions).map(([id, [x, y]]) => <Text key={id} x={x} y={y} size={15} weight={700}>{counts[id]}</Text>)}
      <Text x={W - 12} y={height - 30} anchor="end" size={11} colour={MUTED}>neither</Text>
      <Text x={W - 12} y={height - 14} anchor="end" size={15} weight={700}>{counts.none}</Text>
    </Svg>
  );
}
