import { describe, it, expect } from 'vitest';
import { forecastHeadline } from './forecastHeadline';

const at = (mean, subjects = { Mathematics: { expected: 72 }, ESAS: { expected: 71 }, EE: { expected: 70 } }) => ({ projectedGWA: { mean }, subjects });

describe('forecastHeadline', () => {
  it('says how far the pass mark is, in points', () => {
    expect(forecastHeadline({ projection: at(54.2) })).toBe('16 points short of the pass mark');
    expect(forecastHeadline({ projection: at(68.9) })).toBe('1 point short of the pass mark');
    expect(forecastHeadline({ projection: at(70.3), pass: 0.5 })).toBe('Right at the pass mark');
  });

  it('says "On track" only when passing is likely', () => {
    expect(forecastHeadline({ projection: at(74), pass: 0.8 })).toBe('On track: 4 points above the pass mark');
    expect(forecastHeadline({ projection: at(74), pass: 0.6 })).toBe('4 points above the pass mark, but not safe yet');
    // A server that sends no chance: never assume it.
    expect(forecastHeadline({ projection: at(74) })).toBe('4 points above the pass mark, but not safe yet');
  });

  // Real engine output: 77.7 on average, Math at 51, and 52% to pass.
  it('names a subject that could still fall under the floor', () => {
    const p = at(77.7, { Mathematics: { expected: 51.3, low: 44 }, ESAS: { expected: 85, low: 80 }, EE: { expected: 88, low: 82 } });
    expect(forecastHeadline({ projection: p, pass: 0.52 })).toBe('8 points above the pass mark, but Math could fall under the 50% floor');
  });

  it('a subject under the floor comes first, whatever the average is', () => {
    const math = (n) => ({ Mathematics: { expected: n }, ESAS: { expected: 78 }, EE: { expected: 80 } });
    expect(forecastHeadline({ projection: at(71.4, math(47.2)), pass: 0.2 })).toBe('Math is under the 50% floor');
    expect(forecastHeadline({ projection: at(68.5, math(33.3)), pass: 0.02 })).toBe('Math is under the 50% floor, and the average is 2 points short');
  });

  it('doesn’t call it early, or without a projection', () => {
    expect(forecastHeadline({ projection: at(54), early: true })).toBe('Too early to call');
    expect(forecastHeadline({ projection: null })).toBe('Projected board outcome');
  });
});
