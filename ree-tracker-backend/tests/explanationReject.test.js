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
