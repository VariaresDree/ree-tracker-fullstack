// The moving drawing of Library › Lessons › Calculus 1 (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

export const boxVolume = (x, S) => x * (S - 2 * x) ** 2;
export const openBox = {
  controls: [
    { id: 'x', label: 'Corner cut x', min: 0.5, max: 5.5, step: 0.5, start: 1, unit: 'cm' },
    { id: 'S', label: 'Side of the sheet', min: 12, max: 24, step: 3, start: 12, unit: 'cm' },
  ],
  at: ({ x, S }) => ({
    x: [0, S / 2],
    y: [0, (1.1 * 2 * S ** 3) / 27],
    series: [{ f: (t) => boxVolume(t, S), colour: colourOf(0) }],
    marks: [{ at: [x, boxVolume(x, S)] }],
  }),
  read: ({ x, S }) => [['Volume', `${num(boxVolume(x, S))} cm³`], ['Base', `${num(S - 2 * x)} by ${num(S - 2 * x)} cm`], ['Slope dV/dx', num((S - 2 * x) * (S - 6 * x))]],
  tasks: [
    { ask: 'From the 12 cm sheet, make the largest box.', done: ({ x, S }) => S === 12 && x === 2, why: '128 cm³, where the slope is 0. A smaller cut makes a wide tray, a larger one a narrow chimney.' },
    { ask: 'Now the largest from a 24 cm sheet.', done: ({ x, S }) => S === 24 && x === 4, why: 'A cut of 4 cm: always one sixth of the side. Twice the sheet gives eight times the box.' },
  ],
};
