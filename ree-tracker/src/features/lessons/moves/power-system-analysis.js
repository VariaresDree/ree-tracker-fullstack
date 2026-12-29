// The moving drawings of Library › Lessons › Power System Analysis (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

const deg = (r) => (r * 180) / Math.PI;
/** Angles in degrees for an input Pm on a curve Pmax sin δ, the output being zero while the fault lasts. */
export const equalAreas = ({ Pm, Pmax }) => {
  const start = Math.asin(Pm / Pmax);
  return { start: deg(start), critical: deg(Math.acos((Math.PI - 2 * start) * Math.sin(start) - Math.cos(start))), most: 180 - deg(start) };
};
export const clearing = {
  controls: [
    { id: 'Pm', label: 'Mechanical input', min: 0.2, max: 1.4, step: 0.1, start: 1, unit: 'pu' },
    { id: 'Pmax', label: 'Most the line can carry', min: 1.5, max: 3, step: 0.1, start: 2, unit: 'pu' },
  ],
  at: (v) => {
    const a = equalAreas(v);
    return {
      y: [0, Math.max(2.4, 1.15 * v.Pmax)],
      series: [{ f: (d) => v.Pmax * Math.sin((d * Math.PI) / 180), label: 'P_e', area: true }],
      marks: [{ y: v.Pm, label: 'P_m' }, { x: a.start, label: 'δ₀' }, { x: a.critical, label: 'δcr' }, { x: a.most, label: 'δmax' }],
    };
  },
  read: (v) => {
    const a = equalAreas(v);
    return [['Running angle', `${num(a.start, 1)}°`], ['Clear the fault before', `${num(a.critical, 1)}°`], ['Room to swing first', `${num(a.critical - a.start, 1)}°`]];
  },
  tasks: [
    { ask: 'Load the machine until less than 25° of room is left.', done: (v) => equalAreas(v).critical - equalAreas(v).start < 25, why: 'A heavily loaded machine starts high on its curve, speeds up faster during the fault, and has less area left to stop it. Its breakers must be quicker.' },
    { ask: 'At 1 pu of input, get more than 70° of room.', done: (v) => v.Pm === 1 && equalAreas(v).critical - equalAreas(v).start > 70, why: 'A stronger tie, such as a second line, lifts the whole curve: the machine runs at a smaller angle with far more area to brake in.' },
  ],
};

/** The lesson's two units: MW from unit 1 at the least cost of supplying D, and λ there. */
export const cheapest = (D) => {
  const lambda = (D + 1625) / (1000 / 8 + 1000 / 12);
  return { lambda, P1: (lambda - 8) / 0.008 };
};
export const dispatch = {
  controls: [
    { id: 'D', label: 'Demand', min: 400, max: 700, step: 50, start: 500, unit: 'MW' },
    { id: 'P1', label: 'Unit 1 makes', min: 150, max: 400, step: 5, start: 275, unit: 'MW' },
  ],
  at: ({ D, P1 }) => {
    const P2 = D - P1;
    return {
      marks: [
        { y: cheapest(D).lambda, label: `λ = ${num(cheapest(D).lambda)}` },
        { at: [P1, 8 + 0.008 * P1], label: '1' },
        ...(P2 <= 400 ? [{ at: [P2, 7.5 + 0.012 * P2], label: '2' }] : []),
      ],
    };
  },
  read: ({ D, P1 }) => [
    ['Unit 1’s next MWh', `₱${num(8 + 0.008 * P1)}`],
    ['Unit 2’s next MWh', `₱${num(7.5 + 0.012 * (D - P1))}`],
    ['Costs more than the best by', `₱${num(0.01 * (P1 - cheapest(D).P1) ** 2)} an hour`],
  ],
  tasks: [
    { ask: 'Demand rises to 600 MW. Share it at the least cost.', done: ({ D, P1 }) => D === 600 && P1 === 335, why: 'Least cost is where the next megawatt-hour costs the same from both: λ = 10.68. Of the extra 100 MW, unit 1 takes 60, because its cost climbs more slowly.' },
    { ask: 'Now share the 600 MW evenly.', done: ({ D, P1 }) => D === 600 && P1 === 300, why: 'It costs ₱12.25 an hour more. The cost is flat near the best point, so a small miss is cheap and a large one isn’t.' },
  ],
};
