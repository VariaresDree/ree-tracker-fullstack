import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// GET /api/admin/needs-you, without a database (tests/integration/adminNeeds.dbtest.js has one).
const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { invalidateRole } = require('../src/middlewares/roleMiddleware');
const battleNights = require('../src/services/battleNights');
const questionBankCache = require('../src/services/questionBankCache');
const adminRoutes = require('../src/routes/adminRoutes');

const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const COUNTS = { reports: 2, profiles: 0, questions: 0, cards: 0, keyChecks: 5, errors: 1, active: 4, quiet: 18, newlyQuiet: 1 };
let app;

beforeEach(() => {
    app = express();
    app.use('/api/admin', adminRoutes);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token }));
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ role: where.id === 'boss' ? 'ADMIN' : 'USER' }));
    invalidateRole('boss');
    invalidateRole('learner');
    questionBankCache.invalidateAll();
    vi.spyOn(prisma.question, 'count').mockResolvedValue(3);
    vi.spyOn(battleNights, 'listNights').mockResolvedValue([{ id: 'on-now', phase: 'live' }]);
    vi.spyOn(prisma, '$queryRaw').mockResolvedValue([COUNTS]);
    vi.spyOn(prisma.jobRun, 'count').mockResolvedValue(0);
});
afterEach(() => vi.restoreAllMocks());

describe('GET /api/admin/needs-you', () => {
    it('is for an admin only', async () => {
        expect((await request(app).get('/api/admin/needs-you')).status).toBe(401);
        expect((await request(app).get('/api/admin/needs-you').set(as('learner'))).status).toBe(403);
        expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('sends the counts, and the jobs in trouble', async () => {
        vi.spyOn(prisma.jobRun, 'findFirst').mockImplementation(async ({ where }) => (where.job === 'reminders'
            ? { startedAt: new Date(), durationMs: 5, ok: false, summary: null, error: 'x' }
            : { startedAt: new Date(), durationMs: 5, ok: true, summary: null, error: null }));
        const res = await request(app).get('/api/admin/needs-you').set(as('boss'));
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ counts: { ...COUNTS, explanations: 3, nights: 1 }, jobs: [{ job: 'reminders', state: 'failed' }] });
    });

    it('counts the explanations once until the bank changes, none included', async () => {
        prisma.question.count.mockResolvedValue(0);
        const ask = async () => (await request(app).get('/api/admin/needs-you').set(as('boss'))).body.counts.explanations;
        expect([await ask(), await ask()]).toEqual([0, 0]);
        expect(prisma.question.count).toHaveBeenCalledTimes(1);
        questionBankCache.invalidateAll();
        prisma.question.count.mockResolvedValue(7);
        expect(await ask()).toBe(7);
    });

    it('still answers when the jobs can’t be read, and says it doesn’t know', async () => {
        vi.spyOn(prisma.jobRun, 'findFirst').mockRejectedValue(new Error('down'));
        const res = await request(app).get('/api/admin/needs-you').set(as('boss'));
        expect(res.status).toBe(200);
        expect(res.body.jobs).toBe(null);
    });

    it('a failure is a plain 500', async () => {
        prisma.$queryRaw.mockRejectedValue(new Error('secret detail'));
        const res = await request(app).get('/api/admin/needs-you').set(as('boss'));
        expect(res.status).toBe(500);
        expect(JSON.stringify(res.body)).not.toContain('secret');
    });
});
