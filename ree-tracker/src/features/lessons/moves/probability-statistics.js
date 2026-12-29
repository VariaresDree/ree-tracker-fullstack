// The moving drawing of Library › Lessons › Probability and Statistics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num, spread } from '../figures/moving';

const bell = (x, sd) => Math.exp(-(((x - 70) / sd) ** 2) / 2) / (sd * Math.sqrt(2 * Math.PI));
/** The share of a normal curve below z (Abramowitz and Stegun 26.2.17, good to 7 places). */
export const below = (z) => {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - tail : tail;
};
export const shareBetween = ({ lo, hi, sd }) => below((hi - 70) / sd) - below((lo - 70) / sd);
export const scores = {
  controls: [
    { id: 'lo', label: 'From a score of', min: 40, max: 70, step: 1, start: 60 },
    { id: 'hi', label: 'To a score of', min: 70, max: 100, step: 1, start: 85 },
    { id: 'sd', label: 'Standard deviation', min: 5, max: 20, step: 1, start: 10 },
  ],
  at: ({ lo, hi, sd }) => ({
    y: [0, Math.max(0.045, 1.1 * bell(70, sd))],
    series: [
      { f: (x) => bell(x, sd), colour: colourOf(0) },
      { points: spread(lo, hi, 60).map((x) => [x, bell(x, sd)]), area: true, colour: colourOf(0) },
    ],
  }),
  read: (v) => [['Share between them', `${num(100 * shareBetween(v))}%`], ['Lower z', num((v.lo - 70) / v.sd)], ['Upper z', num((v.hi - 70) / v.sd)]],
  tasks: [
    { ask: 'Shade exactly one standard deviation on each side.', done: ({ lo, hi, sd }) => 70 - lo === sd && hi - 70 === sd, why: 'About 68%, whatever the standard deviation is. Only z matters, which is why one table serves every normal curve.' },
    { ask: 'Now two on each side.', done: ({ lo, hi, sd }) => 70 - lo === 2 * sd && hi - 70 === 2 * sd, why: 'About 95.4%. For exactly 95%, tests and confidence intervals use 1.96 instead of 2.' },
  ],
};
