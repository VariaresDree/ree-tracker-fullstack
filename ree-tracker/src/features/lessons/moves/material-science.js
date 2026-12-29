// The moving drawing of Library › Lessons › Material Science (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

const EM = 3.4;
export const along = ({ v, Ef }) => EM * (1 - v) + Ef * v;
export const across = ({ v, Ef }) => (EM * Ef) / ((1 - v) * Ef + v * EM);
export const composite = {
  controls: [
    { id: 'v', label: 'Fibre by volume', min: 0, max: 0.7, step: 0.05, start: 0.4, show: (v) => `${num(100 * v, 0)}%` },
    { id: 'Ef', label: 'Stiffness of the fibre', min: 69, max: 389, step: 10, start: 69, unit: 'GPa' },
  ],
  at: (now) => ({
    y: [0, Math.max(75, 1.08 * now.Ef)],
    series: [
      { f: (v) => along({ ...now, v }) },
      { f: (v) => across({ ...now, v }), dashed: true, colour: colourOf(1) },
    ],
    marks: [{ x: now.v, label: `${num(100 * now.v, 0)}%` }],
  }),
  read: (now) => [['Along the fibres', `${num(along(now), 1)} GPa`], ['Across them', `${num(across(now), 1)} GPa`], ['Load the fibres carry', `${num((100 * now.v * now.Ef) / along(now), 0)}%`]],
  tasks: [
    { ask: 'Swap the glass for carbon fibre, 229 GPa, still at 40%.', done: ({ v, Ef }) => v === 0.4 && Ef === 229, why: 'Along the fibres it is three times stiffer. Across them nothing changes, because there the soft matrix does the stretching.' },
    { ask: 'With glass, use enough fibre to pass 40 GPa along it.', done: (now) => now.Ef === 69 && along(now) > 40, why: 'It takes 60%, near the most that can be packed in with resin still around each fibre.' },
  ],
};
