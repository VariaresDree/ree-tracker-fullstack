import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// A question shown in a lesson's quick check comes back as a review, and that
// answer isn't a first try: the learner has seen its solution, whether they got
// it right or wrong. Against a real Postgres, because the rule is in the SQL.

const prisma = require('../../src/config/db');
const { startLessonCards } = require('../../src/services/lessonCards');
const { recordAttempts } = require('../../src/services/telemetryService');
const { firstTries } = require('../../src/services/rankScores');

const RUN = `lc${Date.now().toString(36)}`;
const U = `${RUN}-u`;
const Q = (n) => `${RUN}-q${n}`;
const DAY = 86_400_000;
const daysAgo = (n) => new Date(Date.now() - n * DAY);
const card = (n) => prisma.sRSCard.findUnique({ where: { userId_questionId: { userId: U, questionId: Q(n) } } });

beforeAll(async () => {
    await prisma.user.create({ data: { id: U, email: `${U}@example.test` } });
    await prisma.question.createMany({ data: [1, 2, 3, 4].map((n) => ({ id: Q(n), subject: 'EE', subtopic: 'Circuits', text: `Q${n}`, options: ['a', 'b'], answer: 'a' })) });
});

afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: U } });
    await prisma.question.deleteMany({ where: { id: { in: [1, 2, 3, 4].map(Q) } } });
    await prisma.$disconnect();
});

describe('questions shown in a lesson', () => {
    it('start cards and nothing else: a miss is due within two days, a right answer in about a month', async () => {
        await startLessonCards(U, [{ questionId: Q(1), userAnswer: 'b' }, { questionId: Q(2), userAnswer: 'a' }]);
        expect((await card(1)).nextReviewDate.getTime()).toBeLessThan(Date.now() + 2 * DAY);
        expect((await card(2)).nextReviewDate.getTime()).toBeGreaterThan(Date.now() + 28 * DAY);
        expect(await prisma.questionAttempt.count({ where: { userId: U } })).toBe(0);
        expect(await prisma.activityLog.count({ where: { userId: U } })).toBe(0);
    });

    it('a right answer leaves a card it already has alone', async () => {
        const before = await card(1);
        await startLessonCards(U, [{ questionId: Q(1), userAnswer: 'a' }]);
        expect(await card(1)).toEqual(before);
    });

    it('have no first try later, while ordinary answers do, however late they sync', async () => {
        await prisma.sRSCard.updateMany({ where: { userId: U }, data: { createdAt: daysAgo(2) } });
        // Q4: answered offline five days ago, missed in a lesson two days ago,
        // and only now sent. The offline answer came first, so it counts.
        await prisma.sRSCard.create({ data: { userId: U, questionId: Q(4), nextReviewDate: new Date(), createdAt: daysAgo(2) } });
        const answer = (n, over = {}) => ({ questionId: Q(n), userAnswer: 'a', clientAttemptId: `${RUN}-attempt-${n}`, ...over });
        await recordAttempts({ userId: U, attempts: [answer(1), answer(2), answer(3, { userAnswer: 'b' }), answer(4, { createdAt: daysAgo(5).toISOString() })] });
        expect((await firstTries(U)).map((r) => r.questionId).sort()).toEqual([Q(3), Q(4)]);
    });
});
