import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// A module pack against a real Postgres: questions that share their text but not
// their choices all go in, and importing the pack again (its set marked to be
// replaced) finds each of them among the bank's copies and adds nothing.

const prisma = require('../../src/config/db');
const { importPack } = require('../../src/services/modulePack');
const { modulePackSchema } = require('../../src/schemas/modulePackSchemas');

const RUN = `mp${Date.now().toString(36)}`;
const UID = `${RUN}-admin`;
const TITLE = `${RUN} Weekly Exam`;
let topic;
let made;

const text = `${RUN}: which of the following statements is FALSE?`;
const q = (ref, key) => ({
    ref, text, options: [key, 'two', 'three', 'four'], answer: key,
    explanation: `**Key idea:** Read it.\n\n**Why:** It is false.\n\n**Answer:** ${key}`, type: 'conceptual',
});
const pack = (over = {}) => modulePackSchema.parse({
    format: 'ree-module-pack/1', subject: topic.subject, topic: topic.name, publish: false,
    questions: [q(1, 'first claim'), q(2, 'second claim'), q(3, 'third claim')],
    sets: [{ title: TITLE, timeLimitMins: 10, items: [1, 2, 3], section: 'Weekly Exam', topic: 'Whole subject', ...over }],
});

beforeAll(async () => {
    await prisma.user.create({ data: { id: UID, email: `${UID}@example.test`, role: 'ADMIN' } });
    topic = await prisma.topic.findFirst({ where: { active: true, subject: 'EE' }, select: { id: true, subject: true, name: true } });
    if (!topic) {
        made = await prisma.topic.create({ data: { subject: 'EE', name: `${RUN} topic`, normKey: `${RUN} topic` } });
        topic = made;
    }
});

afterAll(async () => {
    await prisma.assignedExam.deleteMany({ where: { title: TITLE } });
    await prisma.question.deleteMany({ where: { text } });
    if (made) await prisma.topic.delete({ where: { id: made.id } });
    await prisma.user.deleteMany({ where: { id: UID } });
    await prisma.$disconnect();
});

describe('importPack with questions that share a text', () => {
    it('keeps them all, and adds nothing the second time', async () => {
        const first = await importPack(pack(), UID);
        expect(first).toMatchObject({ ok: true, created: 3, problems: [] });
        const before = await prisma.assignedExam.findFirst({ where: { title: TITLE }, select: { id: true, questionIds: true } });
        expect(before.questionIds).toHaveLength(3);

        const again = await importPack(pack({ replace: true }), UID);
        expect(again).toMatchObject({ ok: true, created: 0, warnings: [], preview: { questions: { new: 0, reused: 3 } } });
        const after = await prisma.assignedExam.findFirst({ where: { title: TITLE }, select: { id: true, questionIds: true } });
        expect(after).toEqual(before);
    });

    // Repeats merged since the pack was made (services/repeats.js): by its text or by its id, an item is the kept question.
    it('takes the question a merged copy was merged into', async () => {
        const exam = await prisma.assignedExam.findFirst({ where: { title: TITLE }, select: { questionIds: true } });
        const [spare, keep] = exam.questionIds;
        await prisma.question.update({ where: { id: spare }, data: { isFlagged: true, mergedInto: keep } });
        const named = pack({ replace: true });
        named.questions[2].id = spare;
        const out = await importPack(named, UID);
        expect(out).toMatchObject({ ok: true, created: 0 });
        expect((await prisma.assignedExam.findFirst({ where: { title: TITLE }, select: { questionIds: true } })).questionIds).toEqual([keep]);
    });
});
