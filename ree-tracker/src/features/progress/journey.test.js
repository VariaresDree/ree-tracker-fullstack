import { describe, it, expect } from 'vitest';
import { mondayOf } from '@ree/shared';
import { balanceLine, changeWords, passPoints, readinessPoints, subjectTrends, trendOf, weekRows } from './journey';

const wk = (week, subject, answered, correct) => ({ week, subject, answered, correct });

describe('trendOf', () => {
  it('reads oldest to newest whatever order it is given, and says how far it moved', () => {
    expect(trendOf([{ day: '2026-11-03', value: 61.6 }, { day: '2026-11-01', value: 55.2 }, { day: '2026-11-02', value: 58 }]))
      .toEqual({ values: [55, 58, 62], latest: 62, change: 7, since: '2026-11-01' });
  });

  it('one point has no change yet; none is no trend', () => {
    expect(trendOf([{ day: '2026-11-01', value: 40 }])).toEqual({ values: [40], latest: 40, change: null, since: '2026-11-01' });
    expect(trendOf([])).toBeNull();
    expect(trendOf([{ day: '2026-11-01', value: NaN }, { value: 3 }])).toBeNull();
    expect(trendOf(null)).toBeNull();
  });
});

describe('points', () => {
  it('readiness is keyed by its Manila day; pass chance becomes a percent', () => {
    // 17:00 UTC is already the next day in Manila.
    expect(readinessPoints([{ createdAt: '2026-11-01T17:00:00Z', score: 62 }])).toEqual([{ day: '2026-11-02', value: 62 }]);
    expect(passPoints([{ day: '2026-11-02', passProbability: 0.354 }])[0].value).toBeCloseTo(35.4);
    expect(readinessPoints(null)).toEqual([]);
    expect(passPoints(undefined)).toEqual([]);
  });
});

describe('subjectTrends', () => {
  it('a point per week with 10 or more answers, per board subject, spellings folded', () => {
    const [math, esas, ee] = subjectTrends([
      wk('2026-11-02', 'Math', 20, 10),
      wk('2026-11-09', 'Mathematics', 20, 15),
      wk('2026-11-09', 'ESAS', 9, 9),
      wk('2026-11-09', 'EE', 10, 7),
    ]);
    expect(math).toEqual({ subject: 'Mathematics', trend: { values: [50, 75], latest: 75, change: 25, since: '2026-11-02' } });
    expect(esas).toEqual({ subject: 'ESAS', trend: null });
    expect(ee.trend).toMatchObject({ latest: 70, change: null });
  });
});

describe('changeWords', () => {
  const at = (change, since = '2026-11-01') => ({ change, since });
  it('says which way, how far and since when', () => {
    expect(changeWords(at(7))).toBe('Up 7 points since Nov 1.');
    expect(changeWords(at(-1))).toBe('Down 1 point since Nov 1.');
    expect(changeWords(at(0))).toBe('Level since Nov 1.');
    expect(changeWords(at(null))).toBeNull();
    expect(changeWords(null)).toBeNull();
  });
});

describe('balanceLine', () => {
  // 2026-11-14 is a Saturday; its week began Monday the 9th.
  const today = '2026-11-14';

  it('the week is Monday first, as the server keys it', () => {
    expect(mondayOf('2026-11-14')).toBe('2026-11-09');
    expect(mondayOf('2026-11-09')).toBe('2026-11-09');
    expect(mondayOf('2026-11-15')).toBe('2026-11-09');
    expect(mondayOf('2026-11-16')).toBe('2026-11-16');
  });

  it('names the subject furthest under its share of the board', () => {
    const items = [wk('2026-11-09', 'Mathematics', 55, 37), wk('2026-11-09', 'ESAS', 21, 16), wk('2026-11-09', 'EE', 24, 18), wk('2026-11-02', 'EE', 200, 1)];
    expect(balanceLine(items, today)).toBe('EE is 45% of the board and 24% of your answers since Monday.');
  });

  it('a balanced week, a short one, or none, has no line', () => {
    expect(balanceLine([wk('2026-11-09', 'Mathematics', 25, 20), wk('2026-11-09', 'ESAS', 30, 20), wk('2026-11-09', 'EE', 45, 30)], today)).toBeNull();
    expect(balanceLine([wk('2026-11-09', 'Mathematics', 19, 1)], today)).toBeNull();
    expect(balanceLine([wk('2026-11-02', 'EE', 30, 20)], today)).toBeNull();
    expect(balanceLine(null, today)).toBeNull();
  });
});

describe('weekRows', () => {
  it('newest week first, a subject with no answers left empty', () => {
    expect(weekRows([wk('2026-11-02', 'Math', 4, 1), wk('2026-11-09', 'EE', 10, 7)])).toEqual([
      { week: '2026-11-09', Mathematics: null, ESAS: null, EE: { pct: 70, answered: 10 } },
      { week: '2026-11-02', Mathematics: { pct: 25, answered: 4 }, ESAS: null, EE: null },
    ]);
  });
});
