import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Admin › Assigned exams › Sections: added, renamed, re-ordered and deleted
// by an admin; a section's mode re-sorts its sets' stored kind.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { SECTIONS } = require('./helpers/placementMocks');
const routes = require('../src/routes/adminExamSectionRoutes');
const { sectionKey, sectionForTitle, kindForSection, homeTopic, titlePrefix } = require('../src/services/examPlacement');
const { examSectionCreateSchema } = require('../src/schemas/examSectionSchemas');

const URL = '/api/admin/exam-sections';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const app = () => { const a = express(); a.use(express.json()); a.use(URL, routes); return a; };

describe('examPlacement', () => {
    it('reads a section off a set’s title, and its kind as a fallback', () => {
        expect(sectionForTitle('Algebra - Topic Check (MATH)')).toBe('topic-check');
        expect(sectionForTitle('EE Preboard 1 (EE) CG2026A')).toBe('preboard');
        expect(sectionForTitle('Week 3 Exam')).toBe('weekly-exam');
        expect(sectionForTitle('EE Weekly Exam 2')).toBe('weekly-exam');
        expect(sectionForTitle('Power Refresher')).toBe('refresher');
        expect(sectionForTitle('Fault Analysis - Practice Problems (EE) CG2026A')).toBe('practice-problems');
        expect(sectionForTitle('Engineering Economy - Terms (ESAS) CG2026A')).toBe('practice-problems');
        expect(sectionForTitle('Drill', 'practice-set')).toBe('practice-problems');
        expect(sectionForTitle('D2026F Quiz No.1')).toBe('quizzes');
        expect(sectionForTitle('Anything', 'quiz')).toBe('quizzes');
        expect(sectionForTitle('Fault Analysis - Test (EE) CG2026A')).toBe('test-or-evaluation');
        expect(sectionForTitle('P2026L Math 01 Evaluation Exam')).toBe('test-or-evaluation');
    });

    it('keeps the stored kind in step with the section', () => {
        const by = (id) => SECTIONS.find((s) => s.id === id);
        expect(kindForSection(by('practice-problems'))).toBe('practice-set');
        expect(kindForSection(by('quizzes'))).toBe('quiz');
        expect(kindForSection(by('preboard'))).toBe('exam');
        expect(kindForSection({ id: 'x', mode: 'practice' })).toBe('practice-set');
        expect(kindForSection(null)).toBeNull();
    });

    it('a set’s home topic is the one 70% of its items share, or any top one for a pooled handout', () => {
        expect(homeTopic(new Map([['a', 7], ['b', 3]]))).toBe('a');
        expect(homeTopic(new Map([['a', 6], ['b', 4]]))).toBeNull();
        expect(homeTopic(new Map([['a', 6], ['b', 4]]), { pooled: true })).toBe('a');
        expect(homeTopic(new Map())).toBeNull();
    });

    it('normalises a name for clashes, and reads a handout name off a title', () => {
        expect(sectionKey('  Weekly   EXAM ')).toBe('weekly exam');
        expect(titlePrefix('Fault Analysis - Test (EE) CG2026A')).toBe('fault analysis');
        expect(titlePrefix('D2026F Quiz No.1')).toBeNull();
    });

    it('a new section needs a name and starts timed', () => {
        expect(examSectionCreateSchema.safeParse({ name: ' ' }).success).toBe(false);
        expect(examSectionCreateSchema.parse({ name: 'Mock Board' }).mode).toBe('timed');
        expect(examSectionCreateSchema.safeParse({ name: 'X', mode: 'fast' }).success).toBe(false);
    });
});

describe('the sections routes', () => {
    let rows;
    beforeEach(() => {
        verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
        const role = (id) => ({ id, role: id === 'admin' ? 'ADMIN' : 'USER' });
        vi.spyOn(prisma.user, 'upsert').mockImplementation(async ({ where }) => role(where.id));
        vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => role(where.id));
        rows = SECTIONS.map((s) => ({ ...s }));
        vi.spyOn(prisma.examSection, 'findMany').mockImplementation(async ({ select } = {}) => (
            [...rows].sort((a, b) => a.sortOrder - b.sortOrder).map((s) => (select?._count ? { ...s, _count: { exams: s.id === 'quizzes' ? 2 : 0 } } : s))
        ));
        vi.spyOn(prisma.examSection, 'findUnique').mockImplementation(async ({ where }) => (
            rows.find((s) => (where.id ? s.id === where.id : s.normKey === where.normKey)) ?? null
        ));
        vi.spyOn(prisma.examSection, 'aggregate').mockImplementation(async () => ({ _max: { sortOrder: Math.max(...rows.map((s) => s.sortOrder)) } }));
        vi.spyOn(prisma.examSection, 'create').mockImplementation(async ({ data }) => { const s = { id: 'new', ...data }; rows.push(s); return s; });
        vi.spyOn(prisma.examSection, 'update').mockImplementation(async ({ where, data }) => Object.assign(rows.find((s) => s.id === where.id), data));
        vi.spyOn(prisma.examSection, 'delete').mockImplementation(async ({ where }) => { rows = rows.filter((s) => s.id !== where.id); });
        vi.spyOn(prisma.assignedExam, 'count').mockImplementation(async ({ where }) => (where.sectionId === 'quizzes' ? 2 : 0));
        vi.spyOn(prisma.assignedExam, 'updateMany').mockResolvedValue({ count: 2 });
        vi.spyOn(prisma, '$transaction').mockImplementation(async (arg) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg)));
    });

    afterEach(() => vi.restoreAllMocks());

    it('are for admins only', async () => {
        expect((await request(app()).get(URL)).status).toBe(401);
        expect((await request(app()).get(URL).set(as('learner'))).status).toBe(403);
        expect((await request(app()).post(URL).set(as('learner')).send({ name: 'X' })).status).toBe(403);
        expect((await request(app()).delete(`${URL}/quizzes`).set(as('learner'))).status).toBe(403);
        expect(prisma.examSection.create).not.toHaveBeenCalled();
        expect(prisma.examSection.delete).not.toHaveBeenCalled();
    });

    it('lists the sections in order, each with how many sets it holds', async () => {
        const res = await request(app()).get(URL).set(as('admin'));
        expect(res.status).toBe(200);
        expect(res.body.items.map((s) => s.name)).toEqual(['Preboard', 'Weekly Exam', 'Refresher', 'Test or Evaluation', 'Practice Problems', 'Quizzes', 'Topic Check']);
        expect(res.body.items.find((s) => s.id === 'quizzes')).toMatchObject({ sets: 2, mode: 'timed' });
    });

    it('adds a section at the end, and refuses a name already used', async () => {
        const res = await request(app()).post(URL).set(as('admin')).send({ name: '  Mock   Board ', mode: 'practice' });
        expect(res.status).toBe(201);
        expect(prisma.examSection.create.mock.calls[0][0].data).toEqual({ name: 'Mock Board', normKey: 'mock board', mode: 'practice', sortOrder: 7 });
        const clash = await request(app()).post(URL).set(as('admin')).send({ name: 'weekly exam' });
        expect(clash.status).toBe(409);
        expect(clash.body.error).toMatch(/already has that name/);
    });

    it('renames a section; changing its mode re-sorts its sets’ kind', async () => {
        await request(app()).patch(`${URL}/refresher`).set(as('admin')).send({ name: 'Final Refresher' });
        expect(prisma.assignedExam.updateMany).not.toHaveBeenCalled();
        const res = await request(app()).patch(`${URL}/quizzes`).set(as('admin')).send({ mode: 'practice' });
        expect(res.status).toBe(200);
        expect(prisma.assignedExam.updateMany).toHaveBeenCalledWith({ where: { sectionId: 'quizzes' }, data: { kind: 'practice-set' } });
        expect((await request(app()).patch(`${URL}/refresher`).set(as('admin')).send({ name: 'Preboard' })).status).toBe(409);
        expect((await request(app()).patch(`${URL}/gone`).set(as('admin')).send({ name: 'X' })).status).toBe(404);
    });

    it('re-orders every section, refusing a list that is out of date', async () => {
        const ids = SECTIONS.map((s) => s.id).reverse();
        const res = await request(app()).put(`${URL}/order`).set(as('admin')).send({ ids });
        expect(res.status).toBe(200);
        expect(res.body.items.map((s) => s.id)).toEqual(ids);
        const stale = await request(app()).put(`${URL}/order`).set(as('admin')).send({ ids: ids.slice(1) });
        expect(stale.status).toBe(409);
        expect((await request(app()).put(`${URL}/order`).set(as('admin')).send({ ids: [...ids.slice(1), ids[1]] })).status).toBe(409);
    });

    it('deletes an empty section; one holding sets only once they move', async () => {
        expect((await request(app()).delete(`${URL}/refresher`).set(as('admin'))).body).toEqual({ moved: 0 });
        expect(prisma.assignedExam.updateMany).not.toHaveBeenCalled();

        const held = await request(app()).delete(`${URL}/quizzes`).set(as('admin'));
        expect(held.status).toBe(409);
        expect(held.body.error).toBe('It holds 2 sets. Pick a section to move them to first.');
        expect((await request(app()).delete(`${URL}/quizzes?moveTo=quizzes`).set(as('admin'))).status).toBe(422);
        expect((await request(app()).delete(`${URL}/quizzes?moveTo=gone`).set(as('admin'))).status).toBe(404);
        expect(rows.some((s) => s.id === 'quizzes')).toBe(true);

        const moved = await request(app()).delete(`${URL}/quizzes?moveTo=practice-problems`).set(as('admin'));
        expect(moved.body).toEqual({ moved: 2 });
        expect(prisma.assignedExam.updateMany).toHaveBeenCalledWith({ where: { sectionId: 'quizzes' }, data: { sectionId: 'practice-problems', kind: 'practice-set' } });
        expect(rows.some((s) => s.id === 'quizzes')).toBe(false);
    });
});
