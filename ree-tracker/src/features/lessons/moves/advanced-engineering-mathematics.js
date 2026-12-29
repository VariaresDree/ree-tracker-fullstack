// The moving drawing of Library › Lessons › Advanced Engineering Mathematics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

/** The ±1 square wave's odd harmonics added up to the one numbered `top`. */
export const sumTo = (t, top) => {
  let s = 0;
  for (let k = 1; k <= top; k += 2) s += Math.sin(k * t) / k;
  return (4 / Math.PI) * s;
};
const highest = (top) => Math.max(...Array.from({ length: 1501 }, (_, i) => sumTo((i * Math.PI) / 3000, top)));
export const squareWave = {
  controls: [{ id: 'top', label: 'Add harmonics up to number', min: 1, max: 25, step: 2, start: 9 }],
  at: ({ top }) => ({
    series: [
      { points: [[0, 1], [Math.PI, 1], [Math.PI, -1], [2 * Math.PI, -1]], dashed: true, colour: colourOf(1) },
      { f: (t) => sumTo(t, 1), colour: colourOf(2) },
      { f: (t) => sumTo(t, top), colour: colourOf(0) },
    ],
  }),
  read: ({ top }) => [['Sine waves added', String((top + 1) / 2)], ['Middle of the top', num(sumTo(Math.PI / 2, top), 3)], ['Highest point', num(highest(top), 3)]],
  tasks: [
    { ask: 'Bring the middle of the flat top within 3% of 1.', done: ({ top }) => Math.abs(sumTo(Math.PI / 2, top) - 1) < 0.03, why: 'It takes 11 sine waves. The coefficients fall only as 1/n, the mark of a wave that jumps, so the sum closes in slowly.' },
    { ask: 'Add all 13, and watch the spike beside each jump.', done: ({ top }) => top === 25, why: 'It gets narrower but no shorter: about 9% of the jump, however many you add. That is the Gibbs phenomenon.' },
  ],
};
