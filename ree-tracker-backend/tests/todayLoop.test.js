import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Today's loop: due reviews and open mistakes as one session, mixed across the
// board subjects by weight (heaviest first), due before mistakes within a
// subject, each question once, and never a live battle's question.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { buildTodayLoop, interleave, shortOf } = require('../src/services/todayLoop');
const todayLoopRoutes = require('../src/routes/todayLoopRoutes');

const W = { Mathematics: 0.25, ESAS: 0.3, EE: 0.45 };
const q = (id, subject) => ({ id, subject, subtopic: 't', text: id, options: ['A', 'B'], answer: 'A' });
const many = (prefix, subject, n) => Array.from({ length: n }, (_, i) => q(`${prefix}${i + 1}`, subject));

describe('buildTodayLoop', () => {
    it('mixes subjects by board weight, heaviest first', () => {
        const due = [...many('m', 'Mathematics', 10), ...many('s', 'ESAS', 10), ...many('e', 'EE', 10)];
        const { items } = buildTodayLoop({ due, weights: W, max: 20 });
        expect(items[0].subject).toBe('EE');
        const share = (s) => items.filter((i) => i.subject === s).length;
        expect([share('EE'), share('ESAS'), share('Mathematics')]).toEqual([9, 6, 5]);
        // Mixed, not blocked: no subject runs more than twice in a row here.
        const runs = items.map((i) => i.subject).join(',');
        expect(runs).not.toMatch(/(EE,){3}/);
    });

    it('puts due reviews before mistakes within a subject and lists a question once', () => {
        const { items, counts } = buildTodayLoop({
            due: [q('d1', 'EE')],
            mistakes: [q('d1', 'EE'), q('x1', 'EE'), q('x2', 'Mathematics')],
            weights: W,
        });
        expect(items.filter((i) => i.subject === 'EE').map((i) => [i.id, i.loop.reason])).toEqual([['d1', 'due'], ['x1', 'mistake']]);
        expect(counts).toEqual({ due: 1, mistakes: 2, cards: 0, new: 0 });
    });

    it('caps the session and says how many are left', () => {
        const { items, more } = buildTodayLoop({ due: many('e', 'EE', 30), weights: W, max: 25 });
        expect(items).toHaveLength(25);
        expect(more).toBe(5);
    });

    it('keeps a subject the board does not weight, at the end of the mix', () => {
        const { items } = buildTodayLoop({ due: [q('o1', 'Chemistry'), q('e1', 'EE')], weights: W });
        expect(items.map((i) => i.id)).toEqual(['e1', 'o1']);
    });
});

describe('formula cards in the loop', () => {
    const card = (id) => ({ id, subject: 'EE', name: `Card ${id}`, formulaLatex: 'V=IR' });

    it('spreads the cards evenly between the questions, never in a run at the end', () => {
        const qs = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'];
        expect(interleave(qs, ['c1', 'c2'])).toEqual(['q1', 'q2', 'c1', 'q3', 'q4', 'c2', 'q5', 'q6']);
        expect(interleave([], ['c1'])).toEqual(['c1']);
        expect(interleave(['q1'], [])).toEqual(['q1']);
    });

    it('adds up to eight due cards, counted, each marked as a card', () => {
        const loop = buildTodayLoop({ due: many('e', 'EE', 4), cards: Array.from({ length: 10 }, (_, i) => card(`c${i}`)), weights: W });
        expect(loop.counts).toEqual({ due: 4, mistakes: 0, cards: 8, new: 0 });
        const cards = loop.items.filter((i) => i.kind === 'card');
        expect(cards).toHaveLength(8);
        expect(cards[0]).toMatchObject({ id: 'card:c0', kind: 'card', subject: 'EE', card: { id: 'c0', formulaLatex: 'V=IR' }, loop: { reason: 'card' } });
        // The question cap is about questions: cards don't take their places.
        expect(loop.items.filter((i) => i.kind !== 'card')).toHaveLength(4);
    });
});

// The two raw reads: today's review counts, and the new questions of a subject.
const stubRaw = (counts, fresh = () => []) => vi.spyOn(prisma, '$queryRaw').mockImplementation(async (sql, ...values) => (sql.join('').includes('"SRSCard"') ? counts : fresh(values[0], values[1])));

describe('some of every subject', () => {
    it('says how many each subject is short of its floor: 3 EE, 2 ESAS, 1 Mathematics', () => {
        expect(shortOf(many('m', 'Mathematics', 20), W)).toEqual([{ subject: 'ESAS', n: 2 }, { subject: 'EE', n: 3 }]);
        expect(shortOf([...many('m', 'Math', 1), ...many('s', 'ESAS', 1), ...many('e', 'EE', 9)], W)).toEqual([{ subject: 'ESAS', n: 1 }]);
        expect(shortOf([...many('m', 'Mathematics', 1), ...many('s', 'ESAS', 2), ...many('e', 'EE', 3)], W)).toEqual([]);
    });

    it('makes room for the new ones, spread through the set, and says how many wait', () => {
        const fresh = [...many('ne', 'EE', 3), ...many('ns', 'ESAS', 2)];
        const { items, counts, more } = buildTodayLoop({ due: many('m', 'Mathematics', 40), fresh, weights: W });
        expect(items).toHaveLength(25);
        expect(counts).toMatchObject({ due: 20, new: 5 });
        expect(more).toBe(20);
        const at = items.flatMap((q, i) => (q.loop.reason === 'new' ? [i] : []));
        expect(at[0]).toBeGreaterThan(0); // a review opens the set
        at.slice(1).forEach((n, i) => expect(n - at[i]).toBeGreaterThan(1));
    });
});

describe('GET /api/user/today-loop', () => {
    function makeApp() {
        const app = express();
        app.use(express.json());
        app.use('/api/user', todayLoopRoutes);
        return app;
    }
    beforeEach(() => {
        verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
        vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: 'uid-loop' });
    });
    afterEach(() => vi.restoreAllMocks());

    it("builds the caller's loop, leaving out a live battle's question, with the cards due", async () => {
        const srs = vi.spyOn(prisma.sRSCard, 'findMany').mockResolvedValue([{ question: q('due-ee', 'EE') }, { question: q('in-battle', 'ESAS') }]);
        vi.spyOn(prisma.questionAttempt, 'findMany').mockImplementation(async ({ where }) => (where.isCorrect
            ? []
            : [{ questionId: 'miss-math', subject: 'Mathematics', subtopic: 't', selectedAnswer: 'B', confidenceLevel: 'MED', timeSpentMs: 1000, answeredAt: new Date(), createdAt: new Date(), mode: 'DRILL' }]));
        const questions = vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => q(id, 'Mathematics')));
        vi.spyOn(prisma.mistakeTag, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.syllabusWeight, 'findMany').mockResolvedValue([]);
        const cards = vi.spyOn(prisma.cardReview, 'count').mockResolvedValue(3);
        stubRaw([{ due: 2, done: 0 }]);
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([
            { battle: { id: 'LIVE01', questions: [{ id: 'in-battle' }], startedAt: new Date(), timeLimitSecs: 600, createdAt: new Date() } },
        ]);

        const res = await request(makeApp()).get('/api/user/today-loop').set({ Authorization: 'Bearer uid-loop' });

        expect(res.status).toBe(200);
        expect(res.body.items.map((i) => [i.id, i.loop.reason])).toEqual([['due-ee', 'due'], ['miss-math', 'mistake']]);
        expect(res.body.items[1]).toMatchObject({ answer: 'A', text: 'miss-math' });
        expect(res.body).toMatchObject({ counts: { due: 1, mistakes: 1 }, cardsDue: 3, more: 0 });
        expect(srs.mock.calls[0][0].where.userId).toBe('uid-loop');
        expect(cards.mock.calls[0][0].where).toMatchObject({ userId: 'uid-loop', card: { status: 'LIVE', kind: { in: ['formula', 'constant'] } } });
        // Candidates are read without their text or explanation; the whole
        // question only for the ones shown, never the one left out.
        const slim = { id: true, subject: true, subtopic: true, type: true };
        expect(srs.mock.calls[0][0].select).toEqual({ question: { select: slim } });
        expect(questions.mock.calls.map(([arg]) => arg)).toEqual([
            { where: { id: { in: ['miss-math'] } }, select: slim },
            { where: { id: { in: ['due-ee', 'miss-math'] } } },
        ]);
    });

    it('with ?cards=1, the due cards come in the session; without it, nothing changes for an older app', async () => {
        vi.spyOn(prisma.sRSCard, 'findMany').mockResolvedValue([{ question: q('due-ee', 'EE') }]);
        vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => q(id, 'EE')));
        vi.spyOn(prisma.questionAttempt, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.mistakeTag, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.syllabusWeight, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.cardReview, 'count').mockResolvedValue(1);
        stubRaw([{ due: 1, done: 0 }]);
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([]);
        const rows = vi.spyOn(prisma.cardReview, 'findMany').mockResolvedValue([{ card: { id: 'c1', subject: 'EE', name: 'Ohm', status: 'LIVE' } }]);

        const old = await request(makeApp()).get('/api/user/today-loop').set({ Authorization: 'Bearer uid-loop' });
        expect(old.body.items.map((i) => i.id)).toEqual(['due-ee']);
        expect(rows).not.toHaveBeenCalled();

        const res = await request(makeApp()).get('/api/user/today-loop?cards=1').set({ Authorization: 'Bearer uid-loop' });
        expect(res.body.items.map((i) => i.id)).toEqual(['due-ee', 'card:c1']);
        expect(res.body.counts).toMatchObject({ due: 1, cards: 1 });
        expect(rows.mock.calls[0][0]).toMatchObject({ where: { userId: 'uid-loop', card: { status: 'LIVE' } }, take: 8 });
    });

    it('holds no more due reviews than are left of today’s 30, and says how many wait', async () => {
        const due = Array.from({ length: 40 }, (_, i) => ({ question: q(`d${i}`, 'EE') }));
        vi.spyOn(prisma.sRSCard, 'findMany').mockResolvedValue(due);
        vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => q(id, 'EE')));
        vi.spyOn(prisma.questionAttempt, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.mistakeTag, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.syllabusWeight, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.cardReview, 'count').mockResolvedValue(0);
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([]);
        // 169 due, 22 already done today: 8 left today.
        stubRaw([{ due: 169, done: 22 }]);
        const res = await request(makeApp()).get('/api/user/today-loop').set({ Authorization: 'Bearer uid-loop' });
        expect(res.body.counts.due).toBe(8);
        expect(res.body.more).toBe(0);
        expect(res.body.reviewsLater).toBe(161);
    });

    it('a Math-only learner gets new EE and ESAS questions, whole, and never a live battle’s', async () => {
        vi.spyOn(prisma.sRSCard, 'findMany').mockResolvedValue([{ question: q('due-math', 'Mathematics') }, { question: q('EE-4', 'EE') }]);
        vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => q(id, id.split('-')[0])));
        vi.spyOn(prisma.questionAttempt, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.mistakeTag, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.syllabusWeight, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.cardReview, 'count').mockResolvedValue(0);
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([{ battle: { id: 'LIVE', questions: [{ id: 'EE-1' }], startedAt: new Date(), timeLimitSecs: 600, createdAt: new Date() } }]);
        const raw = stubRaw([{ due: 2, done: 0 }], ([subject]) => Array.from({ length: 8 }, (_, i) => ({ id: `${subject}-${i}`, subject, subtopic: i < 4 ? 'same' : `t${i}`, type: null })));
        const get = () => request(makeApp()).get('/api/user/today-loop').set({ Authorization: 'Bearer uid-loop' });

        const res = await get();
        expect(res.body.counts).toEqual({ due: 2, mistakes: 0, cards: 0, new: 4 });
        const fresh = res.body.items.filter((i) => i.loop.reason === 'new').map((i) => i.id).sort();
        // Different topics first; EE-1 is in a battle they are still in, and EE-4 (left blank
        // once, so unanswered) is due already.
        expect(fresh).toEqual(['EE-0', 'EE-5', 'ESAS-0', 'ESAS-4']);
        expect(res.body.items.find((i) => i.id === 'EE-0')).toMatchObject({ text: 'EE-0', answer: 'A' });
        // The same place to read from all day, so opening Today again shows the same ones.
        const starts = () => raw.mock.calls.filter(([sql]) => sql.join('').includes('NOT EXISTS')).map((call) => call[2]);
        const first = starts();
        await get();
        expect(starts().slice(first.length)).toEqual(first);
    });

    it('with nothing to review there is still no loop', async () => {
        for (const [model, method, value] of [['sRSCard', 'findMany', []], ['questionAttempt', 'findMany', []], ['mistakeTag', 'findMany', []], ['syllabusWeight', 'findMany', []], ['cardReview', 'count', 0], ['battleParticipant', 'findMany', []], ['question', 'findMany', []]]) vi.spyOn(prisma[model], method).mockResolvedValue(value);
        stubRaw([{ due: 0, done: 0 }], () => [{ id: 'n1', subject: 'EE', subtopic: 't' }]);
        const res = await request(makeApp()).get('/api/user/today-loop').set({ Authorization: 'Bearer uid-loop' });
        expect(res.body.items).toEqual([]);
    });
});
