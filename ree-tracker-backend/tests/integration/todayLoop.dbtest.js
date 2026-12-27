import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// Today's loop over a real database: a learner who has only done Math gets EE and ESAS questions
// they have never answered, the same all day, and others once those are done.

const prisma = require('../../src/config/db');
const { loadTodayLoop } = require('../../src/services/todayLoop');

const RUN = `tl${Date.now().toString(36)}`;
const NOW = new Date();
const isNew = (loop) => loop.items.filter((i) => i.loop.reason === 'new');

beforeAll(async () => {
    await prisma.user.create({ data: { id: RUN, email: `${RUN}@example.test` } });
    await prisma.question.createMany({
        data: ['EE', 'ESAS', 'Mathematics'].flatMap((subject) => Array.from({ length: 12 }, (_, n) => ({ id: `${RUN}-${subject}${n}`, subject, subtopic: `${RUN}-t${n}`, text: `Q${n}`, options: ['A', 'B', 'C', 'D'], answer: 'A' }))),
    });
    await prisma.sRSCard.create({ data: { userId: RUN, questionId: `${RUN}-Mathematics0`, nextReviewDate: new Date(NOW - 1000), interval: 1, repetitions: 1 } });
});
afterAll(async () => {
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.user.deleteMany({ where: { id: RUN } });
    await prisma.$disconnect();
});

describe('new questions in the loop', () => {
    it('fills the subjects with nothing to review, stays put all day, and moves on once answered', async () => {
        const first = await loadTodayLoop(RUN, NOW);
        expect(first.counts).toMatchObject({ due: 1, new: 5 });
        expect(isNew(first).map((i) => i.subject).sort()).toEqual(['EE', 'EE', 'EE', 'ESAS', 'ESAS']);
        expect(isNew(first).every((i) => i.text && i.answer && i.options.length > 1)).toBe(true);
        const ids = isNew(first).map((i) => i.id).sort();
        expect(isNew(await loadTodayLoop(RUN, NOW)).map((i) => i.id).sort()).toEqual(ids);

        await prisma.questionAttempt.createMany({ data: isNew(first).map((i) => ({ userId: RUN, questionId: i.id, subject: i.subject, subtopic: i.subtopic, isCorrect: true, selectedAnswer: i.answer, clientAttemptId: `${RUN}:${i.id}` })) });
        const next = isNew(await loadTodayLoop(RUN, NOW)).map((i) => i.id);
        expect(next).toHaveLength(5);
        expect(next.filter((id) => ids.includes(id))).toEqual([]);
    });
});
