// The moving drawing of Library › Lessons › Plane Geometry (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

export const fencedBy = (w) => w * (17 - w);
export const rectangle = {
  controls: [{ id: 'w', label: 'Width', min: 0.5, max: 16.5, step: 0.5, start: 12 }],
  at: ({ w }) => ({ marks: [{ x: 8.5, label: 'square' }, { at: [w, fencedBy(w)] }] }),
  read: ({ w }) => [['Length', num(17 - w)], ['Area', num(fencedBy(w))], ['Diagonal', num(Math.hypot(w, 17 - w))]],
  tasks: [
    { ask: 'Find the largest area.', done: ({ w }) => w === 8.5, why: 'The square, 72.25. Of all rectangles with one perimeter, the square holds the most, and it has the shortest diagonal too.' },
    { ask: 'Find the other width that gives an area of 60.', done: ({ w }) => w === 5, why: 'It is the same 12 by 5 rectangle turned on its side. The two widths are the roots of w² − 17w + 60 = 0.' },
  ],
};
