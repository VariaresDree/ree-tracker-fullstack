import { describe, it, expect } from 'vitest';
import { byLeastCovered, loopVerdict, paceLine, percentText, recentWeeks, sumTopics } from './coverageFigures';

describe('bank coverage in words', () => {
  it('a percent never rounds up to done, or down to nothing', () => {
    expect([[0, 0], [0, 50], [1, 48996], [1974, 48996], [500, 1000], [999, 1000], [10, 10]].map(([a, b]) => percentText(a, b)))
      .toEqual(['0%', '0%', 'under 0.1%', '4%', '50%', '99%', '100%']);
  });

  it('totals, and the least covered topic first', () => {
    const topics = [{ topic: 'a', total: 10, seen: 5, right: 4 }, { topic: 'b', total: 20, seen: 0, right: 0 }, { topic: 'c', total: 40, seen: 0, right: 0 }];
    expect(sumTopics(topics)).toEqual({ total: 70, seen: 5, right: 4, left: 65 });
    expect(byLeastCovered(topics).map((t) => t.topic)).toEqual(['c', 'b', 'a']);
  });

  it('the last four weeks, this one included', () => {
    const weeks = ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'].map((week) => ({ week, answered: 1, fresh: 1 }));
    expect(recentWeeks(weeks, '2026-12-27').map((w) => w.week)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21']);
    expect(recentWeeks(weeks, '2026-12-21')).toHaveLength(4); // a Monday
  });

  it('says new, a mix or a loop, and nothing on a handful of answers', () => {
    const say = (answered, fresh) => loopVerdict([{ answered, fresh }]).title;
    expect(say(5, 5)).toMatch(/Too few/);
    expect(say(100, 80)).toBe('Mostly new questions');
    expect(say(100, 40)).toMatch(/mix/);
    expect(say(100, 10)).toMatch(/seen before/);
  });

  it('where the pace leads by the exam', () => {
    expect(paceLine({ seen: 1000, total: 10000 }, 400, 70)).toBe('At about 100 new questions a week, you’ll have answered about 2,000 (20%) by your exam.');
    expect(paceLine({ seen: 9900, total: 10000 }, 400, 70)).toMatch(/all of them by your exam/);
    expect(paceLine({ seen: 1000, total: 10000 }, 400, null)).toMatch(/9,000 to go/);
    expect(paceLine({ seen: 1000, total: 10000 }, 0, 70)).toBeNull();
  });
});
