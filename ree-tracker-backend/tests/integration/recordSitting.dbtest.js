import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';

// Saving a sitting, against a real Postgres. The server is about 200 ms from the
// database, so what a save costs is its trips there: one query per topic made a
// 20-question battle across the board take 9 seconds to record.

// The dashboard signs in through Firebase; here a token is its learner's id.
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (token) => ({ uid: token, email: `${token}@example.test` }) });

const { createRequire } = require('module');
const prisma = require('../../src/config/db');
const { recordAttempts } = require('../../src/services/telemetryService');
const { manilaDateOf } = require('@ree/shared');
const express = require('express');
const request = require('supertest');

const { Client } = createRequire(require.resolve('../../src/config/db'))('pg');

const RUN = `rs${Date.now().toString(36)}`;
const learner = (n) => `${RUN}-u${n}`;
const TOPICS = 12;
const SUBJECTS = ['EE', 'ESAS', 'Mathematics'];
const Q = (n) => `${RUN}-q${n}`;
// Q0 to Q11: a topic each. Q12 to Q23: all on one topic.
const across = Array.from({ length: TOPICS }, (_, i) => i);
const together = across.map((i) => i + TOPICS);

const answers = (ids, tag, over = () => ({})) => ids.map((n, i) => ({
    questionId: Q(n), userAnswer: 'a', timeSpentMs: 10_000, clientAttemptId: `${RUN}:${tag}:${n}`, itemIndex: i, ...over(n, i),
}));
const save = (n, ids, tag, { sessionId = `${RUN}-s-${tag}`, over } = {}) =>
    recordAttempts({ userId: learner(n), sessionId, mode: 'BATTLE', attempts: answers(ids, tag, over) });

beforeAll(async () => {
    await prisma.user.createMany({ data: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: learner(n), email: `${learner(n)}@example.test` })) });
    await prisma.question.createMany({
        data: [...across, ...together].map((n) => ({
            id: Q(n), subject: n < TOPICS ? SUBJECTS[n % 3] : 'EE', subtopic: n < TOPICS ? `${RUN} topic ${n}` : `${RUN} one topic`,
            text: `Q${n}`, options: ['a', 'b'], answer: 'a',
        })),
    });
    await save(6, [0], 'warm'); // the topic list is read once and kept
});

afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.$disconnect();
});

afterEach(() => { vi.restoreAllMocks(); });

describe('recording a sitting', () => {
    it('makes as many trips for twelve topics in three subjects as for one', async () => {
        const trips = async (run) => {
            const query = vi.spyOn(Client.prototype, 'query');
            await run();
            const n = query.mock.calls.length;
            query.mockRestore();
            return n;
        };
        const one = await trips(() => save(1, together, 'one-topic'));
        const twelve = await trips(() => save(2, across, 'twelve-topics'));
        expect(twelve).toBe(one);
        expect(one).toBeLessThanOrEqual(14);
    });

    it('counts what was answered, not what was left blank, on the dashboard and the study calendar', async () => {
        await save(7, across, 'part-empty', { over: (n) => ({ userAnswer: n < 4 ? 'a' : '' }) });
        const day = manilaDateOf(new Date());
        expect(await prisma.activityLog.findMany({ where: { userId: learner(7) }, select: { date: true, count: true } })).toEqual([{ date: day, count: 4 }]);
        const app = express().use('/api/analytics', require('../../src/routes/analyticsRoutes'));
        const { data } = (await request(app).get(`/api/analytics/dashboard/${learner(7)}`).set('Authorization', `Bearer ${learner(7)}`)).body;
        expect(data.activityCalendar).toEqual({ [day]: 4 });
        expect(data.profile.totalAnswered).toBe(4);
        expect(data.profile.dailyMath + data.profile.dailyESAS + data.profile.dailyEE).toBe(4);
        // Readiness: a topic is practised once a question in it is answered (the owner, 2026-12-30).
        const readiness = express().use('/api/readiness', require('../../src/routes/readinessRoutes'));
        const score = (await request(readiness).get('/api/readiness').set('Authorization', `Bearer ${learner(7)}`)).body;
        expect(score.breakdown.coveredSubtopics).toBe(4);
        // The score still counts a blank as a miss.
        expect(await prisma.questionAttempt.count({ where: { userId: learner(7) } })).toBe(TOPICS);
    });

    it('adds to what the learner already had, in every table', async () => {
        await save(3, [0, 1, 2], 'first', { over: (n) => ({ userAnswer: n === 1 ? 'b' : 'a' }) });
        const before = await prisma.userTopicPerformance.findMany({ where: { userId: learner(3) }, orderBy: { topic: 'asc' } });
        // Topic 1 right this time, topic 2 left blank, topic 3 new and blank.
        await save(3, [1, 2, 3], 'second', { over: (n) => (n === 1 ? {} : { userAnswer: '' }) });
        const rows = await prisma.userTopicPerformance.findMany({ where: { userId: learner(3) }, orderBy: { topic: 'asc' } });
        const at = (list, n) => list.find((r) => r.topic === `${RUN} topic ${n}`);

        expect(at(rows, 1)).toMatchObject({ attempts: 2, correct: 1, masteryN: 2, totalTime: 20 });
        expect(at(rows, 1).pMastery).toBeGreaterThan(at(before, 1).pMastery);
        // A blank is a try at the topic (a miss), and says nothing about mastery.
        expect(at(rows, 2)).toMatchObject({ attempts: 2, correct: 1, masteryN: 1, pMastery: at(before, 2).pMastery });
        expect(at(rows, 3)).toMatchObject({ attempts: 1, correct: 0, masteryN: 0, pMastery: null });
        expect(at(rows, 0)).toEqual(at(before, 0));

        const card = await prisma.sRSCard.findUnique({ where: { userId_questionId: { userId: learner(3), questionId: Q(1) } } });
        expect(card.repetitions).toBe(1); // the miss started it, the right answer moved it
        const log = await prisma.activityLog.findMany({ where: { userId: learner(3) } });
        expect(log.map((d) => d.count)).toEqual([4]);
        expect(await prisma.thetaHistory.count({ where: { userId: learner(3) } })).toBe(1); // a point a day
        const abilities = await prisma.userAbility.findMany({ where: { userId: learner(3) } });
        expect(abilities.map((a) => a.subject).sort()).toEqual(['EE', 'ESAS', 'Mathematics']);
        expect((await prisma.user.findUnique({ where: { id: learner(3) } })).globalStreak).toBe(1);
    });

    it('two saves at once lose nothing, and the same one sent twice counts once', async () => {
        await Promise.all([
            save(4, together.slice(0, 4), 'left'),
            save(4, together.slice(4, 8), 'right'),
            save(4, together.slice(4, 8), 'right'),
        ]);
        const [topic] = await prisma.userTopicPerformance.findMany({ where: { userId: learner(4) } });
        expect(topic).toMatchObject({ attempts: 8, correct: 8, masteryN: 8 });
        expect((await prisma.activityLog.findMany({ where: { userId: learner(4) } })).map((d) => d.count)).toEqual([8]);
        expect((await prisma.user.findUnique({ where: { id: learner(4) } })).globalStreak).toBe(1);
        const sittings = await prisma.examSession.findMany({ where: { userId: learner(4) } });
        expect(sittings.map((s) => s.totalQuestions)).toEqual([4, 4]);
    });

    it('answers kept offline for three days fill three days and the streak', async () => {
        const now = Date.now();
        await save(5, across.slice(0, 6), 'offline', { over: (n, i) => ({ createdAt: new Date(now - (i % 3) * 86_400_000).toISOString() }) });
        const log = await prisma.activityLog.findMany({ where: { userId: learner(5) } });
        expect(log.map((d) => d.count)).toEqual([2, 2, 2]);
        expect((await prisma.user.findUnique({ where: { id: learner(5) } })).globalStreak).toBe(3);
    });

    it("refuses another learner's sitting, and leaves both learners as they were", async () => {
        const theirs = `${RUN}-s-one-topic`; // learner 1's
        const before = await prisma.examSession.findUnique({ where: { id: theirs } });
        await expect(save(6, [5], 'stolen', { sessionId: theirs })).rejects.toThrow();
        expect(await prisma.examSession.findUnique({ where: { id: theirs } })).toEqual(before);
        expect(await prisma.questionAttempt.count({ where: { userId: learner(6), questionId: Q(5) } })).toBe(0);
    });
});
