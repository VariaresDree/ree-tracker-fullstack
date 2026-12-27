import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Today's five over a real database: one set for everyone, by board weight, never the last
// ones again; each learner's first answers; and a class average only once it hides who got what.

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: vi.fn(async (token) => ({ uid: token, email: `${token}@example.test` })) });

const prisma = require('../../src/config/db');
const daily = require('../../src/services/dailyFive');
const questionPool = require('../../src/services/questionPool');

const RUN = `df${Date.now().toString(36)}`;
const people = ['a', 'b', 'c', 'd'].map((x) => `${RUN}-${x}`);
const [A, B, C, D] = people;
const DAYS = ['2001-01-01', '2001-01-02', '2001-01-03'];
const app = express();
app.use('/api/user', require('../../src/routes/dailyFiveRoutes'));
const get = (path, uid) => request(app).get(`/api/user/daily-five${path}`).set({ Authorization: `Bearer ${uid}` });
const on = (day) => vi.spyOn(daily, 'day').mockReturnValue(day);
const answer = (userId, q, isCorrect, n = 0) => ({ userId, questionId: q, subject: 'EE', subtopic: RUN, isCorrect, selectedAnswer: isCorrect ? 'A' : 'B', clientAttemptId: `${RUN}:${userId}:${q}:${n}`, createdAt: new Date(Date.now() + n * 1000) });

beforeAll(async () => {
    await prisma.dailySet.deleteMany({ where: { day: { in: DAYS } } });
    await prisma.user.createMany({ data: people.map((id) => ({ id, email: `${id}@example.test` })) });
    await prisma.question.createMany({
        data: ['EE', 'ESAS', 'Mathematics'].flatMap((subject) => Array.from({ length: 6 }, (_, n) => ({ id: `${RUN}-${subject}${n}`, subject, subtopic: `${RUN}-${subject}`, text: `Q${n}`, options: ['A', 'B', 'C', 'D'], answer: 'A' }))),
    });
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
    await prisma.battle.deleteMany({ where: { id: `${RUN}-battle` } });
    await prisma.dailySet.deleteMany({ where: { day: { in: DAYS } } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.user.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.$disconnect();
});

describe('the set', () => {
    it('is one for everyone, by board weight, and tomorrow’s has none of today’s', async () => {
        on(DAYS[0]);
        const draws = vi.spyOn(questionPool, 'sampleBlendedPool');
        const all = await Promise.all(people.map((p) => get('/questions', p)));
        expect(draws).toHaveBeenCalledTimes(1);
        const ids = all.map((r) => r.body.questions.map((q) => q.id).join());
        expect(new Set(ids).size).toBe(1);
        const subjects = all[0].body.questions.map((q) => q.subject);
        expect(['EE', 'ESAS', 'Mathematics'].map((s) => subjects.filter((x) => x === s).length)).toEqual([2, 2, 1]);

        on(DAYS[1]);
        const next = (await get('/questions', A)).body.questions.map((q) => q.id);
        expect(next.filter((id) => ids[0].includes(id))).toEqual([]);
        // A restarted server finds the day's set, and doesn't draw another.
        on(DAYS[0]);
        expect((await get('/questions', B)).body.questions.map((q) => q.id).join()).toBe(ids[0]);
    });

    it('needs signing in, and gives no key while its question is in a battle the learner is still in', async () => {
        on(DAYS[0]);
        expect((await request(app).get('/api/user/daily-five/questions')).status).toBe(401);
        const { questions } = (await get('/questions', D)).body;
        await prisma.battle.create({ data: { id: `${RUN}-battle`, hostId: D, status: 'IN_PROGRESS', config: {}, timeLimitSecs: 600, startedAt: new Date(), questions: [{ id: questions[0].id }], participants: { create: { userId: D, displayName: 'D' } } } });
        expect((await get('/questions', D)).status).toBe(409);
        expect((await get('/questions', A)).status).toBe(200);
    });
});

describe('how it went', () => {
    it('counts first answers, gives what’s left, and averages the class from three', async () => {
        on(DAYS[2]);
        const mine = await prisma.question.findMany({ where: { id: { startsWith: `${RUN}-EE` } }, take: 5 });
        vi.spyOn(questionPool, 'sampleBlendedPool').mockResolvedValue(mine);
        const ids = mine.map((q) => q.id);
        const five = async (uid) => (await get('', uid)).body.five;
        expect(await five(A)).toEqual({ day: DAYS[2], marks: [null, null, null, null, null], done: 0, average: null });

        await prisma.questionAttempt.createMany({ data: [answer(A, ids[0], true), answer(A, ids[1], false), answer(A, ids[1], true, 1), { ...answer(A, ids[2], false), selectedAnswer: '' }] });
        expect(await five(A)).toMatchObject({ marks: [true, false, null, null, null], done: 0 }); // the second go and the blank don't count
        expect((await get('/questions', A)).body.questions.map((q) => q.id)).toEqual(ids.slice(2));

        await prisma.questionAttempt.createMany({ data: [...ids.slice(2).map((q) => answer(A, q, true, 2)), ...ids.map((q) => answer(B, q, true))] });
        expect(await five(A)).toMatchObject({ done: 2, average: null }); // two: each could work out the other's
        await prisma.questionAttempt.createMany({ data: ids.map((q, i) => answer(C, q, i === 0)) });
        expect(await five(D)).toMatchObject({ marks: [null, null, null, null, null], done: 3, average: 3.3 }); // 4, 5 and 1
        expect((await get('/questions', A)).body.questions).toHaveLength(5);
    });

    it('says there is none when the bank can’t fill it, and tries again later', async () => {
        on('2001-02-01');
        vi.spyOn(questionPool, 'sampleBlendedPool').mockResolvedValue([]);
        expect((await get('', A)).body.five).toBeNull();
        expect((await get('/questions', A)).status).toBe(404);
        expect(await prisma.dailySet.findUnique({ where: { day: '2001-02-01' } })).toBeNull();
    });
});
