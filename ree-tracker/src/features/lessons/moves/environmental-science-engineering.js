// The moving drawing of Library › Lessons › Environmental Science and Engineering (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

const [K1, D0, SAT] = [0.23, 1, 8.26];
/** The oxygen deficit (mg/L) t days below an outfall: waste L0 mg/L, reaeration k2 a day. */
export const deficitAt = ({ L0, k2 }, t) => ((K1 * L0) / (k2 - K1)) * (Math.exp(-K1 * t) - Math.exp(-k2 * t)) + D0 * Math.exp(-k2 * t);
export const worst = ({ L0, k2 }) => {
  const days = Math.max(0, Math.log((k2 / K1) * (1 - (D0 * (k2 - K1)) / (K1 * L0))) / (k2 - K1));
  return { days, oxygen: Math.max(0, SAT - deficitAt({ L0, k2 }, days)) };
};
export const oxygenSag = {
  controls: [
    { id: 'L0', label: 'Waste in the river (BOD)', min: 5, max: 40, step: 1, start: 20, unit: 'mg/L' },
    { id: 'k2', label: 'How fast the river takes in air', min: 0.3, max: 1, step: 0.05, start: 0.5, unit: 'a day' },
  ],
  at: (v) => ({
    series: [
      { f: (t) => Math.max(0, SAT - deficitAt(v, t)), area: true },
      { f: () => SAT, dashed: true, colour: colourOf(1) },
    ],
    marks: [{ x: worst(v).days, label: 'lowest' }],
  }),
  read: (v) => [['Lowest oxygen', `${num(worst(v).oxygen, 1)} mg/L`], ['Reached after', `${num(worst(v).days)} days`], ['For fish', worst(v).oxygen >= 5 ? 'enough' : worst(v).oxygen > 2 ? 'too little' : 'none survive']],
  tasks: [
    { ask: 'Leave the river as it is, and treat the waste until oxygen stays at 5 mg/L or more.', done: (v) => v.k2 === 0.5 && worst(v).oxygen >= 5, why: 'Most fish need about 5 mg/L. Treatment is sized backwards from this lowest point, not from the oxygen at the outfall.' },
    { ask: 'Use up all the oxygen somewhere downstream.', done: (v) => worst(v).oxygen === 0, why: 'Strong waste in a slow river. Without oxygen, other bacteria take over and the water turns black and foul.' },
  ],
};
