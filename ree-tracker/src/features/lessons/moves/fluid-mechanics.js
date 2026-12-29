// The moving drawing of Library › Lessons › Fluid Mechanics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

const speed = (Q, mm) => Q / ((Math.PI / 4) * (mm / 1000) ** 2);
const head = (v) => (v * v) / (2 * 9.81);
/** A 300 mm pipe narrowing to d mm, carrying Q m³/s under 10 m of head: speeds, and how far the pressure line dips. */
export const reducerAt = ({ d, Q }) => {
  const [v1, v2] = [speed(Q, 300), speed(Q, d)];
  return { v1, v2, dip: head(v2) - head(v1), throat: 10 - head(v2) };
};
export const reducer = {
  controls: [
    { id: 'd', label: 'Throat diameter', min: 100, max: 300, step: 10, start: 150, unit: 'mm' },
    { id: 'Q', label: 'Flow', min: 0.02, max: 0.12, step: 0.01, start: 0.1, unit: 'm³/s' },
  ],
  at: (now) => {
    const { v1, v2, throat } = reducerAt(now);
    return {
      y: [Math.min(7, throat - 1), 10.5],
      series: [
        { f: (x) => 10 - head(x < 5 ? v1 : v2), area: true },
        { f: () => 10, dashed: true, colour: colourOf(1) },
      ],
    };
  },
  read: (now) => {
    const { v1, v2, dip } = reducerAt(now);
    return [['In the wide pipe', `${num(v1)} m/s`], ['In the throat', `${num(v2)} m/s`], ['Pressure line dips', `${num(dip)} m`]];
  },
  tasks: [
    { ask: 'At 0.1 m³/s, widen the throat until the dip is about half a metre.', done: (now) => now.Q === 0.1 && Math.abs(reducerAt(now).dip - 0.5) < 0.05, why: 'About 190 mm. The throat’s part goes as one over the fourth power of its diameter, so a small change in width moves the pressure line a lot.' },
    { ask: 'Squeeze it until the pressure line falls below zero.', done: (now) => reducerAt(now).throat < 0, why: 'If the pipe sits at level zero, its throat is now under suction. Push further and the water boils cold: cavitation.' },
  ],
};
