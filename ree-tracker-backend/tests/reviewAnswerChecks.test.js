import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// The answer double-check on questions waiting for review (2026-12-28): what
// the second model found is kept on the item, and an edit that changes the
// question needs a new check.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { invalidateRole } = require('../src/middlewares/roleMiddleware');
const reviewRoutes = require('../src/routes/reviewRoutes');

const app = express();
app.use(express.json());
app.use('/api/review', reviewRoutes);
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const row = { id: 'r1', status: 'PENDING', subject: 'EE', subtopic: 'Circuits', text: 'Find I', options: ['1 A', '2 A'], answer: '1 A', type: 'calculation', answerCheckedAt: new Date(), reviewNote: null };

beforeEach(() => {
    invalidateRole('admin'); invalidateRole('learner');
    verifyIdToken.mockImplementation(async (t) => ({ uid: t, email: `${t}@x.ph`, email_verified: true }));
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ id: where.id || 'admin', role: (where.id || 'admin') === 'admin' ? 'ADMIN' : 'USER' }));
    vi.spyOn(prisma.questionPendingReview, 'updateMany').mockImplementation((args) => args);
    vi.spyOn(prisma, '$transaction').mockImplementation(async (ops) => (typeof ops === 'function' ? ops(prisma) : ops.map(() => ({ count: 1 }))));
});
afterEach(() => vi.restoreAllMocks());

describe('POST /api/review/answer-checks', () => {
    it('marks the agreed ones in one write, and notes what was found on the others', async () => {
        const res = await request(app).post('/api/review/answer-checks').set(as('admin')).send({ items: [
            { id: 'r1', note: null }, { id: 'r2', note: null }, { id: 'r3', note: 'AI answer check picked C; the key may be wrong.' },
        ] });
        expect(res.status).toBe(200);
        const calls = prisma.questionPendingReview.updateMany.mock.calls.map(([a]) => a);
        expect(calls).toHaveLength(2);
        expect(calls[0]).toMatchObject({ where: { id: { in: ['r1', 'r2'] }, status: 'PENDING' }, data: { answerCheckedAt: expect.any(Date) } });
        expect(calls[1]).toMatchObject({ where: { id: { in: ['r3'] }, status: 'PENDING' }, data: { answerCheckedAt: expect.any(Date), reviewNote: 'AI answer check picked C; the key may be wrong.' } });
    });

    it('is for admins', async () => {
        const res = await request(app).post('/api/review/answer-checks').set(as('learner')).send({ items: [{ id: 'r1', note: null }] });
        expect(res.status).toBe(403);
    });
});

describe('PUT /api/review/:id', () => {
    const save = async (body) => {
        vi.spyOn(prisma.questionPendingReview, 'findUnique').mockResolvedValue(row);
        const update = vi.spyOn(prisma.questionPendingReview, 'update').mockResolvedValue(row);
        vi.spyOn(prisma.questionVersion, 'create').mockResolvedValue({});
        const res = await request(app).put('/api/review/r1').set(as('admin')).send(body);
        expect(res.status).toBe(200);
        return update.mock.calls[0][0].data;
    };

    it('an edit to the question, its choices or its key drops the check', async () => {
        expect(await save({ answer: '2 A' })).toMatchObject({ answer: '2 A', answerCheckedAt: null });
    });

    it('an edit to its topic alone keeps it', async () => {
        expect(await save({ subtopic: 'Machines' })).not.toHaveProperty('answerCheckedAt');
    });
});
