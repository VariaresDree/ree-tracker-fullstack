// The moving drawing of Library › Lessons › Engineering Mechanics (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num, spread } from '../figures/moving';

const G = 9.81;
/** A throw at v m/s, a° up, from h m: seconds in the air, metres out, and its highest point. */
export const flight = ({ v, a, h }) => {
  const [vx, vy] = [v * Math.cos((a * Math.PI) / 180), v * Math.sin((a * Math.PI) / 180)];
  const t = (vy + Math.sqrt(vy * vy + 2 * G * h)) / G;
  return { vx, vy, t, out: vx * t, top: h + (vy * vy) / (2 * G) };
};
export const thrown = {
  controls: [
    { id: 'a', label: 'Angle above level', min: 0, max: 80, step: 5, start: 35, unit: '°' },
    { id: 'v', label: 'Speed', min: 10, max: 30, step: 1, start: 20, unit: 'm/s' },
    { id: 'h', label: 'Height of the cliff', min: 0, max: 30, step: 5, start: 15, unit: 'm' },
  ],
  at: (now) => {
    const { vx, vy, t, out, top } = flight(now);
    return {
      x: [0, Math.max(60, 1.1 * out)],
      y: [0, Math.max(25, 1.1 * top)],
      series: [{ points: spread(0, t, 80).map((s) => [vx * s, Math.max(0, now.h + vy * s - (G * s * s) / 2)]), label: 'y', area: true }],
      marks: [{ x: out, label: `${num(out, 1)} m` }],
    };
  },
  read: (now) => {
    const { t, out, top } = flight(now);
    return [['Lands', `${num(out, 1)} m out`], ['After', `${num(t)} s`], ['Highest point', `${num(top, 1)} m`]];
  },
  tasks: [
    { ask: 'On level ground, find the angle that throws farthest.', done: ({ a, h }) => h === 0 && a === 45, why: '45°, but only when it lands at the height it left. From this 15 m cliff the best angle is flatter, about 37°.' },
    { ask: 'On level ground, land where a 30° throw lands, but by a higher path.', done: ({ a, h }) => h === 0 && a === 60, why: 'Angles that add to 90° land at the same spot, because the range goes as sin 2θ. The steeper one stays up longer.' },
  ],
};
