// The moving drawing of Library › Lessons › Electrical System and Illumination Design (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

/** Volts lost by x metres out: 20 A at 30 m, 15 A at 60 m and `far` at 100 m, on k mΩ/m out and back. */
export const dropAt = ({ k, far }, x) => (k / 1000) * (20 * Math.min(x, 30) + 15 * Math.min(x, 60) + far * Math.min(x, 100));
const LIMIT = 6.9;
export const feederDrop = {
  controls: [
    { id: 'k', label: 'Wire, out and back', min: 1, max: 6, step: 0.5, start: 4, unit: 'mΩ/m' },
    { id: 'far', label: 'Load at the far end', min: 0, max: 20, step: 1, start: 10, unit: 'A' },
  ],
  at: (v) => ({
    y: [0, Math.max(12, 1.15 * dropAt(v, 100))],
    series: [{ f: (x) => dropAt(v, x), label: 'drop', area: true }],
    marks: [{ y: LIMIT, label: '3% = 6.9 V' }],
  }),
  read: (v) => {
    const past = Array.from({ length: 101 }, (_, m) => m).find((m) => dropAt(v, m) > LIMIT);
    return [['Drop at the far end', `${num(dropAt(v, 100))} V`], ['Of 230 V', `${num(dropAt(v, 100) / 2.3)}%`], ['Passes 3% at', past === undefined ? 'nowhere' : `${past} m`]];
  },
  tasks: [
    { ask: 'Keep 10 A at the far end, and pick a wire that stays within 3%.', done: (v) => v.far === 10 && dropAt(v, 100) <= LIMIT, why: 'The wire’s resistance is the one thing that lowers the drop everywhere at once. On a long run, drop picks the wire size, not ampacity.' },
    { ask: 'With the 4 mΩ/m wire, switch the far load off.', done: (v) => v.k === 4 && v.far === 0, why: 'The drop falls from 10 V to 6 V. The far 10 A cost as much as 33 A would at 30 m: distance counts as much as current.' },
  ],
};
