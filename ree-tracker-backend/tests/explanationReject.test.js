import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Admin › Explanation review › Reject. It only set a status nothing reads, so
// learners went on seeing the explanation the reviewer had just rejected.

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (token) => ({ uid: token, email: `${token}@example.com` }) });

const prisma = require('../src/config/db');
const { invalidateRole } = require('../src/middlewares/roleMiddleware');
const app = express().use(express.json()).use('/api/questions', require('../src/routes/questionRoutes'));

const put = (status, uid = 'admin-rej') => request(app).put('/api/questions/q1/explanation-status').set('Authorization', `Bearer ${uid}`).send({ status });

let stored;
beforeEach(() => {
    stored = { id: 'q1', fixedExplanation: 'V = IR', explanationStatus: 'PENDING' };
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ role: where.id === 'admin-rej' ? 'ADMIN' : 'USER' }));
    invalidateRole('admin-rej');
    vi.spyOn(prisma, '$transaction').mockImplementation((fn) => fn(prisma));
    vi.spyOn(prisma.question, 'findUnique').mockImplementation(async () => (stored ? { ...stored } : null));
    vi.spyOn(prisma.question, 'update').mockImplementation(async ({ data }) => { stored = { ...stored, ...data }; return stored; });
    vi.spyOn(prisma.questionVersion, 'create').mockResolvedValue({});
});
afterEach(() => vi.restoreAllMocks());

describe('rejecting an explanation', () => {
    it('takes it from learners, and keeps it in the question’s history', async () => {
        expect((await put('REJECTED')).status).toBe(200);
        expect(stored).toMatchObject({ fixedExplanation: null, explanationStatus: 'REJECTED' });
        expect(prisma.questionVersion.create).toHaveBeenCalledWith({
            data: { questionId: 'q1', action: 'EXPLANATION_REJECTED', editor: 'admin-rej', snapshot: { fixedExplanation: 'V = IR' } },
        });
    });

    it('pressed twice, it keeps the one copy', async () => {
        await put('REJECTED');
        expect((await put('REJECTED')).status).toBe(200);
        expect(prisma.questionVersion.create).toHaveBeenCalledTimes(1);
    });

    it('approving leaves the explanation alone', async () => {
        expect((await put('APPROVED')).status).toBe(200);
        expect(stored).toMatchObject({ fixedExplanation: 'V = IR', explanationStatus: 'APPROVED' });
        expect(prisma.questionVersion.create).not.toHaveBeenCalled();
    });

    it('a question that is gone is a 404', async () => {
        stored = null;
        expect((await put('REJECTED')).status).toBe(404);
    });

    it('is for admins only', async () => {
        expect((await put('REJECTED', 'learner')).status).toBe(403);
        expect(stored.fixedExplanation).toBe('V = IR');
    });
});

// Each approval kept a second copy of a text the question already holds: 19,065
// of them in the week of 2026-12-21, 9 MB of a 500 MB database.
describe('the history of an explanation', () => {
    beforeEach(() => {
        vi.spyOn(prisma, '$transaction').mockImplementation((arg) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg)));
        vi.spyOn(prisma.question, 'findMany').mockResolvedValue([{ id: 'q1', fixedExplanation: 'V = IR' }]);
        vi.spyOn(prisma.question, 'updateMany').mockResolvedValue({ count: 1 });
        vi.spyOn(prisma.questionVersion, 'createMany').mockResolvedValue({ count: 1 });
    });

    it('approving in bulk records who approved it, without a copy of the text', async () => {
        const res = await request(app).post('/api/questions/explanations/approve-bulk').set('Authorization', 'Bearer admin-rej').send({ ids: ['q1', 'gone'] });
        expect(res.body).toMatchObject({ approved: ['q1'], failed: [{ id: 'gone', reason: 'not-pending' }] });
        expect(prisma.questionVersion.createMany.mock.calls[0][0].data).toEqual([{ questionId: 'q1', action: 'EXPLANATION_APPROVED', editor: 'admin-rej', snapshot: {} }]);
    });

    it('replacing it keeps the one it replaces', async () => {
        const res = await request(app).put('/api/questions/q1/cache').set('Authorization', 'Bearer admin-rej').send({ fixedExplanation: 'P = IV' });
        expect(res.status).toBe(200);
        expect(stored).toMatchObject({ fixedExplanation: 'P = IV', explanationStatus: 'PENDING' });
        expect(prisma.questionVersion.create.mock.calls[0][0].data).toMatchObject({ action: 'LIVE_EDIT', snapshot: { fixedExplanation: 'V = IR' } });
    });
});
