// The moving drawing of Library › Lessons › Electrical Standards and Practices (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

/** Per cent of 230 V lost on L metres (one way) of z Ω/km wire carrying I. */
export const dropOf = ({ z, I }, L) => ((2 * I * z * L) / 1000 / 230) * 100;
export const branchDrop = {
  controls: [
    { id: 'L', label: 'One-way length', min: 5, max: 80, step: 1, start: 30, unit: 'm' },
    { id: 'z', label: 'Wire', min: 0.8, max: 8, step: 0.1, start: 5.2, unit: 'Ω/km' },
    { id: 'I', label: 'Load', min: 5, max: 30, step: 5, start: 20, unit: 'A' },
  ],
  at: (v) => ({
    series: [
      { f: (L) => dropOf(v, L) },
      { f: (L) => dropOf({ ...v, z: 3.3 }, L), dashed: true, colour: colourOf(1) },
    ],
    marks: [{ y: 3, label: '3%' }, { x: v.L, label: `${v.L} m` }],
  }),
  read: (v) => [['Voltage drop', `${num(dropOf(v, v.L) * 2.3)} V`], ['Of 230 V', `${num(dropOf(v, v.L))}%`], ['Longest run for 3%', `${num(3 / dropOf(v, 1), 0)} m`]],
  tasks: [
    { ask: 'Reach 60 m with 20 A inside 3%.', done: (v) => v.L === 60 && v.I === 20 && dropOf(v, 60) <= 3, why: 'It takes wire under 2.9 Ω/km, a size or two above what 20 A alone would need.' },
    { ask: 'Reach 60 m on the 5.2 Ω/km wire by sharing the load instead.', done: (v) => v.L === 60 && v.z === 5.2 && dropOf(v, 60) <= 3, why: 'Two circuits of 10 A each lose half as much. Splitting a long run is often cheaper than one large wire.' },
  ],
};
