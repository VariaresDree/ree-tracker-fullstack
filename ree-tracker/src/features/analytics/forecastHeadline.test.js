import { describe, it, expect } from 'vitest';
import { forecastHeadline } from './forecastHeadline';

const at = (mean, subjects = { Mathematics: { expected: 72 }, ESAS: { expected: 71 }, EE: { expected: 70 } }) => ({ projectedGWA: { mean }, subjects });

describe('forecastHeadline', () => {
  it('says how far the pass mark is, in points', () => {
    expect(forecastHeadline({ projection: at(54.2) })).toBe('16 points short of the pass mark');
    expect(forecastHeadline({ projection: at(68.9) })).toBe('1 point short of the pass mark');
    expect(forecastHeadline({ projection: at(74) })).toBe('On track: 4 points above the pass mark');
    expect(forecastHeadline({ projection: at(70.3) })).toBe('Right at the pass mark');
  });

  // The average can pass while a subject fails: that is not "on track".
  it('a subject under the floor comes before a passing average', () => {
    const p = at(71.4, { Mathematics: { expected: 47.2 }, ESAS: { expected: 78 }, EE: { expected: 80 } });
    expect(forecastHeadline({ projection: p })).toBe('Math is under the 50% floor');
  });

  it('doesn’t call it early, or without a projection', () => {
    expect(forecastHeadline({ projection: at(54), early: true })).toBe('Too early to call');
    expect(forecastHeadline({ projection: null })).toBe('Projected board outcome');
  });
});
