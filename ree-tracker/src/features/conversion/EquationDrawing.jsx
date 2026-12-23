// src/features/conversion/EquationDrawing.jsx
//
// A drawing for the tools where one helps, redrawn as the numbers change. Theme
// colours only; each says in words what it shows.
import { formatNumber } from './calc';

const f = (n) => formatNumber(n, 4).replace('-', '−');
const line = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
const steps = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

function Frame({ label, height = 170, children }) {
  return (
    <svg viewBox={`0 0 320 ${height}`} role="img" aria-label={label} className="w-full max-w-md text-muted2">
      <g fontSize="14" fontWeight="600" fill="none" strokeLinecap="round" strokeLinejoin="round">{children}</g>
    </svg>
  );
}
const Text = ({ x, y, at = 'middle', children }) => <text x={x} y={y} textAnchor={at} fill="var(--text-main)">{children}</text>;

/** A right triangle: across, then up or down to each of `sides`. */
function Triangle({ label, across, sides, names }) {
  const tallest = Math.max(...sides.map((s) => Math.abs(s.size)), 1e-12);
  const k = Math.min(200 / across, 110 / tallest);
  const down = sides[0].size < 0;
  const x0 = 36;
  const y0 = down ? 30 : 140;
  const x1 = x0 + across * k;
  // Two close together would print over each other.
  const labels = sides.map((s) => (down ? Math.max(y0 - s.size * k, y0 + 12) : Math.min(y0 - s.size * k, y0 - 4)) + 4);
  if (labels.length > 1 && labels[0] - labels[1] < 18) labels[0] = labels[1] + 18;
  return (
    <Frame label={label}>
      <path d={`M${x0} ${y0}H${x1}`} stroke="var(--accent-success)" strokeWidth="3" />
      <Text x={(x0 + x1) / 2} y={down ? y0 - 8 : y0 + 20}>{names.across}</Text>
      {sides.map((s, i) => {
        const y1 = y0 - s.size * k;
        return (
          <g key={s.up}>
            <path d={`M${x1} ${y0}V${y1}`} stroke="var(--accent-danger)" strokeWidth="3" />
            <path d={`M${x0} ${y0}L${x1} ${y1}`} stroke="var(--accent)" strokeWidth="3" strokeDasharray={s.dashed ? '4 6' : undefined} />
            <Text x={x1 + 8} y={labels[i]} at="start">{s.up}</Text>
          </g>
        );
      })}
    </Frame>
  );
}

function Response({ values, height }) {
  const { f0, Q, BW } = values;
  const at = (x) => 1 / Math.sqrt(1 + (Q * (x - 1 / x)) ** 2);
  const X = (r) => 30 + ((r - 0.4) / 1.4) * 270;
  const Y = (h) => 130 - h * 100;
  const edge = (sign) => Math.sqrt(1 + 1 / (4 * Q * Q)) + sign / (2 * Q);
  // Evenly along, and closely about the peak, which can be far narrower than a step.
  const sampled = [...steps(90, (t) => 0.4 + 1.4 * t), ...steps(40, (t) => 1 + (6 * t - 3) / Math.max(Q, 5))].filter((r) => r >= 0.4 && r <= 1.8).sort((a, b) => a - b);
  const inside = [edge(-1), edge(1)].map((r) => Math.min(1.8, Math.max(0.4, r)));
  return (
    <Frame label={`${height} against frequency: it peaks at ${f(f0)} hertz and is ${f(BW)} hertz wide at 70.7% of the peak`}>
      <path d="M30 130H300M30 130V22" stroke="currentColor" />
      <path d={line(sampled.map((r) => [X(r), Y(at(r))]))} stroke="var(--accent)" strokeWidth="3" />
      <path d={`M${X(1)} 130V30`} stroke="currentColor" strokeDasharray="3 4" />
      <path d={`M${X(inside[0])} ${Y(Math.SQRT1_2)}H${X(inside[1])}`} stroke="var(--accent-danger)" strokeWidth="3" />
      <Text x={X(1)} y={150}>f₀</Text>
      {inside[1] > 1.5 ? <Text x={X(inside[1]) - 4} y={Y(Math.SQRT1_2) + 20} at="end">BW</Text> : <Text x={X(inside[1]) + 8} y={Y(Math.SQRT1_2) + 5} at="start">BW</Text>}
      <Text x={36} y={18} at="start">{height}</Text>
    </Frame>
  );
}

function PV({ values, n }) {
  const { P1, V1, V2 } = values;
  const p = (v) => P1 * (V1 / v) ** n;
  const most = { v: Math.max(V1, V2) * 1.1, p: Math.max(P1, p(V2)) * 1.1 };
  const at = (v) => [36 + (v / most.v) * 260, 140 - (p(v) / most.p) * 115];
  const curve = steps(50, (t) => at(V1 + (V2 - V1) * t));
  const [a, b] = [at(V1), at(V2)];
  return (
    <Frame label={`Pressure against volume from state 1 to state 2, which has ${V2 < V1 ? 'less' : 'more'} volume. The shaded area under the curve is the work`}>
      <path d={`${line(curve)}L${b[0]} 140L${a[0]} 140Z`} fill="var(--accent)" opacity="0.18" />
      <path d="M36 140H304M36 140V18" stroke="currentColor" />
      <path d={line(curve)} stroke="var(--accent)" strokeWidth="3" />
      <circle cx={a[0]} cy={a[1]} r="5" fill="var(--accent-success)" />
      <circle cx={b[0]} cy={b[1]} r="5" fill="var(--accent-danger)" />
      <Text x={a[0] + 9} y={a[1] - 6} at="start">1</Text>
      <Text x={b[0] + 9} y={b[1] - 6} at="start">2</Text>
      <Text x={22} y={26}>P</Text>
      <Text x={300} y={160}>V</Text>
    </Frame>
  );
}

// Along each beam from 0 to 1: how far it's bent, and its moment, both out of 1.
const BEAMS = {
  midpoint: { bent: (x) => { const s = Math.min(x, 1 - x); return 3 * s - 4 * s ** 3; }, moment: (x) => 2 * Math.min(x, 1 - x) },
  uniform: { bent: (x) => 3.2 * (x - 2 * x ** 3 + x ** 4), moment: (x) => 4 * x * (1 - x), spread: true },
  tip: { bent: (x) => (3 * x ** 2 - x ** 3) / 2, moment: (x) => 1 - x, wall: true },
  shelf: { bent: (x) => (x ** 4 - 4 * x ** 3 + 6 * x ** 2) / 3, moment: (x) => (1 - x) ** 2, wall: true, spread: true },
};

function Beam({ kind, values, outs }) {
  const b = BEAMS[kind];
  const X = (x) => 40 + x * 240;
  const sag = Math.min(26, 5 + (1500 * values.d) / values.L); // drawn far larger than life
  const arrow = (x) => <path key={x} d={`M${X(x)} 18V44M${X(x) - 5} 38L${X(x)} 45L${X(x) + 5} 38`} stroke="var(--accent-danger)" strokeWidth="2" />;
  const loads = b.spread ? steps(8, (t) => t) : [kind === 'midpoint' ? 0.5 : 1];
  const moment = outs.find((o) => o.k === 'M');
  return (
    <Frame height={190} label={`${b.wall ? 'Cantilever' : 'Simply supported'} beam with its ${b.spread ? 'spread load' : 'load'}, how it bends, and its moment, largest ${b.wall ? 'at the wall' : 'in the middle'}`}>
      {loads.map(arrow)}
      {b.spread && <path d={`M${X(0)} 18H${X(1)}`} stroke="var(--accent-danger)" strokeWidth="2" />}
      <path d={`M${X(0)} 50H${X(1)}`} stroke="var(--text-main)" strokeWidth="4" />
      {b.wall
        ? <path d="M40 28V92M40 34L30 44M40 50L30 60M40 66L30 76M40 82L30 92" stroke="currentColor" strokeWidth="2" />
        : <path d={`M${X(0)} 53l-8 14h16ZM${X(1)} 53l-8 14h16Z`} stroke="currentColor" strokeWidth="2" />}
      <path d={line(steps(40, (x) => [X(x), 52 + sag * b.bent(x)]))} stroke="var(--accent)" strokeWidth="2.5" strokeDasharray="5 5" />
      <path d={`${line(steps(40, (x) => [X(x), 170 - 50 * b.moment(x)]))}L${X(1)} 170L${X(0)} 170Z`} fill="var(--accent-success)" fillOpacity="0.2" stroke="var(--accent-success)" strokeWidth="2" />
      <Text x={b.wall ? X(0.32) : X(0.5)} y={b.wall ? 132 : 160} at={b.wall ? 'start' : 'middle'}>{`M ${f(moment.value)} ${moment.unit}`}</Text>
    </Frame>
  );
}

export default function EquationDrawing({ tool, equation, values, outs }) {
  if (tool === 'rlc' && equation.startsWith('series')) {
    const { XL = 0, XC = 0 } = values;
    const X = XL - XC;
    return <Triangle label={`Impedance triangle: R ${f(values.R)}, X ${f(X)}, Z ${f(values.Z)} ohms at ${f(values.th)} degrees`} across={values.R} sides={[{ size: X, up: XL && XC ? 'XL − XC' : XL ? 'XL' : 'XC' }]} names={{ across: 'R' }} />;
  }
  if (tool === 'pfcorrection') {
    const { P, t1, t2, a, b } = values;
    const q = (deg) => P * Math.tan((deg * Math.PI) / 180);
    return <Triangle label={`Power triangle before and after: the angle falls from ${f(t1)} to ${f(t2)} degrees`} across={P} sides={[{ size: -q(t1), up: `pf ${f(a)}`, dashed: true }, { size: -q(t2), up: `pf ${f(b)}` }]} names={{ across: 'P' }} />;
  }
  if (tool === 'resonance' && equation !== 'part') return <Response values={values} height={equation === 'series' ? 'Current' : 'Impedance'} />;
  if (tool === 'gasprocess') return <PV values={values} n={{ polytropic: values.n, isothermal: 1, isobaric: 0 }[equation]} />;
  if (tool === 'beam') return <Beam kind={equation} values={values} outs={outs} />;
  return null;
}
