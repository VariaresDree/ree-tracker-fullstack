// The moving drawing of Library › Lessons › Electronics 1 and 2 (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

/** β = 120 and 15 V: base current in µA, collector plus emitter resistance in kΩ. */
export const biasPoint = ({ ib, R }) => {
  const asked = 0.12 * ib;
  const most = (15 - 0.2) / R;
  const ic = Math.min(asked, most);
  return { ic, vce: 15 - ic * R, state: ib === 0 ? 'cut off' : asked > most ? 'saturated' : 'active' };
};
export const loadLine = {
  controls: [
    { id: 'ib', label: 'Base current', min: 0, max: 30, step: 1, start: 15, unit: 'µA' },
    { id: 'R', label: 'Collector and emitter resistance', min: 4, max: 9, step: 0.1, start: 4.3, unit: 'kΩ' },
  ],
  at: ({ ib, R }) => {
    const { ic, vce } = biasPoint({ ib, R });
    return {
      series: [
        { f: (v) => (15 - v) / R, label: 'load line' },
        ...[5, 10, 15, 20].filter((b) => b !== ib).map((b) => ({ f: (v) => 0.12 * b * (1 - Math.exp(-v / 0.15)), dashed: true, colour: colourOf(1) })),
        { f: (v) => 0.12 * ib * (1 - Math.exp(-v / 0.15)), colour: colourOf(1) },
      ],
      marks: [{ at: [vce, ic], label: 'Q' }],
    };
  },
  read: (v) => {
    const { ic, vce, state } = biasPoint(v);
    return [['Collector current', `${num(ic)} mA`], ['Collector to emitter', `${num(vce)} V`], ['The transistor is', state]];
  },
  tasks: [
    { ask: 'Centre Q: 7.5 V across the transistor, within 0.15 V.', done: (v) => Math.abs(biasPoint(v).vce - 7.5) < 0.15, why: 'Half the supply leaves the signal equal room to swing both ways before either half is clipped.' },
    { ask: 'Drive it into saturation.', done: (v) => biasPoint(v).state === 'saturated', why: 'The base asks for more collector current than the supply and resistors can give. An amplifier must stay out of here; a switch works here.' },
  ],
};
