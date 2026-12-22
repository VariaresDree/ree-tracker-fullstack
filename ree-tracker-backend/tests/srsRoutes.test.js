import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// The review queue. Cards are written by the telemetry transaction
// (engine/srs); these routes only READ them. POST /review — which trusted a
// client-computed interval and ease factor — is gone; nothing called it.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const srsRoutes = require('../src/routes/srsRoutes');
const { foldSummaryRows } = srsRoutes;

const UID = 'uid-srs';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });

function makeApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/srs', srsRoutes);
    app.use((req, res) => res.status(404).json({ error: 'not found' }));
    return app;
}

beforeEach(() => {
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
});

afterEach(() => { vi.restoreAllMocks(); });

describe('GET /api/srs/due', () => {
    it('serves due questions WITH their answer, owner-scoped, unflagged, oldest-due first', async () => {
        const findMany = vi.spyOn(prisma.sRSCard, 'findMany').mockResolvedValue([
            {
                questionId: 'q1', nextReviewDate: new Date('2026-10-01T16:00:00Z'), interval: 1, repetitions: 0,
                question: { id: 'q1', subject: 'EE', subtopic: 'Machines', text: 'T', options: ['A', 'B'], answer: 'A', fixedExplanation: 'because' },
            },
        ]);

        const res = await request(makeApp()).get('/api/srs/due?limit=10&subject=EE').set(as(UID));

        expect(res.status).toBe(200);
        // Practice sessions grade client-side — a question without its answer
        // is marked wrong no matter what was picked (the Smart Drill bug).
        expect(res.body.items[0]).toMatchObject({ id: 'q1', answer: 'A', fixedExplanation: 'because' });
        expect(res.body.items[0].srs).toMatchObject({ interval: 1, repetitions: 0 });

        const args = findMany.mock.calls[0][0];
        expect(args.where.userId).toBe(UID);
        expect(args.where.question.isFlagged).toBe(false);
        expect(args.where.nextReviewDate.lte).toBeInstanceOf(Date);
        expect(args.orderBy).toEqual({ nextReviewDate: 'asc' });
        expect(args.take).toBe(10);
    });

    it('keeps to a topic and a subtopic when asked (a Practice set pinned to one)', async () => {
        const findMany = vi.spyOn(prisma.sRSCard, 'findMany').mockResolvedValue([]);
        await request(makeApp()).get('/api/srs/due?subtopic=Machines&subtopicId=s1').set(as(UID));
        expect(findMany.mock.calls[0][0].where.question).toEqual({ isFlagged: false, subtopic: 'Machines', subtopicId: 's1' });
        await request(makeApp()).get('/api/srs/due?subtopic=All').set(as(UID));
        expect(findMany.mock.calls[1][0].where.question).toEqual({ isFlagged: false });
    });

    it('caps the page size', async () => {
        const findMany = vi.spyOn(prisma.sRSCard, 'findMany').mockResolvedValue([]);
        await request(makeApp()).get('/api/srs/due?limit=5000').set(as(UID));
        expect(findMany.mock.calls[0][0].take).toBe(100);
    });
});

describe('GET /api/srs/summary', () => {
    it('folds subject spellings and reports due, overdue, total and the next due time', async () => {
        vi.spyOn(prisma, '$queryRaw')
            .mockResolvedValueOnce([
                { subject: 'Math', due: 2, overdue: 1, total: 5, nextDueAt: new Date('2026-10-05T16:00:00Z') },
                { subject: 'Mathematics', due: 1, overdue: 0, total: 2, nextDueAt: new Date('2026-10-03T16:00:00Z') },
                { subject: 'EE', due: 4, overdue: 4, total: 9, nextDueAt: null },
            ])
            .mockResolvedValueOnce([{ due: 7, done: 0 }]);

        const res = await request(makeApp()).get('/api/srs/summary').set(as(UID));

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({
            due: 7, overdue: 5, total: 16, later: 0, doneToday: 0, dueTotal: 7, cap: 30,
            bySubject: { Mathematics: 3, EE: 4 },
            nextDueAt: '2026-10-03T16:00:00.000Z',
        });
    });

    it('asks for at most 30 a day: the rest wait, and what was done today counts', async () => {
        vi.spyOn(prisma, '$queryRaw')
            .mockResolvedValueOnce([{ subject: 'EE', due: 169, overdue: 160, total: 200, nextDueAt: null }])
            .mockResolvedValueOnce([{ due: 169, done: 12 }]);
        const res = await request(makeApp()).get('/api/srs/summary').set(as(UID));
        expect(res.body).toMatchObject({ due: 18, later: 151, doneToday: 12, dueTotal: 169, overdue: 160 });
    });

    it('the client-trusting POST /review is gone', async () => {
        const res = await request(makeApp()).post('/api/srs/review').set(as(UID)).send({ questionId: 'q1', interval: 365 });
        expect(res.status).toBe(404);
    });
});

describe('foldSummaryRows', () => {
    it('is empty-safe', () => {
        expect(foldSummaryRows([])).toEqual({ due: 0, overdue: 0, total: 0, bySubject: {}, nextDueAt: null });
    });
});

// Library › Lessons: a quick check after a subtopic. Its answers are never
// recorded; the missed ones start review cards.
describe('POST /api/srs/lesson-misses', () => {
    const post = (items) => request(makeApp()).post('/api/srs/lesson-misses').set(as(UID)).send({ items });
    let cardSql;
    beforeEach(() => {
        vi.spyOn(prisma.question, 'findMany').mockResolvedValue([
            { id: 'q1', answer: 'A', options: ['A', 'B'] },
            { id: 'q2', answer: 'C', options: ['C', 'D'] },
        ]);
        cardSql = vi.fn(async () => 1);
        vi.spyOn(prisma, '$transaction').mockImplementation((fn) => fn({
            $queryRaw: vi.fn(async () => [{}]),
            $executeRaw: cardSql,
            sRSCard: { findMany: vi.fn(async () => []) },
        }));
    });

    it('starts a card for each answer the SERVER marks wrong, and records no attempt', async () => {
        const attempts = vi.spyOn(prisma.questionAttempt, 'createMany');
        const res = await post([{ questionId: 'q1', userAnswer: 'B' }, { questionId: 'q2', userAnswer: 'C' }]);
        expect(res.status).toBe(200);
        // Not how many were wrong: that would give away a live battle's key.
        expect(res.body).toEqual({ success: true });
        expect(cardSql).toHaveBeenCalledTimes(1);
        const [, rows] = [null, cardSql.mock.calls[0].slice(1).flat()];
        expect(JSON.stringify(rows)).toContain('q1');
        expect(JSON.stringify(rows)).not.toContain('q2');
        expect(attempts).not.toHaveBeenCalled();
    });

    it('writes nothing when none was wrong, or the question is gone', async () => {
        const res = await post([{ questionId: 'q1', userAnswer: 'A' }, { questionId: 'gone', userAnswer: 'x' }]);
        expect(res.body).toEqual({ success: true });
        expect(cardSql).not.toHaveBeenCalled();
    });

    it('refuses a body that isn’t a short list of answers', async () => {
        expect((await post([])).status).toBe(400);
        expect((await post(Array(11).fill({ questionId: 'q1', userAnswer: 'B' }))).status).toBe(400);
        expect((await post([{ questionId: 'q1' }])).status).toBe(400);
    });
});
