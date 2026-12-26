// The moving drawings of Library › Lessons › Algebra (2026-12-26): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { choose, handsAt, num } from '../figures/moving';

const pct = (v) => `${num(v, 1)}%`;
const peso = (v) => `₱${Math.round(v).toLocaleString('en-US')}`;
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const line = (n) => Array.from({ length: n }, (_, i) => i);
const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
const power = (letter, n) => (n === 0 ? '' : n === 1 ? letter : letter + sup(n));

export const logAndPower = {
  controls: [{ id: 'b', label: 'Base b', min: 1.2, max: 4, step: 0.2, start: 2 }],
  at: ({ b }) => ({
    series: [
      { f: (x) => b ** x, label: `y = ${num(b)}ˣ`, colour: colourOf(0) },
      { points: line(61).map((i) => 0.12 + (3.88 * i) / 60).map((x) => [x, Math.log(x) / Math.log(b)]), label: `y = log_{${num(b)}} x`, colour: colourOf(1) },
      { f: (x) => x, label: 'y = x', dashed: true, colour: colourOf(2) },
    ],
  }),
  read: ({ b }) => [[`${num(b)} squared`, num(b * b)], [`log base ${num(b)} of ${num(b * b)}`, '2']],
  tasks: [
    { ask: 'Make the power curve pass through (2, 9).', done: ({ b }) => b === 3, why: '3² = 9, so log base 3 of 9 is 2. The log curve passes through (9, 2), the same point with x and y swapped.' },
    { ask: 'Make the two curves cross.', done: ({ b }) => b < 1.44, why: 'Below a base of about 1.44 they cross on the line y = x. Above it, a power always outruns its own logarithm.' },
  ],
};

export const rootsOf = ({ a, b, c }) => {
  const D = b * b - 4 * a * c;
  const mid = -b / (2 * a);
  const half = Math.sqrt(Math.abs(D)) / (2 * a);
  return { D, mid, half, real: D >= 0 ? [mid - half, mid + half] : [] };
};
export const quadratic = {
  controls: [
    { id: 'a', label: 'a', min: 0.5, max: 3, step: 0.5, start: 2 },
    { id: 'b', label: 'b', min: -8, max: 8, step: 1, start: -7 },
    { id: 'c', label: 'c', min: -8, max: 8, step: 1, start: 3 },
  ],
  at: (v) => {
    const { D, mid, real } = rootsOf(v);
    const low = v.c - (v.b * v.b) / (4 * v.a);
    return {
      x: [-5, 5],
      y: [-10, 12],
      series: [{ f: (x) => v.a * x * x + v.b * x + v.c }],
      marks: [
        ...[...new Set(real)].filter((x) => Math.abs(x) <= 5).map((x) => ({ x, label: num(x) })),
        ...(D !== 0 && Math.abs(mid) <= 5 && low >= -10 && low <= 12 ? [{ at: [mid, low] }] : []),
      ],
    };
  },
  read: (v) => {
    const { D, mid, half, real } = rootsOf(v);
    return [
      ['Discriminant b² − 4ac', num(D)],
      ['Roots', D > 0 ? `${num(real[0])} and ${num(real[1])}` : D === 0 ? `${num(mid)}, twice` : `${mid === 0 ? '' : `${num(mid)} `}± ${num(half)}i`],
      ['Sum −b/a', num(-v.b / v.a)],
      ['Product c/a', num(v.c / v.a)],
    ];
  },
  tasks: [
    { ask: 'Make the parabola just touch the axis: one root, twice.', done: (v) => rootsOf(v).D === 0, why: 'b² = 4ac makes the discriminant 0, and the quadratic a perfect square.' },
    { ask: 'Lift it clear of the axis, so it has no real roots.', done: (v) => rootsOf(v).D < 0, why: 'A negative discriminant: the roots are a pair of complex conjugates, and the sum and product rules still hold.' },
    { ask: 'Make the roots multiply to −6.', done: ({ a, c }) => c / a === -6, why: 'The product is c/a. A negative one always means a root on each side of zero.' },
  ],
};

const term = (k, letter) => `${k < 0 ? '− ' : '+ '}${Math.abs(k) === 1 ? '' : Math.abs(k)}${letter}`;
const equation = ({ a, b, c }) => {
  const left = a === 0 ? term(b, 'y') : `${term(a, 'x')} ${term(b, 'y')}`;
  return `${left.replace(/^\+ /, '').replace(/^− /, '−')} = ${num(c)}`;
};
/** 2x + 3y = 8 with ax + by = c, by Cramer's rule. */
export const cramer = ({ a, b, c }) => ({ D: 2 * b - 3 * a, Dx: 8 * b - 3 * c, Dy: 2 * c - 8 * a });
export const twoLines = {
  controls: [
    { id: 'a', label: 'Second line: x coefficient', min: -4, max: 4, step: 1, start: 1 },
    { id: 'b', label: 'Second line: y coefficient', min: -4, max: -1, step: 1, start: -1 },
    { id: 'c', label: 'Second line: constant', min: -8, max: 8, step: 1, start: -1 },
  ],
  at: (v) => {
    const { D, Dx, Dy } = cramer(v);
    const [x, y] = [Dx / D, Dy / D];
    return {
      series: [
        { f: (t) => (8 - 2 * t) / 3, label: '2x + 3y = 8', colour: colourOf(0) },
        { f: (t) => (v.c - v.a * t) / v.b, label: equation(v), dashed: D === 0 && Dx === 0, colour: colourOf(1) },
      ],
      marks: D !== 0 && x >= -2 && x <= 5 && y >= -2 && y <= 5 ? [{ at: [x, y] }] : [],
    };
  },
  read: (v) => {
    const { D, Dx, Dy } = cramer(v);
    return [['D', num(D)], ['Dx', num(Dx)], ['Dy', num(Dy)], ['Solution', D !== 0 ? `(${num(Dx / D)}, ${num(Dy / D)})` : Dx === 0 ? 'every point of the line' : 'none']];
  },
  tasks: [
    { ask: 'Make the lines parallel, so the system has no solution.', done: (v) => cramer(v).D === 0 && cramer(v).Dx !== 0, why: 'The coefficients are in proportion but the constants aren’t: D = 0 while Dx isn’t.' },
    { ask: 'Now lay one line on the other, so there are endless solutions.', done: (v) => cramer(v).D === 0 && cramer(v).Dx === 0, why: '−2x − 3y = −8 is the first equation times −1: D, Dx and Dy are all 0.' },
  ],
};

export const pascalRow = {
  controls: [
    { id: 'n', label: 'Power n', min: 0, max: 8, step: 1, start: 5 },
    { id: 'r', label: 'Place r in the row, from 0', min: 0, max: 8, step: 1, start: 2 },
  ],
  at: ({ n, r }) => ({ n, r: Math.min(n, r) }),
  read: ({ n, r: asked }) => {
    const r = Math.min(n, asked);
    const c = choose(n, r);
    return [
      ['The number', String(c)],
      [`Term ${r + 1} of (a + b)${sup(n)}`, `${c === 1 && n > 0 ? '' : c}${power('a', n - r)}${power('b', r)}`],
      ['The row adds up to', String(2 ** n)],
    ];
  },
  tasks: [
    { ask: 'Find the 20.', done: ({ n, r }) => choose(n, Math.min(n, r)) === 20, why: 'The middle of row 6: 10 + 10 from the row above, or 6 choose 3.' },
    { ask: 'Find the row that adds up to 256.', done: ({ n }) => n === 8, why: 'Set a = b = 1 and (1 + 1)⁸ = 256. Each row doubles the one above.' },
  ],
};

export const twoDigits = {
  controls: [
    { id: 't', label: 'Tens digit t', min: 1, max: 9, step: 1, start: 5 },
    { id: 'u', label: 'Units digit u', min: 0, max: 9, step: 1, start: 2 },
  ],
  at: ({ t, u }) => ({
    max: 100,
    bars: [
      { label: ['Number', '10t + u'], parts: [[10 * t, String(10 * t)], [u, String(u)]], top: String(10 * t + u) },
      { label: ['Reversed', '10u + t'], parts: [[10 * u, String(10 * u)], [t, String(t)]], top: String(10 * u + t) },
      { label: ['Difference', '9(t − u)'], value: 9 * Math.abs(t - u), top: num(9 * (t - u)), colour: 2 },
    ],
  }),
  read: ({ t, u }) => [['Digit sum', String(t + u)], ['Number ÷ digit sum', num((10 * t + u) / (t + u))]],
  tasks: [
    { ask: 'The digits add up to 11, and reversing them makes the number 45 less.', done: ({ t, u }) => t + u === 11 && t - u === 5, why: '9(t − u) = 45 gives t − u = 5, and with t + u = 11 the number is 83.' },
    { ask: 'Find a number that is exactly 7 times the sum of its digits.', done: ({ t, u }) => t === 2 * u, why: '10t + u = 7t + 7u leaves t = 2u: 21, 42, 63 and 84 all work.' },
  ],
};

export const variation = {
  controls: [
    { id: 'k', label: 'Constant k', min: 1, max: 4, step: 0.5, start: 2 },
    { id: 'x', label: 'x', min: 0.5, max: 4, step: 0.5, start: 2 },
  ],
  at: ({ k, x }) => ({
    series: [
      { f: (t) => k * t, label: `y = ${num(k)}x`, colour: colourOf(0) },
      { f: (t) => k / t, label: `y = ${num(k)}/x`, colour: colourOf(1) },
      { f: (t) => k / (t * t), label: `y = ${num(k)}/x²`, dashed: true, colour: colourOf(2) },
    ],
    marks: [{ x }],
  }),
  read: ({ k, x }) => [['Direct', num(k * x)], ['Inverse', num(k / x)], ['Inverse-square', num(k / (x * x), 3)]],
  tasks: [
    { ask: 'Find the x where all three agree.', done: ({ x }) => x === 1, why: 'At x = 1 each of them is just k, which is how k is found: from one known pair.' },
    { ask: 'Take x from 1 to 4. The inverse falls to a quarter. What does the inverse-square do?', done: ({ x }) => x === 4, why: 'It falls to a sixteenth. Four times as far from a lamp leaves one sixteenth of the light.' },
  ],
};

const when = (t) => (t === 0 ? 'now' : t > 0 ? `in ${t} year${t === 1 ? '' : 's'}` : `${-t} year${t === -1 ? '' : 's'} ago`);
export const ages = {
  controls: [{ id: 't', label: 'Years from now', min: -12, max: 30, step: 1, start: 0, show: when }],
  at: ({ t }) => ({
    max: 70,
    bars: [
      { label: ['Son', 'now'], value: 12, top: '12', colour: 0 },
      { label: ['Father', 'now'], value: 36, top: '36', colour: 1 },
      { label: ['Son', when(t)], value: 12 + t, top: String(12 + t), colour: 0 },
      { label: ['Father', when(t)], value: 36 + t, top: String(36 + t), colour: 1 },
    ],
  }),
  read: ({ t }) => [['The gap', '24 years'], ['Father ÷ son', t === -12 ? 'son just born' : num((36 + t) / (12 + t))], ['Their ages add to', String(48 + 2 * t)]],
  tasks: [
    { ask: 'When is the father twice as old as his son?', done: ({ t }) => 36 + t === 2 * (12 + t), why: 'In 12 years: 48 and 24. The gap stays 24, and twice as old means the son’s age equals the gap.' },
    { ask: 'When was he five times as old?', done: ({ t }) => 36 + t === 5 * (12 + t), why: 'Six years ago: 30 and 6. The gap of 24 was then four times the son’s age.' },
  ],
};

/** V litres at C% stirred into 30 L of 20%. */
export const mixed = ({ V, C }) => ({ pure: 6 + (C * V) / 100, total: 30 + V, strength: (100 * (6 + (C * V) / 100)) / (30 + V) });
export const mixture = {
  controls: [
    { id: 'V', label: 'Litres added', min: 0, max: 60, step: 1, start: 5, unit: 'L' },
    { id: 'C', label: 'Strength of what’s added', min: 0, max: 100, step: 10, start: 50, unit: '%' },
  ],
  at: (v) => {
    const { total, strength } = mixed(v);
    return {
      full: 90,
      signs: ['+', '='],
      tanks: [
        { label: 'In the tank', amount: 30, strength: 20, says: '30 L of 20%' },
        { label: 'Added', amount: v.V, strength: v.C, says: `${v.V} L of ${v.C}%` },
        { label: 'Mixture', amount: total, strength, says: `${total} L of ${pct(strength)}` },
      ],
    };
  },
  read: (v) => [['Pure acid', `6 + ${num((v.C * v.V) / 100, 1)} = ${num(mixed(v).pure, 1)} L`], ['Strength', pct(mixed(v).strength)]],
  tasks: [
    { ask: 'Add 50% acid until the mixture is 30%.', done: ({ V, C }) => C === 50 && V === 15, why: '6 L and 7.5 L of pure acid make 13.5 L, in 45 L of mixture: 30%.' },
    { ask: 'Use water (0%) to bring the 20% down to 12%.', done: ({ V, C }) => C === 0 && V === 20, why: 'Water adds no acid: the same 6 L, now in 50 L, is 12%.' },
  ],
};

const clockTime = (h, m) => {
  const hour = m >= 60 ? (h % 12) + 1 : h;
  const min = m % 60;
  return `${hour}:${min < 10 ? '0' : ''}${num(min, 1)}`;
};
export const clockHands = {
  controls: [
    { id: 'm', label: 'Minutes past', min: 0, max: 60, step: 0.5, start: 0, unit: 'min' },
    { id: 'h', label: 'Hour', min: 1, max: 12, step: 1, start: 3 },
  ],
  at: ({ h, m }) => ({ hour: h, minute: m }),
  read: ({ h, m }) => [['Time', clockTime(h, m)], ['Angle between the hands', `${num(handsAt(h, m).angle)}°`]],
  tasks: [
    { ask: 'After 3:00, bring the hands together.', done: ({ h, m }) => h === 3 && handsAt(h, m).angle < 1, why: 'The minute hand starts 90° behind and gains 5.5° a minute: 90 ÷ 5.5 = 16.36 minutes.' },
    { ask: 'After 3:00, put them in a straight line.', done: ({ h, m }) => h === 3 && handsAt(h, m).angle > 179, why: 'It must gain the 90° and 180° more: 270 ÷ 5.5 = 49.09 minutes.' },
  ],
};

export const catchUpAt = ({ slow, fast, wait }) => (fast > slow ? (fast * wait) / (fast - slow) : Infinity);
export const chase = {
  controls: [
    { id: 'slow', label: 'First car', min: 20, max: 60, step: 5, start: 40, unit: 'km/h' },
    { id: 'fast', label: 'Second car', min: 40, max: 100, step: 5, start: 60, unit: 'km/h' },
    { id: 'wait', label: 'Second car leaves later by', min: 0.5, max: 3, step: 0.5, start: 1, unit: 'h' },
  ],
  at: (v) => {
    const t = catchUpAt(v);
    const d = v.slow * t;
    return {
      series: [
        { f: (x) => v.slow * x, label: 'first car', colour: colourOf(0) },
        { points: [[0, 0], [v.wait, 0], [8, v.fast * (8 - v.wait)]], label: 'second car', colour: colourOf(1) },
      ],
      marks: t <= 8 && d <= 400 ? [{ at: [t, d] }] : [],
    };
  },
  read: (v) => {
    const t = catchUpAt(v);
    return [
      ['Head start', `${num(v.slow * v.wait)} km`],
      ['Gains each hour', `${num(v.fast - v.slow)} km`],
      ['Caught after', Number.isFinite(t) ? `${num(t)} h, at ${num(v.slow * t, 0)} km` : 'never'],
    ];
  },
  tasks: [
    { ask: 'Have the second car catch up exactly 4 hours after the first one left.', done: (v) => Math.abs(catchUpAt(v) - 4) < 1e-9, why: 'Head start ÷ the speed it gains = the chase. Both have covered the same distance where the lines cross.' },
    { ask: 'Make it impossible to catch up.', done: ({ slow, fast }) => fast <= slow, why: 'With no speed to gain, the head start never shrinks: the lines never meet.' },
  ],
};

/** When the job is done: A alone for `wait` hours, then with B. */
export const doneAt = ({ A, B, wait }) => (wait >= A ? A : wait + (1 - wait / A) / (1 / A + 1 / B));
export const work = {
  controls: [
    { id: 'A', label: 'A alone takes', min: 2, max: 12, step: 1, start: 6, unit: 'h' },
    { id: 'B', label: 'B alone takes', min: 2, max: 12, step: 1, start: 3, unit: 'h' },
    { id: 'wait', label: 'B joins after', min: 0, max: 5, step: 0.5, start: 2, unit: 'h' },
  ],
  at: (v) => {
    const end = doneAt(v);
    return {
      series: [
        { points: v.wait > 0 && v.wait < v.A ? [[0, 0], [v.wait, v.wait / v.A], [end, 1]] : [[0, 0], [end, 1]], label: 'A, then A and B', colour: colourOf(0) },
        { points: [[0, 0], [v.A, 1]], label: 'A alone', dashed: true, colour: colourOf(1) },
      ],
      marks: [{ at: [end, 1], label: `${num(end)} h` }],
    };
  },
  read: (v) => [['A’s rate', `1/${v.A} an hour`], ['Together', `${num(1 / v.A + 1 / v.B, 3)} an hour`], ['Done at', `${num(doneAt(v))} h`]],
  tasks: [
    { ask: 'A takes 6 h and B takes 3 h. Let them start together.', done: ({ A, B, wait }) => A === 6 && B === 3 && wait === 0, why: '1/6 + 1/3 = 1/2 of the job each hour, so 2 h. Averaging the times (4.5 h) is the trap.' },
    { ask: 'Find two workers who take exactly 4 h together from the start.', done: ({ A, B, wait }) => wait === 0 && Math.abs(1 / A + 1 / B - 0.25) < 1e-9, why: 'Their rates must add up to 1/4: 8 and 8, or 6 and 12.' },
  ],
};

export const interest = {
  controls: [
    { id: 'r', label: 'Rate a year', min: 2, max: 14, step: 1, start: 10, unit: '%' },
    { id: 'n', label: 'Years', min: 1, max: 10, step: 1, start: 10 },
  ],
  at: ({ r, n }) => ({
    y: [0, 40000],
    series: [
      { f: (t) => 10000 * (1 + r / 100) ** t, label: 'compound', colour: colourOf(0) },
      { f: (t) => 10000 * (1 + (r / 100) * t), label: 'simple', dashed: true, colour: colourOf(1) },
    ],
    marks: [{ at: [n, 10000 * (1 + r / 100) ** n] }],
  }),
  read: ({ r, n }) => {
    const [c, s] = [10000 * (1 + r / 100) ** n, 10000 * (1 + (r / 100) * n)];
    return [['Simple', peso(s)], ['Compound', peso(c)], ['Interest on interest', peso(c - s)]];
  },
  tasks: [
    { ask: 'The rule of 72 says money at 9% doubles in 72 ÷ 9 = 8 years. Check it.', done: ({ r, n }) => r === 9 && n === 8, why: 'Compounded, ₱10,000 becomes ₱19,926. The rule is a close estimate, good for checking an answer.' },
    { ask: 'At 10%, find the first year compound leads simple by more than ₱1,000.', done: ({ r, n }) => r === 10 && n === 5, why: 'Year 5: ₱16,105 against ₱15,000. The gap grows faster every year after.' },
  ],
};

export const progression = {
  controls: [
    { id: 'a', label: 'First term', min: 1, max: 10, step: 1, start: 4 },
    { id: 'd', label: 'Common difference', min: 0, max: 5, step: 1, start: 3 },
    { id: 'n', label: 'Number of terms', min: 2, max: 10, step: 1, start: 6 },
  ],
  at: ({ a, d, n }) => ({
    max: Math.max(12, (a + (n - 1) * d) * 1.08),
    bars: line(n).map((i) => ({ label: String(i + 1), value: a + i * d, top: String(a + i * d), colour: i === 0 || i === n - 1 ? 1 : 0 })),
  }),
  read: ({ a, d, n }) => [['First + last', String(2 * a + (n - 1) * d)], ['Their average × terms', `${num((2 * a + (n - 1) * d) / 2)} × ${n}`], ['Sum', num((n / 2) * (2 * a + (n - 1) * d))]],
  tasks: [
    { ask: 'Add up the first ten odd numbers.', done: ({ a, d, n }) => a === 1 && d === 2 && n === 10, why: '1 + 3 + … + 19 = 100, which is 10². The first n odd numbers always add up to n².' },
    { ask: 'With a difference of 3, make a sum of 45.', done: ({ a, d, n }) => d === 3 && (n / 2) * (2 * a + (n - 1) * d) === 45, why: 'Five terms from 3: 3, 6, 9, 12 and 15. Their average is the middle one, 9.' },
  ],
};

export const bounce = {
  controls: [
    { id: 'r', label: 'Rebounds to this much of its height', min: 0.1, max: 0.9, step: 0.05, start: 0.75 },
    { id: 'H', label: 'Dropped from', min: 5, max: 20, step: 1, start: 10, unit: 'm' },
  ],
  at: ({ r, H }) => {
    const limit = (H * (1 + r)) / (1 - r);
    return {
      y: [0, Math.max(80, limit * 1.14)],
      series: [{ points: line(11).map((n) => [n, H + ((2 * H * r) / (1 - r)) * (1 - r ** n)]) }],
      marks: [{ y: limit, label: `limit ${num(limit, 1)} m` }],
    };
  },
  read: ({ r, H }) => [
    ['First rebound', `${num(H * r)} m`],
    ['After 10 bounces', `${num(H + ((2 * H * r) / (1 - r)) * (1 - r ** 10), 1)} m`],
    ['In all', `${num((H * (1 + r)) / (1 - r), 1)} m`],
  ],
  tasks: [
    { ask: 'What rebound makes a 10 m drop travel 30 m in all?', done: ({ r, H }) => H === 10 && r === 0.5, why: '10 m down, then 5 up and 5 down, 2.5 and 2.5, and so on: 10 + 2(5 + 2.5 + …) = 10 + 20.' },
    { ask: 'From 10 m, make it rebound to 0.9. Are ten bounces close to the limit?', done: ({ r, H }) => H === 10 && r === 0.9, why: 'No: 127 m of 190 m. The nearer r is to 1, the longer the sum takes to settle, and at 1 it never does.' },
  ],
};

export const wholeAnswers = ({ a, b, c }) => line(Math.floor(c / a)).map((i) => i + 1).filter((x) => c - a * x > 0 && (c - a * x) % b === 0).map((x) => [x, (c - a * x) / b]);
export const lattice = {
  controls: [
    { id: 'a', label: 'a, times x', min: 2, max: 12, step: 1, start: 6 },
    { id: 'b', label: 'b, times y', min: 2, max: 12, step: 1, start: 9 },
    { id: 'c', label: 'The total c', min: 20, max: 120, step: 1, start: 90 },
  ],
  at: ({ a, b, c }) => ({
    x: [0, Math.ceil((c / a) * 1.05)],
    y: [0, Math.ceil((c / b) * 1.12)],
    series: [
      { points: [[0, c / b], [c / a, 0]], label: `${a}x + ${b}y = ${c}`, colour: colourOf(0) },
      { points: wholeAnswers({ a, b, c }), dots: true, label: 'whole numbers', colour: colourOf(1) },
    ],
  }),
  read: (v) => [['gcd(a, b)', String(gcd(v.a, v.b))], ['Does it divide c?', v.c % gcd(v.a, v.b) === 0 ? 'yes' : 'no'], ['Positive answers', String(wholeAnswers(v).length)]],
  tasks: [
    { ask: 'Make it impossible: a line that misses every whole-number point.', done: ({ a, b, c }) => c % gcd(a, b) !== 0, why: 'ax + by is always a multiple of gcd(a, b). If c isn’t, no whole numbers can reach it.' },
    { ask: 'Get exactly one positive answer.', done: (v) => wholeAnswers(v).length === 1, why: 'Answers sit b/gcd apart in x, so large coefficients and a small total leave room for only one.' },
  ],
};

export const overlap = {
  controls: [{ id: 'ab', label: 'Take both', min: 5, max: 25, step: 1, start: 14 }],
  at: ({ ab }) => ({ counts: { a: 30 - ab, b: 25 - ab, ab, none: ab - 5 } }),
  read: ({ ab }) => [['30 + 25 − both', String(55 - ab)], ['Of 50, neither', String(ab - 5)]],
  tasks: [
    { ask: 'Set it so everyone takes at least one.', done: ({ ab }) => ab === 5, why: '30 + 25 is 5 more than the 50 there are, so at least 5 must be counted twice.' },
    { ask: 'Set it so everyone in Chemistry also takes Physics.', done: ({ ab }) => ab === 25, why: 'All 25 are in the overlap: one group sits inside the other, and the two together are just the 30.' },
  ],
};

export const seesaw = {
  controls: [
    { id: 'pivot', label: 'Fulcrum from the 300 N end', min: 0.2, max: 1.8, step: 0.1, start: 0.5, unit: 'm' },
    { id: 'right', label: 'Your force', min: 0, max: 300, step: 5, start: 40, unit: 'N' },
  ],
  at: ({ pivot, right }) => ({ length: 2, left: 300, pivot, right }),
  read: ({ pivot, right }) => [['Load’s moment', `${num(300 * pivot, 1)} N·m`], ['Yours', `${num(right * (2 - pivot), 1)} N·m`]],
  tasks: [
    { ask: 'Balance the 300 N with the fulcrum 0.5 m from it.', done: ({ pivot, right }) => pivot === 0.5 && right === 100, why: '300 × 0.5 = 100 × 1.5: 150 N·m on each side.' },
    { ask: 'Now balance it with only 75 N.', done: ({ pivot, right }) => right === 75 && pivot === 0.4, why: '300 × 0.4 = 75 × 1.6. Bring the fulcrum nearer the load and your arm grows as its arm shrinks.' },
  ],
};
