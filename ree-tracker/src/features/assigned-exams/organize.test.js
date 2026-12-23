// src/features/assigned-exams/organize.test.js: subjects, topics and sections.
import { describe, it, expect } from 'vitest';
import { byTopic, bySection, emptyTopics, matchesSearch, nextSet, placeIndex, startsAsPractice, subjectOf, subjectTabs, topicChoices } from './organize';

const SECTIONS = [
  { id: 'preboard', name: 'Preboard', mode: 'timed' },
  { id: 'test-or-evaluation', name: 'Test or Evaluation', mode: 'timed' },
  { id: 'practice-problems', name: 'Practice Problems', mode: 'practice' },
  { id: 'topic-check', name: 'Topic Check', mode: 'timed' },
];
const SYLLABUS = [
  { id: 'psa', subject: 'EE', name: 'Power System Analysis', sortOrder: 16 },
  { id: 'c1', subject: 'EE', name: 'Electric Circuits 1', sortOrder: 1 },
  { id: 'prot', subject: 'EE', name: 'Power System Protection', sortOrder: 17 },
  { id: 'alg', subject: 'Mathematics', name: 'Algebra', sortOrder: 1 },
];
const ctx = { sections: SECTIONS, syllabus: SYLLABUS };
const set = (title, sectionId, topicId, over = {}) => ({ id: title, title, subject: 'EE', sectionId, topicId, sortOrder: 0, ...over });

const EE = [
  set('Transmission Line - Practice Problems (EE) CG2024A', 'practice-problems', 'psa'),
  set('Fault Analysis - Practice Problems (EE) CG2024A', 'practice-problems', 'psa'),
  set('Power System Analysis - Topic Check (EE)', 'topic-check', 'psa'),
  set('Fault Analysis - Test (EE) CG2024A', 'test-or-evaluation', 'psa'),
  set('Transmission Line - Test (EE) CG2024A', 'test-or-evaluation', 'psa'),
  set('EE Preboard 2 (EE) CG2024A', 'preboard', null),
  set('EE Preboard 1 (EE) CG2024A', 'preboard', null),
  set('DC Circuits - Test (EE) CG2024A', 'test-or-evaluation', 'c1'),
  set('Old drill', null, 'gone-topic'),
];

describe('subjects', () => {
  it('puts every set under one of the three subjects, by most of its questions when an old list says Mixed', () => {
    expect(subjectOf({ subject: 'Math' })).toBe('Mathematics');
    expect(subjectOf({ subject: 'Mixed', topics: [{ subject: 'EE', topic: 'Electronics', count: 4 }, { subject: 'ESAS', topic: 'Fluids', count: 3 }, { subject: 'ESAS', topic: 'Physics', count: 3 }] })).toBe('ESAS');
    expect(subjectOf({})).toBe('Mathematics');
  });
  it('lists the subjects present in board order, with counts', () => {
    const tabs = subjectTabs([{ subject: 'EE' }, { subject: 'Mathematics' }, { subject: 'Mixed', topics: [{ subject: 'EE', count: 1 }] }]);
    expect(tabs.map((x) => [x.value, x.label, x.count])).toEqual([['Mathematics', 'Math', 1], ['EE', 'EE', 2]]);
  });
});

describe('byTopic', () => {
  const blocks = byTopic(EE, ctx);

  it('puts the whole-subject sets first, then the syllabus topics in order', () => {
    expect(blocks.map((b) => [b.name, b.exams.length])).toEqual([['Whole subject', 3], ['Electric Circuits 1', 1], ['Power System Analysis', 5]]);
    expect(blocks[0]).toMatchObject({ key: 'whole:EE', kind: 'whole', topic: null, subject: 'EE' });
  });

  it('a set whose topic left the syllabus counts as the whole subject', () => {
    expect(blocks[0].exams.map((e) => e.id)).toContain('Old drill');
  });

  it('groups a topic’s sets by section, in section order, each series in turn', () => {
    const psa = blocks[2];
    expect(psa.groups.map((g) => [g.name, g.exams.map((e) => e.title.split(' (')[0])])).toEqual([
      ['Test or Evaluation', ['Fault Analysis - Test', 'Transmission Line - Test']],
      ['Practice Problems', ['Fault Analysis - Practice Problems', 'Transmission Line - Practice Problems']],
      ['Topic Check', ['Power System Analysis - Topic Check']],
    ]);
    expect(psa.exams.map((e) => e.title)).toEqual(psa.groups.flatMap((g) => g.exams.map((e) => e.title)));
    expect(blocks[0].groups.map((g) => g.name)).toEqual(['Preboard', 'Unsorted']);
    expect(blocks[0].groups[0].exams.map((e) => e.title)).toEqual(['EE Preboard 1 (EE) CG2024A', 'EE Preboard 2 (EE) CG2024A']);
  });

  it('follows the admin’s order before the titles', () => {
    const [b] = byTopic([set('A - Test', 'test-or-evaluation', 'c1', { sortOrder: 2 }), set('B - Test', 'test-or-evaluation', 'c1', { sortOrder: 1 })], ctx);
    expect(b.exams.map((e) => e.title)).toEqual(['B - Test', 'A - Test']);
  });

  it('across subjects (a search), each subject keeps its own whole-subject card', () => {
    const mixed = byTopic([set('Algebra - Test', 'test-or-evaluation', 'alg', { subject: 'Mathematics' }), set('Math Preboard', 'preboard', null, { subject: 'Mathematics' }), ...EE.slice(5, 6)], ctx);
    expect(mixed.map((b) => b.key)).toEqual(['whole:Mathematics', 'topic:alg', 'whole:EE']);
  });
});

describe('bySection', () => {
  it('one card per section in the admin’s order, Unsorted last; inside, by topic in syllabus order', () => {
    const blocks = bySection(EE, ctx);
    expect(blocks.map((b) => [b.name, b.exams.length])).toEqual([
      ['Preboard', 2], ['Test or Evaluation', 3], ['Practice Problems', 2], ['Topic Check', 1], ['Unsorted', 1],
    ]);
    expect(blocks[1].groups.map((g) => [g.name, g.exams.length])).toEqual([['Electric Circuits 1', 1], ['Power System Analysis', 2]]);
  });

  it('keeps “Whole subject” while a section holds one subject', () => {
    expect(bySection(EE, ctx)[0].groups.map((g) => g.name)).toEqual(['Whole subject']);
  });

  it('names each whole-subject group by its subject when a section spans subjects', () => {
    const mixed = [...EE, set('Math Preboard 1', 'preboard', null, { subject: 'Mathematics' }), set('Algebra - Test', 'test-or-evaluation', 'alg', { subject: 'Mathematics' })];
    const blocks = bySection(mixed, ctx);
    expect(blocks[0].groups.map((g) => g.name)).toEqual(['Whole Math', 'Whole EE']);
    expect(new Set(blocks[0].groups.map((g) => g.key)).size).toBe(2);
    // A topic keeps its name; a section holding one subject is unchanged.
    expect(blocks[1].groups.map((g) => g.name)).toEqual(['Algebra', 'Electric Circuits 1', 'Power System Analysis']);
    // By topic keeps its plain “Whole subject” cards.
    expect(byTopic(mixed, ctx).filter((b) => b.kind === 'whole').map((b) => b.name)).toEqual(['Whole subject', 'Whole subject']);
  });
});

describe('the rest', () => {
  it('lists the subject’s topics that hold no set yet, in syllabus order', () => {
    expect(emptyTopics(EE, 'EE', SYLLABUS).map((t) => t.name)).toEqual(['Power System Protection']);
  });

  it('finds a set by every word, in its title, section, topic or the topics it covers', () => {
    const fa = EE[3];
    expect(matchesSearch(fa, 'fault', ctx)).toBe(true);
    expect(matchesSearch(fa, '  power system   TEST ', ctx)).toBe(true);
    expect(matchesSearch(fa, 'evaluation', ctx)).toBe(true);
    expect(matchesSearch(fa, 'fault practice', ctx)).toBe(false);
    expect(matchesSearch(EE[5], 'preboard ee', ctx)).toBe(true);
    expect(matchesSearch({ title: 'Quiz', topics: [{ topic: 'Trigonometry' }] }, 'trig', ctx)).toBe(true);
    expect(matchesSearch(fa, '', ctx)).toBe(true);
  });

  it('starts a set untimed when its section is a practice one, or, unsorted, by its kind', () => {
    const ix = placeIndex(ctx);
    expect(startsAsPractice(EE[0], ix.sectionOf(EE[0]))).toBe(true);
    expect(startsAsPractice(EE[3], ix.sectionOf(EE[3]))).toBe(false);
    expect(startsAsPractice({ kind: 'practice-set' }, ix.sectionOf({}))).toBe(true);
  });

  it('offers Whole subject, then the subject’s topics in order', () => {
    expect(topicChoices('EE', SYLLABUS).map((o) => o.label)).toEqual(['Whole subject', 'Electric Circuits 1', 'Power System Analysis', 'Power System Protection']);
    expect(topicChoices(null, SYLLABUS).map((o) => o.label).slice(0, 2)).toEqual(['Whole subject', 'Algebra (Math)']);
  });
});

describe('nextSet: a test waits for its own practice problems', () => {
  const { sectionOf } = placeIndex(ctx);
  const done = { mine: { attempts: 1, best: 80, first: 80 } };
  const test = (title, over) => set(title, 'test-or-evaluation', 'alg', over);
  const practice = (title, over) => set(title, 'practice-problems', 'alg', over);
  const next = (...exams) => nextSet(exams, sectionOf)?.title;

  it('offers the same name and review center’s problems first, then the test', () => {
    const cg = 'Algebra - Practice Problems (MATH) CG2024A';
    const pl = 'Algebra - Review Problems (MATH) PSept2026L';
    const tests = [test('Algebra - Test (MATH) CG2024A'), test('Algebra - Supplementary Problems (MATH) PSept2026L')];
    expect(next(...tests, practice(pl), practice(cg))).toBe(cg);
    expect(next(...tests, practice(pl), practice(cg, done))).toBe('Algebra - Test (MATH) CG2024A');
    expect(next(test('Algebra - Test (MATH) CG2024A', done), tests[1], practice(pl), practice(cg, done))).toBe(pl);
  });

  it('matches the number of a numbered test, and leaves a test with no problems alone', () => {
    const two = 'Calculus 2 - Practice Problems 2 (MATH) CG2024A';
    expect(next(test('Calculus 2 - Test 2 (MATH) CG2024A'), practice('Calculus 2 - Practice Problems 1 (MATH) CG2024A', done), practice(two))).toBe(two);
    expect(next(test('Calculus 2 - Test 1 (MATH) CG2024A'), practice(two))).toBe('Calculus 2 - Test 1 (MATH) CG2024A');
    expect(next(set('Algebra - Topic Check (MATH)', 'topic-check', 'alg'))).toBe('Algebra - Topic Check (MATH)');
    expect(next(test('Algebra - Test (MATH) CG2024A', done))).toBeUndefined();
  });
});
