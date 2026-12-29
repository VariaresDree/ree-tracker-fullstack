import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// Admin › Learners against a real Postgres: the grouped counts, and an exam
// counted once however often it was taken, without a deleted try.

const prisma = require('../../src/config/db');
const { learnerOverview } = require('../../src/services/learnerOverview');

const RUN = `lo${Date.now().toString(36)}`;
const U = `${RUN}-u`;
const ADMIN = `${RUN}-admin`;
const NOW = new Date('2026-12-17T12:00:00Z');

beforeAll(async () => {
    await prisma.user.createMany({ data: [{ id: U, email: `${U}@example.test`, displayName: 'Lo' }, { id: ADMIN, email: `${ADMIN}@example.test`, role: 'ADMIN' }] });
    await prisma.question.create({ data: { id: `${RUN}-q`, subject: 'EE', subtopic: 'Circuits', text: 'Q', options: ['a', 'b'], answer: 'a' } });
    const attempt = (n, subject, isCorrect, day) => ({ userId: U, questionId: `${RUN}-q`, subject, subtopic: 'Circuits', isCorrect, clientAttemptId: `${RUN}:${n}`, createdAt: new Date(`2026-12-${day}T00:00:00Z`) });
    await prisma.questionAttempt.createMany({ data: [attempt(1, 'EE', true, '16'), attempt(2, 'EE', false, '01'), attempt(3, 'ESAS', true, '02'), { ...attempt(4, 'EE', true, '16'), userId: ADMIN }] });
    const sitting = (n, config) => ({ id: `${RUN}-s${n}`, userId: U, mode: 'BOARD_SIM', targetSubject: 'EE', score: 1, totalQuestions: 1, timeTakenSecs: 1, verdict: 'PASSED', config });
    const topic = await prisma.topic.create({ data: { id: `${RUN}-t`, subject: 'EE', name: `Lo ${RUN}`, normKey: `lo ${RUN}` } });
    const tick = (n, userId, doneOn, done = true) => ({ userId, id: `${RUN}-st${n}`, topicId: topic.id, name: `S${n}`, done, doneOn });
    // This month, too long ago, unticked, and an admin's own.
    await prisma.userSubtopic.createMany({ data: [tick(1, U, '2026-12-16'), tick(2, U, '2026-12-01'), tick(3, U, '2026-10-01'), tick(4, U, '2026-12-16', false), tick(5, ADMIN, '2026-12-16')] });
    await prisma.examSession.createMany({ data: [sitting(1, { assignedExamId: 'x' }), sitting(2, { assignedExamId: 'x' }), sitting(3, { assignedExamId: 'y', hiddenFromHistory: true }), sitting(4, {})] });
});

afterAll(async () => {
    await prisma.userSubtopic.deleteMany({ where: { userId: { in: [U, ADMIN] } } });
    await prisma.topic.deleteMany({ where: { id: `${RUN}-t` } });
    await prisma.questionAttempt.deleteMany({ where: { userId: { in: [U, ADMIN] } } });
    await prisma.examSession.deleteMany({ where: { userId: U } });
    await prisma.question.deleteMany({ where: { id: `${RUN}-q` } });
    await prisma.user.deleteMany({ where: { id: { in: [U, ADMIN] } } });
    await prisma.$disconnect();
});

describe('learnerOverview', () => {
    it('counts a learner’s answers and exams, and leaves admins out', async () => {
        const { learners } = await learnerOverview(NOW);
        expect(learners.find((l) => l.userId === U)).toMatchObject({
            displayName: 'Lo', answers: 3, right: 2, week: 1, exams: 1, notifications: false, subjects: { Mathematics: 0, ESAS: 1, EE: 2 }, lastAnsweredAt: new Date('2026-12-16T00:00:00Z'),
        });
        expect(learners.some((l) => l.userId === ADMIN)).toBe(false);
    });

    it('counts the class’s week beside the one before, without an admin’s own answers', async () => {
        // The bank and the class are shared with other tests: only what this one adds is known.
        const at = async (iso) => (await learnerOverview(new Date(iso))).week;
        const week = await at('2026-12-17T12:00:00Z');
        expect(week).toMatchObject({ learners: 1, answers: 1, right: 1, subjects: { Mathematics: 0, ESAS: 0, EE: 1 }, before: { learners: 0, answers: 0 } });
        const earlier = await at('2026-12-06T00:00:00Z');
        expect(earlier).toMatchObject({ learners: 1, answers: 2, right: 1, subjects: { ESAS: 1, EE: 1 } });
        expect((await at('2026-12-12T00:00:00Z')).before).toEqual({ learners: 1, answers: 2 });
        expect(await at('2020-01-01T00:00:00Z')).toEqual({ learners: 0, answers: 0, right: 0, subjects: { Mathematics: 0, ESAS: 0, EE: 0 }, before: { learners: 0, answers: 0 } });
    });

    it('counts the subtopics learners ticked in the last 30 days, not an admin’s', async () => {
        expect((await learnerOverview(NOW)).lessons).toMatchObject({ days: 30, learners: 1, subtopics: 2 });
    });
});
