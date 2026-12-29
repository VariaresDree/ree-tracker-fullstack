// The moving drawing of Library › Lessons › EE Laws, Codes and Professional Ethics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

export const averageOf = ({ math, esas, ee }) => 0.25 * math + 0.3 * esas + 0.45 * ee;
export const passes = (v) => averageOf(v) >= 70 - 1e-9 && Math.min(v.math, v.esas, v.ee) >= 50;
export const boardRating = {
  controls: [
    { id: 'math', label: 'Mathematics, 25%', min: 40, max: 100, step: 1, start: 65 },
    { id: 'esas', label: 'ESAS, 30%', min: 40, max: 100, step: 1, start: 70 },
    { id: 'ee', label: 'EE subjects, 45%', min: 40, max: 100, step: 1, start: 73 },
  ],
  at: (v) => ({
    y: [Math.min(50, averageOf({ ...v, ee: 40 }) - 3), Math.max(85, averageOf({ ...v, ee: 100 }) + 3)],
    series: [{ f: (ee) => averageOf({ ...v, ee }), label: 'average' }],
    marks: [{ y: 70, label: '70%' }, { at: [v.ee, averageOf(v)], label: num(averageOf(v)) }],
  }),
  read: (v) => [['General average', `${num(averageOf(v))}%`], ['Lowest subject', `${Math.min(v.math, v.esas, v.ee)}%`], ['Result', passes(v) ? 'passed' : 'failed']],
  tasks: [
    { ask: 'Fail with a general average above 70%.', done: (v) => averageOf(v) > 70 && !passes(v), why: 'One subject under 50% fails the whole exam, however high the average. No subject can be left out of your review.' },
    { ask: 'Pass with only 55 in Mathematics and 65 in ESAS.', done: (v) => v.math === 55 && v.esas === 65 && passes(v), why: 'It takes 82 in EE. Each point there is worth almost two in Mathematics, so EE can rescue a weak subject, as long as that one stays above 50.' },
  ],
};
