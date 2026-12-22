import { describe, it, expect } from 'vitest';
import { studyWeeks } from './studyWeeks';

describe('studyWeeks', () => {
  // Tuesday 22 December 2026.
  const { weeks, studied, days } = studyWeeks({ '2026-12-21': 30, '2026-12-22': 5, '2026-10-04': 12, '2026-10-03': 99, '2026-12-24': 7 }, '2026-12-22');

  it('is twelve whole weeks from a Sunday, ending with this one', () => {
    expect(weeks).toHaveLength(12);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0]).toEqual({ date: '2026-10-04', count: 12 });
    expect(weeks[11][2]).toEqual({ date: '2026-12-22', count: 5 });
  });

  it('leaves the days still to come blank', () => {
    expect(weeks[11].slice(3)).toEqual([null, null, null, null]);
  });

  it('counts the days studied out of the days so far', () => {
    expect({ studied, days }).toEqual({ studied: 3, days: 80 });
  });
});
