// src/features/assigned-exams/examMath.test.js: subjects, modules and topics.
import { describe, it, expect } from 'vitest';
import { groupByModule, matchesSearch, moduleOf, subjectOf, subjectTabs, topicsLine } from './examMath';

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

  it('puts a topic’s Topic Check after its handout sets', () => {
    const em2 = [t('EE', 'Electrical Machinery 2', 50, 25)];
    const [g] = groupByModule([
      set({ title: 'Electrical Machinery 2 - Topic Check (EE)', topics: em2 }),
      set({ title: 'Synchronous Machine - Test (EE) CG2026A', topics: em2 }),
      set({ title: 'Induction Motor - Practice Problems (EE) CG2026A', kind: 'practice-set', topics: em2 }),
      set({ title: 'Induction Motor - Test (EE) CG2026A', topics: em2 }),
    ]);
    expect(g.exams.map((e) => e.title)).toEqual([
      'Induction Motor - Test (EE) CG2026A', 'Induction Motor - Practice Problems (EE) CG2026A', 'Synchronous Machine - Test (EE) CG2026A', 'Electrical Machinery 2 - Topic Check (EE)',
    ]);
  });

  it('keeps a handout that spans topics on its own card, named by its title', () => {
    const gc = [t('Mathematics', 'Complex Numbers', 17, 6), t('Mathematics', 'Plane Geometry', 15, 4), t('Mathematics', 'Solid Geometry', 10, 5)];
    expect(moduleOf({ title: 'Geometry & Complex - Test (MATH) CG2026A', topics: gc })).toEqual({ key: 'set|Mathematics|geometry & complex', name: 'Geometry & Complex', order: 6 });
    // No "<Name> - " at the start: still mixed.
    expect(moduleOf({ title: 'D2026F Quiz No.1', topics: gc }).name).toBe('Mixed topics');
    // The title names the top topic itself: that topic's card.
    expect(moduleOf({ title: 'Complex Numbers - Drill', topics: gc }).key).toBe('Mathematics|Complex Numbers');
    const groups = groupByModule([
      set({ title: 'Geometry & Complex - Practice Problems (MATH) CG2026A', kind: 'practice-set', topics: [t('Mathematics', 'Solid Geometry', 49, 5), t('Mathematics', 'Plane Geometry', 46, 4), t('Mathematics', 'Complex Numbers', 16, 6)] }),
      set({ title: 'Geometry & Complex - Test (MATH) CG2026A', topics: gc }),
      set({ title: 'Complex Numbers - Topic Check (MATH)', topics: [t('Mathematics', 'Complex Numbers', 50, 6)] }),
      set({ title: 'Algebra - Test', topics: [t('Mathematics', 'Algebra', 50, 1)] }),
    ]);
    expect(groups.map((g) => [g.name, g.exams.length])).toEqual([['Algebra', 1], ['Geometry & Complex', 2], ['Complex Numbers', 1]]);
    // Placed at the biggest topic of all its items: Plane Geometry (15 + 46).
    expect(groups[1].order).toBe(4);
  });

  it('keeps a handout’s sets on one card, placed by the topic most of all their items share', () => {
    const pp = (n, o = 30) => t('EE', 'Power Plant Engineering', n, o);
    const il = (n) => t('EE', 'Electrical System & Illumination Design', n, 31);
    const items = [
      set({ title: 'Power Plant & Illumination - Test (EE) CG2026A', topics: [pp(45), il(5)] }),
      // 54 of 88 on its own (61%): alone it would get a card of its own.
      set({ title: 'Power Plant & Illumination - Practice Problems (EE) CG2026A', kind: 'practice-set', topics: [pp(54), il(34)] }),
      set({ title: 'Power Plant & Illumination - Terms (EE) CG2026A', kind: 'practice-set', topics: [pp(81)] }),
      set({ title: 'Power Plant Engineering - Topic Check (EE)', topics: [pp(50)] }),
      set({ title: 'Electrical System & Illumination Design - Topic Check (EE)', topics: [il(50)] }),
    ];
    const groups = groupByModule(items);
    expect(groups.map((g) => [g.name, g.exams.length])).toEqual([['Power Plant Engineering', 4], ['Electrical System & Illumination Design', 1]]);
    // A filtered list keeps each set on the card it has in the whole list.
    expect(groupByModule([items[1]], items).map((g) => g.key)).toEqual(['EE|Power Plant Engineering']);
    expect(groupByModule([items[1]]).map((g) => g.name)).toEqual(['Power Plant & Illumination']);
  });

  it('names the topics in a line, biggest share first', () => {
    expect(topicsLine([t('M', 'Trigonometry')])).toBe('Trigonometry');
    expect(topicsLine([t('EE', 'Circuits'), t('M', 'Algebra'), t('M', 'Trigonometry')])).toBe('Circuits, Algebra and Trigonometry');
    expect(topicsLine([t('EE', 'Circuits'), t('M', 'Algebra'), t('M', 'Trig'), t('EE', 'Machines'), t('EE', 'Protection')])).toBe('Circuits, Algebra and 3 more');
    expect(topicsLine([])).toBe('');
  });
});

describe('matchesSearch', () => {
  const transformer = set({ title: 'Transformer 1 - Test (EE) CG2026A', subject: 'EE', topics: [t('EE', 'Electrical Apparatus & Devices', 50, 30)] });
  it('finds a set by every word, in its title, its module or a topic it covers', () => {
    expect(matchesSearch(transformer, 'transformer')).toBe(true);
    expect(matchesSearch(transformer, '  TRANSFORMER   test ')).toBe(true);
    expect(matchesSearch(transformer, 'apparatus')).toBe(true);
    expect(matchesSearch(transformer, 'transformer practice')).toBe(false);
    expect(matchesSearch(set({ title: 'Quiz', topics: [t('Mathematics', 'Algebra', 25), t('Mathematics', 'Trigonometry', 21)] }), 'trig')).toBe(true);
  });
  it('lets everything through an empty search', () => {
    expect(matchesSearch(transformer, '')).toBe(true);
    expect(matchesSearch(transformer, undefined)).toBe(true);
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
