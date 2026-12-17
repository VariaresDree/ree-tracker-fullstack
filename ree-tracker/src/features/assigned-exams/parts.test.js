import { describe, it, expect } from 'vitest';
import { examParts, partLabel } from './parts';

describe('examParts', () => {
  it('splits a long paper evenly, covering every item once, with its share of the time', () => {
    const parts = examParts({ itemCount: 114, timeLimitSecs: 410 * 60 });
    expect(parts).toEqual([{ from: 1, to: 57, timeLimitSecs: 205 * 60 }, { from: 58, to: 114, timeLimitSecs: 205 * 60 }]);
    expect(partLabel(parts[1])).toBe('Items 58–114');
    for (const itemCount of [61, 99, 149, 236, 300]) {
      const list = examParts({ itemCount, timeLimitSecs: itemCount * 96 });
      expect(list[0].from).toBe(1);
      expect(list.at(-1).to).toBe(itemCount);
      list.slice(1).forEach((p, i) => expect(p.from).toBe(list[i].to + 1));
      const sizes = list.map((p) => p.to - p.from + 1);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it('leaves a set of 60 or fewer whole', () => {
    expect(examParts({ itemCount: 60, timeLimitSecs: 3600 })).toEqual([]);
    expect(examParts()).toEqual([]);
  });
});
