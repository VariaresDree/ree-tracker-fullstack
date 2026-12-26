// src/features/lessons/figures/Bars.jsx
//
// Upright bars to compare: ages now and later, a progression's terms, a number split
// into its tens and units.
//
//   { type: 'bars', alt, max: 100,
//     bars: [{ label: 'Son' | ['Son', 'now'], value: 12, top?: '12', colour?: 0 }
//          | { label, parts: [[80, '80'], [3, '3']], top }] }     // bottom part first
import { GUIDE, TEXT, colourOf } from './figureMath';
import { Svg, Text } from './kit';

const H = 170;
const TOP = 24;

export default function Bars({ alt, bars, max }) {
  const wide = bars.length <= 5;
  const slot = wide ? 74 : Math.max(26, 340 / bars.length);
  const w = slot * (wide ? 0.62 : 0.76);
  const lines = Math.max(...bars.map((b) => [b.label].flat().length));
  const width = Math.max(240, slot * bars.length + 24);
  const left = (width - slot * bars.length) / 2;
  const y = (v) => TOP + H - (Math.max(0, v) / max) * H;
  return (
    <Svg alt={alt} width={width} height={TOP + H + 10 + lines * 15}>
      {bars.map((b, i) => {
        const x = left + slot * i + (slot - w) / 2;
        let base = 0;
        const parts = b.parts || [[b.value]];
        const total = parts.reduce((n, [v]) => n + v, 0);
        return (
          <g key={i}>
            {parts.map(([v, text], j) => {
              const y1 = y(base + v);
              const h = y(base) - y1;
              base += v;
              return h > 0 && (
                <g key={j}>
                  <rect x={x} y={y1} width={w} height={h} rx={Math.min(3, h / 2)} fill={colourOf(b.colour ?? j)} fillOpacity={b.parts ? 0.5 - j * 0.12 : 0.45} stroke={colourOf(b.colour ?? j)} strokeWidth="1.5" />
                  {text && h > 15 && <Text x={x + w / 2} y={y1 + h / 2} size={12} weight={700}>{text}</Text>}
                </g>
              );
            })}
            {b.top != null && <Text x={x + w / 2} y={y(total) - 10} size={wide ? 13 : 11} weight={700}>{b.top}</Text>}
            {[b.label].flat().map((t, k) => <Text key={k} x={x + w / 2} y={TOP + H + 13 + k * 15} size={wide ? 12 : 10.5} colour={TEXT} weight={k ? 400 : 600}>{t}</Text>)}
          </g>
        );
      })}
      <line x1={left - 4} x2={width - left + 4} y1={TOP + H} y2={TOP + H} stroke={GUIDE} strokeWidth="1.5" />
    </Svg>
  );
}
