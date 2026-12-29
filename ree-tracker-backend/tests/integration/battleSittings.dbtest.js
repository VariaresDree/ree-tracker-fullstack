import { describe, it, expect, afterAll, beforeAll } from 'vitest';

// A battle's statistics are saved after its places. A server that stopped in between, or a
// save that failed, must not lose them (services/battle/sittings.js).
const prisma = require('../../src/config/db');
const { ensureSitting, recordMissingSittings } = require('../../src/services/battle/sittings');
const { buildSittingReview } = require('../../src/services/sittingReview');

const RUN = `bs${Date.now().toString(36)}`;
const [LOST, RESET, IDLE, HALF, OPENED] = ['lost', 'reset', 'idle', 'half', 'opened'].map((n) => `${RUN}-${n}`);
const MIN = 60_000;
const finishedAt = new Date(Date.now() - 10 * MIN);
const answers = { [`${RUN}-q0`]: { userAnswer: 'A', confidenceLevel: 'MED', timeSpentMs: 900 }, [`${RUN}-q1`]: { userAnswer: null, confidenceLevel: 'UNRATED', timeSpentMs: 0 } };
const session = (userId) => prisma.examSession.findUnique({ where: { id: `${RUN}:${userId}` }, include: { attempts: { orderBy: { questionId: 'asc' } } } });

beforeAll(async () => {
    await prisma.user.createMany({ data: [LOST, RESET, IDLE, HALF, OPENED].map((id) => ({ id, email: `${id}@example.test`, ...(id === RESET ? { analyticsResetAt: new Date() } : {}) })) });
    const questions = [0, 1].map((n) => ({ id: `${RUN}-q${n}`, subject: 'EE', subtopic: 'Circuits', text: `Q${n}`, options: ['A', 'B', 'C', 'D'], answer: 'A' }));
    await prisma.question.createMany({ data: questions });
    await prisma.battle.create({ data: { id: RUN, hostId: LOST, config: {}, questions, timeLimitSecs: 60, status: 'COMPLETED', startedAt: finishedAt } });
    await prisma.battleParticipant.createMany({
        data: [LOST, RESET, IDLE, HALF, OPENED].map((userId) => ({
            battleId: RUN, userId, displayName: userId, score: 1, answers: userId === IDLE ? {} : answers,
            // OPENED has only just finished: the sweep leaves it to the ordinary way.
            finishedAt: userId === OPENED ? new Date() : finishedAt,
        })),
    });
    // Stopped after the answers, before the sitting was finished.
    await prisma.examSession.create({ data: { id: `${RUN}:${HALF}`, userId: HALF, mode: 'BATTLE', targetSubject: 'EE', score: 1, totalQuestions: 1, timeTakenSecs: 1, verdict: 'x' } });
});
afterAll(async () => {
    await prisma.battle.deleteMany({ where: { id: RUN } });
    await prisma.user.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.$disconnect();
});

describe('a sitting left behind', () => {
    it('is saved by the sweep, once, on the day it was played, and not after a reset', async () => {
        expect(await recordMissingSittings()).toBe(2); // LOST and HALF
        expect(await recordMissingSittings()).toBe(0);
        const lost = await session(LOST);
        expect(lost.config).toMatchObject({ kind: 'battle', finalizedAt: expect.any(String) });
        expect(lost.attempts.map((a) => [a.selectedAnswer, a.isCorrect, a.answeredAt.getTime()]))
            .toEqual([['A', true, finishedAt.getTime()], ['', false, finishedAt.getTime()]]);
        expect((await session(HALF)).config.finalizedAt).toBeTruthy();
        expect(await session(RESET)).toBeNull();
        expect(await session(IDLE)).toBeNull();
        expect(await session(OPENED)).toBeNull();
    });

    it('is saved when its review is opened first, and nobody else’s is', async () => {
        const [review, again] = await Promise.all([1, 2].map(() => buildSittingReview({ userId: OPENED, sessionId: `${RUN}:${OPENED}` })));
        expect(review.items).toHaveLength(2);
        expect(again.items).toHaveLength(2);
        expect((await session(OPENED)).attempts).toHaveLength(2);
        await expect(buildSittingReview({ userId: LOST, sessionId: `${RUN}:${RESET}` })).rejects.toMatchObject({ status: 404 });
        expect(await ensureSitting(`${RUN}:${RESET}`)).toBe(false);
    });
});
