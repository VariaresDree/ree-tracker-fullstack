import { describe, it, expect } from 'vitest';
import { needsOf, waitingIn } from './needs';

const CLEAR = { reports: 0, profiles: 0, questions: 0, cards: 0, explanations: 0, keyChecks: 0, repeats: 0, errors: 0, nights: 1, active: 12, quiet: 3, newlyQuiet: 0 };
const titles = (counts, jobs = []) => needsOf({ counts: { ...CLEAR, ...counts }, jobs }).map((n) => n.title);

describe('needsOf', () => {
  it('is empty when nothing waits, long-quiet learners included', () => {
    expect(titles({})).toEqual([]);
  });
  it('says one and many properly', () => {
    expect(titles({ reports: 1, keyChecks: 5, newlyQuiet: 1, errors: 2 })).toEqual(['1 question reported by learners', '1 learner went quiet this week', '5 signs of a wrong key', '2 kinds of error in the last 7 days']);
    expect(titles({ repeats: 1 })).toEqual(['1 question in the bank twice']);
    expect(titles({ questions: 1240 })).toEqual(['1,240 new questions to review']);
  });
  it('puts what learners wait for, and what has stopped, first', () => {
    const got = needsOf({ counts: { ...CLEAR, nights: 0, errors: 1, cards: 2, reports: 3 }, jobs: [{ job: 'reminders', state: 'failed' }, { job: 'subtopic-tags', state: 'late' }] });
    expect(got.map((n) => n.id)).toEqual(['reports', 'job-reminders', 'job-subtopic-tags', 'night', 'cards', 'errors']);
    expect(got[1].title).toBe('Daily reminders failed last time');
    expect(got[2].title).toBe('Subtopic tagging hasn’t run on time');
  });
  it('doesn’t claim a job is in trouble when it couldn’t be checked', () => {
    expect(needsOf({ counts: CLEAR, jobs: null })).toEqual([]);
  });
});

describe('waitingIn', () => {
  it('adds up what each screen holds', () => {
    const w = waitingIn({ counts: { ...CLEAR, reports: 2, questions: 3, keyChecks: 5, profiles: 1, newlyQuiet: 1, errors: 2 }, jobs: [{ job: 'reminders', state: 'late' }] });
    expect([w.questions.n, w.learners.n, w.health.n, w.references.n]).toEqual([10, 2, 3, 0]);
  });
});
