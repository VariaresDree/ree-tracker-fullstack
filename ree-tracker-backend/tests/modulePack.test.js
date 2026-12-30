import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// POST /api/admin/assigned-exams/import-pack: a handout's questions and the
// sets made from them, in one file. All or nothing; a live stem is reused.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { mockPlacement } = require('./helpers/placementMocks');
const { invalidateRole } = require('../src/middlewares/roleMiddleware');
const { invalidateTopicCache } = require('../src/services/topicResolver');
const { stemKey } = require('../src/services/questionImport');
const { answerOf } = require('../src/services/modulePack');
const { explanationProblems } = require('../src/schemas/modulePackSchemas');
const routes = require('../src/routes/adminAssignedExamRoutes');

const ADMIN = 'uid-admin';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const app = () => { const a = express(); a.use(express.json()); a.use('/api/admin/assigned-exams', routes); return a; };
const send = (body, uid = ADMIN) => request(app()).post('/api/admin/assigned-exams/import-pack').set(as(uid)).send(body);

// The app's layout (aiPrompts EXPLANATION_RULES): Key idea, the worked part, an Answer line.
const EXPLAIN = '**Key idea:** Read it off.\n\n**Solution:** It is $3$.\n\n**Answer:** 3';
const q = (ref, over = {}) => ({ ref, text: `Find $x$ in item ${ref}.`, options: ['1', '2', '3', '4'], answer: 'C', explanation: EXPLAIN, ...over });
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
    mockPlacement(prisma, vi);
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
        Array.isArray(keys) ? keys.flatMap((k) => [live.get(k) ?? []].flat().map((id) => ({ id, k }))) : []
    ));
    created = [];
    vi.spyOn(prisma.question, 'createMany').mockImplementation(async ({ data }) => { created.push(...data); return { count: data.length }; });
    // An interactive transaction runs its function on the client; a batch runs its operations.
    vi.spyOn(prisma, '$transaction').mockImplementation(async (arg) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg)));
    vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue([]);
    // The set's questions read back as live (assignedExams.prepare checks them).
    // A live question reads back with q()'s choices and key unless a test says otherwise.
    vi.spyOn(prisma.question, 'findMany').mockImplementation(async ({ where }) => where.id.in.map((id) => ({ id, subject: 'Mathematics', options: ['1', '2', '3', '4'], answer: '3' })));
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

    it('settles a choice that is itself a letter by the Answer line (2026-12-23: a key went live as "C" for 2C/3)', () => {
        const says = (key) => `**Key idea:** A.\n\n**Why:** B.\n\n**Answer:** ${key}`;
        expect(answerOf('C', ['C', '3C/2', '2C/3', '2C'], says('$\\dfrac{2C}{3}$'))).toBe('2C/3');
        expect(answerOf('C', ['C', '3C/2', '2C/3', '2C'], says('C'))).toBe('C');
        expect(answerOf('A', ['D', 'C', 'B', 'A'], says('A'))).toBe('A');
        expect(answerOf('A', ['D', 'C', 'B', 'A'], says('D'))).toBe('D');
        expect(answerOf('C', ['C', '3C/2', '2C/3', '2C'])).toBe('C');
    });
});

describe('explanationProblems', () => {
    it(`asks for the app's layout and an Answer line that gives the key`, () => {
        expect(explanationProblems(EXPLAIN, '3')).toEqual([]);
        expect(explanationProblems('**Key idea:** A.\n\n**Why:** Because.\n\n**Answer:** zero', 'zero')).toEqual([]);
        expect(explanationProblems('It is $3$.', '3')).toEqual(['the explanation needs **Key idea:**, **Solution:** (or **Why:** for a conceptual item), **Answer:**']);
        expect(explanationProblems(EXPLAIN.replace('**Answer:** 3', '**Answer:** 13'), '3')).toEqual([`the explanation's **Answer:** line doesn't give the key "3"`]);
        // Labels written on one line still count, as the app shows them.
        expect(explanationProblems('Key idea: A. Solution: 1) x 2) y Answer: $\\frac{8}{3}$ units', '8/3 units')).toEqual([]);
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
            { title: 'Algebra - Test', kind: 'exam', items: 2, minutes: 90, section: 'Test or Evaluation', topic: 'Algebra' },
            { title: 'Algebra - Practice Problems', kind: 'practice-set', items: 2, minutes: 10, section: 'Practice Problems', topic: 'Algebra' },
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
        expect(created.every((r) => r.options.includes(r.answer) && r.fixedExplanation === EXPLAIN)).toBe(true);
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

    it('keeps every question that shares its text with another but not its choices', async () => {
        const text = 'Which of the following statements is FALSE?';
        const res = await send(pack({
            questions: [q(1, { text }), q(2, { text, options: ['5', '6', '3', '7'] }), q(3, { text, options: ['4', '3', '2', '1'], answer: '3' })],
            sets: [{ title: 'ESAS Weekly Exam 3', timeLimitMins: 30, items: [1, 2, 3] }],
        }));
        expect(res.body.preview.sets[0]).toMatchObject({ items: 2, listed: 3 });
        // Item 3 is item 1 with its choices in another order: the one real repeat.
        expect(res.body).toMatchObject({ ok: true, created: 2, preview: { questions: { new: 2, repeats: 1 } } });
        expect(res.body.warnings).toEqual(['"ESAS Weekly Exam 3": item 3 repeats an earlier item, so it\'s left out once.']);
        expect(examCreate.mock.calls[0][0].data.questionIds).toEqual([created[0].id, created[1].id]);
    });

    it('refuses the whole pack, listing every problem, and writes nothing', async () => {
        vi.mocked(prisma.assignedExam.findMany).mockResolvedValue([{ title: 'algebra - test' }]);
        const res = await send(pack({
            questions: [q(1, { answer: 'E' }), q(2, { text: 'Costs $5.' }), q(3, { topic: 'Basket weaving' }), q(4, { options: ['1', '1', '2', '3'], answer: '2' }), q(5, { text: 'In Prob. 23, what is the current?' }), q(6, { explanation: '**Key idea:** Add.\n\n**Solution:** It is 3, but the nearest standard choice is 4.\n\n**Answer:** 4' })],
            sets: [{ title: 'Algebra - Test', timeLimitMins: 30, items: [1, 9] }],
        }));
        expect(res.status).toBe(200);
        expect(res.body.ok).toBe(false);
        expect(res.body.problems).toEqual(expect.arrayContaining([
            expect.stringMatching(/Basket weaving/),
            'Item 1: the answer "E" is none of its choices.',
            'Item 2: a $ is unmatched (write \\$ for a dollar sign).',
            'Item 4: two choices read the same.',
            expect.stringMatching(/^Item 6: its explanation says its numbers or choices don't fit \("[^"]*nearest standard choice/),
            expect.stringMatching(/^Item 5 leans on something a learner can't see \("In Prob\. 23"\)/),
            expect.stringMatching(/A set named "Algebra - Test" already exists/),
            '"Algebra - Test" lists item 9, which isn\'t in the pack.',
        ]));
        expect(created).toHaveLength(0);
        expect(examCreate).not.toHaveBeenCalled();
    });

    it('refuses an explanation that works out another option', async () => {
        const res = await send(pack({ questions: [q(1), q(2, { explanation: EXPLAIN.replace('**Answer:** 3', '**Answer:** 2') }), q(3), q(4)] }));
        expect(res.body.ok).toBe(false);
        expect(res.body.problems).toEqual([`Item 2: the explanation's **Answer:** line doesn't give the key "3".`]);
        expect(created).toHaveLength(0);
    });

    describe('a live question with the same text but other choices', () => {
        const liveRow = (row) => vi.mocked(prisma.question.findMany).mockImplementation(async ({ where, select }) => (
            select?.options ? [{ id: 'old-copy', ...row }].filter((r) => where.id.in.includes(r.id)) : where.id.in.map((id) => ({ id, subject: 'Mathematics' }))
        ));

        it('is reused when only spacing and math markers differ', async () => {
            live.set(stemKey(q(1).text), 'old-copy');
            liveRow({ options: ['\\(1\\)', '$2$', ' 3 ', '4'], answer: '$3$' });
            const res = await send(pack({ questions: [q(1)], sets: [], dryRun: true }));
            expect(res.body).toMatchObject({ ok: true, warnings: [], preview: { questions: { new: 0, reused: 1 } } });
        });

        it('is reused when the key is the same, with a note that its wrong choices differ', async () => {
            live.set(stemKey(q(1).text), 'old-copy');
            const row = { options: ['1', '2', '3', '5'], answer: '3' };
            liveRow(row);
            vi.mocked(prisma.$queryRaw).mockImplementation(async (strings, keys) => (strings.join('').includes('"near"')
                ? [{ id: 'old-copy', subject: 'Mathematics', text: q(1).text, ...row }]
                : [].concat(keys ?? []).flatMap((k) => (live.has(k) ? [{ id: live.get(k), k }] : []))));
            const res = await send(pack({ questions: [q(1), q(2)], sets: [{ title: 'S', timeLimitMins: 5, items: [1, 2] }] }));
            expect(res.body).toMatchObject({ ok: true, created: 1, preview: { questions: { new: 1, reused: 1 } } });
            expect(res.body.warnings).toEqual([`Item 1: the bank asks this with other wrong choices, so that question is used: "${q(1).text}"`]);
            expect(examCreate.mock.calls[0][0].data.questionIds).toEqual(['old-copy', created[0].id]);
        });

        it('is found among several copies of the same text', async () => {
            live.set(stemKey(q(1).text), ['old-copy', 'exact']);
            vi.mocked(prisma.question.findMany).mockImplementation(async ({ where, select }) => where.id.in.map((id) => (
                select?.options ? { id, options: id === 'exact' ? ['4', '3', '2', '1'] : ['7', '8', '9', '3'], answer: '3' } : { id, subject: 'Mathematics' }
            )));
            const res = await send(pack({ questions: [q(1)], sets: [{ title: 'S', timeLimitMins: 5, items: [1] }] }));
            expect(res.body).toMatchObject({ ok: true, created: 0, warnings: [], preview: { questions: { new: 0, reused: 1 } } });
            expect(examCreate.mock.calls[0][0].data.questionIds).toEqual(['exact']);
        });

        it('is not reused when only the key differs', async () => {
            live.set(stemKey(q(1).text), 'old-copy');
            liveRow({ options: ['1', '2', '3', '4'], answer: '4' });
            const res = await send(pack({ questions: [q(1)], sets: [], dryRun: true }));
            expect(res.body.preview.questions).toMatchObject({ new: 1, reused: 0 });
            expect(res.body.warnings).toEqual(["Item 1: an older bank question has this text with different choices, so the pack's version is added as a new question."]);
        });
    });

    describe('an item marked inBank', () => {
        it('is refused when the bank has no such question, instead of going live with a placeholder', async () => {
            const res = await send(pack({ questions: [q(1, { inBank: true }), q(2), q(3), q(4)] }));
            expect(res.body.ok).toBe(false);
            expect(res.body.problems).toEqual(['Item 1: the pack says the bank has this question, but it isn\'t there. Take the wording from the bank again, or write its explanation and leave inBank out.']);
            expect(created).toEqual([]);
        });

        it('says so when the bank has its text with another key', async () => {
            live.set(stemKey('Find $x$ in item 1.'), 'q-live');
            prisma.question.findMany.mockImplementation(async ({ where }) => where.id.in.map((id) => ({ id, subject: 'Mathematics', options: ['1', '2', '3', '4'], answer: '4' })));
            const res = await send(pack({ questions: [q(1, { inBank: true }), q(2), q(3), q(4)] }));
            expect(res.body.ok).toBe(false);
            expect(res.body.problems).toEqual(['Item 1: the bank has this question with other choices or another key now. Take it from the bank again.']);
        });

        it('is reused like any other when the bank has it', async () => {
            live.set(stemKey('Find $x$ in item 1.'), 'q-live');
            const res = await send(pack({ questions: [q(1, { inBank: true }), q(2), q(3), q(4)] }));
            expect(res.body.ok).toBe(true);
            expect(created).toHaveLength(3);
        });
    });

    it(`replaces a live question's explanation when asked and the keys agree, keeping the old one`, async () => {
        live.set(stemKey(q(1).text), 'live-1');
        live.set(stemKey(q(2).text), 'live-2');
        live.set(stemKey(q(3).text), 'live-3');
        vi.mocked(prisma.question.findMany).mockImplementation(async ({ where, select }) => (select?.fixedExplanation
            ? [{ id: 'live-1', answer: '3', fixedExplanation: 'It is 3.' }, { id: 'live-2', answer: '3', fixedExplanation: EXPLAIN }, { id: 'live-3', answer: '3', fixedExplanation: 'old' }]
            : where.id.in.map((id) => ({ id, subject: 'Mathematics' }))));
        const executeRaw = vi.spyOn(prisma, '$executeRaw').mockResolvedValue(2);
        const versions = vi.spyOn(prisma.questionVersion, 'createMany').mockImplementation(async ({ data }) => ({ count: data.length }));

        const body = { questions: [q(1), q(2), q(3)], sets: [], updateExplanations: true };
        const dry = await send(pack({ ...body, dryRun: true }));
        expect(dry.body.preview.questions).toMatchObject({ new: 0, reused: 3, updated: 2 });
        expect(executeRaw).not.toHaveBeenCalled();

        const res = await send(pack(body));
        expect(res.body).toMatchObject({ ok: true, created: 0, updated: 2 });
        const [, ids, texts] = executeRaw.mock.calls[0];
        expect(ids).toEqual(['live-1', 'live-3']);
        expect(texts).toEqual([EXPLAIN, EXPLAIN]);
        expect(versions.mock.calls[0][0].data.map((v) => [v.questionId, v.action, v.snapshot.fixedExplanation])).toEqual([
            ['live-1', 'LIVE_EDIT', 'It is 3.'], ['live-3', 'LIVE_EDIT', 'old'],
        ]);
    });

    it(`refuses to replace an explanation when the bank's key differs`, async () => {
        live.set(stemKey(q(1).text), 'live-1');
        vi.mocked(prisma.question.findMany).mockResolvedValue([{ id: 'live-1', answer: '4', fixedExplanation: 'old' }]);
        const res = await send(pack({ questions: [q(1)], sets: [], updateExplanations: true }));
        expect(res.body.ok).toBe(false);
        expect(res.body.problems).toEqual([`Item 1: the bank's key is "4" but the pack's is "3". Settle the key in Questions to check first.`]);
    });

    it('writes the questions and the sets in one transaction', async () => {
        const tx = {
            question: { createMany: vi.fn(async ({ data }) => { created.push(...data); return { count: data.length }; }), findMany: prisma.question.findMany },
            assignedExam: { create: vi.fn(async ({ data }) => ({ id: `tx-${data.title}`, ...data })) },
            examSection: prisma.examSection,
            topic: prisma.topic,
        };
        vi.mocked(prisma.$transaction).mockImplementation(async (arg) => arg(tx));
        const res = await send(pack());
        expect(res.body).toMatchObject({ ok: true, created: 4 });
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
        expect(tx.question.createMany).toHaveBeenCalledTimes(1);
        expect(tx.assignedExam.create.mock.calls.map((c) => c[0].data.title)).toEqual(['Algebra - Test', 'Algebra - Practice Problems']);
        expect(examCreate).not.toHaveBeenCalled();
        expect(res.body.sets.map((s) => s.id)).toEqual(['tx-Algebra - Test', 'tx-Algebra - Practice Problems']);
    });

    it(`writes nothing when a set can't be made: the questions roll back with it`, async () => {
        let inside = false;
        vi.mocked(prisma.$transaction).mockImplementation(async (arg) => { inside = true; try { return await arg(prisma); } finally { inside = false; } });
        const writes = [];
        vi.mocked(prisma.question.createMany).mockImplementation(async ({ data }) => { writes.push(inside); return { count: data.length }; });
        examCreate.mockImplementationOnce(async ({ data }) => { writes.push(inside); return { id: 'x1', ...data }; })
            .mockRejectedValueOnce(new Error('unique constraint'));
        const res = await send(pack());
        expect(res.status).toBe(500);
        expect(res.body.sets).toBeUndefined();
        expect(writes).toEqual([true, true]);
        expect(prisma.deviceToken.findMany).not.toHaveBeenCalled();
    });

    it('tells each learner once about every set a published pack adds', async () => {
        const pushService = require('../src/services/pushService');
        const push = vi.spyOn(pushService, 'sendToUser').mockResolvedValue({ sent: 1 });
        vi.mocked(prisma.deviceToken.findMany).mockResolvedValue([{ userId: 'ana' }, { userId: 'ben' }]);
        await send(pack());
        await new Promise((r) => setTimeout(r, 0));
        expect(push.mock.calls.map((c) => c[0])).toEqual(['ana', 'ben']);
        expect(push.mock.calls[0][1]).toEqual({
            title: 'New sets from your reviewer',
            body: '2 sets: Algebra - Test · Algebra - Practice Problems. Take them on Exams › Assigned.',
            data: { route: '/exams?tab=assigned' },
        });
    });

    it('refuses two sets with one title in the same pack', async () => {
        const res = await send(pack({ dryRun: true, sets: [
            { title: 'Algebra - Test', timeLimitMins: 5, items: [1] },
            { title: 'algebra - test', timeLimitMins: 5, items: [2] },
        ] }));
        expect(res.body.ok).toBe(false);
        expect(res.body.problems).toEqual(['Two sets are named "algebra - test".']);
    });

    describe('a question named by its bank id', () => {
        const bank = (rows) => vi.mocked(prisma.question.findMany).mockImplementation(async ({ where, select }) => {
            if (select?.text) return rows.filter((r) => where.id.in.includes(r.id));
            if (select?.fixedExplanation) return rows.filter((r) => where.id.in.includes(r.id));
            return where.id.in.map((id) => ({ id, subject: 'Mathematics' }));
        });

        it('uses that exact question, not an older copy with the same text', async () => {
            live.set(stemKey(q(1).text), 'old-copy');
            bank([{ id: 'set-row', text: q(1).text, answer: '3', fixedExplanation: 'old' }]);
            const executeRaw = vi.spyOn(prisma, '$executeRaw').mockResolvedValue(1);
            vi.spyOn(prisma.questionVersion, 'createMany').mockResolvedValue({ count: 1 });
            const res = await send(pack({ questions: [q(1, { id: 'set-row' })], sets: [], updateExplanations: true }));
            expect(res.body).toMatchObject({ ok: true, created: 0, updated: 1 });
            expect(executeRaw.mock.calls[0][1]).toEqual(['set-row']);
        });

        it('refuses an id that is not in the bank', async () => {
            bank([]);
            const res = await send(pack({ questions: [q(1, { id: 'gone' })], sets: [], dryRun: true }));
            expect(res.body.ok).toBe(false);
            expect(res.body.problems).toEqual(['Item 1: no question in the bank has the id "gone".']);
        });

        it('refuses an id whose question reads differently', async () => {
            bank([{ id: 'other', text: 'Something else entirely.', answer: '3', fixedExplanation: '' }]);
            const res = await send(pack({ questions: [q(1, { id: 'other' })], sets: [], dryRun: true }));
            expect(res.body.ok).toBe(false);
            expect(res.body.problems).toEqual(['Item 1: the bank question "other" has different text. Copy its text exactly, or leave the id out.']);
        });

        it('puts the named question in a set', async () => {
            bank([{ id: 'set-row', text: q(1).text, answer: '3', fixedExplanation: EXPLAIN }]);
            await send(pack({ questions: [q(1, { id: 'set-row' }), q(2)], sets: [{ title: 'S', timeLimitMins: 5, items: [1, 2] }] }));
            expect(examCreate.mock.calls[0][0].data.questionIds).toEqual(['set-row', created[0].id]);
        });
    });

    describe('subtopics', () => {
        beforeEach(() => {
            vi.spyOn(prisma.syllabusSubtopic, 'findMany').mockResolvedValue([
                { id: 's-lin', topicId: 't-alg', name: 'Linear Equations' },
                { id: 's-quad', topicId: 't-alg', name: 'Quadratic Equations' },
            ]);
        });

        it('tags a new question with the subtopic it names, matched loosely', async () => {
            const res = await send(pack({ questions: [q(1, { subtopic: 'linear equations ' }), q(2)], sets: [] }));
            expect(res.body).toMatchObject({ ok: true, created: 2 });
            expect(created.map((r) => r.subtopicId)).toEqual(['s-lin', undefined]);
        });

        it(`refuses a subtopic the topic doesn't have`, async () => {
            const res = await send(pack({ questions: [q(1, { subtopic: 'Matrices' })], sets: [], dryRun: true }));
            expect(res.body.ok).toBe(false);
            expect(res.body.problems).toEqual(['Item 1: Algebra has no subtopic "Matrices" (see Admin › Syllabus).']);
        });

        it('fills an empty tag on a reused question and keeps a different one, with a warning', async () => {
            live.set(stemKey(q(1).text), 'bare');
            live.set(stemKey(q(2).text), 'tagged');
            vi.mocked(prisma.question.findMany).mockImplementation(async ({ where, select }) => where.id.in.map((id) => (select?.subtopicId
                ? { id, topicId: 't-alg', subtopicId: id === 'tagged' ? 's-quad' : null }
                : { id, subject: 'Mathematics', options: ['1', '2', '3', '4'], answer: '3' })));
            const tag = vi.spyOn(prisma.question, 'updateMany').mockResolvedValue({ count: 1 });
            const res = await send(pack({ questions: [q(1, { subtopic: 'Linear Equations' }), q(2, { subtopic: 'Linear Equations' })], sets: [] }));
            expect(res.body).toMatchObject({ ok: true, tagged: 1, preview: { questions: { tagged: 1 } } });
            expect(res.body.warnings).toEqual(['Item 2: the bank question is already tagged with another subtopic; that tag stays.']);
            expect(tag.mock.calls).toEqual([[{ where: { id: { in: ['bare'] }, subtopicId: null }, data: { subtopicId: 's-lin' } }]]);
        });
    });

    describe('a set marked to replace one', () => {
        const existing = { id: 'tc-1', title: 'Algebra - Topic Check (MATH)', description: 'Old', status: 'published', publishedAt: new Date('2026-12-01'), kind: 'exam', questionIds: ['a'], timeLimitSecs: 60, opensAt: null, closesAt: null, sectionId: 'refresher', topicId: null, sortOrder: 3 };
        beforeEach(() => {
            vi.mocked(prisma.assignedExam.findMany).mockResolvedValue([{ id: 'tc-1', title: existing.title }]);
            vi.spyOn(prisma.assignedExam, 'findUnique').mockResolvedValue(existing);
        });

        it('gives the existing set the pack’s items and time, keeping its status, and announces nothing', async () => {
            const save = vi.spyOn(prisma.assignedExam, 'update').mockImplementation(async ({ where, data }) => ({ ...existing, id: where.id, ...data }));
            const res = await send(pack({ sets: [{ title: 'Algebra - Topic Check (MATH)', timeLimitMins: 150, items: [1, 2, 3, 4], replace: true }] }));
            expect(res.body.ok).toBe(true);
            expect(res.body.preview.sets).toEqual([{ title: 'Algebra - Topic Check (MATH)', kind: 'exam', items: 4, minutes: 150, replaces: true, section: null, topic: null }]);
            expect(examCreate).not.toHaveBeenCalled();
            const { where, data } = save.mock.calls[0][0];
            expect(where).toEqual({ id: 'tc-1' });
            expect(data).toMatchObject({ title: existing.title, description: 'Old', status: 'published', publishedAt: existing.publishedAt, timeLimitSecs: 9000 });
            expect(data).toMatchObject({ sectionId: 'refresher', topicId: null, sortOrder: 3 }); // its place is kept
            expect(data.questionIds).toEqual(created.map((r) => r.id));
            expect(res.body.sets).toEqual([expect.objectContaining({ id: 'tc-1', items: 4, replaced: true })]);
            await new Promise((r) => setTimeout(r, 0));
            expect(prisma.deviceToken.findMany).not.toHaveBeenCalled();
        });

        it('refuses a replace with no set of that title, and a plain set whose title exists', async () => {
            const res = await send(pack({ dryRun: true, sets: [
                { title: 'Algebra - Topic Check (MATH)', timeLimitMins: 5, items: [1] },
                { title: 'Nowhere', timeLimitMins: 5, items: [2], replace: true },
            ] }));
            expect(res.body.ok).toBe(false);
            expect(res.body.problems).toEqual([
                'A set named "Algebra - Topic Check (MATH)" already exists with other items. Rename it in the pack, delete the old one, or mark the pack\'s set "replace": true to update it.',
                '"Nowhere" is marked to replace a set, but no set has that title.',
            ]);
        });
    });

    describe('where its sets go', () => {
        it('in the section and topic each names ("Whole subject": none), at its place', async () => {
            const res = await send(pack({ sets: [
                { title: 'Algebra - Test', timeLimitMins: 90, items: [1, 2], section: 'preboard', topic: 'Whole subject', order: 2 },
                { title: 'Algebra - Practice Problems', timeLimitMins: 10, items: [3, 4], section: 'Quizzes', topic: 'Trigonometry' },
            ] }));
            expect(res.body.ok).toBe(true);
            expect(res.body.preview.sets.map((x) => [x.section, x.topic])).toEqual([['Preboard', 'Whole subject'], ['Quizzes', 'Trigonometry']]);
            expect(examCreate.mock.calls.map((c) => c[0].data).map((d) => [d.sectionId, d.kind, d.topicId, d.sortOrder])).toEqual([
                ['preboard', 'exam', null, 2], ['quizzes', 'quiz', 't-trig', 0],
            ]);
        });

        it('a handout’s sets share the topic most of their items are in', async () => {
            const res = await send(pack({
                questions: [q(1), q(2), q(3, { topic: 'Trigonometry' }), q(4, { topic: 'Trigonometry' }), q(5)],
                sets: [
                    { title: 'Algebra - Test', timeLimitMins: 90, items: [1, 2] },
                    // Alone it is 67% Trigonometry, short of 70%; pooled with its Test, Algebra leads.
                    { title: 'Algebra - Practice Problems', timeLimitMins: 10, items: [3, 4, 5] },
                ],
            }));
            expect(res.body.preview.sets.map((x) => x.topic)).toEqual(['Algebra', 'Algebra']);
            expect(examCreate.mock.calls.map((c) => c[0].data.topicId)).toEqual(['t-alg', 't-alg']);
        });

        it('refuses a section or a topic that isn’t there, naming the sections', async () => {
            const res = await send(pack({ dryRun: true, sets: [{ title: 'Algebra - Test', timeLimitMins: 90, items: [1, 2], section: 'Mock Board', topic: 'Geodesy' }] }));
            expect(res.body.ok).toBe(false);
            expect(res.body.problems).toContain('"Algebra - Test": no section is named "Mock Board". Sections: Preboard, Weekly Exam, Refresher, Test or Evaluation, Practice Problems, Quizzes, Topic Check.');
            expect(res.body.problems.some((p) => p.includes('Geodesy'))).toBe(true);
            expect(examCreate).not.toHaveBeenCalled();
        });
    });

    it('turns away a malformed pack and a learner', async () => {
        expect((await send({ ...pack(), format: 'something-else' })).status).toBe(400);
        expect((await send(pack({ questions: [] }))).status).toBe(400);
        expect((await send(pack(), 'uid-user')).status).toBe(403);
    });
});

describe('a question the bank has under two subjects', () => {
    it('takes the copy in the pack’s subject, and the other one only when it is alone', async () => {
        live.set(stemKey('Find $x$ in item 1.'), ['ee-older', 'math-newer']);
        live.set(stemKey('Find $x$ in item 2.'), ['ee-alone']);
        prisma.question.findMany.mockImplementation(async ({ where }) => where.id.in.map((id) => ({ id, subject: id.startsWith('ee') ? 'EE' : 'Mathematics', options: ['1', '2', '3', '4'], answer: '3' })));
        const res = await send(pack());
        expect(res.body).toMatchObject({ ok: true, preview: { questions: { reused: 2, new: 2 } } });
        expect(examCreate.mock.calls[0][0].data.questionIds).toEqual(['math-newer', 'ee-alone']);
    });
});

describe('pictures in a pack', () => {
    const pictures = require('./helpers/pictures');
    const withPicture = (over = {}) => pack({
        figures: { rl: `data:image/png;base64,${pictures.png}` },
        questions: [q(1, { text: 'Find $x$ in the circuit.\n\n![Series RL circuit](figure:rl)' }), q(2), q(3), q(4)], ...over,
    });

    it('saves each picture and points the text at its address', async () => {
        const saved = vi.spyOn(prisma.figure, 'createMany').mockResolvedValue({ count: 1 });
        const res = await send(withPicture());
        expect(res.body).toMatchObject({ ok: true, problems: [], preview: { pictures: 1 } });
        const [{ data, skipDuplicates }] = saved.mock.calls[0];
        expect(skipDuplicates).toBe(true);
        expect(data).toEqual([expect.objectContaining({ mime: 'image/png', width: 40, height: 24 })]);
        expect(created[0].text).toBe(`Find $x$ in the circuit.\n\n![Series RL circuit](/figures/${data[0].id}-40x24.png)`);
    });

    it('saves nothing on a dry run', async () => {
        const saved = vi.spyOn(prisma.figure, 'createMany').mockResolvedValue({ count: 1 });
        expect((await send(withPicture({ dryRun: true }))).body).toMatchObject({ ok: true, preview: { pictures: 1 } });
        expect(saved).not.toHaveBeenCalled();
    });

    it('refuses a missing, unreadable, linked or undescribed picture, and one the app no longer has', async () => {
        vi.spyOn(prisma.figure, 'findMany').mockResolvedValue([]);
        const gone = `/figures/${'a'.repeat(32)}-40x24.png`;
        const res = await send(withPicture({
            figures: { bad: 'bm90IGEgcGljdHVyZSBhdCBhbGwsIGp1c3Qgd29yZHMgaGVyZQ==', spare: pictures.webp },
            questions: [
                q(1, { text: 'One ![a](figure:nope)' }), q(2, { text: 'Two ![b](figure:bad)' }), q(3, { text: 'Three ![c](https://example.com/x.png)' }),
                q(4, { text: `Four ![ ](figure:spare)` }), q(5, { text: `Five ![d](${gone})` }),
            ],
        }));
        expect(res.body.ok).toBe(false);
        expect(res.body.problems).toEqual(expect.arrayContaining([
            'Picture "bad" isn\'t a PNG, WebP or JPEG picture.',
            'Item 1: the pack has no picture named "nope".',
            'Item 3: the picture "https://example.com/x.png" is a link. Put the picture in the pack\'s figures.',
            'Item 4: a picture needs a description, as in ![Series RL circuit](figure:name).',
            "Item 5: its picture isn't in the app. Put the picture in the pack's figures.",
        ]));
    });

    it('lets a choice be a picture, keyed by its letter', async () => {
        vi.spyOn(prisma.figure, 'createMany').mockResolvedValue({ count: 1 });
        const options = ['![Star](figure:rl)', '![Delta](figure:rl)', 'Neither', 'Both'];
        const explanation = '**Key idea:** Look.\n\n**Why:** It is a star.\n\n**Answer:** ![Star](figure:rl)';
        const res = await send(withPicture({ questions: [q(1, { options, answer: 'A', explanation }), q(2), q(3), q(4)] }));
        expect(res.body.problems).toEqual([]);
        expect(created[0].answer).toMatch(/^!\[Star\]\(\/figures\/[0-9a-f]{32}-40x24\.png\)$/);
        expect(created[0].options).toContain(created[0].answer);
    });
});

describe('scripts/check-module-pack', () => {
    const { checkPack } = require('../scripts/check-module-pack');
    it('passes a sound pack and names each problem in a broken one', () => {
        expect(checkPack(pack()).problems).toEqual([]);
        const broken = checkPack(pack({
            questions: [q(1, { answer: 'E' }), q(1), q(2, { explanation: `${EXPLAIN} Costs $5.` })],
            sets: [{ title: 'T', timeLimitMins: 5, items: [1, 1, 7] }],
        }));
        expect(broken.problems).toEqual([
            'Item 1: the answer "E" is none of its choices.',
            'Item 1 appears twice.',
            'Item 2: a $ is unmatched (write \\$ for a dollar sign).',
            '"T" lists item 7, which isn\'t in the pack.',
        ]);
        expect(checkPack({ format: 'other' }).problems.length).toBeGreaterThan(0);
    });

    it('agrees with the server: a repeat inside a set is a warning, a title used twice a problem', () => {
        const out = checkPack(pack({ sets: [
            { title: 'T', timeLimitMins: 5, items: [1, 2, 1] },
            { title: 't', timeLimitMins: 5, items: [3] },
        ] }));
        expect(out.warnings).toEqual([`"T": item 1 repeats an earlier item, so it's left out once.`]);
        expect(out.problems).toEqual(['Two sets are named "t".']);
    });

    it('sees a repeat by its text, choices and key, not by its text alone', () => {
        const text = 'Which is FALSE?';
        const out = checkPack(pack({ questions: [q(1, { text }), q(2, { text, options: ['5', '6', '3', '7'] }), q(3, { text })], sets: [{ title: 'T', timeLimitMins: 5, items: [1, 2, 3] }] }));
        expect(out.warnings).toEqual([`"T": item 3 repeats an earlier item, so it's left out once.`]);
    });

    it('knows the default sections, and only warns on another (an admin may have added it)', () => {
        const ok = checkPack(pack({ sets: [{ title: 'T', timeLimitMins: 5, items: [1], section: 'practice  problems', topic: 'Whole subject', order: 1 }] }));
        expect(ok.problems).toEqual([]);
        expect(ok.warnings).toEqual([]);
        const other = checkPack(pack({ sets: [{ title: 'T', timeLimitMins: 5, items: [1], section: 'Mock Board' }] }));
        expect(other.problems).toEqual([]);
        expect(other.warnings[0]).toMatch(/^"T": "Mock Board" isn't one of the default sections/);
    });
});
