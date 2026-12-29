// The moving drawings of Library › Lessons › Complex Numbers (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num, spread } from '../figures/moving';

const deg = (r) => (r * 180) / Math.PI;
/** The angle from the positive real axis, 0 to 360°. */
export const angleOf = ({ x, y }) => (deg(Math.atan2(y, x)) + 360) % 360;
export const plane = {
  controls: [
    { id: 'x', label: 'Real part', min: -6, max: 6, step: 1, start: -3 },
    { id: 'y', label: 'Imaginary part', min: -6, max: 6, step: 1, start: -4 },
  ],
  at: ({ x, y }) => {
    const r = Math.hypot(x, y);
    const angle = angleOf({ x, y });
    // The arc runs from the nearer half of the real axis, as the calculator's angle does.
    const base = x < 0 ? 180 : angle > 180 ? 360 : 0;
    return {
      vectors: [{ mag: r, angle, label: r ? `r = ${num(r)}` : '' }],
      arcs: x === 0 || y === 0 ? [] : [{ from: base, to: angle, label: 'α', r: 60 }],
    };
  },
  read: ({ x, y }) => [
    ['Length r', num(Math.hypot(x, y))],
    ['True angle', x === 0 && y === 0 ? 'none' : `${num(angleOf({ x, y }))}°`],
    ['Calculator’s arctan(y/x)', x === 0 ? 'math error' : `${num(deg(Math.atan(y / x)))}°`],
  ],
  tasks: [
    { ask: 'Turn the arrow half a turn, keeping its length.', done: ({ x, y }) => x === 3 && y === 4, why: 'arctan gives 53.13° for both 3 + j4 and −3 − j4, because the signs cancel in y/x. Look at the quadrant before you trust it.' },
    { ask: 'Find a number at exactly 135°.', done: (v) => angleOf(v) === 135, why: 'Equal parts, the real one negative. The calculator says −45°: with a negative real part, add 180°.' },
  ],
};

export const rootsOfEight = {
  controls: [
    { id: 'n', label: 'Which root n', min: 2, max: 8, step: 1, start: 3 },
    { id: 'turn', label: 'Angle of the number, 8 long', min: 0, max: 330, step: 30, start: 180, unit: '°' },
  ],
  at: ({ n, turn }) => {
    const mag = 8 ** (1 / n);
    return { vectors: spread(0, n - 1, n - 1).map((k) => (turn + 360 * k) / n).map((angle, i) => ({ mag, angle, label: `${num(angle, 1)}°`, colour: i })) };
  },
  read: ({ n, turn }) => [['Each is', `${num(8 ** (1 / n), 3)} long`], ['The first is at', `${num(turn / n, 1)}°`], ['Spaced', `${num(360 / n, 1)}° apart`]],
  tasks: [
    { ask: 'Make the roots stand 60° apart.', done: ({ n }) => n === 6, why: 'There are always n of them, 360/n apart. Find the first one and you have them all.' },
    { ask: 'Put one of the cube roots on the positive real axis.', done: ({ n, turn }) => n === 3 && turn === 0, why: 'The number is then plain 8, and that root is 2. The other two are still there, at 120° and 240°.' },
  ],
};
