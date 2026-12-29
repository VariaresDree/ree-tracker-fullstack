// The moving drawing of Library › Lessons › Quantities, Units and Constants (ESAS) (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

export const scales = {
  controls: [{ id: 'c', label: 'Celsius', min: -60, max: 120, step: 1, start: 0, unit: '°C' }],
  at: ({ c }) => ({ marks: [{ x: -40, label: '−40' }, { at: [c, 1.8 * c + 32], label: `${num(1.8 * c + 32, 1)} °F` }] }),
  read: ({ c }) => [['Fahrenheit', `${num(1.8 * c + 32, 1)} °F`], ['Kelvin', `${num(c + 273.15)} K`], ['Rankine', `${num(1.8 * (c + 273.15), 1)} °R`]],
  tasks: [
    { ask: 'Find the one temperature that reads the same on both.', done: ({ c }) => c === -40, why: 'Set 1.8C + 32 = C, and C = −40. It is a quick check that you remembered the formula the right way round.' },
    { ask: 'Set it to body temperature, 98.6 °F.', done: ({ c }) => c === 37, why: '1.8 × 37 + 32 = 98.6. A rise of 1 °C is a rise of 1.8 °F, but it is also exactly 1 K: only the zero moves.' },
  ],
};
