// The moving drawings of Library › Lessons › Electric Circuits 2 (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const deg = (rad) => (rad * 180) / Math.PI;
const factor = (P, Q) => {
  const pf = P / Math.hypot(P, Q);
  return Math.abs(Q) < 0.01 * P ? '1' : `${num(pf)} ${Q > 0 ? 'lagging' : 'leading'}`;
};

export const powerTriangle = {
  controls: [
    { id: 'P', label: 'Real power P', min: 1, max: 10, step: 1, start: 4, unit: 'kW' },
    { id: 'Q', label: 'Reactive power Q', min: -8, max: 8, step: 1, start: 3, show: (q) => (q === 0 ? 'none' : `${Math.abs(q)} kvar ${q > 0 ? 'lagging' : 'leading'}`) },
  ],
  at: ({ P, Q }) => {
    const angle = deg(Math.atan2(Q, P));
    return {
      vectors: [
        { name: 'P', mag: P, angle: 0, label: Q === 0 ? 'P = S' : 'P' },
        { mag: Math.abs(Q), angle: Q < 0 ? -90 : 90, from: 'P', label: Q === 0 ? '' : 'Q' },
        { mag: Math.hypot(P, Q), angle, label: Q === 0 ? '' : 'S', colour: 2 },
      ],
      arcs: Q === 0 ? [] : [{ from: 0, to: angle, label: 'θ', r: 40 }],
    };
  },
  read: ({ P, Q }) => [['Apparent power S', `${num(Math.hypot(P, Q))} kVA`], ['Power factor', factor(P, Q)], ['Angle θ', `${num(deg(Math.atan2(Q, P)), 1)}°`]],
  tasks: [
    { ask: 'Keep the kVA the same size, but make the load lead.', done: ({ P, Q }) => P === 4 && Q === -3, why: 'A capacitive load turns the triangle upside down. S is still 5 kVA and the power factor still 0.8, only now leading.' },
    { ask: 'Bring the power factor to 1.', done: ({ Q }) => Q === 0, why: 'With no reactive power, every volt-ampere does work: S equals P, and the line carries the least current for that load.' },
  ],
};

/** 100 kW at an old power factor, with a bank of QC kvar across it. */
export const corrected = ({ pf, QC }) => {
  const Q1 = 100 * Math.tan(Math.acos(pf));
  return { Q1, Q2: Q1 - QC, S1: 100 / pf, S2: Math.hypot(100, Q1 - QC) };
};
export const capacitorBank = {
  controls: [
    { id: 'pf', label: 'Old power factor', min: 0.6, max: 0.9, step: 0.05, start: 0.7 },
    { id: 'QC', label: 'Capacitor bank', min: 0, max: 140, step: 1, start: 69, unit: 'kvar' },
  ],
  at: (v) => {
    const { Q1, Q2, S1, S2 } = corrected(v);
    return {
      vectors: [
        { name: 'P', mag: 100, angle: 0, label: 'P' },
        { name: 'Q1', mag: Q1, angle: 90, from: 'P', label: 'Q_1' },
        { mag: v.QC, angle: -90, from: 'Q1', label: v.QC ? 'Q_C' : '', dashed: true, colour: 3 },
        { mag: S1, angle: deg(Math.acos(v.pf)), label: 'S_1', colour: 1 },
        { mag: S2, angle: deg(Math.atan2(Q2, 100)), label: 'S_2', colour: 2 },
      ],
    };
  },
  read: (v) => {
    const { Q2, S1, S2 } = corrected(v);
    return [['New power factor', factor(100, Q2)], ['kvar left on the line', num(Q2, 0)], ['Line current', `${num((100 * S2) / S1, 0)}% of before`]];
  },
  tasks: [
    { ask: 'Take it all the way to a power factor of 1.', done: (v) => Math.abs(corrected(v).Q2) < 0.6, why: 'The bank then supplies every kvar the load asks for. From 0.95 to 1 costs almost half as many kvar again, for only 5% less current.' },
    { ask: 'Now go too far: 0.95 again, but leading.', done: (v) => corrected(v).Q2 < 0 && Math.abs(100 / corrected(v).S2 - 0.95) < 0.003, why: 'The line carries the same current as at 0.95 lagging, from a bank twice the size. Too much capacitance is as bad as too little.' },
  ],
};

/** 10 V on R (Ω), 0.1 H and C (µF) in series. */
export const tuned = ({ R, C }) => {
  const w0 = 1 / Math.sqrt(0.1 * C * 1e-6);
  return { w0, peak: 10 / R, band: R / 0.1, Q: (w0 * 0.1) / R };
};
export const resonance = {
  controls: [
    { id: 'R', label: 'Resistance', min: 5, max: 50, step: 5, start: 10, unit: 'Ω' },
    { id: 'C', label: 'Capacitance', min: 6, max: 18, step: 1, start: 10, unit: 'µF' },
  ],
  at: ({ R, C }) => {
    const { w0, peak } = tuned({ R, C });
    return {
      y: [0, 1.15 * Math.max(1, peak)],
      series: [{ f: (w) => 10 / Math.hypot(R, 0.1 * w - 1e6 / (C * w)), label: 'I', area: true }],
      marks: [{ at: [w0, peak], label: `${num(peak)} A at ${num(w0, 0)} rad/s` }, { y: peak * Math.SQRT1_2, label: 'half power' }],
    };
  },
  read: (v) => {
    const { w0, band, Q } = tuned(v);
    return [['Resonance ω₀', `${num(w0, 0)} rad/s`], ['Bandwidth R/L', `${num(band, 0)} rad/s`], ['Quality factor Q', num(Q, 1)]];
  },
  tasks: [
    { ask: 'Make the peak twice as sharp: a Q of 20.', done: (v) => Math.abs(tuned(v).Q - 20) < 0.05, why: 'Half the resistance halves the bandwidth and doubles the peak current. Resonance itself doesn’t move: R isn’t in ω₀.' },
    { ask: 'Move resonance above 1200 rad/s.', done: (v) => tuned(v).w0 > 1200, why: 'ω₀ = 1/√(LC), so a smaller capacitor tunes it higher. A quarter of the capacitance would double it.' },
  ],
};
