// The moving drawing of Library › Lessons › Electrical Apparatus and Devices (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num, spread } from '../figures/moving';

/** kV/cm at x cm from the centre of an 11 kV cable: conductor radius r, outer radius R. */
export const stressAt = ({ r, R }, x) => 11 / (x * Math.log(R / r));
export const cableStress = {
  controls: [
    { id: 'r', label: 'Conductor radius', min: 0.3, max: 1, step: 0.1, start: 0.6, unit: 'cm' },
    { id: 'R', label: 'Radius over the insulation', min: 1.4, max: 2.6, step: 0.1, start: 1.6, unit: 'cm' },
  ],
  at: (v) => ({
    x: [v.r, v.R],
    y: [0, Math.max(20, 1.1 * stressAt(v, v.r))],
    series: [{ points: spread(v.r, v.R, 80).map((x) => [x, stressAt(v, x)]), label: 'g', area: true }],
  }),
  read: (v) => [['At the conductor', `${num(stressAt(v, v.r), 1)} kV/cm`], ['At the sheath', `${num(stressAt(v, v.R), 1)} kV/cm`], ['Best conductor radius', `${num(v.R / Math.E)} cm`]],
  tasks: [
    { ask: 'Keep 1.6 cm outside and thin the conductor to 0.3 cm.', done: ({ r, R }) => r === 0.3 && R === 1.6, why: 'There is more insulation, yet the stress goes up: the field crowds onto a thin conductor. That is why very high voltage cables use hollow or stranded cores.' },
    { ask: 'Bring the stress at the conductor under 13 kV/cm.', done: (v) => stressAt(v, v.r) < 13, why: 'It takes both: a larger cable, and a conductor near R ÷ 2.718. At that ratio the greatest stress is as low as that size allows.' },
  ],
};
