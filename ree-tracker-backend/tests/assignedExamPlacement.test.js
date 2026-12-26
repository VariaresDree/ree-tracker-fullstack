import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Where a set sits: its section and syllabus topic (null: the whole subject),
// suggested for a new set, kept through saves, and arranged by the admin.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { mockPlacement } = require('./helpers/placementMocks');
const adminRoutes = require('../src/routes/adminAssignedExamRoutes');
const learnerRoutes = require('../src/routes/assignedExamRoutes');
const { assignedExamArrangeSchema } = require('../src/schemas/assignedExamSchemas');

const URL = '/api/admin/assigned-exams';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const ids = (n, prefix = 'q') => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const body = (over = {}) => ({ title: 'Fault Analysis - Test (EE) CG2024A', questionIds: ids(10), timeLimitSecs: 1800, ...over });
const TOPICS = [
    { id: 't-psa', subject: 'EE', name: 'Power System Analysis', sortOrder: 17, active: true },
    { id: 't-prot', subject: 'EE', name: 'Power System Protection', sortOrder: 18, active: true },
    { id: 't-alg', subject: 'Math', name: 'Algebra', sortOrder: 1, active: true },
    { id: 't-old', subject: 'EE', name: 'Retired', sortOrder: 99, active: false },
];

let app; let exam; let psaShare;
beforeEach(() => {
    mockPlacement(prisma, vi);
    vi.spyOn(prisma.topic, 'findMany').mockImplementation(async ({ where } = {}) => TOPICS.filter((t) => !where?.active || t.active));
    app = express();
    app.use(express.json());
    app.use(URL, adminRoutes);
    app.use('/api/assigned-exams', learnerRoutes);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    const role = (id) => ({ id, role: id === 'admin' ? 'ADMIN' : 'USER' });
    vi.spyOn(prisma.user, 'upsert').mockImplementation(async ({ where }) => role(where.id));
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => role(where.id));
    vi.spyOn(prisma.deviceToken, 'findMany').mockResolvedValue([]);
    // q1…q10 are EE: the first `psaShare` in Power System Analysis, the rest in Protection.
    psaShare = 7;
    vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => ({
        id, subject: id.startsWith('m') ? 'Math' : 'EE', topicId: id.startsWith('m') ? 't-alg' : Number(id.slice(1)) <= psaShare ? 't-psa' : 't-prot',
    })));
    exam = {};
    for (const fn of ['findMany', 'findUnique', 'create', 'update']) exam[fn] = vi.spyOn(prisma.assignedExam, fn);
    exam.create.mockImplementation(async ({ data }) => ({ id: 'x1', ...data }));
    exam.update.mockImplementation(async ({ where, data }) => ({ id: where.id, ...data }));
    vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
    vi.spyOn(prisma, '$transaction').mockImplementation(async (arg) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg)));
});

afterEach(() => vi.restoreAllMocks());

const post = (over) => request(app).post(URL).set(as('admin')).send(body(over));

describe('a new set', () => {
    it('takes its section from its title and its topic from the 70% its items share', async () => {
        await post({ title: 'Fault Analysis - Practice Problems (EE) CG2024A' });
        expect(exam.create.mock.calls[0][0].data).toMatchObject({ sectionId: 'practice-problems', kind: 'practice-set', topicId: 't-psa', sortOrder: 0 });
    });

    it('with no topic at 70%, belongs to the whole subject', async () => {
        psaShare = 6;
        await post({ title: 'EE Preboard 1 (EE) CG2024A' });
        expect(exam.create.mock.calls[0][0].data).toMatchObject({ sectionId: 'preboard', kind: 'exam', topicId: null });
    });

    it('goes where the admin puts it, its kind following the section', async () => {
        await post({ sectionId: 'quizzes', topicId: 't-prot', sortOrder: 4 });
        expect(exam.create.mock.calls[0][0].data).toMatchObject({ sectionId: 'quizzes', kind: 'quiz', topicId: 't-prot', sortOrder: 4 });
        await post({ sectionId: null, topicId: null, kind: 'practice-set' });
        expect(exam.create.mock.calls[1][0].data).toMatchObject({ sectionId: null, kind: 'practice-set', topicId: null });
    });

    it('refuses a section or a topic that isn’t there, or a topic of another subject', async () => {
        const gone = await post({ sectionId: 'gone' });
        expect(gone.status).toBe(422);
        expect(gone.body.error).toMatch(/section isn’t there/);
        expect((await post({ topicId: 't-old' })).body.error).toMatch(/isn’t in the syllabus/);
        const other = await post({ topicId: 't-alg' });
        expect(other.status).toBe(422);
        expect(other.body.error).toBe('Algebra is under Mathematics; most of this set\'s questions are EE.');
        expect(exam.create).not.toHaveBeenCalled();
        // A paper across subjects can sit under any topic.
        expect((await post({ questionIds: [...ids(5), ...ids(5, 'm')], topicId: 't-alg' })).status).toBe(201);
    });
});

describe('saving a set again', () => {
    it('keeps its place unless the admin changes it; null clears it', async () => {
        exam.findUnique.mockResolvedValue({ publishedAt: null, sectionId: 'refresher', topicId: 't-prot', sortOrder: 2, kind: 'exam' });
        await request(app).put(`${URL}/x1`).set(as('admin')).send(body());
        expect(exam.update.mock.calls[0][0].data).toMatchObject({ sectionId: 'refresher', topicId: 't-prot', sortOrder: 2, kind: 'exam' });
        await request(app).put(`${URL}/x1`).set(as('admin')).send(body({ sectionId: 'practice-problems', topicId: null }));
        expect(exam.update.mock.calls[1][0].data).toMatchObject({ sectionId: 'practice-problems', topicId: null, sortOrder: 2, kind: 'practice-set' });
    });
});

describe('PATCH /arrange', () => {
    const arrange = (payload, uid = 'admin') => request(app).patch(`${URL}/arrange`).set(as(uid)).send(payload);
    beforeEach(() => {
        exam.findMany.mockImplementation(async ({ where }) => where.id.in.filter((id) => !id.startsWith('gone')).map((id) => ({ id, subject: id.startsWith('m') ? 'Mathematics' : 'EE' })));
    });

    it('is for admins only', async () => {
        expect((await arrange({ ids: ['a'] }, 'learner')).status).toBe(403);
        expect(exam.update).not.toHaveBeenCalled();
    });

    it('stores each set’s place in the order given, in one transaction', async () => {
        const res = await arrange({ ids: ['c', 'a', 'b'] });
        expect(res.status).toBe(200);
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
        expect(exam.update.mock.calls.map((c) => [c[0].where.id, c[0].data])).toEqual([
            ['c', { sortOrder: 0 }], ['a', { sortOrder: 1 }], ['b', { sortOrder: 2 }],
        ]);
    });

    it('moves them to a section (their kind with it) and a topic', async () => {
        await arrange({ ids: ['a', 'b'], sectionId: 'practice-problems', topicId: 't-psa' });
        expect(exam.update.mock.calls[0][0].data).toEqual({ sortOrder: 0, sectionId: 'practice-problems', kind: 'practice-set', topicId: 't-psa' });
        await arrange({ ids: ['a'], sectionId: null, topicId: null });
        expect(exam.update.mock.calls[2][0].data).toEqual({ sortOrder: 0, sectionId: null, topicId: null });
    });

    it('a move can leave each set’s place as it was', async () => {
        await arrange({ ids: ['a', 'b'], topicId: null, keepOrder: true });
        expect(exam.update.mock.calls.map((c) => c[0].data)).toEqual([{ topicId: null }, { topicId: null }]);
    });

    it('refuses a set that is gone, a section that isn’t there, or a topic of another subject, writing nothing', async () => {
        expect((await arrange({ ids: ['a', 'gone1'] })).status).toBe(404);
        expect((await arrange({ ids: ['a'], sectionId: 'gone' })).status).toBe(422);
        const mixed = await arrange({ ids: ['a', 'm1'], topicId: 't-psa' });
        expect(mixed.status).toBe(422);
        expect(mixed.body.error).toMatch(/Power System Analysis is under EE; most of this set's questions are Mathematics/);
        expect(exam.update).not.toHaveBeenCalled();
    });

    it('takes each set once, at most 1,000', () => {
        expect(assignedExamArrangeSchema.safeParse({ ids: [] }).success).toBe(false);
        expect(assignedExamArrangeSchema.safeParse({ ids: ['a', 'a'] }).success).toBe(false);
        expect(assignedExamArrangeSchema.safeParse({ ids: ids(1001) }).success).toBe(false);
        expect(assignedExamArrangeSchema.safeParse({ ids: ['a'], kind: 'quiz' }).success).toBe(false);
    });
});

describe('both lists', () => {
    it('come with the sections in order and the active syllabus, each subject spelled one way', async () => {
        vi.spyOn(prisma.assignedExam, 'aggregate').mockResolvedValue({ _count: 0, _max: { updatedAt: null } });
        exam.findMany.mockResolvedValue([]);
        for (const url of [URL, '/api/assigned-exams']) {
            const res = await request(app).get(url).set(as(url === URL ? 'admin' : 'learner'));
            expect(res.status).toBe(200);
            expect(res.body.sections.map((s) => s.id)).toEqual(['preboard', 'weekly-exam', 'refresher', 'test-or-evaluation', 'practice-problems', 'quizzes', 'topic-check']);
            expect(res.body.syllabus).toHaveLength(3);
        }
        const ctx = await request(app).get(`${URL}/context`).set(as('admin'));
        expect(Object.keys(ctx.body)).toEqual(['sections', 'syllabus']);
        expect((await request(app).get(`${URL}/context`).set(as('learner'))).status).toBe(403);
        for (const url of [URL]) {
            const res = await request(app).get(url).set(as('admin'));
            expect(res.body.syllabus).toEqual([
                { id: 't-psa', subject: 'EE', name: 'Power System Analysis', sortOrder: 17, active: true },
                { id: 't-prot', subject: 'EE', name: 'Power System Protection', sortOrder: 18, active: true },
                { id: 't-alg', subject: 'Mathematics', name: 'Algebra', sortOrder: 1, active: true },
            ]);
        }
    });
});
