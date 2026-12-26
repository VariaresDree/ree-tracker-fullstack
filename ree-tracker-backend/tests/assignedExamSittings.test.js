import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Taking an assigned exam: the learner's list (their tries, the class average
// once 3 have sat it), its questions, the tag a finalised sitting gets only
// when its answers prove it, and the reviewer's results.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const questionBankCache = require('../src/services/questionBankCache');
const { mockPlacement } = require('./helpers/placementMocks');
const learnerRoutes = require('../src/routes/assignedExamRoutes');
const adminRoutes = require('../src/routes/adminAssignedExamRoutes');
const examRoutes = require('../src/routes/examRoutes');
const { rankFirsts, summarize, CLASS_MIN } = require('../src/services/assignedExams');

const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const at = (n) => new Date(Date.UTC(2026, 10, 20, n));
// One finished sitting: `score` right out of `total`.
const sitting = (id, userId, score, n, over = {}) => ({ id, userId, examId: 'x1', score, totalQuestions: 10, mode: 'BOARD_SIM', createdAt: at(n), ...over });

function makeApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/assigned-exams', learnerRoutes);
    app.use('/api/admin/assigned-exams', adminRoutes);
    app.use('/api/exams', examRoutes);
    return app;
}

beforeEach(() => {
    vi.spyOn(prisma.assignedExam, 'aggregate').mockResolvedValue({ _count: 1, _max: { updatedAt: new Date(0) } });
    questionBankCache.invalidateAll(); // the published sets are kept between learners
    mockPlacement(prisma, vi);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    const role = (id) => ({ id, role: id === 'admin' ? 'ADMIN' : 'USER' });
    vi.spyOn(prisma.user, 'upsert').mockImplementation(async ({ where }) => role(where.id));
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => role(where.id));
});

afterEach(() => vi.restoreAllMocks());

describe('summarize', () => {
    it('keeps each learner’s first sitting, their best and how many, and averages first sittings', () => {
        const s = summarize([
            sitting('a1', 'ana', 5, 1), sitting('b1', 'ben', 9, 2), sitting('a2', 'ana', 8, 3), sitting('a3', 'ana', 6, 4),
        ]).x1;
        expect(s.learners.find((l) => l.userId === 'ana')).toMatchObject({ first: 50, best: 80, attempts: 3, firstSessionId: 'a1', last: at(4) });
        expect(s).toMatchObject({ takers: 2, average: 70, passed: 1 });
    });

    it('is empty with no sittings', () => {
        expect(summarize([])).toEqual({});
    });
});

describe('rankFirsts', () => {
    it('orders by first score, then time (0 or none is unknown, so last), then who finished first', () => {
        const one = (id, first, over = {}) => ({ userId: id, first, firstTimeSecs: 600, firstAt: at(1), ...over });
        const ranked = rankFirsts([one('slow', 80), one('none', 80, { firstTimeSecs: 0 }), one('later', 80, { firstTimeSecs: 500, firstAt: at(5) }), one('fast', 80, { firstTimeSecs: 500 }), one('low', 60, { firstTimeSecs: 10 })]);
        expect(ranked.map((l) => [l.rank, l.userId])).toEqual([[1, 'fast'], [2, 'later'], [3, 'slow'], [4, 'none'], [5, 'low']]);
    });
});

describe('GET /api/assigned-exams (learner)', () => {
    beforeEach(() => {
        vi.spyOn(prisma.question, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.questionAttempt, 'findMany').mockResolvedValue([]);
    });
    const published = [{ id: 'x1', title: 'EE prelim', description: null, subject: 'EE', questionIds: ['q1', 'q2', 'q3', 'q4', 'q5'], timeLimitSecs: 1080, publishedAt: at(0) }];

    it('lists published exams only, with no question ids', async () => {
        const findMany = vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue(published);
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
        const res = await request(makeApp()).get('/api/assigned-exams').set(as('ana'));
        expect(res.status).toBe(200);
        expect(findMany.mock.calls[0][0].where).toEqual({ status: 'published' });
        expect(res.body.items).toEqual([expect.objectContaining({ id: 'x1', itemCount: 5, mine: null, class: null })]);
        expect(res.body.items[0].questionIds).toBeUndefined();
    });

    it('gives the learner their tries, and the class average only after they sat it and once 3 have', async () => {
        vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue(published);
        const raw = vi.spyOn(prisma, '$queryRaw').mockResolvedValue([sitting('a1', 'ana', 6, 1), sitting('b1', 'ben', 8, 2)]);
        let res = await request(makeApp()).get('/api/assigned-exams').set(as('ana'));
        expect(res.body.items[0]).toMatchObject({ mine: { attempts: 1, best: 60, first: 60 }, class: null });
        // A sitting deleted from Past sittings is no longer a try (proven against Postgres in assignedExams.dbtest.js).
        expect(raw.mock.calls.map(([sql]) => sql.join('?')).join()).toMatch(/COALESCE\("config"->>'hiddenFromHistory', 'false'\) <> 'true'/);

        raw.mockResolvedValue([sitting('a1', 'ana', 6, 1), sitting('b1', 'ben', 8, 2), sitting('c1', 'cy', 7, 3)]);
        res = await request(makeApp()).get('/api/assigned-exams').set(as('ana'));
        expect(CLASS_MIN).toBe(3);
        expect(res.body.items[0].class).toEqual({ average: 70, takers: 3, rank: 3 }); // their own place, and no one else's row
        expect(JSON.stringify(res.body)).not.toMatch(/"(ben|cy)"/);

        res = await request(makeApp()).get('/api/assigned-exams').set(as('dee'));
        expect(res.body.items[0]).toMatchObject({ mine: null, class: null });
    });

    it('names the learner’s last try, to open its review', async () => {
        vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue(published);
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue([sitting('a1', 'ana', 6, 1), sitting('a2', 'ana', 9, 4)]);
        const res = await request(makeApp()).get('/api/assigned-exams').set(as('ana'));
        expect(res.body.items[0].mine).toMatchObject({ attempts: 2, best: 90, first: 60, lastSessionId: 'a2', lastAt: at(4).toISOString() });
    });

    it('counts what the learner has practised of each set, by each item’s latest answer, in one read', async () => {
        vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue(published);
        const raw = vi.spyOn(prisma, '$queryRaw').mockImplementation(async (sql) => (sql.join('?').includes('"QuestionAttempt"') ? [
            { questionId: 'q1', isCorrect: true }, { questionId: 'q2', isCorrect: false }, { questionId: 'q3', isCorrect: true }, { questionId: 'elsewhere', isCorrect: true },
        ] : []));
        const res = await request(makeApp()).get('/api/assigned-exams').set(as('ana'));
        expect(res.body.items[0].practised).toEqual({ answered: 3, right: 2 });
        const reads = raw.mock.calls.filter(([sql]) => sql.join('?').includes('"QuestionAttempt"'));
        expect(reads).toHaveLength(1);
        expect(reads[0][0].join('?')).toMatch(/DISTINCT ON \("questionId"\)[\s\S]*ORDER BY "questionId", "createdAt" DESC/);
        expect(reads[0].slice(1)).toEqual(['ana']);
        // Never one bound value per question in every set.
        expect(prisma.questionAttempt.findMany).not.toHaveBeenCalled();
    });
});

describe('GET /api/assigned-exams/:id/questions (learner)', () => {
    beforeEach(() => { vi.spyOn(prisma.questionAttempt, 'findMany').mockResolvedValue([]); });

    it('names each item’s syllabus subtopic, for the results by subtopic', async () => {
        vi.spyOn(prisma.assignedExam, 'findFirst').mockResolvedValue({ id: 'x1', title: 'EE prelim', questionIds: ['q1'], timeLimitSecs: 600 });
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([]);
        const read = vi.spyOn(prisma.question, 'findMany').mockResolvedValue([{ id: 'q1', answer: 'A', syllabusSubtopic: { name: 'Nodal Analysis' } }]);
        const res = await request(makeApp()).get('/api/assigned-exams/x1/questions').set(as('ana'));
        expect(read.mock.calls[0][0].select.syllabusSubtopic).toEqual({ select: { name: true } });
        expect(res.body.questions[0]).toMatchObject({ id: 'q1', subtopicName: 'Nodal Analysis' });
        expect(res.body.questions[0].syllabusSubtopic).toBeUndefined();
    });

    it('gives a published exam’s questions with their keys, in the exam’s order', async () => {
        vi.spyOn(prisma.assignedExam, 'findFirst').mockResolvedValue({ id: 'x1', title: 'EE prelim', questionIds: ['q2', 'q1'], timeLimitSecs: 600 });
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.question, 'findMany').mockResolvedValue([{ id: 'q1', answer: 'A' }, { id: 'q2', answer: 'B' }]);
        const res = await request(makeApp()).get('/api/assigned-exams/x1/questions').set(as('ana'));
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ id: 'x1', title: 'EE prelim', timeLimitSecs: 600, questions: [{ id: 'q2', answer: 'B', subtopicName: null }, { id: 'q1', answer: 'A', subtopicName: null }], answeredIds: [] });
        expect(prisma.assignedExam.findFirst.mock.calls[0][0].where).toEqual({ id: 'x1', status: 'published' });
    });

    it('names the items the learner has answered before, so practice can carry on with the rest', async () => {
        vi.spyOn(prisma.assignedExam, 'findFirst').mockResolvedValue({ id: 'x1', title: 'EE prelim', questionIds: ['q2', 'q1'], timeLimitSecs: 600 });
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.question, 'findMany').mockResolvedValue([{ id: 'q1', answer: 'A' }, { id: 'q2', answer: 'B' }]);
        vi.mocked(prisma.questionAttempt.findMany).mockResolvedValue([{ questionId: 'q1', isCorrect: false }]);
        const res = await request(makeApp()).get('/api/assigned-exams/x1/questions').set(as('ana'));
        expect(res.body.answeredIds).toEqual(['q1']);
        expect(prisma.questionAttempt.findMany.mock.calls[0][0].where).toEqual({ userId: 'ana', questionId: { in: ['q2', 'q1'] } });
    });

    it('a part of a long set, or what’s left of it, sends only those items', async () => {
        const questionIds = ['q1', 'q2', 'q3', 'q4', 'q5'];
        vi.spyOn(prisma.assignedExam, 'findFirst').mockResolvedValue({ id: 'x1', title: 'Objective', questionIds, timeLimitSecs: 600 });
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => ({ id })));
        vi.mocked(prisma.questionAttempt.findMany).mockResolvedValue([{ questionId: 'q1', isCorrect: true }]);
        const sent = async (query) => (await request(makeApp()).get(`/api/assigned-exams/x1/questions${query}`).set(as('ana'))).body.questions.map((q) => q.id);
        expect(await sent('?from=2&to=3')).toEqual(['q2', 'q3']);
        expect(await sent('?left=2')).toEqual(['q2', 'q3']);
        for (const query of ['', '?from=2', '?from=-1&to=x', '?left=abc']) expect(await sent(query)).toEqual(questionIds);
        // Everything answered since the list was read: the whole set, not an empty one.
        vi.mocked(prisma.questionAttempt.findMany).mockResolvedValue(questionIds.map((questionId) => ({ questionId, isCorrect: true })));
        expect(await sent('?left=2')).toEqual(questionIds);
    });

    it('a draft or deleted exam is a plain 404', async () => {
        vi.spyOn(prisma.assignedExam, 'findFirst').mockResolvedValue(null);
        expect((await request(makeApp()).get('/api/assigned-exams/x1/questions').set(as('ana'))).status).toBe(404);
    });

    it('holds the keys back while the learner is in a battle with any of its questions', async () => {
        vi.spyOn(prisma.assignedExam, 'findFirst').mockResolvedValue({ id: 'x1', title: 'T', questionIds: ['q1', 'q2'], timeLimitSecs: 600 });
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([
            { battle: { id: 'B1', questions: [{ id: 'q2' }], startedAt: new Date(), timeLimitSecs: 3600, createdAt: new Date() } },
        ]);
        const q = vi.spyOn(prisma.question, 'findMany');
        const res = await request(makeApp()).get('/api/assigned-exams/x1/questions').set(as('ana'));
        expect(res.status).toBe(409);
        expect(q).not.toHaveBeenCalled();
    });

    it('needs a sign-in', async () => {
        expect((await request(makeApp()).get('/api/assigned-exams')).status).toBe(401);
        expect((await request(makeApp()).get('/api/assigned-exams/x1/questions')).status).toBe(401);
    });
});

describe('finalize tags a sitting with its assigned exam', () => {
    const finalize = (body) => request(makeApp()).post('/api/exams/sessions/s1/finalize').set(as('ana')).send(body);
    let answered;
    beforeEach(() => {
        vi.spyOn(prisma.examSession, 'findFirst').mockResolvedValue({ id: 's1', config: {} });
        vi.spyOn(prisma.examSession, 'updateMany').mockResolvedValue({ count: 1 });
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue([{ sessionId: 's1', subject: 'EE', total: 5, correct: 4 }]);
        vi.spyOn(prisma.assignedExam, 'findUnique').mockResolvedValue({ id: 'x1', title: 'EE prelim', questionIds: ['q1', 'q2', 'q3', 'q4', 'q5'] });
        answered = ['q1', 'q2', 'q3'];
        vi.spyOn(prisma.questionAttempt, 'findMany').mockImplementation(async () => answered.map((questionId) => ({ questionId })));
    });
    const stored = () => prisma.examSession.updateMany.mock.calls.at(-1)[0].data.config;

    it('when every answer is one of the exam’s questions', async () => {
        const res = await finalize({ kind: 'assigned', assignedExamId: 'x1' });
        expect(res.status).toBe(200);
        expect(stored()).toMatchObject({ kind: 'assigned', assignedExamId: 'x1', assignedExamTitle: 'EE prelim' });
        expect(prisma.questionAttempt.findMany.mock.calls[0][0].where).toEqual({ userId: 'ana', sessionId: 's1' });
    });

    it('grades it as one subject: a missed question filed under another doesn’t fail it', async () => {
        prisma.$queryRaw.mockResolvedValue([{ sessionId: 's1', subject: 'ESAS', total: 149, correct: 120 }, { sessionId: 's1', subject: 'EE', total: 1, correct: 0 }]);
        const res = await finalize({ kind: 'assigned', assignedExamId: 'x1' });
        expect(res.body).toMatchObject({ verdict: 'PASSED', generalAverage: 80, subjectScores: { ESAS: 80 } });
        expect(stored().subjectScores).toEqual({ ESAS: 80 });
        // Any other mock keeps the board's floor on each subject.
        answered = ['other'];
        expect((await finalize({ kind: 'custom' })).body.verdict).not.toBe('PASSED');
    });

    it('not when the sitting holds another question', async () => {
        answered = ['q1', 'other'];
        await finalize({ kind: 'assigned', assignedExamId: 'x1' });
        expect(stored()).not.toHaveProperty('assignedExamId');
    });

    it('not for an exam that isn’t there', async () => {
        prisma.assignedExam.findUnique.mockResolvedValue(null);
        await finalize({ kind: 'assigned', assignedExamId: 'gone' });
        expect(stored()).not.toHaveProperty('assignedExamId');
    });

    it('keeps the tag it already has when finalised again', async () => {
        prisma.examSession.findFirst.mockResolvedValue({ id: 's1', config: { assignedExamId: 'x1', assignedExamTitle: 'EE prelim', finalizedAt: 'then' } });
        await finalize({ kind: 'assigned', assignedExamId: 'x1' });
        expect(stored()).toMatchObject({ assignedExamId: 'x1' });
        expect(prisma.assignedExam.findUnique).not.toHaveBeenCalled();
    });
});

describe('GET /api/admin/assigned-exams/:id/results', () => {
    beforeEach(() => {
        vi.spyOn(prisma.assignedExam, 'findUnique').mockResolvedValue({ id: 'x1', title: 'EE prelim', questionIds: ['q1', 'q2', 'q3', 'q4', 'q5'], status: 'published' });
    });

    it('is for admins only', async () => {
        expect((await request(makeApp()).get('/api/admin/assigned-exams/x1/results').set(as('ana'))).status).toBe(403);
    });

    it('ranks learners by first sitting and the questions hardest first, from first sittings only', async () => {
        vi.spyOn(prisma, '$queryRaw')
            .mockResolvedValueOnce([sitting('a1', 'ana', 5, 1), sitting('b1', 'ben', 9, 2, { mode: 'BATTLE' }), sitting('a2', 'ana', 10, 3)])
            .mockResolvedValueOnce([{ questionId: 'q1', answered: 2, correct: 2 }, { questionId: 'q2', answered: 2, correct: 0 }])
            .mockResolvedValueOnce([]);
        vi.spyOn(prisma.user, 'findMany').mockResolvedValue([{ id: 'ana', displayName: 'Ana' }, { id: 'ben', displayName: null }]);
        vi.spyOn(prisma.question, 'findMany').mockResolvedValue([{ id: 'q1', text: 'Easy one' }, { id: 'q2', text: 'Hard one' }]);

        const res = await request(makeApp()).get('/api/admin/assigned-exams/x1/results').set(as('admin'));
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ takers: 2, average: 70, passed: 1 });
        expect(res.body.learners.map((l) => [l.displayName === 'Ana' ? 'Ana' : 'fallback', l.first, l.best, l.attempts, l.firstMode]))
            .toEqual([['fallback', 90, 90, 1, 'BATTLE'], ['Ana', 50, 100, 2, 'BOARD_SIM']]);
        expect(res.body.learners.map((l) => l.rank)).toEqual([1, 2]);
        expect(res.body.learners[0].firstSessionId).toBeUndefined();
        // The per-question read is over first sittings only (a1, b1), not the retake.
        const perItemSql = prisma.$queryRaw.mock.calls[1];
        expect(perItemSql.slice(1)).toContainEqual(['a1', 'b1']);
        expect(res.body.items.map((i) => [i.questionId, i.pct, i.question?.text])).toEqual([['q2', 0, 'Hard one'], ['q1', 100, 'Easy one']]);
    });

    it('names each question’s most-picked wrong choice, its place in the exam, and who hasn’t taken it', async () => {
        vi.spyOn(prisma, '$queryRaw')
            .mockResolvedValueOnce([sitting('a1', 'ana', 5, 1), sitting('b1', 'ben', 9, 2)])
            .mockResolvedValueOnce([{ questionId: 'q4', answered: 2, correct: 0 }])
            .mockResolvedValueOnce([
                { questionId: 'q4', selectedAnswer: '12 A', n: 1 },
                { questionId: 'q4', selectedAnswer: '', n: 9 },
                { questionId: 'q4', selectedAnswer: '1.2 A', n: 3 },
            ]);
        vi.spyOn(prisma.user, 'findMany')
            .mockResolvedValueOnce([{ id: 'ana', displayName: 'Ana' }, { id: 'ben', displayName: 'Ben' }])
            .mockResolvedValueOnce([{ id: 'ana', displayName: 'Ana' }, { id: 'cy', displayName: 'Cy' }, { id: 'ben', displayName: 'Ben' }]);
        vi.spyOn(prisma.question, 'findMany').mockResolvedValue([{ id: 'q4', text: 'Current?' }]);

        const res = await request(makeApp()).get('/api/admin/assigned-exams/x1/results').set(as('admin'));
        expect(res.body.items[0]).toMatchObject({ questionId: 'q4', n: 4, topWrong: { text: '1.2 A', count: 3 } });
        expect(res.body.notTaken).toEqual([{ userId: 'cy', displayName: 'Cy' }]);
        // Learners active in the last 30 days are the ones expected to take it.
        const activeQuery = prisma.user.findMany.mock.calls[1][0];
        expect(activeQuery.where.role).toBe('USER');
        expect(activeQuery.where.lastActive.gte).toBeInstanceOf(Date);
    });

    it('with no sittings yet', async () => {
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
        vi.spyOn(prisma.user, 'findMany').mockResolvedValue([{ id: 'ana', displayName: 'Ana' }]);
        const res = await request(makeApp()).get('/api/admin/assigned-exams/x1/results').set(as('admin'));
        expect(res.body).toMatchObject({ takers: 0, average: null, passed: 0, learners: [], items: [], notTaken: [{ userId: 'ana', displayName: 'Ana' }] });
    });
});

describe('GET /api/admin/assigned-exams/:id/proof', () => {
    const EXPLAIN = '**Key idea:** Ohm.\n\n**Solution:** $I = 12/10$.\n\n**Answer:** 1.2 A';
    beforeEach(() => {
        vi.spyOn(prisma.assignedExam, 'findUnique').mockResolvedValue({ id: 'x1', title: 'EE prelim', questionIds: ['q2', 'q1', 'q3'], status: 'published' });
        vi.spyOn(prisma.question, 'findMany').mockResolvedValue([
            { id: 'q1', subject: 'EE', subtopic: 'Electric Circuits 1', text: 'Current?', options: ['1.2 A', '12 A'], answer: '1.2 A', fixedExplanation: EXPLAIN, type: 'calculation' },
            { id: 'q2', subject: 'EE', subtopic: 'Electric Circuits 1', text: 'Voltage?', options: ['5 V', '6 V'], answer: '6 V', fixedExplanation: 'It is 6 V.', type: 'calculation' },
            { id: 'q3', subject: 'EE', subtopic: 'Electric Circuits 1', text: 'Power?', options: ['2 W', '3 W'], answer: '4 W', fixedExplanation: EXPLAIN, type: 'calculation' },
        ]);
    });

    it('is for admins only', async () => {
        expect((await request(makeApp()).get('/api/admin/assigned-exams/x1/proof').set(as('ana'))).status).toBe(403);
    });

    it('lists every item in exam order with what keeps it from the layout, and first-try numbers once taken', async () => {
        vi.spyOn(prisma, '$queryRaw')
            .mockResolvedValueOnce([sitting('a1', 'ana', 5, 1)])
            .mockResolvedValueOnce([{ questionId: 'q1', answered: 1, correct: 0 }])
            .mockResolvedValueOnce([{ questionId: 'q1', selectedAnswer: '12 A', n: 1 }]);
        const res = await request(makeApp()).get('/api/admin/assigned-exams/x1/proof').set(as('admin'));
        expect(res.status).toBe(200);
        expect(res.body.exam).toMatchObject({ id: 'x1', title: 'EE prelim', itemCount: 3 });
        expect(res.body.items.map((i) => [i.n, i.question.id])).toEqual([[1, 'q2'], [2, 'q1'], [3, 'q3']]);
        expect(res.body.items[0].problems).toEqual(['the explanation needs **Key idea:**, **Solution:** (or **Why:** for a conceptual item), **Answer:**']);
        expect(res.body.items[1]).toMatchObject({ problems: [], stats: { answered: 1, correct: 0, pct: 0, topWrong: { text: '12 A', count: 1 } } });
        expect(res.body.items[2].problems).toContain('the key "4 W" is none of its choices');
        expect(res.body.items[0].stats).toBeNull();
    });
});

describe('PATCH /api/admin/assigned-exams (a module’s sets together)', () => {
    it('publishes several sets in one request, for admins only', async () => {
        const spy = vi.spyOn(require('../src/services/assignedExams'), 'setStatusMany').mockResolvedValue([{ id: 'a', status: 'published' }, { id: 'b', status: 'published' }]);
        const res = await request(makeApp()).patch('/api/admin/assigned-exams').set(as('admin')).send({ ids: ['a', 'b'], status: 'published' });
        expect(res.status).toBe(200);
        expect(res.body.items).toHaveLength(2);
        expect(spy).toHaveBeenCalledWith(['a', 'b'], 'published', { quiet: false });
        expect((await request(makeApp()).patch('/api/admin/assigned-exams').set(as('ana')).send({ ids: ['a'], status: 'draft' })).status).toBe(403);
        expect((await request(makeApp()).patch('/api/admin/assigned-exams').set(as('admin')).send({ ids: [], status: 'draft' })).status).toBe(400);
    });
});
