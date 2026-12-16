// src/features/assigned-exams/examMath.test.js: a set's lines.
import { describe, it, expect } from 'vitest';
import { availableAt, isNewFor, newExams, shortTitle, topicsLine } from './examMath';

const t = (subject, topic, count = 1, order = null) => ({ subject, topic, count, order });

describe('topicsLine', () => {
  it('names the topics in a line, biggest share first', () => {
    expect(topicsLine([t('M', 'Trigonometry')])).toBe('Trigonometry');
    expect(topicsLine([t('EE', 'Circuits'), t('M', 'Algebra'), t('M', 'Trigonometry')])).toBe('Circuits, Algebra and Trigonometry');
    expect(topicsLine([t('EE', 'Circuits'), t('M', 'Algebra'), t('M', 'Trig'), t('EE', 'Machines'), t('EE', 'Protection')])).toBe('Circuits, Algebra and 3 more');
    expect(topicsLine([])).toBe('');
  });
});

describe('shortTitle', () => {
  it('drops the topic and the subject tag the card already shows', () => {
    expect(shortTitle('Algebra - Test (MATH) CG2026A', 'Algebra')).toBe('Test CG2026A');
    expect(shortTitle('Fault Analysis - Test (EE) CG2026A', 'Power System Analysis')).toBe('Fault Analysis - Test CG2026A');
    expect(shortTitle('Analytic Geometry 1 - Practice Problems (MATH)', 'Analytic Geometry')).toBe('Analytic Geometry 1 - Practice Problems');
    expect(shortTitle('EE prelim, week 3', 'Whole subject')).toBe('EE prelim, week 3');
    expect(shortTitle('Algebra', 'Algebra')).toBe('Algebra');
  });
});

describe('isNewFor', () => {
  const seen = '2026-12-10T00:00:00Z';
  const base = { id: 'a', availability: 'open', publishedAt: '2026-12-12T00:00:00Z', mine: null, itemCount: 10 };

  it('published after the seen time, open and not done: new', () => {
    expect(isNewFor(base, seen)).toBe(true);
  });
  it('published before the seen time: not new', () => {
    expect(isNewFor({ ...base, publishedAt: '2026-12-01T00:00:00Z' }, seen)).toBe(false);
  });
  it('uses the later of publishedAt and opensAt', () => {
    const exam = { ...base, publishedAt: '2026-12-07T00:00:00Z', opensAt: '2026-12-12T00:00:00Z' };
    expect(availableAt(exam)).toBe(Date.parse('2026-12-12T00:00:00Z'));
    expect(isNewFor(exam, '2026-12-09T00:00:00Z')).toBe(true);
  });
  it('availableAt is 0 when neither is set', () => {
    expect(availableAt({})).toBe(0);
  });
  it('a practice set with every item practised is not new', () => {
    expect(isNewFor({ ...base, practised: { answered: 10, right: 7 } }, seen)).toBe(false);
  });
  it('taken timed is not new', () => {
    expect(isNewFor({ ...base, mine: { attempts: 1, best: 80 } }, seen)).toBe(false);
  });
  it('upcoming or locked is not new', () => {
    expect(isNewFor({ ...base, availability: 'upcoming' }, seen)).toBe(false);
    expect(isNewFor({ ...base, availability: 'locked' }, seen)).toBe(false);
  });
  it('counts nothing as new without a seen time', () => {
    expect(isNewFor(base, null)).toBe(false);
  });
  it('newExams keeps the new ones', () => {
    expect(newExams([base, { ...base, id: 'b', publishedAt: '2026-12-01T00:00:00Z' }], seen).map((e) => e.id)).toEqual(['a']);
    expect(newExams(undefined, seen)).toEqual([]);
  });
});
