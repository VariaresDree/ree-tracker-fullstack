// The moving drawing of Library › Lessons › Engineering Data Analytics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

const bell = (x, mu, sd) => Math.exp(-(((x - mu) / sd) ** 2) / 2) / (sd * Math.sqrt(2 * Math.PI));
export const errorOf = (n) => 40 / Math.sqrt(n);
export const samplingMeans = {
  controls: [{ id: 'n', label: 'Values in each sample', min: 4, max: 144, step: 4, start: 64 }],
  at: ({ n }) => ({
    y: [0, Math.max(0.085, 1.08 * bell(200, 200, errorOf(n)))],
    series: [
      { f: (x) => bell(x, 200, 40), dashed: true, colour: colourOf(1) },
      { f: (x) => bell(x, 200, errorOf(n)), colour: colourOf(0) },
    ],
  }),
  read: ({ n }) => [['Standard error', num(errorOf(n))], ['95% of means lie within', `±${num(1.96 * errorOf(n), 1)}`]],
  tasks: [
    { ask: 'Let the standard error be 10.', done: ({ n }) => n === 16, why: '40/√16 = 10. Samples of 64 are four times as large but only twice as precise.' },
    { ask: 'Bring the standard error down to 4.', done: ({ n }) => n === 100, why: 'From 64 to 100 values, over half as many again, only takes it from 5 to 4. Precision gets dearer the more you have.' },
  ],
};
