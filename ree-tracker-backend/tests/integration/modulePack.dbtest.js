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

    // 2026-12-27: the reply to an import was lost, so its set stayed a draft and a second try was refused.
    it('sent again, finds its own set and publishes it', async () => {
        const before = await prisma.assignedExam.findFirst({ where: { title: TITLE }, select: { id: true, questionIds: true } });
        const again = { ...pack(), dryRun: true };
        expect(await importPack(again, UID)).toMatchObject({ ok: true, preview: { questions: { new: 0 }, sets: [{ already: 'draft' }] } });
        expect(await importPack({ ...again, dryRun: false, publish: true }, UID)).toMatchObject({ ok: true, created: 0, sets: [{ id: before.id, status: 'published' }] });
        const after = await prisma.assignedExam.findMany({ where: { title: TITLE }, select: { id: true, questionIds: true, publishedAt: true } });
        expect(after).toEqual([{ ...before, publishedAt: expect.any(Date) }]);
        expect(await importPack(again, UID)).toMatchObject({ ok: true, preview: { sets: [{ already: 'published' }] } });

        const other = { ...pack({ items: [1, 2] }), dryRun: true };
        expect((await importPack(other, UID)).problems).toEqual([expect.stringMatching(/already exists with other items/)]);
        await prisma.assignedExam.update({ where: { id: before.id }, data: { status: 'draft' } });
    });

    // 2026-12-27: papers from different years ask the same thing in other words.
    it('uses the bank question, or the pack\'s own, that asks an item in other words', async () => {
        const amps = ['2 A', '4 A', '6 A', '8 A'].map((a) => `${a} ${RUN}`);
        const item = (ref, stem) => ({ ...q(ref, amps[1]), options: amps, text: `${stem} ${RUN}` });
        const words = (list) => ({ ...pack(), dryRun: true, questions: list, sets: [] });
        const live = await prisma.question.create({ data: { subject: topic.subject, subtopic: topic.name, text: `What current flows in the coil at 12 V? ${RUN}`, options: [...amps].reverse(), answer: amps[1], difficulty: 2 } });
        try {
            const out = await importPack(words([
                item(1, 'Find the current that flows in the coil at 12 V.'), // the bank's, reworded
                item(2, 'What current flows in the coil at 24 V?'), // another number
                item(3, 'Find the current flows in the coil at 24 V.'), // item 2, reworded
            ]), UID);
            expect(out).toMatchObject({ ok: true, preview: { questions: { total: 3, new: 1, reused: 1, repeats: 1 } } });
            expect(out.warnings).toEqual([
                `Item 1: the bank asks this in other words, so that question is used: "${live.text}"`,
                `Item 3: item 2 asks this in other words, so that question is used: "What current flows in the coil at 24 V? ${RUN}"`,
            ]);
        } finally { await prisma.question.delete({ where: { id: live.id } }); }
    });

    // 2026-12-27: the import took a question as new because another paper gave it other wrong choices.
    it('uses the bank question with the same text and key, whatever its wrong choices', async () => {
        const item = (ref, answer) => ({ ...q(ref, answer), text: `Name the unit of resistance. ${RUN}`, options: ['henry', 'tesla', 'ohm', 'weber'] });
        const live = await prisma.question.create({ data: { subject: topic.subject, subtopic: topic.name, text: `Name the unit of resistance. ${RUN}`, options: ['volt', 'Ohm', 'watt', 'farad'], answer: 'Ohm', difficulty: 2 } });
        try {
            const ask = (answer) => importPack({ ...pack(), dryRun: true, questions: [item(1, answer)], sets: [] }, UID);
            const out = await ask('ohm');
            expect(out).toMatchObject({ ok: true, preview: { questions: { total: 1, new: 0, reused: 1 } } });
            expect(out.warnings).toEqual([`Item 1: the bank asks this with other wrong choices, so that question is used: "${live.text}"`]);
            // Another key is another question, or a wrong key: it stays apart.
            expect(await ask('weber')).toMatchObject({ ok: true, preview: { questions: { new: 1, reused: 0 } } });
        } finally { await prisma.question.delete({ where: { id: live.id } }); }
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
