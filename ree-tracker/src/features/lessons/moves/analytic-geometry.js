// The moving drawing of Library › Lessons › Analytic Geometry (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num, spread } from '../figures/moving';

const fociOf = ({ a, b }) => Math.sqrt(a * a - b * b);
export const eccentricity = (v) => fociOf(v) / v.a;
export const ellipse = {
  controls: [
    { id: 'u', label: 'Where P sits, across', min: -1, max: 1, step: 0.1, start: 0.6, show: (u) => `${num(100 * u, 0)}% of a` },
    { id: 'a', label: 'Half the long axis, a', min: 4, max: 5.5, step: 0.5, start: 5 },
    { id: 'b', label: 'Half the short axis, b', min: 1, max: 4, step: 0.5, start: 3 },
  ],
  at: (v) => {
    const c = fociOf(v);
    return {
      series: [
        { points: spread(0, 2 * Math.PI, 120).map((t) => [v.a * Math.cos(t), v.b * Math.sin(t)]), label: 'ellipse', colour: colourOf(0) },
        { points: [[-c, 0], [v.a * v.u, v.b * Math.sqrt(1 - v.u * v.u)], [c, 0]], label: 'to the foci', dashed: true, colour: colourOf(1) },
      ],
    };
  },
  read: (v) => {
    const reach = eccentricity(v) * v.a * v.u;
    return [['To the two foci', `${num(v.a + reach)} and ${num(v.a - reach)}`], ['They add to', num(2 * v.a)], ['Foci at', `±${num(fociOf(v))}`], ['Eccentricity', num(eccentricity(v), 3)]];
  },
  tasks: [
    { ask: 'Make it a circle.', done: ({ a, b }) => a === b, why: 'The foci meet at the centre and the eccentricity is 0. A circle is an ellipse with a = b.' },
    { ask: 'Flatten it until the eccentricity passes 0.95.', done: (v) => eccentricity(v) > 0.95, why: 'The foci run out toward the ends. Yet the two dashed lengths still add to 2a wherever P sits: that sum is what makes it an ellipse.' },
  ],
};
