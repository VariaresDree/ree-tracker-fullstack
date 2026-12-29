// The moving drawing of Library › Lessons › Trigonometry (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const rad = (d) => (d * Math.PI) / 180;
const [cos, sin] = [(t) => Math.cos(rad(t)), (t) => Math.sin(rad(t))];
const SIGNS = ['all three are positive', 'only sine is positive', 'only tangent is positive', 'only cosine is positive'];
export const unitCircle = {
  controls: [{ id: 't', label: 'Angle θ', min: 0, max: 360, step: 5, start: 150, unit: '°' }],
  at: ({ t }) => ({
    vectors: [
      { name: 'c', mag: Math.abs(cos(t)), angle: cos(t) < 0 ? 180 : 0, label: Math.abs(cos(t)) > 0.15 ? 'cos θ' : '', colour: 1, labelAt: 'mid' },
      { name: 's', mag: Math.abs(sin(t)), angle: sin(t) < 0 ? -90 : 90, from: 'c', label: Math.abs(sin(t)) > 0.15 ? 'sin θ' : '', colour: 2, labelAt: 'mid' },
      { mag: 1, angle: t, label: 'r = 1', labelAt: 'mid' },
    ],
    arcs: t === 0 ? [] : [{ from: 0, to: Math.min(t, 359.9), label: 'θ', r: t > 180 ? 15 : 26 }],
  }),
  read: ({ t }) => [
    ['cos θ', num(cos(t), 3)],
    ['sin θ', num(sin(t), 3)],
    ['tan θ', Math.abs(cos(t)) < 1e-9 ? 'no value' : num(sin(t) / cos(t), 3)],
    ['Here', t % 90 === 0 ? 'on an axis' : SIGNS[Math.floor(t / 90)]],
  ],
  tasks: [
    { ask: 'Find the other angle whose sine is 0.5.', done: ({ t }) => t === 30, why: 'Sine is a height, and θ and 180° − θ are equally high. Your calculator gives only 30°, so check whether the problem wants 150°.' },
    { ask: 'Make the sine and the cosine equal.', done: ({ t }) => t % 180 === 45, why: 'At 45° both are 0.707, and at 225° both are −0.707. The tangent is 1 at each.' },
  ],
};
