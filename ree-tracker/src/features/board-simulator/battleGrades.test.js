import { describe, it, expect } from 'vitest';
import { computeBattleDiagnostics } from './battleGrades';

// Sanitized battle questions with the user's picks baked in at submit time —
// no `answer` field until the server's key arrives.
const questions = [
  { id: 'q1', subject: 'Mathematics', subtopic: 'Algebra', userAnswer: '4', userConf: 'HIGH' },
  { id: 'q2', subject: 'EE', subtopic: 'AC Circuits', userAnswer: '10 Ω', userConf: 'HIGH' },
  { id: 'q3', subject: 'EE', subtopic: 'AC Circuits', userAnswer: null, userConf: 'LOW' },
  { id: 'q4', subject: 'ESAS', subtopic: 'Thermo', userAnswer: 'B', userConf: 'MED' },
];

const answerKey = { q1: '4', q2: '20 Ω', q3: 'C', q4: 'B' };

describe('computeBattleDiagnostics', () => {
  it('says what was left blank, how each item went, and where each weak topic is', () => {
    const { diagnostics } = computeBattleDiagnostics({ questions, answerKey, timeSpentPerQuestion: { 0: 1500, 1: 2500 } });
    expect(diagnostics.unansweredItems).toBe(1);
    expect(diagnostics.pacingItems).toHaveLength(4);
    expect(diagnostics.pacingItems[0]).toMatchObject({ order: 1, subject: 'Mathematics', timeSpentMs: 1500, isCorrect: true });
    expect(diagnostics.pacingItems[2]).toMatchObject({ order: 3, timeSpentMs: 0, isCorrect: false });
    expect(diagnostics.weakTopicDetails).toEqual([{ topic: 'AC Circuits', subject: 'EE' }]);
  });

  it('grades against the revealed answer key', () => {
    const { diagnostics } = computeBattleDiagnostics({ questions, answerKey, timeTakenSecs: 300 });
    expect(diagnostics.correctItems).toBe(2); // q1 + q4
    expect(diagnostics.totalItems).toBe(4);
    expect(diagnostics.score).toBe(50);
    // Math 100 / ESAS 100 / EE 0 → 25 + 30 + 0 = the 55% general weighted average.
    expect(diagnostics.generalAverage).toBe(55);
    expect(diagnostics.verdict).toBe('FAILED');
    expect(diagnostics.timeTakenSecs).toBe(300);
  });

  it('a battle on an assigned exam is graded as its one subject, with no floor for a question from another', () => {
    const esas = [1, 2, 3, 4].map((n) => ({ id: `e${n}`, subject: 'ESAS', subtopic: 'Fluids', userAnswer: 'A' }));
    const set = { questions: [...esas, { id: 'x', subject: 'EE', subtopic: 'Waves', userAnswer: 'A' }], answerKey: { e1: 'A', e2: 'A', e3: 'A', e4: 'A', x: 'B' } };
    expect(computeBattleDiagnostics({ ...set, oneSubject: true }).diagnostics).toMatchObject({ score: 80, generalAverage: 80, verdict: 'PASSED', subjectScores: { Math: null, ESAS: 80, EE: null } });
    expect(computeBattleDiagnostics(set).diagnostics.verdict).not.toBe('PASSED');
  });

  it('patches the real answers into the questions for the review screen', () => {
    const { mappedQuestions } = computeBattleDiagnostics({ questions, answerKey });
    expect(mappedQuestions.map((q) => q.answer)).toEqual(['4', '20 Ω', 'C', 'B']);
    // user picks stay intact
    expect(mappedQuestions[1].userAnswer).toBe('10 Ω');
  });

  it('flags high-confidence misses as blind spots', () => {
    const { diagnostics } = computeBattleDiagnostics({ questions, answerKey });
    expect(diagnostics.blindSpots.map((q) => q.id)).toEqual(['q2']); // HIGH conf, wrong
  });

  it('computes per-subject percentages with Mathematics → Math aliasing', () => {
    const { diagnostics } = computeBattleDiagnostics({ questions, answerKey });
    expect(diagnostics.subjectScores.Math).toBe(100);
    expect(diagnostics.subjectScores.EE).toBe(0);
    expect(diagnostics.subjectScores.ESAS).toBe(100);
  });

  it('derives verdict tiers from the score', () => {
    const passing = computeBattleDiagnostics({
      questions: questions.map((q) => ({ ...q, userAnswer: answerKey[q.id] })),
      answerKey,
    });
    expect(passing.diagnostics.score).toBe(100);
    expect(passing.diagnostics.verdict).toBe('PASSED');
  });

  it('handles an empty question set without dividing by zero', () => {
    const { diagnostics } = computeBattleDiagnostics({ questions: [], answerKey: {} });
    expect(diagnostics.score).toBe(0);
    expect(diagnostics.verdict).toBe('FAILED');
  });

  it('patches offline explanations from the explanationKey', () => {
    const explanationKey = { q1: 'Because 2+2=4.', q2: 'Ohms law: V=IR.' };
    const { mappedQuestions } = computeBattleDiagnostics({ questions, answerKey, explanationKey });
    expect(mappedQuestions[0].fixedExplanation).toBe('Because 2+2=4.');
    expect(mappedQuestions[0].explanation).toBe('Because 2+2=4.'); // alias kept in sync
    expect(mappedQuestions[1].fixedExplanation).toBe('Ohms law: V=IR.');
    // No explanation for q3/q4 → null, not undefined
    expect(mappedQuestions[2].fixedExplanation).toBeNull();
  });

  it('tolerates a missing explanationKey (defaults to null)', () => {
    const { mappedQuestions } = computeBattleDiagnostics({ questions, answerKey });
    expect(mappedQuestions[0].fixedExplanation).toBeNull();
  });
});
