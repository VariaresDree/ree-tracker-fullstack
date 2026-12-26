// src/features/lessons/figures/Pascal.jsx
//
// Pascal's triangle to row 8, with one row lit, one number in it picked, and the two
// above that make it.
//
//   { type: 'pascal', alt, n: 6, r: 2 }        // the number is C(6, 2); r counts from 0
import { INK, INK_TEXT, MUTED, SIGNAL, TEXT } from './figureMath';
import { Svg, Text } from './kit';
import { choose } from './moving';

const ROWS = 9;
const DX = 36;
const DY = 27;
const W = ROWS * DX + 24;

export default function Pascal({ alt, n, r }) {
  const at = (row, k) => [W / 2 + (k - row / 2) * DX, 18 + row * DY];
  const parents = [[n - 1, r - 1], [n - 1, r]].filter(([row, k]) => row >= 0 && k >= 0 && k <= row);
  const [px, py] = at(n, r);
  return (
    <Svg alt={alt} width={W} height={ROWS * DY + 12}>
      <rect x={at(n, 0)[0] - 17} y={18 + n * DY - 12} width={n * DX + 34} height={24} rx={12} fill={INK} fillOpacity="0.12" stroke={INK} strokeWidth="1.25" />
      {parents.map(([row, k]) => {
        const [x, y] = at(row, k);
        return (
          <g key={k}>
            <line x1={x} y1={y + 11} x2={px + (x - px) * 0.42} y2={py - 11} stroke={SIGNAL} strokeWidth="1.75" />
            <circle cx={x} cy={y} r="12.5" fill="none" stroke={SIGNAL} strokeWidth="1.5" strokeDasharray="3 2.5" />
          </g>
        );
      })}
      <circle cx={px} cy={py} r="13" fill={SIGNAL} fillOpacity="0.25" stroke={SIGNAL} strokeWidth="2" />
      {Array.from({ length: ROWS }, (_, row) => Array.from({ length: row + 1 }, (_, k) => {
        const [x, y] = at(row, k);
        const lit = row === n;
        return <Text key={`${row},${k}`} x={x} y={y + 0.5} size={12} colour={lit ? TEXT : MUTED} weight={lit ? 700 : 400}>{String(choose(row, k))}</Text>;
      }))}
      {/* Beside its row while there is room; the lowest rows reach the edge. */}
      {n < 6 && <Text x={8} y={18 + n * DY} anchor="start" size={11} colour={INK_TEXT} weight={700}>{`n = ${n}`}</Text>}
    </Svg>
  );
}
