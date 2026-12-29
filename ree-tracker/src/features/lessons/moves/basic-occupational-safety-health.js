// The moving drawing of Library › Lessons › Basic Occupational Safety and Health (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

export const hoursAt = (dba) => 8 / 2 ** ((dba - 90) / 5);
export const doseOf = ({ L, T }) => (100 * T) / hoursAt(L);
export const noise = {
  controls: [
    { id: 'L', label: 'Sound level', min: 85, max: 110, step: 1, start: 90, unit: 'dBA' },
    { id: 'T', label: 'Hours worked in it', min: 0.5, max: 12, step: 0.5, start: 8, unit: 'h' },
  ],
  at: ({ L, T }) => ({ marks: [{ at: [L, T], label: `${num(L)} dBA, ${num(T)} h` }] }),
  read: (v) => [['Hours allowed', `${num(hoursAt(v.L))} h`], ['Noise dose', `${num(doseOf(v), 0)}%`], ['The shift is', doseOf(v) <= 100 ? 'within the limit' : 'over the limit']],
  tasks: [
    { ask: 'Work a full 8 hours at 95 dBA.', done: ({ L, T }) => L === 95 && T === 8, why: 'Only 5 dB more is twice the dose: 200%. The limit there is 4 hours.' },
    { ask: 'At 100 dBA, find a shift that stays within the limit.', done: (v) => v.L === 100 && doseOf(v) <= 100, why: 'Two hours at most. Doses from different places add up, so 1 hour at 100 dBA leaves only half of the day’s allowance.' },
  ],
};
