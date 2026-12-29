// The moving drawing of Library › Lessons › Feedback Control Systems (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

/** The unit step response: damping ratio z, natural frequency w. */
export const secondOrder = ({ z, w }) => (t) => {
  if (z === 1) return 1 - (1 + w * t) * Math.exp(-w * t);
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + (z / Math.sqrt(1 - z * z)) * Math.sin(d * t));
};
export const specsOf = ({ z, w }) => ({
  over: z < 1 ? 100 * Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)) : 0,
  peak: z < 1 ? Math.PI / (w * Math.sqrt(1 - z * z)) : null,
  settle: 4 / (z * w),
});
export const stepResponse = {
  controls: [
    { id: 'z', label: 'Damping ratio ζ', min: 0.1, max: 1, step: 0.05, start: 0.5 },
    { id: 'w', label: 'Natural frequency', min: 1, max: 10, step: 0.5, start: 4, unit: 'rad/s' },
  ],
  at: (v) => {
    const { over, peak } = specsOf(v);
    return {
      y: [0, Math.max(1.4, 1.12 + over / 100)],
      series: [{ f: secondOrder(v), label: 'y', area: true }],
      marks: [...(peak !== null && peak <= 3 ? [{ x: peak, label: 'peak' }] : []), { y: 1, label: 'final' }],
    };
  },
  read: (v) => {
    const { over, peak, settle } = specsOf(v);
    return [['Overshoot', `${num(over, 1)}%`], ['Peak time', peak === null ? 'no peak' : `${num(peak)} s`], ['Settles (2%) in', `${num(settle)} s`]];
  },
  tasks: [
    { ask: 'Bring the overshoot under 5%.', done: (v) => specsOf(v).over < 5, why: 'ζ of 0.7 or more does it. Overshoot depends on the damping ratio alone: the natural frequency only stretches or squeezes time.' },
    { ask: 'Keep it under 5%, and settle within 0.8 s.', done: (v) => specsOf(v).over < 5 && specsOf(v).settle <= 0.8, why: 'Settling takes about 4/(ζωₙ), so ζωₙ must reach 5: the poles move that far left of the imaginary axis.' },
  ],
};
