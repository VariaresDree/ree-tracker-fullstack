// The moving drawing of Library › Lessons › Mathematics in the Modern World (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

const CORNERS = [[0, 0], [4, 0], [4, 3], [2, 6], [0, 6]];
/** The most profit at p for each x and q for each y, and the corners that give it. */
export const bestCorners = ({ p, q }) => {
  const profit = Math.max(...CORNERS.map(([x, y]) => p * x + q * y));
  return { profit, at: CORNERS.filter(([x, y]) => p * x + q * y === profit) };
};
export const planning = {
  controls: [
    { id: 'p', label: 'Profit on each x', min: 1, max: 9, step: 1, start: 3 },
    { id: 'q', label: 'Profit on each y', min: 1, max: 9, step: 1, start: 5 },
  ],
  at: (v) => {
    const { profit, at } = bestCorners(v);
    return {
      series: [
        { points: [[0, 6], [2, 6], [4, 3], [4, 0]], area: true, colour: colourOf(0) },
        { points: [[0, 9], [6, 0]], colour: colourOf(2) },
        { f: (x) => (profit - v.p * x) / v.q, dashed: true, colour: colourOf(1) },
      ],
      marks: at.map((c) => ({ at: c })),
    };
  },
  read: (v) => {
    const { profit, at } = bestCorners(v);
    return [['Best at', at.map(([x, y]) => `(${x}, ${y})`).join(' and ')], ['Profit there', num(profit)]];
  },
  tasks: [
    { ask: 'Change the profits until (4, 3) is the best plan on its own.', done: (v) => bestCorners(v).at.length === 1 && bestCorners(v).at[0][0] === 4 && bestCorners(v).at[0][1] === 3, why: 'x now earns enough, against y, to tilt the dashed line past the slanted edge. The best plan jumps from corner to corner, never to the middle.' },
    { ask: 'Make two corners tie.', done: (v) => bestCorners(v).at.length === 2, why: 'At 3 to 2 the profit line lies along the edge 3x + 2y = 18, and every point on that edge earns the same.' },
  ],
};
