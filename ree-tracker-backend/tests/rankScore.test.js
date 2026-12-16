import { describe, it, expect } from 'vitest';
const {
  HALF_LIFE_DAYS, WINDOW_DAYS, RANKED_MIN_ITEMS, GRID_STEP, DEFAULT_WEIGHTS,
  answerWeight, eapEstimate, rankScoreFor, toPercent,
} = require('../src/engine/rankScore');

// n default items (a=1, b=0, c=0.2), weight 1, with `right` of them correct.
const answers = (n, accuracy) => {
  const right = Math.round(n * accuracy);
  return Array.from({ length: n }, (_, i) => ({
    correct: i < right, a: 1, b: 0, c: 0.2, weight: 1,
  }));
};

describe('constants', () => {
  it('match the spec', () => {
    expect(HALF_LIFE_DAYS).toBe(60);
    expect(WINDOW_DAYS).toBe(180);
    expect(RANKED_MIN_ITEMS).toBe(100);
    expect(GRID_STEP).toBe(0.05);
    expect(DEFAULT_WEIGHTS).toEqual({ Mathematics: 0.25, ESAS: 0.30, EE: 0.45 });
  });
});

describe('answerWeight', () => {
  it('halves every 60 days', () => {
    expect(answerWeight(0)).toBe(1);
    expect(answerWeight(60)).toBeCloseTo(0.5, 12);
    expect(answerWeight(120)).toBeCloseTo(0.25, 12);
  });
  it('treats a negative age as zero', () => {
    expect(answerWeight(-5)).toBe(1);
  });
});

describe('eapEstimate', () => {
  it('returns the prior for no answers', () => {
    expect(eapEstimate([])).toEqual({ theta: 0, se: 1, n: 0 });
  });
  it('rises with more correct answers', () => {
    const low = eapEstimate(answers(50, 0.4));
    const high = eapEstimate(answers(50, 0.9));
    expect(high.theta).toBeGreaterThan(low.theta);
    expect(high.n).toBe(50);
  });
  it('is more certain with more answers at the same accuracy', () => {
    expect(eapEstimate(answers(200, 0.7)).se).toBeLessThan(eapEstimate(answers(10, 0.7)).se);
  });
  it('does not underflow with many answers', () => {
    const r = eapEstimate(answers(2000, 0.7));
    expect(Number.isFinite(r.theta)).toBe(true);
    expect(Number.isFinite(r.se)).toBe(true);
  });
  it('counts a down-weighted answer for less', () => {
    const fresh = eapEstimate([{ correct: true, a: 1, b: 0, c: 0.2, weight: 1 }]);
    const old = eapEstimate([{ correct: true, a: 1, b: 0, c: 0.2, weight: 0.25 }]);
    expect(fresh.theta).toBeGreaterThan(old.theta);
  });
});

describe('rankScoreFor', () => {
  it('one-subject learner ranks below a balanced one', () => {
    const oneSubject = rankScoreFor({ Mathematics: answers(300, 0.9) });
    const balanced = rankScoreFor({
      Mathematics: answers(100, 0.7), ESAS: answers(100, 0.7), EE: answers(100, 0.7),
    });
    expect(balanced.score).toBeGreaterThan(oneSubject.score);
  });
  it('is deterministic for identical inputs', () => {
    const rows = { Mathematics: answers(40, 0.6), EE: answers(40, 0.8) };
    expect(rankScoreFor(rows)).toEqual(rankScoreFor(rows));
  });
  it('puts a missing subject at the prior and reports all three', () => {
    const r = rankScoreFor({});
    expect(r.score).toBeCloseTo(-1, 12);
    expect(r.items).toBe(0);
    expect(Object.keys(r.subjects).sort()).toEqual(['EE', 'ESAS', 'Mathematics']);
    expect(r.se).toBeCloseTo(1 * Math.sqrt(0.25 ** 2 + 0.3 ** 2 + 0.45 ** 2), 12);
  });
  it('sums the item counts', () => {
    const r = rankScoreFor({ ESAS: answers(30, 0.5), EE: answers(20, 0.5) });
    expect(r.items).toBe(50);
  });
});

describe('toPercent', () => {
  it('maps the ability scale to 0-100', () => {
    expect(toPercent(-4)).toBe(0);
    expect(toPercent(0)).toBe(50);
    expect(toPercent(4)).toBe(100);
    expect(toPercent(9)).toBe(100);
    expect(toPercent(-9)).toBe(0);
  });
});
