import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// A question missed in a lesson's quick check comes back as a review, and that
// review answer isn't a first try: the learner has seen its solution. Against a
// real Postgres, because the rule is in the SQL.

const prisma = require('../../src/config/db');
const { startLessonCards } = require('../../src/services/lessonMisses');
const { recordAttempts } = require('../../src/services/telemetryService');
const { firstTries } = require('../../src/services/rankScores');

const RUN = `lm${Date.now().toString(36)}`;
const U = `${RUN}-u`;
const Q = (n) => `${RUN}-q${n}`;

beforeAll(async () => {
    await prisma.user.create({ data: { id: U, email: `${U}@example.test` } });
    await prisma.question.createMany({ data: [1, 2].map((n) => ({ id: Q(n), subject: 'EE', subtopic: 'Circuits', text: `Q${n}`, options: ['a', 'b'], answer: 'a' })) });
});

afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: U } });
    await prisma.question.deleteMany({ where: { id: { in: [Q(1), Q(2)] } } });
    await prisma.$disconnect();
});

describe('a question missed in a lesson', () => {
    it('starts a review card and nothing else', async () => {
        expect(await startLessonCards(U, [{ questionId: Q(1), userAnswer: 'b' }])).toBe(1);
        expect(await prisma.sRSCard.count({ where: { userId: U } })).toBe(1);
        expect(await prisma.questionAttempt.count({ where: { userId: U } })).toBe(0);
        expect(await prisma.activityLog.count({ where: { userId: U } })).toBe(0);
    });

    it('is no first try when it is reviewed, while an ordinary miss still is', async () => {
        // The card was started two days ago; the review is answered now.
        await prisma.sRSCard.updateMany({ where: { userId: U, questionId: Q(1) }, data: { createdAt: new Date(Date.now() - 2 * 86_400_000) } });
        await recordAttempts({ userId: U, attempts: [
            { questionId: Q(1), userAnswer: 'a', clientAttemptId: `${RUN}-attempt-1` },
            { questionId: Q(2), userAnswer: 'b', clientAttemptId: `${RUN}-attempt-2` },
        ] });
        // Q2's miss made its card in the same write as the answer.
        expect(await prisma.sRSCard.count({ where: { userId: U } })).toBe(2);
        expect((await firstTries(U)).map((r) => r.questionId)).toEqual([Q(2)]);
    });
});
