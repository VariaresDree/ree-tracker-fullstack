import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Exams › Assigned took 6.7 seconds to open (2026-12-22): every learner, every
// time, read all 226 sets and then the 15,444 questions in them, only to name
// each set's topics. That part is the same for everyone, so it is read once and
// kept until a set or a question changes.

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (token) => ({ uid: token, email: `${token}@example.com` }) });

const prisma = require('../src/config/db');
const questionBankCache = require('../src/services/questionBankCache');
const { invalidateRole } = require('../src/middlewares/roleMiddleware');
const assignedExams = require('../src/services/assignedExams');

const exam = (id, questionIds, over = {}) => ({
    id, title: id, description: null, subject: 'EE', questionIds, timeLimitSecs: 600, publishedAt: new Date('2026-12-01T00:00:00Z'),
    opensAt: null, closesAt: null, locked: false, kind: 'exam', sectionId: null, topicId: null, sortOrder: 0, ...over,
});
let exams; let answers; let sittings; let stamp;
const sqlOf = (sql) => sql.join('?');
const topicReads = () => prisma.$queryRaw.mock.calls.filter(([sql]) => sqlOf(sql).includes('"AssignedExam"'));

beforeEach(() => {
    questionBankCache.invalidateAll();
    exams = [exam('e1', ['q1', 'q2']), exam('e2', ['q2', 'q3'])];
    answers = { ana: [{ questionId: 'q1', isCorrect: true }, { questionId: 'q2', isCorrect: false }], ben: [], old: [{ questionId: 'gone', isCorrect: true }] };
    sittings = [];
    stamp = { _count: 2, _max: { updatedAt: new Date('2026-12-01T00:00:00Z') } };
    vi.spyOn(prisma.assignedExam, 'aggregate').mockImplementation(async () => stamp);
    vi.spyOn(prisma.assignedExam, 'findMany').mockImplementation(async () => exams);
    vi.spyOn(prisma.question, 'findMany').mockRejectedValue(new Error('reads one row per question in every set'));
    vi.spyOn(prisma.questionAttempt, 'findMany').mockRejectedValue(new Error('reads one row per question in every set'));
    vi.spyOn(prisma, '$queryRaw').mockImplementation(async (sql, ...values) => {
        if (sqlOf(sql).includes('"ExamSession"')) return sittings;
        if (sqlOf(sql).includes('"AssignedExam"')) return values[0].map((setId) => ({ setId, subject: 'EE', subtopic: 'Machines', n: 2 }));
        return answers[values[0]];
    });
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('the learner’s Assigned list', () => {
    it('reads the sets and their questions once for everyone', async () => {
        await Promise.all([assignedExams.listForLearner('ana'), assignedExams.listForLearner('ben')]);
        await assignedExams.listForLearner('ana');
        expect(prisma.assignedExam.findMany).toHaveBeenCalledTimes(1);
        expect(topicReads()).toHaveLength(1);
    });

    it('still gives each learner their own answers and results', async () => {
        sittings = [{ id: 's1', userId: 'ana', score: 1, totalQuestions: 2, mode: 'BOARD_SIM', createdAt: new Date(), timeTakenSecs: 60, finalizedAt: 'x', examId: 'e1' }];
        const [ana, ben, old] = await Promise.all(['ana', 'ben', 'old'].map((u) => assignedExams.listForLearner(u)));
        expect(ana.map((e) => e.practised)).toEqual([{ answered: 2, right: 1 }, { answered: 1, right: 0 }]);
        expect(ana[0].mine).toMatchObject({ attempts: 1, best: 50 });
        expect(ben.map((e) => [e.practised, e.mine])).toEqual([[null, null], [null, null]]);
        expect(old.map((e) => e.practised)).toEqual([null, null]);
        expect(ana[0]).toMatchObject({ id: 'e1', itemCount: 2, topics: [{ subject: 'EE', topic: 'Machines', count: 2 }] });
        expect(ana[0]).not.toHaveProperty('questionIds');
    });

    it('judges open and closed at the time of asking, not when it was kept', async () => {
        vi.useFakeTimers({ now: new Date('2026-12-22T00:00:00Z'), toFake: ['Date'] });
        exams = [exam('e1', ['q1'], { closesAt: new Date('2026-12-22T00:01:00Z') })];
        expect((await assignedExams.listForLearner('ben'))[0].availability).toBe('open');
        vi.setSystemTime(new Date('2026-12-22T00:02:00Z'));
        expect((await assignedExams.listForLearner('ben'))[0].availability).toBe('closed');
        expect(prisma.assignedExam.findMany).toHaveBeenCalledTimes(1);
    });
});

describe('an admin’s change shows at once', () => {
    // A script, the browser tests or a second server: nothing tells this one to drop its list.
    it.each([
        ['added or deleted', () => { stamp = { ...stamp, _count: 1 }; }],
        ['edited', () => { stamp = { ...stamp, _max: { updatedAt: new Date('2026-12-22T00:00:00Z') } }; }],
    ])('so does a set %s straight in the database', async (_, change) => {
        expect(await assignedExams.listForLearner('ben')).toHaveLength(2);
        exams = [exams[0]];
        change();
        expect(await assignedExams.listForLearner('ben')).toHaveLength(1);
    });

    // Sets are saved one at a time, so the ones before a refusal are already changed.
    it('publishing several that stops partway still shows the ones that were saved', async () => {
        vi.spyOn(prisma.assignedExam, 'findUnique').mockResolvedValue(null);
        expect(await assignedExams.listForLearner('ben')).toHaveLength(2);
        exams = [exams[0]];
        await expect(assignedExams.setStatusMany(['e2', 'gone'], 'draft')).rejects.toMatchObject({ status: 404 });
        expect(await assignedExams.listForLearner('ben')).toHaveLength(1);
    });

    it('any change to the sets drops the kept list', async () => {
        vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: 'admin' });
        vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ role: 'ADMIN' });
        vi.spyOn(prisma.assignedExam, 'deleteMany').mockResolvedValue({ count: 1 });
        invalidateRole('admin');
        const app = express();
        app.use(express.json());
        app.use('/api/admin/assigned-exams', require('../src/routes/adminAssignedExamRoutes'));

        expect(await assignedExams.listForLearner('ben')).toHaveLength(2);
        exams = [exams[0]];
        expect(await assignedExams.listForLearner('ben')).toHaveLength(2);
        const res = await request(app).delete('/api/admin/assigned-exams/e2').set('Authorization', 'Bearer admin');
        expect(res.status).toBeLessThan(300);
        expect(await assignedExams.listForLearner('ben')).toHaveLength(1);
    });
});
