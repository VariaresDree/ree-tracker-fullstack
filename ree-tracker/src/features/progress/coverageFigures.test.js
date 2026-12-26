import { describe, it, expect } from 'vitest';
import { behindBoard, byNeed, loopVerdict, nextStep, paceLine, percentText, sumTopics, weekColumns } from './coverageFigures';

describe('bank coverage in words', () => {
  it('a percent never rounds up to done, or down to nothing', () => {
    expect([[0, 0], [0, 50], [1, 48996], [1974, 48996], [500, 1000], [999, 1000], [10, 10]].map(([a, b]) => percentText(a, b)))
      .toEqual(['0%', '0%', 'under 0.1%', '4%', '50%', '99%', '100%']);
  });

  it('the next step is within reach, and the last one is the whole topic', () => {
    expect(nextStep(0, 2258)).toEqual({ to: 10, left: 10, all: false });
    expect(nextStep(10, 2258)).toEqual({ to: 25, left: 15, all: false });
    expect(nextStep(581, 49692)).toEqual({ to: 1000, left: 419, all: false });
    expect(nextStep(60, 94)).toEqual({ to: 94, left: 34, all: true });
    expect(nextStep(60000, 70000)).toEqual({ to: 70000, left: 10000, all: true });
    expect(nextStep(94, 94)).toBeNull();
  });

  it('totals, and first the topics with many board items and few answers', () => {
    const topics = [
      { topic: 'Algebra', total: 2976, seen: 89, right: 46 }, { topic: 'Calculus 1', total: 2146, seen: 23, right: 8 },
      { topic: 'Trigonometry', total: 10, seen: 10, right: 9 }, { topic: 'Vector Analysis', total: 430, seen: 9, right: 6 },
    ];
    expect(sumTopics(topics)).toEqual({ total: 5562, seen: 131, right: 69, left: 5431 });
    expect(byNeed('Mathematics', topics).map((t) => t.topic)).toEqual(['Calculus 1', 'Vector Analysis', 'Algebra', 'Trigonometry']);
  });

  it('names the subject well under its share of the board, and none when they are close', () => {
    expect(behindBoard({ Mathematics: 350, ESAS: 71, EE: 129 })).toEqual({ subject: 'EE', share: 23, board: 45 });
    expect(behindBoard({ Mathematics: 25, ESAS: 30, EE: 45 })).toBeNull();
    expect(behindBoard({ Mathematics: 5, ESAS: 0, EE: 0 })).toBeNull();
  });

  it('eight weeks to this one, the empty ones too', () => {
    const weeks = weekColumns([{ week: '2026-12-07', answered: 9, fresh: 4 }, { week: '2026-12-21', answered: 3, fresh: 1 }], '2026-12-27'); // a Sunday
    expect(weeks).toHaveLength(8);
    expect(weeks[0].week).toBe('2026-11-02');
    expect(weeks.slice(-3)).toEqual([{ week: '2026-12-07', answered: 9, fresh: 4 }, { week: '2026-12-14', answered: 0, fresh: 0 }, { week: '2026-12-21', answered: 3, fresh: 1 }]);
    expect(weekColumns([], '2026-12-28').at(-1).week).toBe('2026-12-28'); // a Monday
  });

  it('says new, a mix or a loop, and nothing on a handful of answers', () => {
    const say = (answered, fresh) => loopVerdict([{ answered, fresh }]).title;
    expect(say(5, 5)).toMatch(/Too few/);
    expect(say(100, 80)).toBe('Mostly new questions');
    expect(say(100, 40)).toMatch(/mix/);
    expect(say(100, 10)).toMatch(/seen before/);
  });

  it('where the pace leads by the exam', () => {
    expect(paceLine({ seen: 1000, total: 10000 }, 400, 70)).toBe('At about 100 new ones a week, you’ll have answered about 2,000 by your exam.');
    expect(paceLine({ seen: 9900, total: 10000 }, 400, 70)).toMatch(/every one by your exam/);
    expect(paceLine({ seen: 1000, total: 10000 }, 400, null)).toBeNull();
    expect(paceLine({ seen: 1000, total: 10000 }, 0, 70)).toBeNull();
  });
});
