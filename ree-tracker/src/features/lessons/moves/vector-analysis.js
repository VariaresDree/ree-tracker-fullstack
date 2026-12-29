// The moving drawing of Library › Lessons › Vector Analysis (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const deg = (r) => (r * 180) / Math.PI;
export const dotProduct = {
  controls: [
    { id: 'x', label: 'A, along B', min: -6, max: 6, step: 1, start: 3 },
    { id: 'y', label: 'A, across B', min: 1, max: 6, step: 1, start: 4 },
  ],
  at: ({ x, y }) => ({
    vectors: [
      { name: 'B', mag: 6, angle: 0, label: 'B', colour: 2, labelAt: 'tip' },
      { name: 'A', mag: Math.hypot(x, y), angle: deg(Math.atan2(y, x)), label: 'A', colour: 0, labelAt: 'tip' },
      { mag: y, angle: -90, from: 'A', colour: 1, dashed: true },
    ],
    arcs: [{ from: 0, to: deg(Math.atan2(y, x)), label: 'θ' }],
  }),
  read: ({ x, y }) => [['A · B', num(6 * x)], ['Angle θ', `${num(deg(Math.atan2(y, x)), 1)}°`], ['A reaches along B', num(x)]],
  tasks: [
    { ask: 'Make the dot product zero.', done: ({ x }) => x === 0, why: 'A and B are at right angles. A zero dot product is the quickest test for perpendicular vectors.' },
    { ask: 'Now make it negative.', done: ({ x }) => x < 0, why: 'Past 90° the cosine is negative: A points partly against B. A force like that takes energy away, as friction does.' },
  ],
};
