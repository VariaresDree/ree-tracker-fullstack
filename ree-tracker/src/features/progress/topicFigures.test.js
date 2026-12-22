import { describe, it, expect } from 'vitest';
import { boardShare, rightLately, topicResults } from './topicFigures';

const seen = (over) => ({ attempts: 20, correct: 12, totalTime: 0, timedAttempts: 0, masteryN: 10, mastery: 0.5, ...over });

describe('boardShare', () => {
  it('is the items PRC gives a topic, split evenly where topics share a count', () => {
    expect(boardShare('Mathematics', 'Calculus 1')).toBe(15);
    expect(boardShare('Mathematics', 'Algebra')).toBe(2.5); // 5, with Complex Numbers
    expect(boardShare('Mathematics', 'Vector Analysis')).toBe(0); // not itemized
  });
});

describe('rightLately', () => {
  it('is mastery read back as answers right, from the decayed value', () => {
    expect(rightLately(seen({ mastery: 0.9, masteryEffective: 0.6 }))).toBe(64);
    expect(rightLately(seen({ masteryN: 0, mastery: null }))).toBeNull();
  });

  // Three right out of three read "66%, 4 points short": the estimate still
  // leans on its starting guess.
  it('says nothing under five answers', () => {
    expect(rightLately(seen({ masteryN: 4, mastery: 0.63 }))).toBeNull();
    expect(rightLately(seen({ masteryN: 5, mastery: 0.63 }))).toBe(66);
  });
});

describe('topicResults', () => {
  const names = ['Algebra', 'Calculus 1', 'Vector Analysis', 'Trigonometry', 'Calculus 2'];
  const micro = {
    ' algebra ': seen({ mastery: 0.2 }), // 38% lately: 32 short, on 2.5 items
    'Calculus 1': seen({ mastery: 0.54 }), // 60%: 10 short, on 15 items
    'Vector Analysis': seen({ mastery: 0.1 }), // 32%, but worth no items
    Trigonometry: seen({ mastery: 0.95 }), // 87%: past the mark
  };

  it('puts the most to gain on the board first, not the lowest score', () => {
    const { answered, unanswered } = topicResults(names, micro, 'Mathematics', 'lately');
    expect(answered.map((t) => t.name)).toEqual(['Calculus 1', 'Algebra', 'Vector Analysis', 'Trigonometry']);
    expect(answered[0]).toMatchObject({ lately: 60, items: 15 });
    expect(answered[0].gain).toBeCloseTo(1.5); // 10 points of 15 items
    expect(unanswered).toEqual(['Calculus 2']);
  });

  it('carries each topic’s mastery word, from the faded value', () => {
    const own = {
      Algebra: seen({ mastery: 0.9, masteryEffective: 0.6, daysSincePractice: 40 }),
      Trigonometry: seen({ mastery: 0.9 }),
      'Calculus 1': seen({ mastery: 0.7, masteryN: 3 }), // too few answers for a word
    };
    const band = Object.fromEntries(topicResults(names, own, 'Mathematics', 'lately').answered.map((t) => [t.name, t.band]));
    expect(band).toEqual({ Algebra: 'developing', Trigonometry: 'mastered', 'Calculus 1': 'started' });
  });

  // 79.9% rounds to 80%, which the key calls Mastered.
  it('a figure never rounds up past its own word', () => {
    const at = (m) => topicResults(['Algebra'], { Algebra: seen({ mastery: m }) }, 'Mathematics', 'lately').answered[0];
    expect(at(0.849)).toMatchObject({ lately: 79, band: 'proficient' });
    expect(at(0.85)).toMatchObject({ lately: 80, band: 'mastered' });
    expect(at(0.649)).toMatchObject({ lately: 66, band: 'developing' });
    expect(at(0.449)).toMatchObject({ lately: 53, band: 'novice' });
  });

  it('All time is the lowest first, and Speed the slowest', () => {
    const own = {
      Algebra: seen({ correct: 18, totalTime: 200_000, timedAttempts: 2 }),
      Trigonometry: seen({ correct: 5, totalTime: 60_000, timedAttempts: 1 }),
      'Calculus 1': seen({ correct: 10 }), // no timing
    };
    const order = (mode) => topicResults(names, own, 'Mathematics', mode).answered.map((t) => t.name);
    expect(order('all')).toEqual(['Trigonometry', 'Calculus 1', 'Algebra']);
    expect(order('speed')).toEqual(['Algebra', 'Trigonometry', 'Calculus 1']);
  });

  it('says how long ago a fading topic was practised, and nothing for a fresh one', () => {
    const own = {
      Algebra: seen({ mastery: 0.9, masteryEffective: 0.6, daysSincePractice: 40 }),
      Trigonometry: seen({ mastery: 0.9, masteryEffective: 0.88, daysSincePractice: 3 }),
    };
    const [a, t] = topicResults(['Algebra', 'Trigonometry'], own, 'Mathematics', 'lately').answered;
    expect(a.fadingDays).toBe(40);
    expect(t.fadingDays).toBeNull();
  });
});
