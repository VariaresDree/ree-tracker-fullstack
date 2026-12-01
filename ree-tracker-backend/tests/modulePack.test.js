import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// POST /api/admin/assigned-exams/import-pack: a handout's questions and the
// sets made from them, in one file. All or nothing; a live stem is reused.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { invalidateRole } = require('../src/middlewares/roleMiddleware');
const { invalidateTopicCache } = require('../src/services/topicResolver');
const { stemKey } = require('../src/services/questionImport');
const { answerOf } = require('../src/services/modulePack');
const routes = require('../src/routes/adminAssignedExamRoutes');

const ADMIN = 'uid-admin';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const app = () => { const a = express(); a.use(express.json()); a.use('/api/admin/assigned-exams', routes); return a; };
const send = (body, uid = ADMIN) => request(app()).post('/api/admin/assigned-exams/import-pack').set(as(uid)).send(body);

const q = (ref, over = {}) => ({ ref, text: `Find $x$ in item ${ref}.`, options: ['1', '2', '3', '4'], answer: 'C', explanation: 'It is $3$.', ...over });
const pack = (over = {}) => ({
    format: 'ree-module-pack/1', subject: 'Mathematics', topic: 'Algebra', source: 'coach-g-test', publish: true,
    questions: [q(1), q(2), q(3), q(4)],
    sets: [
        { title: 'Algebra - Test', kind: 'exam', timeLimitMins: 90, items: [1, 2] },
        { title: 'Algebra - Practice Problems', kind: 'practice-set', timeLimitMins: 10, items: [3, 4] },
    ],
    ...over,
});

let created; let live; let examCreate;
beforeEach(() => {
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: ADMIN });
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ id: where.id, role: where.id === ADMIN ? 'ADMIN' : 'USER' }));
    invalidateRole(ADMIN);
    invalidateRole('uid-user');
    vi.spyOn(prisma.topic, 'findMany').mockResolvedValue([
        { id: 't-alg', subject: 'Mathematics', name: 'Algebra', normKey: 'algebra', aliases: [], active: true },
        { id: 't-trig', subject: 'Mathematics', name: 'Trigonometry', normKey: 'trigonometry', aliases: [], active: true },
    ]);
    invalidateTopicCache();
    live = new Map();
    vi.spyOn(prisma, '$queryRaw').mockImplementation(async (strings, keys) => (
        Array.isArray(keys) ? keys.filter((k) => live.has(k)).map((k) => ({ id: live.get(k), k })) : []
    ));
    created = [];
    vi.spyOn(prisma.question, 'createMany').mockImplementation(async ({ data }) => { created.push(...data); return { count: data.length }; });
    vi.spyOn(prisma, '$transaction').mockImplementation(async (ops) => Promise.all(ops));
    vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue([]);
    // The set's questions read back as live (assignedExams.prepare checks them).
    vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => ({ id, subject: 'Mathematics' })));
    examCreate = vi.spyOn(prisma.assignedExam, 'create').mockImplementation(async ({ data }) => ({ id: `x-${data.title}`, ...data }));
    vi.spyOn(prisma.deviceToken, 'findMany').mockResolvedValue([]);
});
afterEach(() => vi.restoreAllMocks());

describe('answerOf', () => {
    it('takes the choice by its text, or by its letter', () => {
        expect(answerOf('3', ['1', '2', '3', '4'])).toBe('3');
        expect(answerOf('C', ['1', '2', '3', '4'])).toBe('3');
        expect(answerOf('c)', ['1', '2', '3', '4'])).toBe('3');
        expect(answerOf('E', ['1', '2', '3', '4'])).toBeNull();
        expect(answerOf('A', ['A', 'B'])).toBe('A');
    });
});

describe('POST /import-pack', () => {
    it('previews without writing on a dry run', async () => {
        const res = await send(pack({ dryRun: true }));
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({
            ok: true, problems: [],
            preview: { subject: 'Mathematics', topic: 'Algebra', questions: { total: 4, new: 4, reused: 0, repeats: 0 }, publish: true },
        });
        expect(res.body.preview.sets).toEqual([
            { title: 'Algebra - Test', kind: 'exam', items: 2, minutes: 90 },
            { title: 'Algebra - Practice Problems', kind: 'practice-set', items: 2, minutes: 10 },
        ]);
        expect(created).toHaveLength(0);
        expect(examCreate).not.toHaveBeenCalled();
    });

    it('adds the questions live under the topic and publishes the sets in the pack’s order', async () => {
        const res = await send(pack());
        expect(res.body).toMatchObject({ ok: true, created: 4 });
        expect(created.map((r) => [r.subject, r.subtopic, r.topicId, r.source, r.answer])).toEqual(
            Array(4).fill(['Mathematics', 'Algebra', 't-alg', 'coach-g-test', '3']),
        );
        expect(created.every((r) => r.options.includes(r.answer) && r.fixedExplanation === 'It is $3$.')).toBe(true);
        const [test, practice] = examCreate.mock.calls.map((c) => c[0].data);
        expect(test).toMatchObject({ title: 'Algebra - Test', status: 'published', kind: 'exam', timeLimitSecs: 5400 });
        expect(test.questionIds).toEqual([created[0].id, created[1].id]);
        expect(practice).toMatchObject({ kind: 'practice-set', timeLimitSecs: 600 });
        expect(res.body.sets.map((s) => [s.title, s.items])).toEqual([['Algebra - Test', 2], ['Algebra - Practice Problems', 2]]);
    });

    it('reuses a question already live, points a repeat at its first, and leaves a repeat out of one set', async () => {
        live.set(stemKey(q(2).text), 'live-2');
        const res = await send(pack({
            questions: [q(1), q(2), q(3), q(4, { text: q(1).text })],
            sets: [{ title: 'Algebra - Test', timeLimitMins: 30, items: [1, 2, 3, 4] }],
        }));
        expect(res.body).toMatchObject({ ok: true, created: 2, preview: { questions: { new: 2, reused: 1, repeats: 1 } } });
        expect(res.body.warnings).toEqual(['"Algebra - Test": item 4 repeats an earlier item, so it\'s left out once.']);
        expect(examCreate.mock.calls[0][0].data.questionIds).toEqual([created[0].id, 'live-2', created[1].id]);
    });

    it('refuses the whole pack, listing every problem, and writes nothing', async () => {
        vi.mocked(prisma.assignedExam.findMany).mockResolvedValue([{ title: 'algebra - test' }]);
        const res = await send(pack({
            questions: [q(1, { answer: 'E' }), q(2, { text: 'Costs $5.' }), q(3, { topic: 'Basket weaving' }), q(4, { options: ['1', '1', '2', '3'], answer: '2' })],
            sets: [{ title: 'Algebra - Test', timeLimitMins: 30, items: [1, 9] }],
        }));
        expect(res.status).toBe(200);
        expect(res.body.ok).toBe(false);
        expect(res.body.problems).toEqual(expect.arrayContaining([
            expect.stringMatching(/Basket weaving/),
            'Item 1: the answer "E" is none of its choices.',
            'Item 2: a $ is unmatched (write \\$ for a dollar sign).',
            'Item 4: two choices read the same.',
            expect.stringMatching(/A set named "Algebra - Test" already exists/),
            '"Algebra - Test" lists item 9, which isn\'t in the pack.',
        ]));
        expect(created).toHaveLength(0);
        expect(examCreate).not.toHaveBeenCalled();
    });

    it('turns away a malformed pack and a learner', async () => {
        expect((await send({ ...pack(), format: 'something-else' })).status).toBe(400);
        expect((await send(pack({ questions: [] }))).status).toBe(400);
        expect((await send(pack(), 'uid-user')).status).toBe(403);
    });
});

describe('scripts/check-module-pack', () => {
    const { checkPack } = require('../scripts/check-module-pack');
    it('passes a sound pack and names each problem in a broken one', () => {
        expect(checkPack(pack()).problems).toEqual([]);
        const broken = checkPack(pack({
            questions: [q(1, { answer: 'E' }), q(1), q(2, { explanation: 'Costs $5.' })],
            sets: [{ title: 'T', timeLimitMins: 5, items: [1, 1, 7] }],
        }));
        expect(broken.problems).toEqual([
            'Item 1: the answer "E" is none of its choices.',
            'Item 1 appears twice.',
            'Item 2: a $ is unmatched (write \\$ for a dollar sign).',
            '"T" lists item 1 twice.',
            '"T" lists item 7, which isn\'t in the pack.',
        ]);
        expect(checkPack({ format: 'other' }).problems.length).toBeGreaterThan(0);
    });
});
