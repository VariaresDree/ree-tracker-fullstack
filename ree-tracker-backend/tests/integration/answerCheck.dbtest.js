import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// The background answer check against a real Postgres (2026-12-29): which
// questions wait, riskiest first; an agreed one is marked by its hash; a
// disagreement is listed once, survives a scan, and is never asked again while open.

const prisma = require('../../src/config/db');
const { runAnswerCheck, answerCheckStatus, __test } = require('../../src/services/answerCheck');
const { scanBank, resolveCheck } = require('../../src/services/keyCheck');

const RUN = `ac${Date.now().toString(36)}`;
const Q = (n) => `${RUN}-q${n}`;
const opts = ['1 A', '2 A', '3 A', '4 A'];
const row = (n, over = {}) => ({ id: Q(n), subject: 'EE', subtopic: 'Circuits', type: 'conceptual', text: `${RUN} stem ${n}`, options: opts, answer: '2 A', difficulty: 2, source: 'pack', fixedExplanation: '**Answer:** 2 A', ...over });
let others;

beforeAll(async () => {
    // Whatever another test left waiting is set aside, so a batch holds only these.
    others = (await prisma.question.findMany({ where: { qualityCheckedAt: null }, select: { id: true } })).map((q) => q.id);
    await prisma.question.updateMany({ where: { id: { in: others } }, data: { qualityCheckedAt: new Date() } });
    await prisma.question.createMany({
        data: [
            row(1), row(2, { source: 'ai' }), row(3, { source: 'external_ai', type: 'calculation' }),
            row(4, { text: `${RUN} ![a circuit](/figures/x.png)` }), row(5, { isFlagged: true }), row(6, { qualityCheckedAt: new Date() }),
        ],
    });
});
afterAll(async () => {
    await prisma.questionVersion.deleteMany({ where: { questionId: { startsWith: RUN } } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.question.updateMany({ where: { id: { in: others } }, data: { qualityCheckedAt: null } });
    await prisma.$disconnect();
});

/** An AI that gives each stem's answer from a table. */
const ai = (first, second = first) => async ({ contents }) => {
    const table = contents.includes("The bank's answer") ? second : first;
    const items = [...contents.matchAll(/^(\d+)\. \S+ stem (\d+)$/gm)].map((m) => ({ n: Number(m[1]), choice: table[m[2]], explanation: '**Key idea:** Again.' }));
    return { text: JSON.stringify({ items }) };
};
const checkedAt = async (n) => (await prisma.question.findUnique({ where: { id: Q(n) }, select: { qualityCheckedAt: true } })).qualityCheckedAt;

describe('the answer check', () => {
    it('takes AI-written ones first, one type at a time, and never one with a picture, hidden or already checked', async () => {
        const seen = new Set();
        for (let i = 0; i < 12; i += 1) {
            const batch = (await __test.nextBatch()).map((q) => q.id);
            expect([[Q(2), Q(1)], [Q(3)]]).toContainEqual(batch);
            batch.forEach((id) => seen.add(id));
        }
        expect(seen).not.toContain(Q(4));
    });

    // An AI marked these while looking at the key (2026-12-30): a second round of its own switch.
    it('goes over the older AI-written calculations again only when asked to, after the unchecked ones', async () => {
        const old = new Date('2026-11-09T00:00:00Z');
        await prisma.question.createMany({ data: [
            row(11, { source: 'web', type: 'calculation', qualityCheckedAt: old }), row(12, { source: 'ai', qualityCheckedAt: old }),
            row(13, { type: 'calculation', qualityCheckedAt: old }), row(14, { source: 'ai', type: 'calculation', qualityCheckedAt: new Date() }),
        ] });
        const reach = async (again) => { const ids = new Set(); for (let i = 0; i < 12; i += 1) (await __test.nextBatch(again)).forEach((q) => ids.add(q.id)); return [...ids].filter((id) => [11, 12, 13, 14].some((n) => id === Q(n))); };
        expect(await reach(false)).toEqual([]);
        await prisma.question.updateMany({ where: { id: { in: [Q(1), Q(2), Q(3)] } }, data: { qualityCheckedAt: new Date() } });
        expect(await __test.nextBatch(false)).toEqual([]);
        expect((await __test.nextBatch(true)).map((q) => q.id)).toEqual([Q(11)]);
        expect((await answerCheckStatus()).again).toMatchObject({ enabled: false, left: 1, seen: 0 });

        // One a learner has answered goes first, in words too (2026-12-30): 2,706 of the older had been. An admin's answer doesn't count.
        await prisma.question.create({ data: row(15, { source: 'ai', qualityCheckedAt: old }) });
        await prisma.user.createMany({ data: [{ id: `${RUN}-u`, email: `${RUN}-u@example.test` }, { id: `${RUN}-a`, email: `${RUN}-a@example.test`, role: 'ADMIN' }] });
        const answered = (userId, n) => ({ userId, questionId: Q(n), subject: 'EE', subtopic: 'Circuits', selectedAnswer: '2 A', isCorrect: true, mode: 'DRILL' });
        await prisma.questionAttempt.createMany({ data: [answered(`${RUN}-u`, 15), answered(`${RUN}-a`, 12)] });
        for (let i = 0; i < 6; i += 1) expect((await __test.nextBatch(true)).map((q) => q.id)).toEqual([Q(15)]);
        expect((await answerCheckStatus()).again).toMatchObject({ left: 2, seen: 1 });
        await prisma.questionAttempt.deleteMany({ where: { questionId: { startsWith: RUN } } });
        await prisma.user.deleteMany({ where: { id: { startsWith: RUN } } });
        await prisma.question.updateMany({ where: { id: { in: [Q(1), Q(2), Q(3)] } }, data: { qualityCheckedAt: null } });
        await prisma.question.deleteMany({ where: { id: { in: [Q(11), Q(12), Q(13), Q(14), Q(15)] } } });
    });

    it('marks what it agrees with, lists what it twice disagrees with, and a scan leaves that alone', async () => {
        expect(await runAnswerCheck({ force: true, pause: async () => {}, run: ai({ 1: 'B', 2: 'C', 3: 'A' }, { 2: 'C', 3: 'B' }) })).toMatchObject({ checked: 2, listed: 1, done: true });
        expect(await checkedAt(1)).not.toBeNull();
        expect(await checkedAt(3)).not.toBeNull();
        expect(await checkedAt(2)).toBeNull();
        await scanBank();
        const [found] = await prisma.questionCheck.findMany({ where: { questionId: Q(2) } });
        expect(found).toMatchObject({ reason: 'ai-disagrees', resolvedAt: null, detail: { option: '3 A' } });
        const ee = (await answerCheckStatus()).subjects.find((s) => s.subject === 'EE');
        expect(ee.total - ee.checked).toBeGreaterThanOrEqual(2); // the one listed and the one with a picture

        // Taking its answer changes the key and the explanation, and marks it checked.
        expect(await resolveCheck(found.id, { action: 'use-option' }, 'admin')).toMatchObject({ status: 200 });
        expect(await prisma.question.findUnique({ where: { id: Q(2) } })).toMatchObject({ answer: '3 A', fixedExplanation: '**Key idea:** Again.\n\n**Answer:** 3 A' });
        expect(await checkedAt(2)).not.toBeNull();
    });

    it('doesn’t mark a question that changed while the AI was thinking', async () => {
        await prisma.question.create({ data: row(7) });
        const items = await __test.nextBatch();
        await prisma.question.update({ where: { id: Q(7) }, data: { answer: '4 A' } });
        expect(await __test.checkBatch(items, { run: ai({ 7: 'B' }) })).toMatchObject({ checked: 0 });
        expect(await checkedAt(7)).toBeNull();
    });

    // 31 corrected questions kept their cards until the next scan, and one press would have undone the correction (2026-12-30).
    it('never puts its answer into a question corrected since, and the next run takes the card away', async () => {
        await prisma.question.create({ data: row(8, { answer: '1 A', fixedExplanation: '**Answer:** 1 A' }) });
        await runAnswerCheck({ force: true, pause: async () => {}, run: ai({ 7: 'D', 8: 'C' }) });
        const where = { questionId_reason: { questionId: Q(8), reason: 'ai-disagrees' } };
        const found = await prisma.questionCheck.findUnique({ where });
        expect(found).toMatchObject({ resolvedAt: null, detail: { option: '3 A' } });
        await prisma.question.update({ where: { id: Q(8) }, data: { answer: '4 A', fixedExplanation: '**Answer:** 4 A', qualityCheckedAt: new Date() } });
        expect(await resolveCheck(found.id, { action: 'use-option' }, 'admin')).toMatchObject({ status: 409 });
        expect((await prisma.question.findUnique({ where: { id: Q(8) } })).answer).toBe('4 A');
        await runAnswerCheck({ force: true, pause: async () => {}, run: ai({}) });
        expect(await prisma.questionCheck.findUnique({ where })).toMatchObject({ resolution: 'gone' });
    });
});
