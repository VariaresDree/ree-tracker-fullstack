import { describe, it, expect } from 'vitest';
import { calendarLevel, legendRanges } from './calendarLevels';

describe('legendRanges', () => {
  it('names each level’s own days: no count is in two ranges', () => {
    expect(legendRanges(50).map((r) => r.label)).toEqual(['1–14', '15–34', '35–49', '50+']);
  });

  it('agrees with how the days are drawn, for any target, leaving out empty levels', () => {
    for (let target = 1; target <= 200; target += 1) {
      const ranges = legendRanges(target);
      for (let count = 1; count <= target + 2; count += 1) {
        const hit = ranges.filter((r) => count >= r.from && count <= r.to);
        expect(hit.map((r) => r.level), `${count} of ${target}`).toEqual([calendarLevel(count, target)]);
      }
    }
    expect(legendRanges(1).map((r) => r.label)).toEqual(['1+']);
    expect(legendRanges(2).map((r) => r.label)).toEqual(['1', '2+']);
  });
});
