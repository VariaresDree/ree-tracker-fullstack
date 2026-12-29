import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// GET /api/analytics/deep/sittings/:id/review. A past sitting could not be
// reopened at all: the results screen kept its items in the tab's memory, the
// full board reviewed only its last section, and the placement test showed no
// answers. Answers are revealed only once a sitting is closed.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const analyticsDeepRoutes = require('../src/routes/analyticsDeepRoutes');
const { isSittingClosed, orderReviewRows } = require('../src/services/sittingReview');
const { optionKey, orderOptions, shuffleWithKey } = require('@ree/shared');

const UID = 'uid-review';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const NOW = Date.now();

function makeApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/analytics/deep', analyticsDeepRoutes);
    return app;
}

const q = (id, subject, answer = 'A') => ({ id, subject, subtopic: `${subject} topic`, text: `Q ${id}`, options: ['A', 'B', 'C', 'D'], answer, fixedExplanation: `Why ${id}`, type: 'computational', subtopicId: `sub-${id}` });
const attempt = (questionId, subject, over = {}) => ({
    id: `a-${questionId}`, questionId, subject, subtopic: `${subject} topic`, isCorrect: false, confidenceLevel: 'MED',
    timeSpentMs: 60000, selectedAnswer: 'B', itemIndex: 0, answeredAt: new Date(NOW), createdAt: new Date(NOW), ...over,
});

let session;
let attempts;
let battle;
beforeEach(() => {
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
    session = null;
    attempts = [];
    battle = null;
    vi.spyOn(prisma.examSession, 'findFirst').mockImplementation(async ({ where }) =>
        (session && where.id === session.id && where.userId === UID ? session : null));
    vi.spyOn(prisma.questionAttempt, 'findMany').mockImplementation(async () => attempts);
    vi.spyOn(prisma.battle, 'findUnique').mockImplementation(async () => battle);
    vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) =>
        where.id.in.map((id) => q(id, id.startsWith('m') ? 'Mathematics' : id.startsWith('s') ? 'ESAS' : 'EE')));
});

afterEach(() => vi.restoreAllMocks());

const get = (id, uid = UID) => request(makeApp()).get(`/api/analytics/deep/sittings/${id}/review`).set(as(uid));

describe('GET /sittings/:id/review', () => {
    it('needs a sign-in', async () => {
        const res = await request(makeApp()).get('/api/analytics/deep/sittings/x/review');
        expect(res.status).toBe(401);
    });

    it('answers 404 for a sitting that isn’t yours', async () => {
        session = { id: 'mine', mode: 'BOARD_SIM', config: { finalizedAt: 'x' }, createdAt: new Date() };
        const res = await get('someone-elses');
        expect(res.status).toBe(404);
    });

    it('never reveals an open sitting (a full board mid-way)', async () => {
        session = { id: 'fb', mode: 'BOARD_SIM', config: { kind: 'full-board' }, createdAt: new Date() };
        attempts = [attempt('m1', 'Mathematics')];
        const res = await get('fb');
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('IN_PROGRESS');
        expect(prisma.question.findMany).not.toHaveBeenCalled();
    });

    it('lists a finished full board section by section, your answer beside the key', async () => {
        session = { id: 'fb', mode: 'BOARD_SIM', config: { kind: 'full-board', finalizedAt: 'x', generalAverage: 68.4, markedQuestionIds: ['s1'] }, verdict: 'FAILED', createdAt: new Date() };
        attempts = [
            attempt('e1', 'EE', { itemIndex: 0 }),
            attempt('s2', 'ESAS', { itemIndex: 1, isCorrect: true, selectedAnswer: 'A' }),
            attempt('s1', 'ESAS', { itemIndex: 0, selectedAnswer: '' }),
            attempt('m1', 'Mathematics', { itemIndex: 0 }),
        ];
        const res = await get('fb');
        expect(res.status).toBe(200);
        expect(res.body.items.map((i) => i.questionId)).toEqual(['m1', 's1', 's2', 'e1']);
        expect(res.body.items[0]).toMatchObject({ order: 1, selectedAnswer: 'B', correctAnswer: 'A', answered: true, isCorrect: false, explanation: 'Why m1', subtopicId: 'sub-m1' });
        expect(res.body.items[1]).toMatchObject({ selectedAnswer: '', answered: false, marked: true });
        expect(res.body.session).toMatchObject({ kind: 'full-board', verdict: 'FAILED', generalAverage: 68.4, hasMarks: true });
    });

    it('the review names the assigned set', async () => {
        session = { id: 'as', mode: 'BOARD_SIM', config: { finalizedAt: 'x', assignedExamTitle: 'Algebra - Test (MATH) CG2024A' }, createdAt: new Date() };
        attempts = [attempt('m1', 'Mathematics', { itemIndex: 0 })];
        const res = await get('as');
        expect(res.status).toBe(200);
        expect(res.body.session.title).toBe('Algebra - Test (MATH) CG2024A');
    });

    it('an ordinary mock has no title', async () => {
        session = { id: 'plain', mode: 'BOARD_SIM', config: { finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [attempt('m1', 'Mathematics', { itemIndex: 0 })];
        const res = await get('plain');
        expect(res.status).toBe(200);
        expect(res.body.session.title).toBeNull();
    });

    it('says when an answer from an older sitting wasn’t recorded', async () => {
        session = { id: 'old', mode: 'BOARD_SIM', config: { finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [attempt('e1', 'EE', { selectedAnswer: null, itemIndex: null })];
        const res = await get('old');
        expect(res.body.items[0]).toMatchObject({ selectedAnswer: null, answered: null });
    });

    it('keeps a battle closed until everyone is done, then follows its question order', async () => {
        session = { id: 'ABC123:uid-review', mode: 'BATTLE', config: { kind: 'battle', finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [attempt('e2', 'EE'), attempt('e1', 'EE')];
        battle = { status: 'IN_PROGRESS', questions: [{ id: 'e1' }, { id: 'e2' }] };
        expect((await get('ABC123:uid-review')).status).toBe(409);
        battle.status = 'COMPLETED';
        const res = await get('ABC123:uid-review');
        expect(res.status).toBe(200);
        expect(res.body.items.map((i) => i.questionId)).toEqual(['e1', 'e2']);
    });

    it("says when a running battle's review opens", async () => {
        session = { id: 'ABC123:uid-review', mode: 'BATTLE', config: { kind: 'battle', finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [attempt('e1', 'EE')];
        const startedAt = new Date(Date.now() - 60_000);
        battle = { id: 'ABC123', status: 'IN_PROGRESS', startedAt, timeLimitSecs: 600, questions: [{ id: 'e1' }] };
        const res = await get('ABC123:uid-review');
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('IN_PROGRESS');
        expect(res.body.opensAt).toBe(new Date(startedAt.getTime() + 600_000 + 30_000).toISOString());
    });

    it('finishes a battle whose time is up before reviewing it (a player left, the server restarted)', async () => {
        const battleLifecycle = require('../src/services/battleLifecycle');
        session = { id: 'ABC123:uid-review', mode: 'BATTLE', config: { kind: 'battle', finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [attempt('e1', 'EE')];
        battle = { id: 'ABC123', status: 'IN_PROGRESS', startedAt: new Date(Date.now() - 700_000), timeLimitSecs: 600, questions: [{ id: 'e1' }] };
        const settle = vi.spyOn(battleLifecycle, 'settleWithin').mockImplementation(async () => { battle.status = 'COMPLETED'; return 'completed'; });
        const res = await get('ABC123:uid-review');
        expect(settle).toHaveBeenCalledWith('ABC123', expect.any(Number));
        expect(res.status).toBe(200);
    });

    it('opens a battle on time even when finishing it takes too long', async () => {
        const battleLifecycle = require('../src/services/battleLifecycle');
        session = { id: 'ABC123:uid-review', mode: 'BATTLE', config: { kind: 'battle', finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [attempt('e1', 'EE')];
        battle = { id: 'ABC123', status: 'IN_PROGRESS', startedAt: new Date(Date.now() - 700_000), timeLimitSecs: 600, questions: [{ id: 'e1' }] };
        vi.spyOn(battleLifecycle, 'settleWithin').mockResolvedValue('timeout');
        const res = await get('ABC123:uid-review');
        expect(res.status).toBe(200);
        expect(res.body.items).toHaveLength(1);
    });

    it('reviews a finished placement test from its stored responses', async () => {
        session = {
            id: 'diag', mode: 'DIAGNOSTIC', verdict: 'COMPLETED', createdAt: new Date(),
            config: { responses: [
                { questionId: 'm9', subject: 'Mathematics', userAnswer: 'C', isCorrect: false, confidenceLevel: 'HIGH', timeSpentMs: 30000 },
                { questionId: 'e9', subject: 'EE', userAnswer: 'A', isCorrect: true, confidenceLevel: 'MED', timeSpentMs: 90000 },
            ] },
        };
        const res = await get('diag');
        expect(res.status).toBe(200);
        expect(res.body.session.kind).toBe('placement');
        expect(res.body.items.map((i) => [i.questionId, i.selectedAnswer])).toEqual([['m9', 'C'], ['e9', 'A']]);
    });

    it('lists the choices in the order the sitting showed them, and says so', async () => {
        session = { id: 'mock-1', mode: 'BOARD_SIM', config: { finalizedAt: 'x', optionOrder: 'seeded-v1' }, createdAt: new Date() };
        attempts = [attempt('e1', 'EE', { itemIndex: 0 }), attempt('e2', 'EE', { itemIndex: 1 })];
        const res = await get('mock-1');
        expect(res.body.session.optionOrder).toBe('seeded-v1');
        for (const item of res.body.items) {
            expect(item.options).toEqual(orderOptions(['A', 'B', 'C', 'D'], optionKey('mock-1', item.questionId)));
            // The stored order too, for a retake or Practice set made from it.
            expect(item.storedOptions).toEqual(['A', 'B', 'C', 'D']);
        }
        // Keyed per question: not every item keeps the stored order.
        expect(res.body.items.some((i) => i.options.join() !== 'A,B,C,D')).toBe(true);
    });

    it('lists an older sitting (no mark) in the stored order', async () => {
        session = { id: 'mock-0', mode: 'BOARD_SIM', config: { finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [attempt('e1', 'EE'), attempt('e2', 'EE', { itemIndex: 1 })];
        const res = await get('mock-0');
        expect(res.body.session.optionOrder).toBeNull();
        expect(res.body.items.map((i) => i.options)).toEqual([['A', 'B', 'C', 'D'], ['A', 'B', 'C', 'D']]);
        expect(res.body.items[0]).not.toHaveProperty('storedOptions');
    });

    it("shows a battle in this player's own order of questions and choices, marked on the battle", async () => {
        const id = 'ABC123:uid-review';
        session = { id, mode: 'BATTLE', config: { kind: 'battle', finalizedAt: 'x' }, createdAt: new Date() };
        const ids = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'];
        attempts = ids.map((qid) => attempt(qid, 'EE', { itemIndex: null }));
        battle = { status: 'COMPLETED', config: { optionOrder: 'seeded-v1' }, questions: ids.map((qid) => ({ id: qid })) };
        const res = await get(id);
        expect(res.body.session.optionOrder).toBe('seeded-v1');
        expect(res.body.items.map((i) => i.questionId)).toEqual(shuffleWithKey(battle.questions, id).map((x) => x.id));
        expect(res.body.items[0].options).toEqual(orderOptions(['A', 'B', 'C', 'D'], optionKey(id, res.body.items[0].questionId)));
    });

    it("orders a battle's choices as its snapshot showed them, even after the live question changed", async () => {
        const id = 'ABC123:uid-review';
        session = { id, mode: 'BATTLE', config: { kind: 'battle', finalizedAt: 'x' }, createdAt: new Date() };
        const ids = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'];
        attempts = ids.map((qid) => attempt(qid, 'EE', { itemIndex: null }));
        // Shown with a closing choice (kept last); the live rows now read "D".
        battle = { status: 'COMPLETED', config: { optionOrder: 'seeded-v1' }, questions: ids.map((qid) => ({ id: qid, options: ['A', 'B', 'C', 'None of the above'] })) };
        const res = await get(id);
        for (const item of res.body.items) expect(item.options.at(-1)).toBe('D');
    });

    it('answers 409 SYNCING while a closed sitting’s answers are still queued', async () => {
        session = { id: 's', mode: 'BOARD_SIM', config: { finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [];
        const res = await get('s');
        expect(res.status).toBe(409);
        expect(res.body.code).toBe('SYNCING');
    });
});

describe('isSittingClosed / orderReviewRows', () => {
    it('treats a sitting left open for over a week as abandoned and reviewable', () => {
        const old = { mode: 'BOARD_SIM', config: {}, createdAt: new Date(NOW - 8 * 86400000) };
        expect(isSittingClosed(old, { now: NOW })).toBe(true);
        expect(isSittingClosed({ ...old, createdAt: new Date(NOW) }, { now: NOW })).toBe(false);
        expect(isSittingClosed({ mode: 'ACTIVE_REVIEW', config: {} }, { now: NOW })).toBe(false);
    });

    it('orders by position, then answer time, for rows without one', () => {
        const rows = [
            { id: 'b', questionId: 'x', itemIndex: null, answeredAt: new Date(2) },
            { id: 'a', questionId: 'y', itemIndex: 3 },
            { id: 'c', questionId: 'z', itemIndex: 1 },
        ];
        expect(orderReviewRows(rows).map((r) => r.id)).toEqual(['c', 'a', 'b']);
    });
});

describe('a battle the host set to one order for everyone (2026-11-12)', () => {
    it('reviews in the battle’s one order: the same for every player', async () => {
        const { battleOrderKey } = require('@ree/shared');
        const ids = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'];
        const orderFor = async (uid) => {
            const id = `ABC123:${uid}`;
            session = { id, mode: 'BATTLE', config: { kind: 'battle', finalizedAt: 'x' }, createdAt: new Date() };
            attempts = ids.map((qid) => attempt(qid, 'EE', { itemIndex: null }));
            battle = { id: 'ABC123', status: 'COMPLETED', config: { optionOrder: 'seeded-v1', sameOrder: true }, questions: ids.map((qid) => ({ id: qid })) };
            return (await get(id)).body;
        };
        const mine = await orderFor('uid-review');
        expect(mine.items.map((i) => i.questionId)).toEqual(shuffleWithKey(ids.map((id) => ({ id })), 'ABC123').map((x) => x.id));
        expect(mine.items[0].options).toEqual(orderOptions(['A', 'B', 'C', 'D'], optionKey('ABC123', mine.items[0].questionId)));
        expect(battleOrderKey('ABC123', 'uid-review', { sameOrder: true })).toBe('ABC123');
        expect(battleOrderKey('ABC123', 'uid-review', {})).toBe('ABC123:uid-review');
    });
});

describe('a battle on an assigned exam (2026-11-27)', () => {
    it('reviews in the exam’s own numbered order', async () => {
        const ids = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'];
        session = { id: 'ABC123:uid-review', mode: 'BATTLE', config: { kind: 'battle', finalizedAt: 'x' }, createdAt: new Date() };
        attempts = [...ids].reverse().map((qid) => attempt(qid, 'EE', { itemIndex: null }));
        battle = { id: 'ABC123', status: 'COMPLETED', config: { mode: 'assigned', fixedOrder: true, optionOrder: 'seeded-v1' }, questions: ids.map((qid) => ({ id: qid })) };
        const body = (await get('ABC123:uid-review')).body;
        expect(body.items.map((i) => i.questionId)).toEqual(ids);
    });
});
