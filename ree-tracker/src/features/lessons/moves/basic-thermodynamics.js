// The moving drawing of Library › Lessons › Basic Thermodynamics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

export const carnot = ({ Th, Tc }) => 100 * (1 - Tc / Th);
export const carnotCycle = {
  controls: [
    { id: 'Th', label: 'Hot side', min: 400, max: 1200, step: 50, start: 1000, unit: 'K' },
    { id: 'Tc', label: 'Cold side', min: 250, max: 350, step: 10, start: 300, unit: 'K' },
  ],
  at: ({ Th, Tc }) => ({
    y: [0, Math.max(1200, 1.1 * Th)],
    series: [
      { points: [[1, Th], [2, Th]], area: true },
      { points: [[1, Tc], [2, Tc]], dashed: true, colour: colourOf(1) },
      { points: [[1, Tc], [1, Th]], colour: colourOf(2) },
      { points: [[2, Th], [2, Tc]], colour: colourOf(2) },
    ],
  }),
  read: ({ Th, Tc }) => [['Efficiency', `${num(carnot({ Th, Tc }), 1)}%`], ['Heat in', `${Th} kJ`], ['Work out', `${Th - Tc} kJ`], ['Heat rejected', `${Tc} kJ`]],
  tasks: [
    { ask: 'Reach 75% by heating the hot side only.', done: ({ Th, Tc }) => Th === 1200 && Tc === 300, why: 'It takes 200 K more. Efficiency depends on the two absolute temperatures alone, never on the working fluid.' },
    { ask: 'Now reach 75% from 1000 K, by cooling the cold side.', done: ({ Th, Tc }) => Th === 1000 && Tc === 250, why: 'Only 50 K colder does what 200 K hotter did. But a plant can’t reject heat below its river or its air, so designers push the hot side.' },
  ],
};
