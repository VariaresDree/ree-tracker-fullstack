// src/features/lessons/figures/Lever.jsx
//
// A lever on its fulcrum with a force down at each end: it leans to the side with the
// larger moment.
//
//   { type: 'lever', alt, length: 2, pivot: 0.5, left: 300, right: 100 }    // m from the left end, N
import { GUIDE, INK, INK_TEXT, SIGNAL, SIGNAL_TEXT, TEXT } from './figureMath';
import { Arrow, Svg, Text } from './kit';
import { leanOf, num } from './moving';

const W = 340;
const X0 = 40;
const L = 260;
const Y = 96;

export default function Lever({ alt, length, pivot, left, right }) {
  const px = X0 + (pivot / length) * L;
  const lean = leanOf({ length, pivot, left, right });
  const rad = (lean * Math.PI) / 180;
  const end = (x) => [px + (x - px) * Math.cos(rad), Y + (x - px) * Math.sin(rad)];
  const [lx, ly] = end(X0);
  const [rx, ry] = end(X0 + L);
  // The arrows grow with their force, the larger of the two at full length.
  const size = (f) => 16 + 28 * (f / Math.max(left, right, 1));
  return (
    <Svg alt={alt} width={W} height={196}>
      <polygon points={`${px},${Y + 4} ${px - 17},${Y + 38} ${px + 17},${Y + 38}`} fill={GUIDE} fillOpacity="0.25" stroke={GUIDE} strokeWidth="1.5" strokeLinejoin="round" />
      <line x1={24} x2={W - 24} y1={Y + 38} y2={Y + 38} stroke={GUIDE} strokeWidth="1.5" />
      <line x1={lx} y1={ly} x2={rx} y2={ry} stroke={TEXT} strokeWidth="6" strokeLinecap="round" />
      <Arrow x1={lx} y1={ly - size(left) - 5} x2={lx} y2={ly - 5} width={3} head={10} />
      <Arrow x1={rx} y1={ry - size(right) - 5} x2={rx} y2={ry - 5} colour={SIGNAL} width={3} head={10} />
      <Text x={lx} y={ly - size(left) - 15} size={13} colour={INK_TEXT} weight={700}>{`${num(left)} N`}</Text>
      <Text x={rx} y={ry - size(right) - 15} size={13} colour={SIGNAL_TEXT} weight={700}>{`${num(right)} N`}</Text>
      <g stroke={GUIDE} strokeWidth="1.25">
        <line x1={X0} x2={px} y1={Y + 62} y2={Y + 62} stroke={INK} />
        <line x1={px} x2={X0 + L} y1={Y + 62} y2={Y + 62} stroke={SIGNAL} />
        {[X0, px, X0 + L].map((x, i) => <line key={i} x1={x} x2={x} y1={Y + 56} y2={Y + 68} />)}
      </g>
      <Text x={(X0 + px) / 2} y={Y + 80} size={12}>{`${num(pivot)} m`}</Text>
      <Text x={(px + X0 + L) / 2} y={Y + 80} size={12}>{`${num(length - pivot)} m`}</Text>
    </Svg>
  );
}
