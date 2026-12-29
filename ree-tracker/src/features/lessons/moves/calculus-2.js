// The moving drawing of Library › Lessons › Calculus 2 (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num, spread } from '../figures/moving';

export const underSquare = {
  controls: [{ id: 'b', label: 'Upper limit b', min: 0.5, max: 3, step: 0.1, start: 3 }],
  at: ({ b }) => ({
    series: [
      { f: (x) => x * x, colour: colourOf(0) },
      { points: spread(0, b, 60).map((x) => [x, x * x]), area: true, colour: colourOf(0) },
    ],
    marks: [{ y: (b * b) / 3 }, { x: b, label: `b = ${num(b)}` }],
  }),
  read: ({ b }) => [['Area from 0 to b', num(b ** 3 / 3, 3)], ['Average height', num((b * b) / 3, 3)], ['Height at b', num(b * b)]],
  tasks: [
    { ask: 'Make the area exactly one third.', done: ({ b }) => b === 1, why: 'The integral of x² is x³/3, so from 0 to 1 it is 1/3: a third of the 1 by 1 square around it, as it is for any b.' },
    { ask: 'Halve the limit, from 3 to 1.5.', done: ({ b }) => b === 1.5, why: 'The area falls to an eighth, from 9 to 1.125, because it goes as the cube of b. Half the width isn’t half the area.' },
  ],
};
