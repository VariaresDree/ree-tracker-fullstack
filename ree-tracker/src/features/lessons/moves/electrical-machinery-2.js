// The moving drawings of Library › Lessons › Electrical Machinery 2 (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const WS = (120 * Math.PI) / 2;
const RX = Math.hypot(0.3, 0.9);
/** The lesson's 4-pole motor: R₁ = 0.3 Ω, X = 0.9 Ω, at line voltage V and rotor resistance R2. */
export const torqueAt = (s, { V, R2 }) => (s === 0 ? 0 : (V * V * (R2 / s)) / (WS * ((0.3 + R2 / s) ** 2 + 0.81)));
export const peakOf = ({ V, R2 }) => ({ slip: R2 / RX, torque: (V * V) / (2 * WS * (0.3 + RX)) });
export const slipTorque = {
  controls: [
    { id: 'R2', label: 'Rotor resistance R₂', min: 0.1, max: 0.9, step: 0.05, start: 0.25, unit: 'Ω' },
    { id: 'V', label: 'Line voltage', min: 230, max: 460, step: 23, start: 460, unit: 'V' },
  ],
  at: (v) => ({
    series: [
      { f: (n) => torqueAt(1 - n / 1800, v), label: 'R₂' },
      { f: (n) => torqueAt(1 - n / 1800, { ...v, R2: 2 * v.R2 }), label: '2R₂', dashed: true },
    ],
    marks: [{ y: peakOf(v).torque, label: `T max ${num(peakOf(v).torque, 0)} N·m` }],
  }),
  read: (v) => [['Peak torque', `${num(peakOf(v).torque, 0)} N·m`], ['Peak at', `${num(1800 * (1 - peakOf(v).slip), 0)} rpm`], ['Starting torque', `${num(torqueAt(1, v), 0)} N·m`]],
  tasks: [
    { ask: 'Get nearly the whole peak torque at standstill, at full voltage.', done: (v) => v.V === 460 && torqueAt(1, v) > 0.98 * peakOf(v).torque, why: 'More rotor resistance slides the peak toward standstill without lowering it. A wound-rotor motor does this with outside resistors, then cuts them out.' },
    { ask: 'Drop the voltage to 70% and look at the peak.', done: ({ V }) => V === 322, why: 'Torque goes as the square of the voltage: 0.7 × 0.7 leaves 49%. The speed of the peak doesn’t change, since voltage isn’t in the slip formula.' },
  ],
};

/** Per phase V = 2400 V, Xs = 5 Ω: the most power, in MW, at excitation E. */
export const pullOut = (E) => (3 * E * 2400) / 5 / 1e6;
export const powerAngle = {
  controls: [
    { id: 'd', label: 'Power angle δ', min: 0, max: 170, step: 5, start: 25, unit: '°' },
    { id: 'E', label: 'Excitation voltage E', min: 2000, max: 3600, step: 100, start: 2800, unit: 'V' },
  ],
  at: ({ d, E }) => ({
    y: [0, Math.max(4.6, 1.14 * pullOut(E))],
    series: [{ f: (x) => pullOut(E) * Math.sin((x * Math.PI) / 180), label: 'P', area: true }],
    marks: [{ at: [d, pullOut(E) * Math.sin((d * Math.PI) / 180)], label: `δ = ${d}°` }, { y: pullOut(E), label: 'pull-out' }],
  }),
  read: ({ d, E }) => [['Power', `${num(pullOut(E) * Math.sin((d * Math.PI) / 180))} MW`], ['Pull-out power', `${num(pullOut(E))} MW`], ['Of the pull-out', `${num(100 * Math.sin((d * Math.PI) / 180), 0)}%`]],
  tasks: [
    { ask: 'Load the machine to exactly half its pull-out power.', done: ({ d }) => d === 30, why: 'sin 30° = 0.5. Machines are run near here so that a sudden load has room to swing.' },
    { ask: 'Push the angle past 90°.', done: ({ d }) => d > 90, why: 'More angle now gives less power, so the rotor has nothing to hold it and slips out of step. Everything past 90° is unstable.' },
  ],
};
