// src/features/lessons/figures/Clock.jsx
//
// A clock face with the smaller angle between its hands shaded and named.
//
//   { type: 'clock', alt, hour: 3, minute: 16 }   // minutes may be a fraction
import { GUIDE, INK, SIGNAL, SIGNAL_TEXT, TEXT } from './figureMath';
import { Svg, Text } from './kit';
import { handsAt } from './moving';

const S = 220;
const C = S / 2;
const at = (deg, r) => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)];

export default function Clock({ alt, hour, minute }) {
  const { h, m, angle } = handsAt(hour, minute);
  // From whichever hand the smaller angle starts at, clockwise.
  const from = ((m - h + 360) % 360) <= 180 ? h : m;
  const [ax, ay] = at(from, 44);
  const [bx, by] = at(from + angle, 44);
  const [tx, ty] = at(from + angle / 2, 60);
  const [hx, hy] = at(h, 50);
  const [mx, my] = at(m, 76);
  return (
    <Svg alt={alt} width={S} height={S}>
      <circle cx={C} cy={C} r={100} fill="none" stroke={GUIDE} strokeWidth="1.5" />
      {Array.from({ length: 60 }, (_, i) => {
        const [x1, y1] = at(i * 6, i % 5 ? 96 : 92);
        const [x2, y2] = at(i * 6, 100);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={GUIDE} strokeWidth={i % 5 ? 0.75 : 2} />;
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const [x, y] = at((i + 1) * 30, 81);
        return <Text key={i} x={x} y={y + 0.5} size={12}>{String(i + 1)}</Text>;
      })}
      {angle > 0.5 && (
        <>
          <path d={`M${C},${C}L${ax},${ay}A44,44 0 0 1 ${bx},${by}Z`} fill={SIGNAL} fillOpacity="0.18" stroke={SIGNAL} strokeWidth="1.25" />
          {angle > 24 && <Text x={tx} y={ty} size={12} colour={SIGNAL_TEXT} weight={700}>{`${Math.round(angle)}°`}</Text>}
        </>
      )}
      <line x1={C} y1={C} x2={hx} y2={hy} stroke={TEXT} strokeWidth="5" strokeLinecap="round" />
      <line x1={C} y1={C} x2={mx} y2={my} stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <circle cx={C} cy={C} r={5} fill={TEXT} />
    </Svg>
  );
}
