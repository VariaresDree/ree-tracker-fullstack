// The moving drawing of Library › Lessons › Chemistry for Engineers (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const slope = (T) => ((8.314 * (T + 273.15)) / (2 * 96485)) * Math.LN10;
/** Volts of a zinc and copper cell at a reaction quotient of 10^p and T °C. */
export const cellVolts = ({ p, T }) => 1.1 - slope(T) * p;
const powerOf = (p) => (p === 0 ? '1' : p > 0 ? `${10 ** p} to 1` : `1 to ${10 ** -p}`);
export const daniell = {
  controls: [
    { id: 'p', label: 'Zinc ions to copper ions', min: -4, max: 4, step: 1, start: 0, show: (p) => (p === 0 ? '1 to 1' : powerOf(p)) },
    { id: 'T', label: 'Temperature', min: 5, max: 85, step: 5, start: 25, unit: '°C' },
  ],
  at: (v) => ({
    series: [{ f: (q) => cellVolts({ ...v, p: Math.log10(q) }), label: 'E' }],
    marks: [{ at: [10 ** v.p, cellVolts(v)], label: `${num(cellVolts(v), 3)} V` }],
  }),
  read: (v) => [['Cell voltage', `${num(cellVolts(v), 3)} V`], ['For each tenfold rise in Q', `−${num(1000 * slope(v.T), 1)} mV`]],
  tasks: [
    { ask: 'At 25 °C, run the cell down until it reads 1.04 V.', done: (v) => v.T === 25 && Math.abs(cellVolts(v) - 1.04) < 0.002, why: 'A hundred zinc ions for each copper ion, yet only 0.06 V lost. A battery’s voltage hardly shows how empty it is until the very end.' },
    { ask: 'Get more than 1.2 V from it.', done: (v) => cellVolts(v) > 1.2, why: 'Plenty of copper ions and hardly any zinc push the reaction forward. A second cell in series would still do far more than any concentration can.' },
  ],
};
