// The moving drawing of Library › Lessons › Fundamentals of Deformable Bodies (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num, spread } from '../figures/moving';

export const circleOf = ({ sx, sy, t }) => {
  const c = (sx + sy) / 2;
  const R = Math.hypot((sx - sy) / 2, t);
  return { c, R, most: c + R, least: c - R };
};
export const mohr = {
  controls: [
    { id: 'sx', label: 'Normal stress on x', min: -100, max: 100, step: 10, start: 80, unit: 'MPa' },
    { id: 'sy', label: 'Normal stress on y', min: -100, max: 100, step: 10, start: -20, unit: 'MPa' },
    { id: 't', label: 'Shear stress', min: 0, max: 60, step: 10, start: 30, unit: 'MPa' },
  ],
  at: (v) => {
    const { c, R } = circleOf(v);
    const wide = Math.max(125, 1.08 * (Math.abs(c) + R), 1.9 * R);
    return {
      x: [-wide, wide],
      y: [-wide / 1.8, wide / 1.8],
      series: [
        { points: spread(0, 2 * Math.PI, 120).map((a) => [c + R * Math.cos(a), R * Math.sin(a)]) },
        { points: [[v.sx, v.t], [v.sy, -v.t]], dashed: true, colour: colourOf(1) },
      ],
      marks: R === 0 ? [{ at: [c, 0], label: 'a point' }] : [],
    };
  },
  read: (v) => {
    const { c, R, most, least } = circleOf(v);
    return [['Principal stresses', `${num(most, 1)} and ${num(least, 1)} MPa`], ['Greatest shear', `${num(R, 1)} MPa`], ['Centre', `${num(c, 1)} MPa`]];
  },
  tasks: [
    { ask: 'Make it pure shear: no normal stress at all.', done: ({ sx, sy, t }) => sx === 0 && sy === 0 && t > 0, why: 'The circle sits on the origin, so the principal stresses equal the shear, one pulling and one pushing at 45°. That is why chalk twisted in the hand breaks on a slant.' },
    { ask: 'Find a loaded state with no shear on any plane.', done: (v) => circleOf(v).R === 0 && v.sx !== 0, why: 'Equal stresses and no shear shrink the circle to a point: the same push from every side, as in still water.' },
  ],
};
