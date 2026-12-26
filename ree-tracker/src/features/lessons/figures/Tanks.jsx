// src/features/lessons/figures/Tanks.jsx
//
// Tanks of a solution, side by side with signs between them: how full each is, and how
// strong, shown by its depth of colour and said in words.
//
//   { type: 'tanks', alt, full: 60, signs: ['+', '='],
//     tanks: [{ label: 'Start', amount: 30, strength: 20, says: '30 L of 20%' }, …] }
import { GUIDE, INK, MUTED, TEXT } from './figureMath';
import { Svg, Text } from './kit';

const TW = 76;
const TH = 112;
const GAP = 34;
const TOP = 26;

export default function Tanks({ alt, tanks, full, signs = [] }) {
  const width = tanks.length * TW + (tanks.length - 1) * GAP + 28;
  return (
    <Svg alt={alt} width={width} height={TOP + TH + 34}>
      {tanks.map((t, i) => {
        const x = 14 + i * (TW + GAP);
        const h = Math.min(1, Math.max(0, t.amount / full)) * (TH - 6);
        const y = TOP + TH - 2 - h;
        return (
          <g key={t.label}>
            <Text x={x + TW / 2} y={TOP - 14} size={12} weight={600}>{t.label}</Text>
            {h > 0 && (
              <>
                <rect x={x + 2} y={y} width={TW - 4} height={h} rx={Math.min(6, h / 2)} fill={INK} fillOpacity={0.1 + 0.75 * (t.strength / 100)} />
                <path d={`M${x + 3},${y + 1} q9,-4 18,0 t18,0 t18,0 t16,0`} fill="none" stroke={INK} strokeWidth="1.75" />
              </>
            )}
            <path d={`M${x},${TOP} V${TOP + TH - 8} q0,8 8,8 H${x + TW - 8} q8,0 8,-8 V${TOP}`} fill="none" stroke={GUIDE} strokeWidth="2" strokeLinecap="round" />
            <Text x={x + TW / 2} y={TOP + TH + 16} size={12} weight={700}>{t.says}</Text>
            {signs[i] && <Text x={x + TW + GAP / 2} y={TOP + TH / 2} size={20} colour={i < tanks.length - 1 ? TEXT : MUTED} weight={600}>{signs[i]}</Text>}
          </g>
        );
      })}
    </Svg>
  );
}
