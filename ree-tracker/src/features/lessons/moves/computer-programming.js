// The moving drawing of Library › Lessons › Computer Programming (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { count, num } from '../figures/moving';

export const growth = {
  controls: [{ id: 'n', label: 'Input size n', min: 1, max: 40, step: 1, start: 8 }],
  at: ({ n }) => ({ marks: [{ x: n, label: `n = ${n}` }] }),
  read: ({ n }) => [['log n', num(Math.log2(n), 1)], ['n', String(n)], ['n log n', num(n * Math.log2(n), 0)], ['n squared', count(n * n)]],
  tasks: [
    { ask: 'Double the input from 8 to 16.', done: ({ n }) => n === 16, why: 'log n takes one more step, n doubles, and n squared goes from 64 to 256. Doubling the input shows which kind of growth you have.' },
    { ask: 'Find the first n whose square passes 1,000 steps.', done: ({ n }) => n === 32, why: 'At 32, n squared is 1,024 while n log n is 160. That gap is why a good sort beats comparing every pair.' },
  ],
};
