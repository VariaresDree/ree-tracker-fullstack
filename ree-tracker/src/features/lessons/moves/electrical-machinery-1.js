// The moving drawings of Library › Lessons › Electrical Machinery 1 (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

/** Per cent, 50 kVA at a load x (per unit). */
export const efficiencyAt = ({ core, copper, pf }, x) => (100 * x * 50000 * pf) / (x * 50000 * pf + core + x * x * copper);
export const transformerEfficiency = {
  controls: [
    { id: 'core', label: 'Core loss', min: 60, max: 400, step: 20, start: 180, unit: 'W' },
    { id: 'copper', label: 'Copper loss at full load', min: 351, max: 1251, step: 50, start: 651, unit: 'W' },
    { id: 'pf', label: 'Power factor', min: 0.5, max: 1, step: 0.1, start: 0.8 },
  ],
  at: (v) => ({
    series: [{ f: (x) => efficiencyAt(v, x), label: 'η' }],
    marks: [{ x: Math.sqrt(v.core / v.copper), label: 'losses equal' }],
  }),
  read: (v) => {
    const best = Math.sqrt(v.core / v.copper);
    return [['Best at', `${num(100 * best, 0)}% load`], ['Best efficiency', `${num(efficiencyAt(v, best))}%`], ['At full load', `${num(efficiencyAt(v, 1))}%`]];
  },
  tasks: [
    { ask: 'Put the best efficiency at full load, within 2%.', done: ({ core, copper }) => Math.abs(Math.sqrt(core / copper) - 1) < 0.02, why: 'The peak is where the copper loss equals the core loss, so at full load the two must match. That suits a unit that is always busy.' },
    { ask: 'A street transformer is lightly loaded most of the day. Put its best point below 40% load.', done: ({ core, copper }) => Math.sqrt(core / copper) < 0.4, why: 'The core loss runs all day whatever the load, so a distribution transformer is built with little of it.' },
  ],
};

export const shuntSpeed = (t) => 1.05 - 0.05 * t;
export const seriesSpeed = (t) => 1 / Math.sqrt(t);
export const dcMotors = {
  controls: [{ id: 't', label: 'Load torque', min: 0.1, max: 2, step: 0.1, start: 1, show: (t) => `${num(100 * t, 0)}% of rated` }],
  at: ({ t }) => ({ marks: [{ at: [t, seriesSpeed(t)] }, { at: [t, shuntSpeed(t)] }] }),
  read: ({ t }) => [['Shunt speed', `${num(100 * shuntSpeed(t), 0)}%`], ['Series speed', `${num(100 * seriesSpeed(t), 0)}%`], ['Series current', `${num(100 * Math.sqrt(t), 0)}%`], ['Shunt current', `${num(100 * t, 0)}%`]],
  tasks: [
    { ask: 'Take nearly all the load off.', done: ({ t }) => t === 0.1, why: 'The series motor runs to over three times its speed, because its field fades with its current. Never start one without its load.' },
    { ask: 'Double the torque. Which motor draws less extra current?', done: ({ t }) => t === 2, why: 'The series motor: its torque goes as the square of the current, so 200% torque takes only 141% current. That is why it pulls trains and cranes.' },
  ],
};
