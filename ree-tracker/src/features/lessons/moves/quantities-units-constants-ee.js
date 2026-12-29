// The moving drawing of Library › Lessons › Quantities, Units and Constants (EE) (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

/** A winding of 0.5 Ω at 20 °C whose line reaches zero at −T. */
export const windingAt = ({ t, T }) => (0.5 * (T + t)) / (T + 20);
export const windingHeat = {
  controls: [
    { id: 't', label: 'Temperature', min: -200, max: 100, step: 1, start: 20, unit: '°C' },
    { id: 'T', label: 'Metal', min: 228, max: 234.5, step: 6.5, start: 234.5, show: (T) => (T === 228 ? 'aluminium' : 'copper') },
  ],
  at: (v) => ({
    series: [{ f: (t) => Math.max(0, windingAt({ ...v, t })), label: 'R', area: true }],
    marks: [{ x: -v.T, label: `−${v.T}` }, { at: [v.t, windingAt(v)], label: `${num(windingAt(v), 3)} Ω` }],
  }),
  read: (v) => [['Resistance', `${num(windingAt(v), 3)} Ω`], ['Against 20 °C', `${windingAt(v) >= 0.5 ? '+' : ''}${num(200 * windingAt(v) - 100, 1)}%`], ['For each degree', `${num(100 / (v.T + 20), 3)}%`]],
  tasks: [
    { ask: 'After a heat run the copper winding reads 0.6 Ω. How hot is it?', done: (v) => v.T === 234.5 && Math.abs(windingAt(v) - 0.6) < 0.001, why: 'About 71 °C. Measuring resistance cold and hot is how a machine’s average winding temperature is found.' },
    { ask: 'Cool it until half the resistance is left.', done: (v) => Math.abs(windingAt(v) - 0.25) < 0.001, why: 'Halfway from 20 °C to the zero of the line. The line is straight, so half the distance is half the resistance.' },
  ],
};
