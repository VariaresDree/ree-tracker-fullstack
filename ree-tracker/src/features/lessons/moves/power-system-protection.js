// The moving drawing of Library › Lessons › Power System Protection (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

/** Seconds for an IEC standard inverse relay: time multiplier, and current over pickup. */
export const inverse = (tms, M) => (tms * 0.14) / (M ** 0.02 - 1);
export const margins = ({ tms, I }) => ({ up: inverse(tms, I / 600), down: inverse(0.1, I / 400) });
export const grading = {
  controls: [
    { id: 'I', label: 'Fault current', min: 1000, max: 10000, step: 500, start: 4000, unit: 'A' },
    { id: 'tms', label: 'Upstream time setting', min: 0.1, max: 0.5, step: 0.05, start: 0.2 },
  ],
  at: ({ tms, I }) => ({
    series: [
      { f: (i) => inverse(tms, i / 600), label: `upstream, TMS ${num(tms)}` },
      { f: (i) => inverse(0.1, i / 400), label: 'downstream, TMS 0.1', dashed: true },
    ],
    marks: [{ x: I, label: `${I} A` }],
  }),
  read: (v) => {
    const { up, down } = margins(v);
    return [['Downstream trips in', `${num(down)} s`], ['Upstream waits', `${num(up)} s`], ['Margin', `${num(up - down)} s`]];
  },
  tasks: [
    { ask: 'A 10 000 A fault can now happen. Bring the margin back to 0.4 s or more.', done: (v) => v.I === 10000 && margins(v).up - margins(v).down >= 0.4, why: 'The curves close up as the fault grows, so relays are graded at the largest fault both can see. The margin is then wider everywhere else.' },
    { ask: 'Now spoil it: leave less than 0.2 s.', done: (v) => margins(v).up - margins(v).down < 0.2, why: 'The downstream breaker needs time to open and its relay time to reset. With less, both trip, and healthy feeders go dark too.' },
  ],
};
