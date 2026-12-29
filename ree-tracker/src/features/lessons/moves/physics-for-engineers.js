// The moving drawing of Library › Lessons › Physics for Engineers (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const deg = (r) => (r * 180) / Math.PI;
const bent = (n, a) => deg(Math.asin(Math.min(1, n * Math.sin((a * Math.PI) / 180))));
export const criticalOf = (n) => deg(Math.asin(1 / n));
export const refraction = {
  controls: [
    { id: 'a', label: 'Angle inside', min: 0, max: 85, step: 1, start: 30, unit: '°' },
    { id: 'n', label: 'Refractive index', min: 1.1, max: 2.4, step: 0.1, start: 1.5 },
  ],
  at: ({ a, n }) => ({
    x: [0, criticalOf(n)],
    series: [{ f: (x) => bent(n, x), label: 'θ₂', area: true }],
    marks: [{ y: 90, label: '90°' }, ...(a <= criticalOf(n) ? [{ at: [a, bent(n, a)] }] : [])],
  }),
  read: ({ a, n }) => [['In the air', a <= criticalOf(n) ? `${num(bent(n, a), 1)}°` : 'no ray gets out'], ['Critical angle', `${num(criticalOf(n), 1)}°`]],
  tasks: [
    { ask: 'In glass, index 1.5, find an angle that keeps the light inside.', done: ({ a, n }) => n === 1.5 && a > criticalOf(n), why: 'Past 41.8° all of it is reflected. A 45° glass prism turns light this way, and an optical fibre carries it for kilometres.' },
    { ask: 'Make it diamond, index 2.4.', done: ({ n }) => n === 2.4, why: 'The critical angle falls to 24.6°, so light bounces round inside many times before it finds a way out. That is the sparkle.' },
  ],
};
