import { describe, it, expect, vi } from 'vitest';
import { assignedPrintConfig, drawAssignedPaper } from './drawAssignedPaper';
import { toPrintedSet } from '../paper-sets/printedSetModel';

const q = (n, over = {}) => ({
  id: `q${n}`, subject: 'EE', subtopic: 'Electric Circuits 1', text: `Item ${n}?`, options: [`${n} A`, `${n + 1} A`, `${n + 2} A`, `${n + 3} A`],
  answer: `${n} A`, fixedExplanation: 'Why.', type: 'calculation', difficulty: 2, ...over,
});
const run = (n = 12, over = {}) => ({ id: 'x1', title: 'Algebra - Test (MATH) CG2024A', timeLimitSecs: 7200, questions: Array.from({ length: n }, (_, i) => q(i + 1)), ...over });
const exam = { id: 'x1', subject: 'Mathematics', itemCount: 12, timeLimitSecs: 7200 };
const draw = (config, r = run(), deps = {}) => drawAssignedPaper(config, { fetchRun: async () => r, now: new Date('2026-12-29T00:00:00Z'), ...deps });

describe('drawAssignedPaper', () => {
  it('keeps the reviewer’s questions, order, title and time, with each key letter naming its choice', async () => {
    const d = await draw(assignedPrintConfig(exam));
    expect(d.items.map((it) => it.id)).toEqual(run().questions.map((x) => x.id));
    d.items.forEach((it, i) => {
      expect(it.n).toBe(i + 1);
      expect(it.options[it.answerIndex]).toBe(`${i + 1} A`);
      expect([...it.options].sort()).toEqual([...q(i + 1).options].sort());
    });
    expect(d.plan).toMatchObject({ title: 'Algebra · Test · CG2024A', code: 'MATH', profile: 'custom', timeAllotmentMins: 120, totalCount: 12 });
    expect(d.sections).toEqual([{ subject: 'Mathematics', title: 'Mathematics', from: 1, to: 12, requested: 12, drawn: 12 }]);
    expect(d.warnings).toEqual({ shortfall: [], focusFallback: false, unmatched: [] });
  });

  it('prints one part of a long exam with its share of the time, and remembers which', async () => {
    const config = assignedPrintConfig({ ...exam, itemCount: 200 }, { from: 51, to: 62, timeLimitSecs: 1800 });
    const fetchRun = vi.fn(async () => run());
    const d = await draw(config, null, { fetchRun });
    expect(fetchRun).toHaveBeenCalledWith('x1', { from: 51, to: 62 });
    expect(d.plan).toMatchObject({ title: 'Algebra · Test · CG2024A, items 51–62', timeAllotmentMins: 30 });
    // What the set keeps is enough to make another set of it.
    expect(toPrintedSet(d, { id: 'K7P29QXAM3TD', config }).config).toEqual({ mode: 'assigned', assignedExamId: 'x1', subject: 'Mathematics', from: 51, to: 62, timeLimitMins: 30 });
  });

  it('another set has the next letter and other key positions, on the same questions', async () => {
    const a = await draw(assignedPrintConfig(exam), run(), { sittingKey: 'one' });
    const b = await draw(assignedPrintConfig(exam), run(), { sittingKey: 'two', after: a.setLabel });
    expect([a.setLabel, b.setLabel]).toEqual(['SET A', 'SET B']);
    expect((await draw(assignedPrintConfig(exam), run(), { after: 'SET D' })).setLabel).toBe('SET A');
    expect(b.items.map((it) => it.id)).toEqual(a.items.map((it) => it.id));
    expect(b.keyVersion).not.toBe(a.keyVersion);
  });

  it('says when a question can’t be printed, or its key matches no choice', async () => {
    const r = run(3);
    r.questions[1] = q(2, { options: ['only one'] });
    r.questions[2] = q(3, { answer: 'none of these' });
    const d = await draw(assignedPrintConfig({ ...exam, itemCount: 3 }), r);
    expect(d.warnings.shortfall).toEqual([{ subject: 'Mathematics', requested: 3, drawn: 2 }]);
    expect(d.warnings.unmatched).toEqual([2]);
    expect(d.items.map((it) => it.n)).toEqual([1, 2]);
  });

  it('a set that lost its exam says where to print it, and an empty one says so', async () => {
    await expect(draw({ mode: 'assigned' })).rejects.toMatchObject({ name: 'ExportError', message: expect.stringContaining('Exams › Assigned') });
    await expect(draw(assignedPrintConfig(exam), run(0))).rejects.toMatchObject({ name: 'ExportError' });
  });
});
