// The moving drawing of Library › Lessons › Research Methods (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { count, num } from '../figures/moving';

/** Slovin's sample for a population N at a margin of e per cent. */
export const slovinAt = ({ N, e }) => N / (1 + N * (e / 100) ** 2);
export const sampleSize = {
  controls: [
    { id: 'N', label: 'Population', min: 500, max: 20000, step: 500, start: 1000, show: count },
    { id: 'e', label: 'Margin of error', min: 1, max: 10, step: 1, start: 5, show: (e) => `±${e}%` },
  ],
  at: (v) => ({
    y: [0, Math.max(1200, 1.05 * slovinAt({ N: 100000, e: v.e }))],
    series: [
      ...(v.e === 3 ? [] : [{ f: (N) => slovinAt({ N, e: 3 }), label: '±3%', dashed: true, colour: colourOf(1) }]),
      { f: (N) => slovinAt({ N, e: v.e }), label: `±${v.e}%`, colour: colourOf(0) },
    ],
    marks: [{ at: [v.N, slovinAt(v)], label: count(Math.ceil(slovinAt(v) - 1e-9)) }],
  }),
  read: (v) => [['People to ask', count(Math.ceil(slovinAt(v) - 1e-9))], ['Of the population', `${num((100 * slovinAt(v)) / v.N, 1)}%`]],
  tasks: [
    { ask: 'Make the population 20 times larger at ±5%.', done: ({ N, e }) => N === 20000 && e === 5, why: '286 becomes 393, not 20 times more. The sample levels off near 1/e² = 400 however large the population is.' },
    { ask: 'With 1,000 people, tighten the margin to ±3%.', done: ({ N, e }) => N === 1000 && e === 3, why: 'Now more than half of them must be asked. Precision is what costs people, not the size of the population.' },
  ],
};
