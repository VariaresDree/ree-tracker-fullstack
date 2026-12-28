import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// The second look against a real database: its raw SQL picks only questions
// asked once with no subtopic found, one statement writes a whole batch, and a
// move changes the topic, its label and the tag together.

const prisma = require('../../src/config/db');
const { recordSuggestions, secondBatch, placeBatch, saveOpenPicks, autoTagStatus, suggestionGroups, moveItems, resolveMoves } = require('../../src/services/subtopicAutoTag');

const RUN = `sl${Date.now().toString(36)}`;
const SUBJECT = 'AAlook'; // sorts first, so the batch reaches it before any other
const Q = (n) => `${RUN}-q${n}`;
let from; let to; let fuse; let reg;

beforeAll(async () => {
    from = await prisma.topic.create({ data: { subject: SUBJECT, name: `${RUN} Apparatus`, normKey: `${RUN} apparatus`, sortOrder: 1 } });
    to = await prisma.topic.create({ data: { subject: SUBJECT, name: `${RUN} Machinery`, normKey: `${RUN} machinery`, sortOrder: 2 } });
    fuse = await prisma.syllabusSubtopic.create({ data: { topicId: from.id, name: 'Fuses', normKey: 'fuses' } });
    reg = await prisma.syllabusSubtopic.create({ data: { topicId: to.id, name: 'Regulation', normKey: 'regulation' } });
    await prisma.question.createMany({
        data: [1, 2, 3, 4, 5].map((n) => ({
            id: Q(n), subject: SUBJECT, subtopic: from.name, topicId: from.id, text: `${RUN} stem ${n}?`,
            options: ['a', 'b', 'c', 'd'], answer: 'a', difficulty: 2, createdAt: new Date(Date.UTC(2026, 0, n)),
        })),
    });
    // q1 to q4 were asked and got nothing; q5 has a pick, so it isn't asked again.
    await recordSuggestions(from.id, [1, 2, 3, 4].map((n) => ({ id: Q(n) })).concat({ id: Q(5), subtopicId: fuse.id, guess: 'Fuses' }));
});

afterAll(async () => {
    await prisma.subtopicSuggestion.deleteMany({ where: { questionId: { startsWith: RUN } } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.syllabusSubtopic.deleteMany({ where: { topicId: { in: [from.id, to.id] } } });
    await prisma.topic.deleteMany({ where: { id: { in: [from.id, to.id] } } });
});

describe('the second look', () => {
    it('asks once more with every topic, saves its own topic’s picks and lists the sure moves', async () => {
        const batch = await secondBatch();
        expect(batch.items.map((q) => q.id)).toEqual([1, 2, 3, 4].map(Q));
        expect(batch.topics.map((t) => t.id)).toEqual([from.id, to.id]);

        const run = async () => ({ text: JSON.stringify({ tags: [
            { n: 1, code: '1.1', subtopic: 'Fuses', sure: false },
            { n: 2, code: '2.1', subtopic: 'Regulation', sure: true },
            { n: 3, code: '2.1', subtopic: 'Regulation', sure: false },
            { n: 4, code: 'none' },
        ] }) });
        expect(await placeBatch(batch, { run })).toEqual({ placed: 1, moves: 2 });
        const next = await secondBatch();
        expect(next?.topic.id).not.toBe(from.id);

        await saveOpenPicks();
        expect((await prisma.question.findUnique({ where: { id: Q(1) } })).subtopicId).toBe(fuse.id);

        const groups = await suggestionGroups();
        expect(groups.moves.filter((g) => g.fromId === from.id)).toEqual([{ fromId: from.id, from: from.name, toId: to.id, to: to.name, subject: SUBJECT, count: 2 }]);
        // q4 alone is left to sort: the two moves have a group of their own.
        expect(groups.topics.find((t) => t.id === from.id).groups.find((g) => !g.subtopicId).count).toBe(1);
        expect((await autoTagStatus()).toLookAgain).toBeGreaterThanOrEqual(0);
        expect((await moveItems({ fromId: from.id, toId: to.id })).items.map((i) => [i.id, i.subtopic, i.sure])).toEqual([[Q(2), 'Regulation', true], [Q(3), 'Regulation', false]]);
    });

    it('asks again about those the first version marked without keeping what the AI said', async () => {
        await prisma.subtopicSuggestion.update({ where: { questionId: Q(4) }, data: { guess: null } });
        expect((await secondBatch()).items.map((q) => q.id)).toEqual([Q(4)]);
        await prisma.subtopicSuggestion.update({ where: { questionId: Q(4) }, data: { guess: 'none' } });
    });

    it('moves one, leaves the other where it is, and neither is listed or asked again', async () => {
        expect(await resolveMoves({ ids: [Q(2)], move: true })).toEqual({ moved: 1, kept: 0, refused: [] });
        expect(await prisma.question.findUnique({ where: { id: Q(2) } })).toMatchObject({ topicId: to.id, subtopic: to.name, subtopicId: reg.id });
        expect(await resolveMoves({ ids: [Q(3)], move: false })).toEqual({ moved: 0, kept: 1, refused: [] });
        expect(await prisma.question.findUnique({ where: { id: Q(3) } })).toMatchObject({ topicId: from.id, subtopicId: null });
        expect((await moveItems({ fromId: from.id, toId: to.id })).items).toEqual([]);
        expect((await secondBatch())?.topic.id).not.toBe(from.id);
    });
});
