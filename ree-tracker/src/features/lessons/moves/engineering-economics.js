// The moving drawing of Library › Lessons › Engineering Economics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num, peso } from '../figures/moving';

/** Net present worth, in thousands, of ₱100,000 for A thousand a year over n years at p per cent. */
export const worthAt = ({ A, n }, p) => -100 + A * (p === 0 ? n : (1 - (1 + p / 100) ** -n) / (p / 100));
/** The rate that brings it to zero, or null when it never earns its money back. */
export const returnOf = (plan) => {
  if (worthAt(plan, 0) <= 0) return null;
  let [lo, hi] = [0, 100];
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (worthAt(plan, mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
};
export const investment = {
  controls: [
    { id: 'p', label: 'Interest rate', min: 0, max: 30, step: 0.5, start: 10, unit: '%' },
    { id: 'A', label: 'Earned each year', min: 20, max: 45, step: 1, start: 30, show: (A) => peso(1000 * A) },
    { id: 'n', label: 'Years', min: 3, max: 10, step: 1, start: 5 },
  ],
  at: (v) => {
    const r = returnOf(v);
    const now = worthAt(v, v.p);
    return {
      y: [Math.min(-40, 1.15 * worthAt(v, 30)), Math.max(60, 1.1 * worthAt(v, 0))],
      series: [{ f: (p) => worthAt(v, p), label: 'NPW', area: true }],
      marks: [...(r !== null && r <= 30 ? [{ x: r, label: 'IRR' }] : []), { at: [v.p, now] }],
    };
  },
  read: (v) => {
    const r = returnOf(v);
    const now = 1000 * worthAt(v, v.p);
    return [['Worth today', `${now < 0 ? '−' : ''}${peso(Math.abs(now))}`], ['Rate of return', r === null ? 'loses money' : `${num(r, 1)}%`], ['Paid back in', `${num(100 / v.A, 1)} years`]];
  },
  tasks: [
    { ask: 'For ₱30,000 a year over 5 years, find the rate that leaves nothing, within ₱1,000.', done: (v) => v.A === 30 && v.n === 5 && Math.abs(worthAt(v, v.p)) < 1, why: 'About 15.2%, the internal rate of return. If your money can earn more than that elsewhere, turn this down.' },
    { ask: 'Let the same ₱30,000 a year run for 10 years.', done: ({ A, n }) => A === 30 && n === 10, why: 'The return climbs to about 27%, but the payback stays 3.3 years. Payback ignores everything earned after it, which is its weakness.' },
  ],
};
