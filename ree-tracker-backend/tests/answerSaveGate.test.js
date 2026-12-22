import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Answers to a question in a battle the learner is still playing are left out
// of every route that saves or scores them (services/answerGate.js).

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (token) => ({ uid: token, email: `${token}@example.com` }) });

const prisma = require('../src/config/db');
// Both routers take recordAttempts at load time, so it is replaced first.
const telemetryService = require('../src/services/telemetryService');
const recordAttempts = vi.fn();
telemetryService.recordAttempts = recordAttempts;
const analyticsRoutes = require('../src/routes/analyticsRoutes');
const examRoutes = require('../src/routes/examRoutes');

const UID = 'uid-save-gate';
const post = (path, body) => {
    const app = express();
    app.use(express.json());
    app.use('/api/analytics', analyticsRoutes);
    app.use('/api/exams', examRoutes);
    return request(app).post(path).set('Authorization', `Bearer ${UID}`).send(body);
};
const live = { battle: { id: 'LIVE', questions: [{ id: 'locked' }], startedAt: new Date(), timeLimitSecs: 600, createdAt: new Date() } };
const saved = () => recordAttempts.mock.calls.flatMap(([o]) => o.attempts.map((a) => a.questionId));

beforeEach(() => {
    recordAttempts.mockReset();
    recordAttempts.mockImplementation(async ({ attempts }) => (attempts.length === 0
        ? { written: 0, updatedTheta: null, sessionId: null, graded: [] }
        : { written: attempts.length, skipped: 0, updatedTheta: 0.4, sessionId: 's1', graded: [] }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: UID, thetaRating: 0.2 });
    vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([live]);
    vi.spyOn(prisma.examSession, 'create').mockResolvedValue({ id: 's1' });
    vi.spyOn(prisma.question, 'findMany').mockResolvedValue([
        { id: 'free', answer: 'A', options: ['A', 'B'], subject: 'EE', subtopic: 'Circuits' },
        { id: 'locked', answer: 'A', options: ['A', 'B'], subject: 'EE', subtopic: 'Circuits' },
    ]);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('POST /api/analytics/telemetry-bulk', () => {
    const send = (...ids) => post('/api/analytics/telemetry-bulk', { attempts: ids.map((questionId) => ({ questionId, userAnswer: 'A' })) });

    it('saves the rest, and counts the one left out', async () => {
        const res = await send('free', 'locked');
        expect(res.status).toBe(200);
        expect(saved()).toEqual(['free']);
        expect(res.body).toMatchObject({ success: true, written: 1, skipped: 1 });
    });

    it('with nothing left to save, still answers 200 and leaves the app’s rating alone', async () => {
        const res = await send('locked');
        expect(res.status).toBe(200);
        expect(saved()).toEqual([]);
        expect(res.body).toMatchObject({ success: true, written: 0, skipped: 1, updatedTheta: null });
    });

    // A mock opened before the battle began: saved without them it would be
    // finished, and scored, on part of its paper.
    it('a mock board waits for the battle to end, whatever was picked, and saves nothing until then', async () => {
        const sit = (userAnswer) => post('/api/analytics/telemetry-bulk', { mode: 'BOARD_SIM', attempts: [{ questionId: 'free', userAnswer: 'A' }, { questionId: 'locked', userAnswer }] });
        const [right, wrong] = [await sit('A'), await sit('B')];
        expect(right.status).toBe(409); // one the app keeps and sends again
        expect(right.body).toEqual(wrong.body);
        expect(recordAttempts).not.toHaveBeenCalled();
        prisma.battleParticipant.findMany.mockResolvedValue([]);
        expect((await sit('A')).body).toMatchObject({ written: 2, skipped: 0 });
    });

    it('saves everything once the battle is over', async () => {
        prisma.battleParticipant.findMany.mockResolvedValue([]);
        expect((await send('free', 'locked')).body).toMatchObject({ written: 2, skipped: 0 });
    });
});

describe('POST /api/exams/submit', () => {
    const submit = (lockedAnswer) => post('/api/exams/submit', {
        attempts: [
            { questionId: 'locked', userAnswer: lockedAnswer, confidence: 'HIGH', timeSpentSecs: 20 },
            { questionId: 'free', userAnswer: 'B', confidence: 'HIGH', timeSpentSecs: 20 },
        ],
        config: {}, timeRemaining: 10, totalExamTime: 100,
    });

    it('neither scores nor saves it, so the reply is the same whatever was picked', async () => {
        const right = await submit('A');
        const wrong = await submit('B');
        expect(right.status).toBe(200);
        expect(right.body.diagnostics).toEqual(wrong.body.diagnostics);
        expect(right.body.diagnostics).toMatchObject({ correctCount: 0, totalCount: 1 });
        // The other question keeps its place in the paper.
        expect(right.body.diagnostics.blindSpots).toEqual([1]);
        expect(saved()).toEqual(['free', 'free']);
    });
});
