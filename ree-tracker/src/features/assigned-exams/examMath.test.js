// src/features/assigned-exams/examMath.test.js: a set's lines.
import { describe, it, expect } from 'vitest';
import { shortTitle, topicsLine } from './examMath';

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
