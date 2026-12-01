// src/features/assigned-exams/examMath.test.js: subjects, modules and topics.
import { describe, it, expect } from 'vitest';
import { groupByModule, moduleOf, subjectOf, subjectTabs, topicsLine } from './examMath';

const t = (subject, topic, count = 1, order = null) => ({ subject, topic, count, order });
const set = (over) => ({ id: over.title, kind: 'exam', subject: 'Mathematics', ...over });

describe('subjects and modules', () => {
  it('puts an exam under its own subject, or Mixed', () => {
    expect(subjectOf({ subject: 'Math' })).toBe('Mathematics');
    expect(subjectOf({ subject: 'Mixed' })).toBe('Mixed');
    expect(subjectOf({})).toBe('Mixed');
  });

  it('lists the subjects present in board order, with counts', () => {
    const tabs = subjectTabs([{ subject: 'EE' }, { subject: 'Mixed' }, { subject: 'Mathematics' }, { subject: 'EE' }]);
    expect(tabs.map((x) => [x.value, x.label, x.count])).toEqual([['Mathematics', 'Math', 1], ['EE', 'EE', 2], ['Mixed', 'Mixed', 1]]);
  });

  it('names an exam’s module by the topic most of its items share', () => {
    expect(moduleOf({ topics: [t('Mathematics', 'Algebra', 50, 1)] })).toEqual({ key: 'Mathematics|Algebra', name: 'Algebra', order: 1 });
    expect(moduleOf({ topics: [t('Mathematics', 'Algebra', 8), t('Mathematics', 'Trigonometry', 2)] }).name).toBe('Algebra');
    expect(moduleOf({ topics: [t('Mathematics', 'Algebra', 25), t('Mathematics', 'Trigonometry', 21), t('Mathematics', 'Calculus', 20)] }).name).toBe('Mixed topics');
    expect(moduleOf({}).name).toBe('Mixed topics');
  });

  it('orders modules by the syllabus, and each series’ test before its practice', () => {
    const groups = groupByModule([
      set({ title: 'Analytic Geometry 2 - Practice Problems', kind: 'practice-set', topics: [t('Mathematics', 'Analytic Geometry', 195, 5)] }),
      set({ title: 'Analytic Geometry 1 - Test', topics: [t('Mathematics', 'Analytic Geometry', 50, 5)] }),
      set({ title: 'Analytic Geometry 2 - Test', topics: [t('Mathematics', 'Analytic Geometry', 50, 5)] }),
      set({ title: 'Analytic Geometry 1 - Practice Problems', kind: 'practice-set', topics: [t('Mathematics', 'Analytic Geometry', 120, 5)] }),
      set({ title: 'Quiz No.1', kind: 'quiz', topics: [t('Mathematics', 'Algebra', 25), t('Mathematics', 'Trigonometry', 21)] }),
      set({ title: 'Algebra - Test', topics: [t('Mathematics', 'Algebra', 50, 1)] }),
    ]);
    expect(groups.map((g) => g.name)).toEqual(['Algebra', 'Analytic Geometry', 'Mixed topics']);
    expect(groups[1].exams.map((e) => e.title)).toEqual([
      'Analytic Geometry 1 - Test', 'Analytic Geometry 1 - Practice Problems', 'Analytic Geometry 2 - Test', 'Analytic Geometry 2 - Practice Problems',
    ]);
  });

  it('names the topics in a line, biggest share first', () => {
    expect(topicsLine([t('M', 'Trigonometry')])).toBe('Trigonometry');
    expect(topicsLine([t('EE', 'Circuits'), t('M', 'Algebra'), t('M', 'Trigonometry')])).toBe('Circuits, Algebra and Trigonometry');
    expect(topicsLine([t('EE', 'Circuits'), t('M', 'Algebra'), t('M', 'Trig'), t('EE', 'Machines'), t('EE', 'Protection')])).toBe('Circuits, Algebra and 3 more');
    expect(topicsLine([])).toBe('');
  });
});

describe('shortTitle', () => {
  it('drops the module and the subject tag the card already shows', async () => {
    const { shortTitle } = await import('./examMath');
    expect(shortTitle('Algebra - Test (MATH) CG2026A', 'Algebra')).toBe('Test CG2026A');
    expect(shortTitle('Analytic Geometry 1 - Practice Problems (MATH)', 'Analytic Geometry')).toBe('Analytic Geometry 1 - Practice Problems');
    expect(shortTitle('EE prelim, week 3', 'Mixed topics')).toBe('EE prelim, week 3');
    expect(shortTitle('Algebra', 'Algebra')).toBe('Algebra');
  });
});
