import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// The one grouped scan (services/bankCounts) against the three queries it
// replaced, on a real database, with the cases where they count differently:
// hidden questions, a topic link that differs from the label, both spellings of
// a subject, a label with stray spaces and one left empty.

const prisma = require('../../src/config/db');
const { toDisplaySubject } = require('@ree/shared');
const { getBankCounts } = require('../../src/services/bankCounts');
const questionBankCache = require('../../src/services/questionBankCache');

const RUN = `bc${Date.now().toString(36)}`;
let topicId;

beforeAll(async () => {
    const topic = await prisma.topic.create({ data: { name: `${RUN} Machines`, subject: 'EE', normKey: `${RUN}machines` } });
    topicId = topic.id;
    const q = (n, over) => ({ id: `${RUN}-${n}`, subject: 'EE', subtopic: `${RUN} a`, text: `Q${n}`, options: ['A', 'B'], answer: 'A', ...over });
    await prisma.question.createMany({
        data: [
            q(1), q(2, { topicId }), q(3, { topicId, subtopic: `${RUN} b` }), q(4, { isFlagged: true }), q(5, { isFlagged: true, subtopic: `${RUN} hidden` }),
            q(6, { subject: 'Math' }), q(7, { subject: 'Mathematics' }), q(8, { subtopic: ` ${RUN} a ` }), q(9, { subtopic: '' }), q(10, { subject: 'Electrical Engineering' }),
        ],
    });
    questionBankCache.invalidateAll();
});

afterAll(async () => {
    await prisma.question.deleteMany({ where: { id: { startsWith: `${RUN}-` } } });
    await prisma.topic.delete({ where: { id: topicId } });
    questionBankCache.invalidateAll();
    await prisma.$disconnect();
});

describe('getBankCounts gives what the old queries gave', () => {
    it('the Library summary', async () => {
        const grouped = await prisma.question.groupBy({ by: ['subject', 'subtopic'], _count: { id: true }, where: { isFlagged: false } });
        const old = {};
        grouped.forEach((g) => {
            const key = `${toDisplaySubject(g.subject)}_${g.subtopic ? g.subtopic.trim() : 'Uncategorized'}`;
            old[key] = (old[key] || 0) + g._count.id;
        });
        expect((await getBankCounts()).vault).toEqual(old);
        expect(Object.keys(old).some((k) => k.includes(RUN))).toBe(true);
    });

    it('the topic count', async () => {
        const [{ n }] = await prisma.$queryRaw`
            SELECT COUNT(DISTINCT COALESCE(t."name", q."subtopic"))::int AS "n"
            FROM "Question" q LEFT JOIN "Topic" t ON t."id" = q."topicId" WHERE q."isFlagged" = false`;
        expect((await getBankCounts()).topicCount).toBe(n);
    });

    it('the bank totals', async () => {
        const count = (list) => prisma.question.count({ where: { subject: { in: list } } });
        expect((await getBankCounts()).stats).toEqual({
            total: await prisma.question.count(),
            math: await count(['Math', 'Mathematics']),
            esas: await count(['ESAS', 'Engineering Sciences and Allied Subjects']),
            ee: await count(['EE', 'Electrical Engineering', 'Electrical Engineering Professional Subjects']),
        });
    });
});
