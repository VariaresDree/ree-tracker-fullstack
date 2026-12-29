import { describe, it, expect } from 'vitest';
import { missedTopics } from './missedTopics';

const item = (subject, subtopic, right) => ({ subject, subtopic, answer: 'A', userAnswer: right ? 'A' : right === null ? null : 'B' });

describe('what a sitting says to work on', () => {
  // A short mock: about one question a topic, so nearly every miss is a "weak topic".
  const short = [
    item('EE', 'Electromagnetism', false), item('EE', 'Power System Analysis', false), item('EE', 'Electrical Machinery 1', false),
    item('EE', 'Electric Circuits 1', false), item('EE', 'Electric Circuits 2', true), item('EE', 'Industrial Electronics', true),
    item('ESAS', 'Engineering Economics', false), item('ESAS', 'Fluid Mechanics', true), item('ESAS', 'Material Science', false),
    item('Mathematics', 'Algebra', false), item('Mathematics', 'Calculus 1', false),
  ];

  it('starts with the subject that cost the most of the board, on what the board asks most', () => {
    const { start, topics, subjects, thin } = missedTopics(short);
    // Every Math question was missed, but that is 25 points; two thirds of EE is 30.
    expect(start).toEqual({
      subject: 'EE', right: 2, total: 6, weight: 0.45,
      topics: ['Power System Analysis', 'Electric Circuits 1', 'Electromagnetism'],
    });
    // Then Math (25 points lost) and ESAS (20), each the board's biggest topic first.
    expect(topics.map((t) => t.name)).toEqual([
      'Power System Analysis', 'Electric Circuits 1', 'Electromagnetism', 'Electrical Machinery 1',
      'Calculus 1', 'Algebra', 'Engineering Economics', 'Material Science',
    ]);
    expect(subjects).toBe(3);
    expect(thin).toBe(true);
  });

  it('puts the topic missed most first, a blank counting as missed, and leaves out one at 60%', () => {
    const qs = [
      item('EE', 'Power System Analysis', false),
      item('EE', 'Electrical Machinery 1', false), item('EE', 'Electrical Machinery 1', null), item('EE', 'Electrical Machinery 1', true),
      ...[true, true, true, false, false].map((r) => item('EE', 'Electromagnetism', r)),
    ];
    const { topics, thin } = missedTopics(qs);
    expect(topics.map((t) => [t.name, t.right, t.total])).toEqual([['Electrical Machinery 1', 1, 3], ['Power System Analysis', 0, 1]]);
    expect(thin).toBe(false);
  });

  it('passes over a costly subject with no topic to name', () => {
    const { start } = missedTopics([
      ...[true, true, true, false, false].map((r) => item('EE', 'Electromagnetism', r)),
      item('Mathematics', 'Algebra', false), ...Array.from({ length: 9 }, () => item('Mathematics', 'Calculus 1', true)),
    ]);
    expect(start).toMatchObject({ subject: 'Mathematics', topics: ['Algebra'] });
  });

  it('has nothing to say about a clean sheet, or none', () => {
    expect(missedTopics([item('EE', 'Electromagnetism', true)])).toMatchObject({ topics: [], start: null });
    expect(missedTopics([])).toMatchObject({ topics: [], start: null });
  });
});
