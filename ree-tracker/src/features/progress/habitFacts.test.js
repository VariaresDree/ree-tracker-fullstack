import { describe, it, expect } from 'vitest';
import { paceBySubject, quickBands, weekFacts } from './habitFacts';

const TODAY = '2026-12-23';

describe('weekFacts', () => {
  it('counts the last seven days, today last, and sets them against the seven before', () => {
    const f = weekFacts({ '2026-12-23': 5, '2026-12-20': 40, '2026-12-16': 30, '2026-12-01': 9 }, TODAY);
    expect(f.days.map((d) => d.date)).toEqual(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']);
    expect(f).toMatchObject({ studied: 2, answered: 45, before: 30, today: 5, lastDay: '2026-12-23' });
  });

  it('knows the last day studied, however long ago, and none at all', () => {
    expect(weekFacts({ '2026-12-02': 50 }, TODAY)).toMatchObject({ studied: 0, answered: 0, before: 0, lastDay: '2026-12-02' });
    expect(weekFacts({}, TODAY).lastDay).toBeNull();
  });
});

describe('paceBySubject', () => {
  it('averages each subject’s timed answers against its own board pace', () => {
    const topics = {
      Algebra: { subject: 'Mathematics', totalTime: 600_000, timedAttempts: 10, attempts: 10, correct: 9 },
      Trigonometry: { subject: 'Math', totalTime: 1_800_000, timedAttempts: 10, attempts: 10, correct: 4 }, // its old spelling
      Physics: { subject: 'ESAS', totalTime: 700_000, timedAttempts: 4 }, // too few to say
      Machines: { subject: 'EE', totalTime: 2_500_000, timedAttempts: 10, attempts: 20, correct: 5 },
    };
    expect(paceBySubject(topics)).toEqual([
      { subject: 'Mathematics', secs: 120, pace: 180, accuracy: 65 },
      { subject: 'EE', secs: 250, pace: 216, accuracy: 25 },
    ]);
    expect(paceBySubject(undefined)).toEqual([]);
  });
});

describe('quickBands', () => {
  // 81 answers in 5 seconds each read as "you're 45 points worse in the morning".
  it('finds the times of day answered too fast to read anything into', () => {
    const bands = [
      { label: 'Morning', answers: 81, accuracy: 7.4, avgSeconds: 5 },
      { label: 'Early morning', answers: 60, accuracy: 92, avgSeconds: 8 }, // quick and right: they know it
      { label: 'Afternoon', answers: 41, accuracy: 30, avgSeconds: 52 },
      { label: 'Late night', answers: 4, accuracy: 0, avgSeconds: 6 }, // too few to matter
      { label: 'Evening', answers: 50, accuracy: 20, avgSeconds: null },
    ];
    expect(quickBands(bands).map((b) => b.label)).toEqual(['Morning']);
  });
});
