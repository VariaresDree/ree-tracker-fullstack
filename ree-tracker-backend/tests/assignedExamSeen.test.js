import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// The learner's "seen" time: when they last opened Exams › Assigned. Behind
// the NEW badge; a learner who never opened it falls back to when they joined.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { mockPlacement } = require('./helpers/placementMocks');
const learnerRoutes = require('../src/routes/assignedExamRoutes');

const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const T0 = new Date(Date.UTC(2026, 9, 1));
const T1 = new Date(Date.UTC(2026, 10, 20));

function makeApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/assigned-exams', learnerRoutes);
    return app;
}

let seen;
beforeEach(() => {
    vi.spyOn(prisma.assignedExam, 'aggregate').mockResolvedValue({ _count: 1, _max: { updatedAt: new Date(0) } });
    mockPlacement(prisma, vi);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    seen = { assignedSeenAt: T1, createdAt: T0 };
    vi.spyOn(prisma.user, 'upsert').mockImplementation(async ({ where }) => ({ id: where.id, role: 'USER' }));
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ id: where.id, role: 'USER', ...seen }));
    vi.spyOn(prisma.user, 'update').mockResolvedValue({});
    vi.spyOn(prisma.question, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.examSession, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.examSection, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
    vi.spyOn(prisma.topic, 'findMany').mockResolvedValue([]);
});

afterEach(() => vi.restoreAllMocks());

describe('seen time', () => {
    it('GET sends seenAt: the stored time', async () => {
        const res = await request(makeApp()).get('/api/assigned-exams').set(as('ana'));
        expect(res.status).toBe(200);
        expect(res.body.seenAt).toBe(T1.toISOString());
    });

    it('GET sends createdAt when the learner has never opened Assigned', async () => {
        seen = { assignedSeenAt: null, createdAt: T0 };
        const res = await request(makeApp()).get('/api/assigned-exams').set(as('ana'));
        expect(res.body.seenAt).toBe(T0.toISOString());
    });

    it('POST /seen stamps now and returns the previous time', async () => {
        const res = await request(makeApp()).post('/api/assigned-exams/seen').set(as('ana'));
        expect(res.status).toBe(200);
        expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'ana' }, data: { assignedSeenAt: expect.any(Date) } });
        expect(res.body.previous).toBe(T1.toISOString());
        expect(new Date(res.body.seenAt).getTime()).toBeGreaterThanOrEqual(T1.getTime());
    });
});
