import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// The background answer check (services/answerCheck.js, 2026-12-29): the AI
// answers without being told the key, is asked again when it disagrees, and only
// what it still disagrees with is listed. It never changes a question.

const prisma = require('../src/config/db');
const { invalidateFlagCache } = require('../src/services/featureFlags');
const { AiUnavailableError } = require('../src/services/ai/aiRouter');
const { runAnswerCheck, __test } = require('../src/services/answerCheck');
const { askPrompt, judgePrompt, readItems, usable, checkBatch } = __test;

const Q = (n, over = {}) => ({ id: `q${n}`, hash: `h${n}`, text: `Stem ${n}`, options: ['1 A', '2 A', '3 A', '4 A'], answer: '2 A', fixedExplanation: '**Answer:** 2 A', ...over });
const reply = (...replies) => { const f = vi.fn(); replies.forEach((items) => f.mockResolvedValueOnce({ text: JSON.stringify({ items }) })); return f; };

const saved = {};
beforeEach(() => {
    saved.exec = prisma.$executeRaw; saved.query = prisma.$queryRaw; saved.upsert = prisma.questionCheck.upsert; saved.flags = prisma.featureFlag.findMany;
    prisma.$executeRaw = vi.fn(async () => 1);
    prisma.questionCheck.upsert = vi.fn(async () => ({}));
    invalidateFlagCache();
});
afterEach(() => {
    prisma.$executeRaw = saved.exec; prisma.$queryRaw = saved.query; prisma.questionCheck.upsert = saved.upsert; prisma.featureFlag.findMany = saved.flags;
    invalidateFlagCache();
});

describe('what the AI is asked', () => {
    it('gives the choices and never says which is the key', () => {
        const p = askPrompt([Q(1), Q(2, { answer: '3 A' })]);
        expect(p).toContain('1. Stem 1\n   A. 1 A\n   B. 2 A');
        expect(p).toContain('2. Stem 2');
        expect(p).not.toMatch(/key|bank/i);
    });

    it('shows the bank’s answer and solution only the second time', () => {
        const p = judgePrompt([{ q: Q(1), value: '3.1 A', issue: '' }]);
        expect(p).toContain("The bank's answer: B.");
        expect(p).toContain('**Answer:** 2 A');
        expect(p).toContain("The reviewer's answer: 3.1 A");
    });
});

describe('reading its reply', () => {
    it('takes a letter or none, and leaves out what it can’t read', () => {
        const got = readItems({ items: [{ n: 1, choice: 'b.' }, { n: 2, choice: 'None' }, { n: 3, choice: '2 A' }, { n: 9, choice: 'A' }, { n: 1, choice: 'C' }] }, 3);
        expect([...got].map(([n, a]) => [n, a.choice])).toEqual([[1, 1], [2, -1], [3, null]]);
    });

    it('reads a bare list, another wrapper, and a full list without numbers', () => {
        const picks = (value, count = 2) => [...readItems(value, count)].map(([n, a]) => [n, a.choice]);
        expect(picks([{ n: 1, choice: 'A' }, { n: 2, choice: 'C' }])).toEqual([[1, 0], [2, 2]]);
        expect(picks({ answers: [{ n: 2, choice: 'C' }] })).toEqual([[2, 2]]);
        expect(picks([{ choice: 'A' }, { choice: 'C' }])).toEqual([[1, 0], [2, 2]]);
        // Fewer than asked, and unnumbered: no telling which is which.
        expect(picks([{ choice: 'A' }])).toEqual([]);
        expect(picks(null)).toEqual([]);
    });

    it('doesn’t take “empty” or “none” for a doubt', () => {
        const words = ['empty', 'None.', 'n/a', '-', 'No issue', 'Two choices are right.'];
        const got = readItems({ items: words.map((issue, i) => ({ n: i + 1, choice: 'B', issue })) }, words.length);
        expect([...got.values()].map((a) => a.issue)).toEqual(['', '', '', '', '', 'Two choices are right.']);
    });

    it('keeps an explanation that ends on its choice, and drops one whose math is broken', () => {
        expect(usable('**Key idea:** $V = IR$.', '3 A')).toBe('**Key idea:** $V = IR$.\n\n**Answer:** 3 A');
        expect(usable('**Key idea:** $V = IR.', '3 A')).toBeNull();
        expect(usable('**Key idea:** x', null)).toBeNull();
    });
});

describe('one batch', () => {
    it('marks the ones it agrees with, and asks once', async () => {
        const run = reply([{ n: 1, choice: 'B' }, { n: 2, choice: 'B' }]);
        expect(await checkBatch([Q(1), Q(2)], { run })).toEqual({ asked: 2, checked: 1, listed: 0 });
        expect(run).toHaveBeenCalledTimes(1);
        expect(prisma.$executeRaw.mock.calls[0].slice(1).flat()).toEqual(expect.arrayContaining(['q1', 'q2', 'h1', 'h2']));
        expect(prisma.questionCheck.upsert).not.toHaveBeenCalled();
    });

    it('takes “the bank is right” for a yes, whatever letter comes with it', async () => {
        const run = reply([{ n: 1, choice: 'C' }], [{ n: 1, choice: 'C', explanation: 'The bank is right.' }]);
        expect(await checkBatch([Q(1)], { run })).toMatchObject({ checked: 1, listed: 0 });
    });

    // 22 of 24 doubts on questions in words were the AI's own mistake, made twice by the same model (2026-12-30).
    it('asks another model about a question in words before listing it, without the key', async () => {
        const words = (n) => Q(n, { type: 'conceptual' });
        const by = (model, items) => ({ model, text: JSON.stringify({ items }) });
        const run = vi.fn()
            .mockResolvedValueOnce(by('gpt-oss-120b', [{ n: 1, choice: 'C' }, { n: 2, choice: 'C' }, { n: 3, choice: 'C' }]))
            .mockResolvedValueOnce(by('openai/gpt-oss-120b', [{ n: 1, choice: 'C' }, { n: 2, choice: 'C' }, { n: 3, choice: 'C' }]))
            .mockResolvedValueOnce(by('gemini-3.5-flash', [{ n: 1, choice: 'B' }, { n: 2, choice: 'D' }, { n: 3, choice: 'B', issue: 'Two choices are right.' }]));
        expect(await checkBatch([words(1), words(2), words(3)], { run })).toEqual({ asked: 3, checked: 1, listed: 2, cleared: 1 });
        const [third] = run.mock.calls[2];
        expect(third.avoid).toEqual(['gpt-oss-120b', 'openai/gpt-oss-120b']);
        expect(third.contents).not.toMatch(/bank/i);
        expect(prisma.questionCheck.upsert.mock.calls.map(([a]) => a.create.questionId)).toEqual(['q2', 'q3']);
    });

    it('lists it as before when no other model answers, and never asks a third time about a calculation', async () => {
        const run = vi.fn().mockResolvedValueOnce({ text: '{"items":[{"n":1,"choice":"C"}]}' }).mockResolvedValueOnce({ text: '{"items":[{"n":1,"choice":"C"}]}' }).mockRejectedValue(new Error('busy'));
        expect(await checkBatch([Q(1, { type: 'conceptual' })], { run })).toMatchObject({ checked: 0, listed: 1 });
        const sums = reply([{ n: 1, choice: 'C' }], [{ n: 1, choice: 'C' }], [{ n: 1, choice: 'B' }]);
        expect(await checkBatch([Q(1, { type: 'calculation' })], { run: sums })).toMatchObject({ listed: 1 });
        expect(sums).toHaveBeenCalledTimes(2);
    });

    it('asks again when it disagrees, and lists only what it still disagrees with', async () => {
        const run = reply(
            [{ n: 1, choice: 'C', value: '3 A' }, { n: 2, choice: 'none', value: '9 A' }, { n: 3, choice: 'B', issue: 'Two choices are right.' }, { n: 4, choice: 'D' }],
            [{ n: 1, choice: 'B' }, { n: 2, choice: 'none' }, { n: 3, choice: 'B' }, { n: 4, choice: 'D', explanation: '**Key idea:** Double it.' }],
        );
        expect(await checkBatch([Q(1), Q(2), Q(3), Q(4)], { run })).toMatchObject({ asked: 4, listed: 2 });
        expect(prisma.$executeRaw.mock.calls[0].slice(1).flat()).toEqual(expect.arrayContaining(['q1', 'q3']));
        const rows = prisma.questionCheck.upsert.mock.calls.map(([a]) => a.create);
        expect(rows.map((r) => [r.questionId, r.reason, r.contentHash, r.detail.option])).toEqual([['q2', 'ai-disagrees', 'h2', null], ['q4', 'ai-disagrees', 'h4', '4 A']]);
        expect(rows[1].detail.explanation).toContain('**Answer:** 4 A');
        // No choice is right: what the AI got, so the admin can put it in.
        expect(rows.map((r) => r.detail.value)).toEqual(['9 A', undefined]);
    });

    // The first live finding, 2026-12-29: its working ended "the bank's answer is
    // right. **Answer:** A. 34.3 kV" under the letter of another choice.
    it('goes by where its working ends when the letter says otherwise', async () => {
        const run = reply(
            [{ n: 1, choice: 'C' }, { n: 2, choice: 'C' }, { n: 3, choice: 'C' }],
            [{ n: 1, choice: 'D', explanation: 'So it is right.\n\n**Answer:** B. 2 A' },
                { n: 2, choice: 'D', explanation: '**Key idea:** Add.\n\n**Answer:** 1 A' },
                { n: 3, choice: 'none', explanation: '**Answer:** None of them; 2 A leaves out the loss.' }],
        );
        expect(await checkBatch([Q(1), Q(2), Q(3)], { run })).toMatchObject({ listed: 2 });
        expect(prisma.$executeRaw.mock.calls[0].slice(1).flat()).toContain('q1');
        const rows = prisma.questionCheck.upsert.mock.calls.map(([a]) => a.create);
        expect(rows.map((r) => [r.questionId, r.detail.option])).toEqual([['q2', '1 A'], ['q3', null]]);
    });

    it('works it out before it names a choice, and offers no explanation that thinks aloud', () => {
        const p = judgePrompt([{ q: Q(1), value: '3.1 A', issue: '' }]);
        expect(p.lastIndexOf('"explanation"')).toBeLessThan(p.lastIndexOf('"choice"'));
        expect(usable('**Key idea:** Add.\n\nWait, let us check again.\n\n**Answer:** 1 A', '1 A')).toBeNull();
        expect(usable('**Key idea:** The waiting time adds up.\n\n**Answer:** 1 A', '1 A')).toContain('waiting');
    });

    it('leaves a question it skipped for another run', async () => {
        const run = reply([{ n: 2, choice: 'C' }], [{ n: 5, choice: 'B' }, { n: 1, choice: '?' }]);
        expect(await checkBatch([Q(1), Q(2)], { run })).toEqual({ asked: 2, checked: 0, listed: 0 });
        expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('keeps what the first ask settled when the second fails', async () => {
        const run = reply([{ n: 1, choice: 'B' }, { n: 2, choice: 'C' }]);
        run.mockRejectedValueOnce(new AiUnavailableError('busy', [], 'exhausted'));
        await expect(checkBatch([Q(1), Q(2)], { run })).rejects.toMatchObject({ partial: { checked: 1, listed: 0 } });
    });
});

describe('a run', () => {
    it('does nothing while its switch is off', async () => {
        prisma.featureFlag.findMany = vi.fn(async () => []);
        expect(await runAnswerCheck()).toEqual({ skipped: 'off' });
    });

    const waiting = () => { prisma.$queryRaw = vi.fn(async (strings) => (strings.join('').includes('AS "risky"') ? [{ type: 'conceptual' }] : [Q(1)])); };
    const busy = () => { throw new AiUnavailableError('busy', [], 'exhausted'); };

    it('waits and goes on when the AI is busy, and gives up after three times in a row', async () => {
        waiting();
        const pause = vi.fn(async () => {});
        const good = async () => ({ text: JSON.stringify({ items: [{ n: 1, choice: 'B' }] }) });
        const answers = [busy, good, busy, busy, busy];
        const run = vi.fn(async (...a) => answers.shift()(...a));
        expect(await runAnswerCheck({ force: true, run, pause })).toMatchObject({ batches: 1, checked: 1, stopped: 'exhausted' });
        expect(run).toHaveBeenCalledTimes(5);
        expect(pause).toHaveBeenCalledTimes(4);
        expect(run.mock.calls[0][0].task).toBe('check');
    });

    it('starts nothing new once its time is up, so the server isn’t asleep before it ends', async () => {
        waiting();
        let clock = 0;
        const run = vi.fn(async () => { clock += 5 * 60_000; return { text: JSON.stringify({ items: [{ n: 1, choice: 'B' }] }) }; });
        const out = await runAnswerCheck({ force: true, run, pause: async () => {}, now: () => clock });
        expect(out.batches).toBe(2);
        expect(out).not.toHaveProperty('stopped');
    });

    it('says so when its time runs out with the AI still busy', async () => {
        waiting();
        let clock = 0;
        const run = vi.fn(async () => { clock += 9 * 60_000; return busy(); });
        expect(await runAnswerCheck({ force: true, run, pause: async () => {}, now: () => clock })).toMatchObject({ batches: 0, stopped: 'exhausted' });
    });

    it('pressed by hand, one batch with the quicker task, and no waiting', async () => {
        waiting();
        const pause = vi.fn();
        const run = vi.fn(async () => busy());
        expect(await runAnswerCheck({ force: true, batches: 1, task: 'verify', run, pause })).toMatchObject({ batches: 0, stopped: 'exhausted' });
        expect(run).toHaveBeenCalledTimes(1);
        expect(run.mock.calls[0][0].task).toBe('verify');
        expect(pause).not.toHaveBeenCalled();
    });

    it('says when nothing is left', async () => {
        prisma.$queryRaw = vi.fn(async () => []);
        expect(await runAnswerCheck({ force: true, run: vi.fn() })).toMatchObject({ done: true, asked: 0 });
    });
});
