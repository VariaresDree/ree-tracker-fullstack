import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import express from 'express';
import request from 'supertest';

// Today and This week against a real database: a question got right twice
// counts once, a blank counts for nothing, and an answer before Manila
// midnight is not today's.

const verifyIdToken = vi.fn(async (token) => ({ uid: token, email: `${token}@example.test` }));
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../../src/config/db');
const { manilaMidnight } = require('../../src/utils/manilaDate');
const { todayManila } = require('@ree/shared');
const rankingsRoutes = require('../../src/routes/rankingsRoutes');

const RUN = `rk${Date.now().toString(36)}`;
const A = `${RUN}-a`;
const B = `${RUN}-b`;
const Q = (n) => `${RUN}-q${n}`;

const get = (path) => {
    const app = express();
    app.use('/api/rankings', rankingsRoutes);
    rankingsRoutes._resetPeriodCache();
    return request(app).get(`/api/rankings${path}`).set({ Authorization: `Bearer ${A}` });
};

beforeAll(async () => {
    await prisma.user.createMany({ data: [{ id: A, email: `${A}@example.test` }, { id: B, email: `${B}@example.test`, showPresence: false }] });
    await prisma.question.createMany({
        data: [1, 2, 3].map((n) => ({ id: Q(n), subject: 'EE', subtopic: 'Circuits', text: `Q${n}`, options: ['A', 'B', 'C', 'D'], answer: 'A' })),
    });
    const before = new Date(manilaMidnight(todayManila()).getTime() - 60_000);
    const answer = (userId, n, isCorrect, over = {}) => ({ userId, questionId: Q(n), subject: 'EE', subtopic: 'Circuits', isCorrect, selectedAnswer: isCorrect ? 'A' : 'B', serverGraded: true, ...over });
    await prisma.questionAttempt.createMany({
        data: [
            answer(A, 1, true), answer(A, 1, true), answer(A, 2, false),
            answer(A, 3, false, { selectedAnswer: '', serverGraded: false }),
            answer(A, 3, true, { answeredAt: before, createdAt: before }),
            answer(B, 1, true), answer(B, 2, true),
        ],
    });
});

afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
    await prisma.question.deleteMany({ where: { id: { in: [Q(1), Q(2), Q(3)] } } });
    await prisma.$disconnect();
});

describe('GET /api/rankings/today', () => {
    it('counts each question got right once, from Manila midnight, without the learner who hides presence', async () => {
        const res = await get('/today');
        expect(res.status).toBe(200);
        const mine = res.body.items.find((i) => i.uid === A);
        expect(mine).toMatchObject({ right: 1, answers: 3, accuracy: 67, days: 1 });
        expect(res.body.items.some((i) => i.uid === B)).toBe(false);
    });
});

describe('GET /api/rankings/week', () => {
    it('keeps that learner, ahead with two questions right', async () => {
        const res = await get('/week');
        expect(res.status).toBe(200);
        const place = (uid) => res.body.items.findIndex((i) => i.uid === uid);
        expect(res.body.items[place(B)]).toMatchObject({ right: 2, answers: 2, accuracy: 100 });
        expect(place(B)).toBeLessThan(place(A));
    });
});
