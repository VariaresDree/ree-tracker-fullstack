// The moving drawing of Library › Lessons › Microprocessor Systems and Logic Circuits (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

export const pulses = {
  controls: [
    { id: 'd', label: 'Duty cycle', min: 0, max: 100, step: 5, start: 25, unit: '%' },
    { id: 'V', label: 'Supply', min: 5, max: 24, step: 1, start: 12, unit: 'V' },
  ],
  at: ({ d, V }) => ({
    y: [0, V + 1],
    series: [
      { points: [0, 4, 8, 12].flatMap((t) => [[t, d ? V : 0], [t + d / 25, d ? V : 0], [t + d / 25, d === 100 ? V : 0], [t + 4, d === 100 ? V : 0]]), area: true },
      { f: () => (V * d) / 100, dashed: true, colour: colourOf(1) },
    ],
  }),
  read: ({ d, V }) => [['Average', `${num((V * d) / 100)} V`], ['Heating (rms) value', `${num(V * Math.sqrt(d / 100))} V`], ['In an 8-bit register', String(Math.round((255 * d) / 100))]],
  tasks: [
    { ask: 'Get a 9 V average from the 12 V supply.', done: ({ d, V }) => V === 12 && d === 75, why: 'The average is the duty cycle times the supply. The switch is only ever fully on or fully off, so it wastes almost nothing.' },
    { ask: 'Give a heater exactly half its full power.', done: ({ d }) => d === 50, why: 'It is fully on half of the time. The average voltage is half, but the rms is 71%, and power goes as the square of the rms.' },
  ],
};
