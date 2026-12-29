// The moving drawing of Library › Lessons › Industrial Electronics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const rad = (d) => (d * Math.PI) / 180;
export const full = (a) => Math.cos(rad(a));
export const semi = (a) => (1 + Math.cos(rad(a))) / 2;
export const firingAngle = {
  controls: [{ id: 'a', label: 'Firing angle α', min: 0, max: 180, step: 5, start: 90, unit: '°' }],
  at: ({ a }) => ({ marks: [{ at: [a, full(a)] }, { at: [a, semi(a)] }] }),
  read: ({ a }) => [['Full converter', `${num(100 * full(a), 0)}% of maximum`], ['Semi-converter', `${num(100 * semi(a), 0)}% of maximum`], ['The full one is', a === 90 ? 'giving nothing' : a < 90 ? 'rectifying' : 'inverting']],
  tasks: [
    { ask: 'Get half of the maximum from the full converter.', done: ({ a }) => a === 60, why: 'Its output goes as cos α, and cos 60° = 0.5. The semi-converter still gives 75% there.' },
    { ask: 'Make the full converter send power back to the supply.', done: ({ a }) => a > 90, why: 'Past 90° its average voltage is negative while the current still flows the same way: the load feeds the line, as in regenerative braking. A semi-converter can’t.' },
  ],
};
