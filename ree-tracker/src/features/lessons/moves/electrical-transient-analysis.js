// The moving drawing of Library › Lessons › Electrical Transient Analysis (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

/** The unit step response at x = ω₀t, for any damping ratio z. */
export const stepOf = (z) => (x) => {
  if (z < 1) {
    const w = Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * x) * (Math.cos(w * x) + (z / w) * Math.sin(w * x));
  }
  if (z === 1) return 1 - (1 + x) * Math.exp(-x);
  const q = Math.sqrt(z * z - 1);
  const [s1, s2] = [-z + q, -z - q];
  return 1 + (s2 * Math.exp(s1 * x) - s1 * Math.exp(s2 * x)) / (s1 - s2);
};
export const overshootOf = (z) => (z < 1 ? 100 * Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)) : 0);
export const damping = {
  controls: [{ id: 'z', label: 'Damping ratio ζ', min: 0, max: 2.5, step: 0.05, start: 0.2 }],
  at: ({ z }) => ({
    series: [
      { f: stepOf(z), label: `ζ = ${num(z)}` },
      { f: stepOf(1), label: 'ζ = 1', colour: colourOf(1) },
      { f: stepOf(2), label: 'ζ = 2', dashed: true, colour: colourOf(2) },
    ],
  }),
  read: ({ z }) => [['It is', z === 0 ? 'undamped' : z < 1 ? 'underdamped' : z === 1 ? 'critically damped' : 'overdamped'], ['Overshoot', `${num(overshootOf(z), 1)}%`], ['Rings at', z < 1 ? `${num(Math.sqrt(1 - z * z))} ω₀` : 'no ringing']],
  tasks: [
    { ask: 'Find the least damping that never overshoots.', done: ({ z }) => z === 1, why: 'Critical damping: the fastest rise with no ringing. A little less overshoots, a little more is only slower.' },
    { ask: 'Allow about 10% overshoot.', done: ({ z }) => Math.abs(overshootOf(z) - 10) < 1, why: 'ζ near 0.6. Many designs choose it: it gets there sooner than critical damping, and the one small swing dies at once.' },
  ],
};
