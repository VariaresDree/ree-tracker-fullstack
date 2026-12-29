// The moving drawing of Library › Lessons › Solid Geometry (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

/** A closed can of V cm³ with radius r. */
export const canOf = ({ r, V }) => {
  const h = V / (Math.PI * r * r);
  return { h, area: 2 * Math.PI * r * r + (2 * V) / r, best: Math.cbrt(V / (2 * Math.PI)) };
};
export const can = {
  controls: [
    { id: 'r', label: 'Radius', min: 2, max: 12, step: 0.1, start: 4, unit: 'cm' },
    { id: 'V', label: 'It holds', min: 250, max: 2000, step: 250, start: 1000, unit: 'mL' },
  ],
  at: (v) => ({
    y: [0, Math.max(1400, 1.05 * canOf({ ...v, r: 2 }).area)],
    series: [{ f: (r) => canOf({ ...v, r }).area, colour: colourOf(0) }],
    marks: [{ x: canOf(v).best, label: 'h = 2r' }, { at: [v.r, canOf(v).area] }],
  }),
  read: (v) => {
    const { h, area, best } = canOf(v);
    return [['Height', `${num(h, 1)} cm`], ['Metal needed', `${num(area, 0)} cm²`], ['Over the least', `${num(100 * (area / canOf({ ...v, r: best }).area - 1), 1)}%`]];
  },
  tasks: [
    { ask: 'Use the least metal for 1 litre.', done: ({ r, V }) => V === 1000 && r === 5.4, why: 'The height then equals the diameter. It is true for any volume, so only the proportion has to be remembered.' },
    { ask: 'Make the 1 litre can twice as tall as it is wide.', done: (v) => v.V === 1000 && Math.abs(canOf(v).h / (2 * v.r) - 2) < 0.05, why: 'It needs only 5% more metal, since the curve is flat near its lowest point. That leaves makers free to choose a can that fits the hand.' },
  ],
};
