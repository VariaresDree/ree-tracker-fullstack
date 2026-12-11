import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Learners who turned on notifications hear of an exam the first time it is
// published: not for a draft, a re-save, a locked or a closed exam, and a
// scheduled one says when it opens.

const prisma = require('../src/config/db');
const { mockPlacement } = require('./helpers/placementMocks');
const pushService = require('../src/services/pushService');
const assignedExams = require('../src/services/assignedExams');

const ids = ['q1', 'q2', 'q3', 'q4', 'q5'];
const input = (over = {}) => ({ title: 'EE prelim', description: null, questionIds: ids, timeLimitSecs: 1800, status: 'published', opensAt: null, closesAt: null, ...over });
const flush = () => new Promise((r) => setTimeout(r, 0));

let send;
beforeEach(() => {
    mockPlacement(prisma, vi);
    vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => ({ id, subject: 'EE' })));
    vi.spyOn(prisma.assignedExam, 'create').mockImplementation(async ({ data }) => ({ id: 'x1', locked: false, ...data }));
    vi.spyOn(prisma.assignedExam, 'update').mockImplementation(async ({ data }) => ({ id: 'x1', locked: false, ...data }));
    vi.spyOn(prisma.deviceToken, 'findMany').mockResolvedValue([{ userId: 'ana' }, { userId: 'ben' }]);
    send = vi.spyOn(pushService, 'sendToUser').mockResolvedValue({ sent: 1 });
});

afterEach(() => vi.restoreAllMocks());

describe('announcing an assigned exam', () => {
    it('tells each learner with notifications on, once, when it is first published', async () => {
        await assignedExams.create(input(), 'admin');
        await flush();
        expect(prisma.deviceToken.findMany.mock.calls[0][0].where).toEqual({ user: { role: 'USER' } });
        expect(send.mock.calls.map((c) => c[0])).toEqual(['ana', 'ben']);
        expect(send.mock.calls[0][1]).toEqual({
            title: 'New exam from your reviewer',
            body: 'EE prelim · 5 items. Take it on Exams › Assigned.',
            data: { route: '/exams?tab=assigned' },
        });
    });

    it('says nothing for a draft, or for a re-save of one already published', async () => {
        await assignedExams.create(input({ status: 'draft' }), 'admin');
        vi.spyOn(prisma.assignedExam, 'findUnique').mockResolvedValue({ publishedAt: new Date('2026-11-24T00:00:00Z') });
        await assignedExams.update('x1', input());
        await flush();
        expect(send).not.toHaveBeenCalled();
    });

    it('tells them when a draft is published later', async () => {
        vi.spyOn(prisma.assignedExam, 'findUnique').mockResolvedValue({ publishedAt: null });
        await assignedExams.update('x1', input());
        await flush();
        expect(send).toHaveBeenCalledTimes(2);
    });

    it('a scheduled exam says when it opens, in Philippine time', async () => {
        await assignedExams.create(input({ opensAt: new Date('2099-11-28T00:00:00Z') }), 'admin');
        await flush();
        expect(send.mock.calls[0][1].body).toBe('EE prelim · 5 items. Opens Sat, Nov 28, 8:00 AM.');
    });

    it('a closed exam says nothing', async () => {
        await assignedExams.create(input({ closesAt: new Date('2000-01-01T00:00:00Z') }), 'admin');
        await flush();
        expect(send).not.toHaveBeenCalled();
    });

    it('a failed lookup never fails the save', async () => {
        prisma.deviceToken.findMany.mockRejectedValue(new Error('db down'));
        await expect(assignedExams.create(input(), 'admin')).resolves.toMatchObject({ id: 'x1' });
        await flush();
    });
});

describe('a push names the set\'s section', () => {
    const { SECTIONS } = require('./helpers/placementMocks');
    beforeEach(() => {
        // The saved row comes back with its section, as LIST_SELECT reads it.
        prisma.assignedExam.create.mockImplementation(async ({ data }) => ({
            id: 'x1', locked: false, ...data, section: SECTIONS.find((x) => x.id === data.sectionId) ?? null,
        }));
    });

    it('as the title suggests it, or as the admin picked it', async () => {
        await assignedExams.create(input({ title: 'EE Preboard 1 (EE) CG2026A' }), 'admin');
        await assignedExams.create(input({ sectionId: 'weekly-exam' }), 'admin');
        await flush();
        expect(send.mock.calls[0][1].title).toBe('Preboard: a new set from your reviewer');
        expect(send.mock.calls[2][1].title).toBe('Weekly Exam: a new set from your reviewer');
    });

    it('with no section, says the kind', async () => {
        await assignedExams.create(input({ sectionId: null, kind: 'quiz' }), 'admin');
        await flush();
        expect(send.mock.calls[0][1].title).toBe('New quiz from your reviewer');
    });
});

describe('announcing several sets at once (a module pack)', () => {
    const exam = (title, over = {}) => ({ id: title, title, kind: 'exam', questionIds: ids, locked: false, opensAt: null, closesAt: null, ...over });

    it('sends each learner one push naming the sets', async () => {
        await assignedExams.announceMany([exam('Calculus 1 - Test'), exam('Calculus 1 - Practice Problems', { kind: 'practice-set' })]);
        expect(send.mock.calls.map((c) => c[0])).toEqual(['ana', 'ben']);
        expect(send.mock.calls[0][1]).toEqual({
            title: 'New sets from your reviewer',
            body: '2 sets: Calculus 1 - Test · Calculus 1 - Practice Problems. Take them on Exams › Assigned.',
            data: { route: '/exams?tab=assigned' },
        });
    });

    it('names three and counts the rest', async () => {
        await assignedExams.announceMany(['A', 'B', 'C', 'D', 'E'].map((t) => exam(t)));
        expect(send.mock.calls[0][1].body).toBe('5 sets: A · B · C and 2 more. Take them on Exams › Assigned.');
    });

    it('one set reads as a single announcement; locked and closed ones are left out', async () => {
        await assignedExams.announceMany([exam('Only'), exam('Shut', { locked: true }), exam('Gone', { closesAt: new Date('2000-01-01T00:00:00Z') })]);
        expect(send.mock.calls[0][1]).toMatchObject({ title: 'New exam from your reviewer', body: 'Only · 5 items. Take it on Exams › Assigned.' });
    });

    it('nothing to start, nothing sent', async () => {
        await assignedExams.announceMany([exam('Shut', { locked: true })]);
        await assignedExams.announceMany([]);
        expect(prisma.deviceToken.findMany).not.toHaveBeenCalled();
    });
});

describe('publishing a module’s sets together', () => {
    it('saves each quietly and tells each learner once, naming only the sets published for the first time', async () => {
        const rows = {
            a: { id: 'a', title: 'Calc - Test', kind: 'exam', questionIds: ids, status: 'draft', publishedAt: null, locked: false, timeLimitSecs: 60 },
            b: { id: 'b', title: 'Calc - Practice', kind: 'practice-set', questionIds: ids, status: 'draft', publishedAt: null, locked: false, timeLimitSecs: 60 },
            c: { id: 'c', title: 'Calc - Quiz', kind: 'quiz', questionIds: ids, status: 'draft', publishedAt: new Date('2026-11-01T00:00:00Z'), locked: false, timeLimitSecs: 60 },
        };
        vi.spyOn(prisma.assignedExam, 'findUnique').mockImplementation(async ({ where }) => rows[where.id]);
        vi.mocked(prisma.assignedExam.update).mockImplementation(async ({ where, data }) => ({ ...rows[where.id], ...data }));
        const saved = await assignedExams.setStatusMany(['a', 'b', 'c'], 'published');
        await flush();
        expect(saved.map((e) => [e.id, e.status])).toEqual([['a', 'published'], ['b', 'published'], ['c', 'published']]);
        expect(send).toHaveBeenCalledTimes(2);
        expect(send.mock.calls[0][1].body).toBe('2 sets: Calc - Test · Calc - Practice. Take them on Exams › Assigned.');
    });
});
