import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// Questions another AI wrote, against a real database: the duplicate check's raw
// SQL, the transaction's timeout option, and rows the review queue can read.

const prisma = require('../../src/config/db');
const { importQuestions } = require('../../src/services/questionImport');
const { invalidateTopicCache } = require('../../src/services/topicResolver');
const { isBulkEligible, saveAnswerChecks } = require('../../src/services/reviewService');

const RUN = `qi${Date.now().toString(36)}`;
const TOPIC = `${RUN} Topic`;
const LIVE_ID = `${RUN}-live`;
const item = (text, over = {}) => ({
    subject: 'EE', subtopic: TOPIC, text, options: ['1 A', '2 A', '3 A', '4 A'], answer: '2 A',
    fixedExplanation: `**Answer:** 2 A, with $\\frac{1}{2}$ kept. ${RUN}`, type: 'calculation', difficulty: 2, ...over,
});

beforeAll(async () => {
    await prisma.topic.create({ data: { id: `${RUN}-t`, subject: 'EE', name: TOPIC, normKey: TOPIC.toLowerCase(), aliases: [], sortOrder: 9999, active: true } });
    invalidateTopicCache();
    await prisma.question.create({ data: { id: LIVE_ID, subject: 'EE', subtopic: TOPIC, text: `${RUN} live $stem$?`, options: ['a', 'b'], answer: 'a', isFlagged: false } });
});

afterAll(async () => {
    const rows = await prisma.questionPendingReview.findMany({ where: { subtopic: TOPIC }, select: { id: true } });
    await prisma.questionVersion.deleteMany({ where: { reviewId: { in: rows.map((r) => r.id) } } });
    await prisma.questionPendingReview.deleteMany({ where: { subtopic: TOPIC } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.topic.deleteMany({ where: { id: `${RUN}-t` } });
    invalidateTopicCache();
});

describe('importQuestions', () => {
    it('queues a clean item with an audit row, ready for Accept All once its answer is checked', async () => {
        const res = await importQuestions([item(`${RUN} first?`)], null);
        expect(res.rejected).toEqual([]);
        const row = await prisma.questionPendingReview.findUnique({ where: { id: res.queued[0] } });
        expect(row).toMatchObject({ status: 'PENDING', source: 'external_ai', answer: '2 A' });
        expect(row.fixedExplanation).toContain('\\frac{1}{2}');
        // A pasted calculation has had no second model look at its answer yet.
        expect(isBulkEligible(row)).toBe(false);
        await saveAnswerChecks([{ id: row.id, note: null }]);
        expect(isBulkEligible(await prisma.questionPendingReview.findUnique({ where: { id: row.id } }))).toBe(true);
        expect(await prisma.questionVersion.count({ where: { reviewId: row.id, action: 'SUBMITTED' } })).toBe(1);
    });

    it('refuses a stem already live or pending, however it is spaced', async () => {
        const res = await importQuestions([item(`${RUN}  LIVE stem?`), item(`${RUN}  First?`), item(`${RUN} second?`)], null);
        expect(res.queued).toHaveLength(1);
        expect(res.rejected).toEqual([
            { index: 0, reasons: ['duplicate'] },
            { index: 1, reasons: ['duplicate'] },
        ]);
    });

    it('refuses a question already asked in other words, live, pending or earlier in the list', async () => {
        const amps = ['5 A', '10 A', '15 A', '20 A'].map((a) => `${a} ${RUN}`);
        const over = { options: amps, answer: amps[1] };
        await prisma.question.create({ data: { id: `${RUN}-live2`, subject: 'EE', subtopic: TOPIC, text: `What current flows in the ${RUN} circuit at 12 V?`, options: [...amps].reverse(), answer: amps[1], isFlagged: false } });
        const res = await importQuestions([
            item(`Find the current that flows in the ${RUN} circuit at 12 V.`, over),
            item(`What current flows in the ${RUN} circuit at 24 V?`, over), // another number
            item(`Find the total current that flows in the ${RUN} circuit at 24 V.`, over),
            item(`What current flows in the ${RUN} circuit at 12 V, with another key?`, { options: amps, answer: amps[2] }),
        ], null);
        expect(res.queued).toHaveLength(2);
        expect(res.rejected).toEqual([
            { index: 0, reasons: ['reworded'], repeats: `What current flows in the ${RUN} circuit at 12 V?` },
            { index: 2, reasons: ['reworded'], repeats: `What current flows in the ${RUN} circuit at 24 V?` },
        ]);
        const pending = await importQuestions([item(`Find the current flowing: ${RUN} circuit, 24 V, what current flows?`, over)], null);
        expect(pending.rejected[0]?.reasons).toEqual(['reworded']);
    });

    it('a rejected stem can be imported again', async () => {
        const { queued } = await importQuestions([item(`${RUN} third?`)], null);
        await prisma.questionPendingReview.update({ where: { id: queued[0] }, data: { status: 'REJECTED' } });
        expect((await importQuestions([item(`${RUN} third?`)], null)).queued).toHaveLength(1);
    });
});
