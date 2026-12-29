// The moving drawing of Library › Lessons › Numerical Methods and Analysis (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num, spread } from '../figures/moving';

const f = (x) => 1 / (1 + x * x);
export const trapezoids = (n) => spread(0, 1, n).reduce((sum, x, i) => sum + f(x) * (i === 0 || i === n ? 0.5 : 1), 0) / n;
/** Simpson's rule, for an even n. */
export const simpson = (n) => spread(0, 1, n).reduce((sum, x, i) => sum + f(x) * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2), 0) / (3 * n);
export const strips = {
  controls: [{ id: 'n', label: 'Number of strips', min: 1, max: 12, step: 1, start: 4 }],
  at: ({ n }) => ({
    series: [
      { f, colour: colourOf(0) },
      { points: spread(0, 1, n).map((x) => [x, f(x)]), area: true, dashed: true, colour: colourOf(1) },
    ],
    marks: spread(0, 1, n).slice(1, -1).map((x) => ({ x })),
  }),
  read: ({ n }) => [['Trapezoids', num(trapezoids(n), 6)], ['Short of π/4 by', num(Math.PI / 4 - trapezoids(n), 6)], ['Simpson’s rule', n % 2 ? 'needs an even number' : num(simpson(n), 6)]],
  tasks: [
    { ask: 'Bring the trapezoids within 0.001 of π/4.', done: ({ n }) => Math.PI / 4 - trapezoids(n) < 0.001, why: 'Seven strips do it. Simpson’s rule was closer than that with only four, because it bends its tops into parabolas.' },
    { ask: 'Double the strips from 4 to 8, and compare the error.', done: ({ n }) => n === 8, why: 'It falls from 0.0026 to 0.00065, a quarter. The trapezoidal error goes as the square of the strip width.' },
  ],
};
