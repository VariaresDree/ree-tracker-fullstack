// The moving drawing of Library › Lessons › Power Plant Engineering (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { count, num, peso } from '../figures/moving';

/** Hours a year at which a base plant (F fixed, ₱3/kWh) and a peaker (₱3000, p/kWh) cost the same. */
export const evenHours = ({ F, p }) => (F - 3000) / (p - 3);
export const baseOrPeaker = {
  controls: [
    { id: 'p', label: 'Peaker’s fuel cost', min: 4, max: 12, step: 1, start: 8, show: (p) => `₱${p} a kWh` },
    { id: 'F', label: 'Base plant’s fixed cost', min: 6000, max: 12000, step: 1000, start: 9000, show: (F) => `${peso(F)} a kW` },
  ],
  at: (v) => {
    const h = evenHours(v);
    return {
      y: [0, Math.max(35000, 3000 + 3000 * v.p)],
      series: [
        { f: (x) => v.F + 3 * x, label: 'base plant' },
        { f: (x) => 3000 + v.p * x, label: 'peaker', dashed: true },
      ],
      marks: h <= 3000 ? [{ at: [h, v.F + 3 * h], label: `${num(h, 0)} h` }] : [],
    };
  },
  read: (v) => [['They cost the same at', `${count(evenHours(v))} h a year`], ['Of the year', `${num(evenHours(v) / 87.6, 0)}%`]],
  tasks: [
    { ask: 'Make the peaker the cheaper one up to exactly 2000 hours.', done: (v) => evenHours(v) === 2000, why: 'The hours are the extra fixed cost over the saving in fuel. Cheaper fuel for the peaker, or a dearer base plant, both stretch them.' },
    { ask: 'Fuel jumps to ₱12, with the base plant at ₱9,000. When is the peaker still worth running?', done: ({ p, F }) => p === 12 && F === 9000, why: 'Only the first 667 hours, 8% of the year. That is why peakers serve just the few highest hours of the load curve.' },
  ],
};
