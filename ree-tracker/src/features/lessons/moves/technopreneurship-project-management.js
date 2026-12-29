// The moving drawing of Library › Lessons › Technopreneurship and Project Management (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { count, peso } from '../figures/moving';

export const unitsToEven = ({ p, v, fc }) => fc / (p - v);
export const breakEven = {
  controls: [
    { id: 'p', label: 'Price', min: 35, max: 80, step: 5, start: 50, show: peso },
    { id: 'v', label: 'Cost to make one', min: 10, max: 30, step: 5, start: 30, show: peso },
    { id: 'fc', label: 'Fixed cost a month', min: 100000, max: 400000, step: 50000, start: 200000, show: peso },
  ],
  at: (now) => {
    const units = unitsToEven(now);
    return {
      y: [0, Math.max(1000000, 20000 * now.p)],
      series: [
        { f: (q) => now.p * q, label: 'revenue', colour: colourOf(0) },
        { f: (q) => now.fc + now.v * q, label: 'total cost', dashed: true, colour: colourOf(1) },
      ],
      marks: units <= 20000 ? [{ x: units, label: 'break-even' }] : [],
    };
  },
  read: (now) => [['Break-even', `${count(Math.ceil(unitsToEven(now) - 1e-9))} units`], ['Each sale adds', peso(now.p - now.v)], ['Profit at 15,000', peso(15000 * (now.p - now.v) - now.fc).replace('₱-', '−₱')]],
  tasks: [
    { ask: 'Bring the break-even point down to 5,000 units.', done: (now) => unitsToEven(now) === 5000, why: 'Break-even is the fixed cost over what each sale adds. A higher price, a cheaper product or a leaner office all work.' },
    { ask: 'Cut only the price, to ₱40.', done: ({ p, v, fc }) => p === 40 && v === 30 && fc === 200000, why: 'A price cut of a fifth halves what each sale adds, so it takes twice the units, 20,000, to stand still.' },
  ],
};
