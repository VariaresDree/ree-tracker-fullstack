// The moving drawing of Library › Lessons › Electromagnetism (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const K = 8.988e9;
/** Newtons between q1 and q2 (µC) at d metres. */
export const coulomb = ({ q1, q2, d }) => (K * q1 * q2 * 1e-12) / (d * d);
export const twoCharges = {
  controls: [
    { id: 'd', label: 'Distance apart', min: 0.1, max: 1, step: 0.05, start: 0.3, unit: 'm' },
    { id: 'q1', label: 'First charge', min: 1, max: 8, step: 1, start: 2, unit: 'µC' },
    { id: 'q2', label: 'Second charge', min: 1, max: 8, step: 1, start: 3, unit: 'µC' },
  ],
  at: (v) => {
    const F = coulomb(v);
    return {
      y: [0, Math.max(6, 1.2 * F)],
      series: [{ f: (d) => coulomb({ ...v, d }), label: 'F' }],
      marks: [{ at: [v.d, F], label: `${num(F, 3)} N at ${num(v.d)} m` }],
    };
  },
  read: (v) => [['Force on each', `${num(coulomb(v), 3)} N`], ['Field at the second', `${num((K * v.q1 * 1e-6) / (v.d * v.d) / 1000, 0)} kV/m`]],
  tasks: [
    { ask: 'With 2 µC and 3 µC, halve the distance to 0.15 m.', done: ({ q1, q2, d }) => q1 === 2 && q2 === 3 && d === 0.15, why: 'Half the distance, four times the force: 2.4 N. The square is on the distance, not on the charges.' },
    { ask: 'Move them to 0.6 m and get the 0.6 N back.', done: ({ q1, q2, d }) => d === 0.6 && q1 * q2 === 24, why: 'Twice as far needs four times the product of the charges: 24 instead of 6. It doesn’t matter how the product is shared.' },
  ],
};
