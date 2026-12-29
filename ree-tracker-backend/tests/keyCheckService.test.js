import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Admin › Question bank › Fix › Questions to check (2026-11-16): the scan keeps
// what it finds, a settled finding stays settled until the question changes,
// and each one is settled in one tap.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { invalidateRole } = require('../src/middlewares/roleMiddleware');
const questionReplace = require('../src/services/questionReplace');
const repeats = require('../src/services/repeats');
const keyCheck = require('../src/services/keyCheck');
const questionRoutes = require('../src/routes/questionRoutes');

const ADMIN = 'uid-admin';
const USER = 'uid-user';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const app = () => { const a = express(); a.use(express.json()); a.use('/api/questions', questionRoutes); return a; };

const line = (s) => s;
// Rows as the scan's page query returns them.
const page = [
    { id: 'q1', answer: '0.853 H', options: ['0.853 H', '0.700 H', '0.953 H', '0.600 H'], line: line(' The total inductance is $0.953\\ \\text{H}$.'), hash: 'h1' },
    { id: 'q2', answer: '24V', options: ['9V', '12V', '24V', '48V'], line: line(' $24V$.'), hash: 'h2' },
    { id: 'q3', answer: '1', options: ['1', '2', '2', '3'], line: null, hash: 'h3' },
    { id: 'q4', answer: 'A', options: ['A', 'B', 'C', 'D'], line: null, hash: 'h4' },
];
const isPage = (strings) => strings.join('').includes('AS "doubt"');

let existing;
beforeEach(() => {
    vi.spyOn(repeats, 'findSpares').mockResolvedValue([]);
    vi.spyOn(repeats, 'findTwoAnswers').mockResolvedValue([]);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockImplementation(async ({ where }) => ({ id: where.id }));
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ role: where.id === ADMIN ? 'ADMIN' : 'USER' }));
    invalidateRole(ADMIN);
    invalidateRole(USER);
    existing = [];
    vi.spyOn(prisma, '$queryRaw').mockImplementation(async (strings) => (isPage(strings)
        ? page
        // Learners' picks: q4 has 5 learners, 4 on B.
        : [{ questionId: 'q4', option: 'B', learners: 4, isKey: false }, { questionId: 'q4', option: 'A', learners: 1, isKey: true }]));
    vi.spyOn(prisma.questionCheck, 'findMany').mockImplementation(async () => existing);
    vi.spyOn(prisma.questionCheck, 'createMany').mockResolvedValue({ count: 0 });
    vi.spyOn(prisma.questionCheck, 'update').mockResolvedValue({});
    vi.spyOn(prisma.questionCheck, 'updateMany').mockResolvedValue({ count: 1 });
    vi.spyOn(prisma.questionCheck, 'count').mockResolvedValue(3);
    vi.spyOn(prisma.jobRun, 'create').mockResolvedValue({});
    vi.spyOn(prisma.jobRun, 'deleteMany').mockResolvedValue({ count: 0 });
});
afterEach(() => vi.restoreAllMocks());

describe('scanBank', () => {
    it('keeps each finding with the question as it was found', async () => {
        const out = await keyCheck.scanBank();
        expect(out).toMatchObject({ scanned: 4, added: 3, reopened: 0, gone: 0 });
        const made = prisma.questionCheck.createMany.mock.calls[0][0].data;
        expect(made.map((m) => [m.questionId, m.reason, m.contentHash])).toEqual([
            ['q1', 'explanation-names-other', 'h1'],
            ['q3', 'duplicate-options', 'h3'],
            ['q4', 'learners-chose-other', 'h4'],
        ]);
        expect(made[0].detail).toMatchObject({ option: '0.953 H' });
        expect(prisma.jobRun.create.mock.calls[0][0].data).toMatchObject({ job: 'key-check', ok: true });
    });

    it("leaves a settled one settled while the question is unchanged, reopens it once it changes, and closes what's gone", async () => {
        existing = [
            { id: 'c1', questionId: 'q1', reason: 'explanation-names-other', contentHash: 'h1', resolvedAt: new Date() },
            { id: 'c3', questionId: 'q3', reason: 'duplicate-options', contentHash: 'old', resolvedAt: new Date() },
            { id: 'c9', questionId: 'q2', reason: 'explanation-names-other', contentHash: 'h2', resolvedAt: null },
        ];
        const out = await keyCheck.scanBank();
        expect(out).toMatchObject({ added: 1, reopened: 1, gone: 1 });
        expect(prisma.questionCheck.update.mock.calls.map(([a]) => a.where.id)).toEqual(['c3']);
        expect(prisma.questionCheck.update.mock.calls[0][0].data).toMatchObject({ resolvedAt: null, contentHash: 'h3' });
        expect(prisma.questionCheck.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: { in: ['c9'] } }, data: { resolution: 'gone' } });
    });

    it('leaves what the AI disagreed with until its question changes: a scan can’t find it', async () => {
        existing = [
            { id: 'a1', questionId: 'q2', reason: 'ai-disagrees', contentHash: 'h2', resolvedAt: null },
            { id: 'a2', questionId: 'q4', reason: 'ai-disagrees', contentHash: 'before', resolvedAt: null },
            { id: 'a3', questionId: 'removed', reason: 'ai-disagrees', contentHash: 'h9', resolvedAt: null },
        ];
        await keyCheck.scanBank();
        expect(prisma.questionCheck.updateMany.mock.calls[0][0].where.id.in).toEqual(['a2', 'a3']);
    });
});

describe('repeated questions', () => {
    it('are kept with the copy to keep, and stay settled until either copy changes or another is the one to keep', async () => {
        repeats.findSpares.mockResolvedValue([{ id: 'q4', keep: 'q2', kind: 'exact' }]);
        await keyCheck.scanBank();
        const made = prisma.questionCheck.createMany.mock.calls[0][0].data.find((m) => m.reason === 'repeats-another');
        expect(made).toMatchObject({ questionId: 'q4', detail: { keep: 'q2', exact: true }, contentHash: 'h4:q2:h2' });

        existing = [{ id: 'c4', questionId: 'q4', reason: 'repeats-another', contentHash: 'h4:q2:h2', resolvedAt: new Date() }];
        await keyCheck.scanBank();
        expect(prisma.questionCheck.update).not.toHaveBeenCalled();
        existing[0].contentHash = 'h4:q2:before';
        expect(await keyCheck.scanBank()).toMatchObject({ reopened: 1 });
    });

    it('merging closes the finding, and says why when the pair has changed', async () => {
        const row = { id: 'c4', reason: 'repeats-another', detail: { keep: 'q2', exact: false }, resolvedAt: null, question: { id: 'q4', options: ['A', 'B'], answer: 'A' } };
        vi.spyOn(prisma.questionCheck, 'findUnique').mockResolvedValue(row);
        const merge = vi.spyOn(repeats, 'mergeSpares').mockResolvedValue({ merged: ['q4'], stale: [], exams: 2 });
        expect(await keyCheck.resolveCheck('c4', { action: 'merge' }, ADMIN)).toMatchObject({ status: 200, exams: 2 });
        expect(merge).toHaveBeenCalledWith([{ id: 'q4', keep: 'q2' }]);
        expect(prisma.questionCheck.updateMany.mock.calls[0][0]).toMatchObject({ where: { questionId: { in: ['q4'] } }, data: { resolution: 'merged', resolvedBy: ADMIN } });
        merge.mockResolvedValue({ merged: [], stale: ['q4'], exams: 0 });
        expect(await keyCheck.resolveCheck('c4', { action: 'merge' }, ADMIN)).toMatchObject({ status: 409, error: expect.stringMatching(/changed/) });
    });

    it('a sign of a wrong key is not merged', async () => {
        vi.spyOn(prisma.questionCheck, 'findUnique').mockResolvedValue({ id: 'c1', reason: 'duplicate-options', detail: {}, resolvedAt: null, question: { id: 'q3', options: ['1'], answer: '1' } });
        const merge = vi.spyOn(repeats, 'mergeSpares');
        expect(await keyCheck.resolveCheck('c1', { action: 'merge' }, ADMIN)).toMatchObject({ status: 409 });
        expect(merge).not.toHaveBeenCalled();
    });

    it("an exam keeps its order, with the kept copy in the spare's place, once", () => {
        const keepOf = new Map([['b', 'k'], ['d', 'k']]);
        expect(repeats.mergedIds(['a', 'b', 'c', 'd'], keepOf)).toEqual(['a', 'k', 'c']);
        expect(repeats.mergedIds(['k', 'a', 'b'], keepOf)).toEqual(['k', 'a']);
    });
});

describe('one question with two keys', () => {
    const [here, there] = [
        { id: 'q1', text: 'Ideal transformers do NOT have', options: ['No leakage', '$no$ saturation', 'zero reactance'], answer: '$no$ saturation', fixedExplanation: 'Here.', isFlagged: false },
        { id: 'q2', text: 'Ideal transformers do not have', options: ['zero reactance.', 'no saturation', 'no loss'], answer: 'zero reactance.', fixedExplanation: 'There.', isFlagged: false },
    ];
    let replace;
    beforeEach(() => {
        vi.spyOn(prisma.questionCheck, 'findUnique').mockResolvedValue({ id: 'c1', reason: 'two-answers', detail: { other: 'q2' }, resolvedAt: null, question: here });
        vi.spyOn(prisma.question, 'findUnique').mockResolvedValue(there);
        replace = vi.spyOn(questionReplace, 'replaceQuestions').mockResolvedValue({ applied: [{ regraded: 2 }], skipped: [] });
    });

    it('is kept with the other copy, and stays settled until either changes', async () => {
        repeats.findTwoAnswers.mockResolvedValue([{ id: 'q4', other: 'q2' }]);
        await keyCheck.scanBank();
        const made = prisma.questionCheck.createMany.mock.calls[0][0].data.find((m) => m.reason === 'two-answers');
        expect(made).toMatchObject({ questionId: 'q4', detail: { other: 'q2' }, contentHash: 'h4:q2:h2' });
        existing = [{ id: 'c4', questionId: 'q4', reason: 'two-answers', contentHash: 'h4:q2:h2', resolvedAt: null }];
        await keyCheck.scanBank();
        expect(prisma.questionCheck.update).not.toHaveBeenCalled();
    });

    it('its own key is right: the other copy takes that key and the explanation that goes with it', async () => {
        expect(await keyCheck.resolveCheck('c1', { action: 'use-option', answer: '$no$ saturation' }, ADMIN)).toMatchObject({ status: 200, regraded: 2 });
        expect(replace.mock.calls[0][0][0]).toMatchObject({ id: 'q2', text: there.text, answer: 'no saturation', fixedExplanation: 'Here.', confirmKeyChange: true });
        // The question whose key was right keeps its other findings.
        expect(prisma.questionCheck.updateMany.mock.calls[0][0].where).toEqual({ questionId: 'q1', resolvedAt: null, reason: { in: ['two-answers'] } });
    });

    it('the other key is right: this copy is the one that changes', async () => {
        await keyCheck.resolveCheck('c1', { action: 'use-option', answer: 'zero reactance' }, ADMIN);
        expect(replace.mock.calls[0][0][0]).toMatchObject({ id: 'q1', answer: 'zero reactance', fixedExplanation: 'There.' });
    });

    it('changes nothing for a third choice, or once the two have changed', async () => {
        expect(await keyCheck.resolveCheck('c1', { action: 'use-option', answer: 'No leakage' }, ADMIN)).toMatchObject({ status: 400 });
        prisma.question.findUnique.mockResolvedValue({ ...there, answer: 'no saturation' });
        expect(await keyCheck.resolveCheck('c1', { action: 'use-option', answer: 'zero reactance' }, ADMIN)).toMatchObject({ status: 409 });
        prisma.question.findUnique.mockResolvedValue({ ...there, isFlagged: true });
        expect(await keyCheck.resolveCheck('c1', { action: 'use-option', answer: 'zero reactance' }, ADMIN)).toMatchObject({ status: 409 });
        expect(replace).not.toHaveBeenCalled();
    });
});

describe('resolveCheck', () => {
    const question = { id: 'q1', text: 'Two coils…', options: ['0.853 H', '0.700 H', '0.953 H', '0.600 H'], answer: '0.853 H', fixedExplanation: '**Answer:** 0.953 H', isFlagged: false };
    const found = (over = {}) => vi.spyOn(prisma.questionCheck, 'findUnique').mockResolvedValue({ id: 'c1', reason: 'explanation-names-other', resolvedAt: null, question, ...over });

    it('makes the named option the key through the reviewed path, regrading past answers', async () => {
        found();
        const replace = vi.spyOn(questionReplace, 'replaceQuestions').mockResolvedValue({ applied: [{ id: 'q1', keyChanged: true, regraded: 3, unrecorded: 1 }], skipped: [] });
        const out = await keyCheck.resolveCheck('c1', { action: 'use-option', answer: '0.953 H' }, ADMIN);
        expect(out).toMatchObject({ status: 200, regraded: 3, unrecorded: 1 });
        expect(replace.mock.calls[0][0][0]).toMatchObject({ id: 'q1', answer: '0.953 H', confirmKeyChange: true, text: question.text, options: question.options });
        expect(replace.mock.calls[0][1]).toBe(ADMIN);
        expect(prisma.questionCheck.updateMany.mock.calls[0][0]).toMatchObject({ where: { questionId: 'q1', resolvedAt: null }, data: { resolution: 'key-changed', resolvedBy: ADMIN } });
    });

    it('refuses an answer that is not an option, the same key, and says why a change was refused', async () => {
        found();
        expect(await keyCheck.resolveCheck('c1', { action: 'use-option', answer: '9 H' }, ADMIN)).toMatchObject({ status: 400 });
        expect(await keyCheck.resolveCheck('c1', { action: 'use-option', answer: '0.853 H' }, ADMIN)).toMatchObject({ status: 400 });
        vi.spyOn(questionReplace, 'replaceQuestions').mockResolvedValue({ applied: [], skipped: [{ id: 'q1', reason: 'in-battle' }] });
        expect(await keyCheck.resolveCheck('c1', { action: 'use-option', answer: '0.953 H' }, ADMIN)).toMatchObject({ status: 409, error: expect.stringMatching(/battle/) });
        expect(prisma.questionCheck.updateMany).not.toHaveBeenCalled();
    });

    it("'Key is right' closes the question's key findings; 'Remove' takes it out of the bank", async () => {
        found();
        await keyCheck.resolveCheck('c1', { action: 'keep' }, ADMIN);
        expect(prisma.questionCheck.updateMany.mock.calls[0][0]).toMatchObject({
            where: { questionId: 'q1', resolvedAt: null, reason: { in: ['explanation-names-other', 'ai-disagrees', 'learners-chose-other'] } },
            data: { resolution: 'kept' },
        });
        const flag = vi.spyOn(prisma.question, 'update').mockResolvedValue({});
        await keyCheck.resolveCheck('c1', { action: 'remove' }, ADMIN);
        expect(flag).toHaveBeenCalledWith({ where: { id: 'q1' }, data: { isFlagged: true } });
        expect(prisma.questionCheck.updateMany.mock.calls[1][0].data).toMatchObject({ resolution: 'removed' });
    });

    it("the AI's answer comes with its explanation; keeping the key marks the question checked", async () => {
        const detail = { option: '0.700 H', explanation: '**Key idea:** New.\n\n**Answer:** 0.700 H' };
        found({ reason: 'ai-disagrees', detail });
        const replace = vi.spyOn(questionReplace, 'replaceQuestions').mockResolvedValue({ applied: [{ id: 'q1' }], skipped: [] });
        await keyCheck.resolveCheck('c1', { action: 'use-option' }, ADMIN);
        expect(replace.mock.calls[0][0][0]).toMatchObject({ answer: '0.700 H', fixedExplanation: detail.explanation });
        await keyCheck.resolveCheck('c1', { action: 'use-option', answer: '0.600 H' }, ADMIN);
        expect(replace.mock.calls[1][0][0]).toMatchObject({ answer: '0.600 H', fixedExplanation: question.fixedExplanation });
        const update = vi.spyOn(prisma.question, 'update').mockResolvedValue({});
        await keyCheck.resolveCheck('c1', { action: 'keep' }, ADMIN);
        expect(update.mock.calls[0][0]).toMatchObject({ where: { id: 'q1' }, data: { qualityCheckedAt: expect.any(Date) } });
    });

    it('a finding already settled, or not there, is not settled again', async () => {
        found({ resolvedAt: new Date() });
        expect(await keyCheck.resolveCheck('c1', { action: 'keep' }, ADMIN)).toMatchObject({ status: 409 });
        prisma.questionCheck.findUnique.mockResolvedValue(null);
        expect(await keyCheck.resolveCheck('nope', { action: 'keep' }, ADMIN)).toMatchObject({ status: 404 });
    });
});

describe('resolveMany', () => {
    const question = { id: 'q1', text: 'Two coils…', options: ['0.853 H', '0.700 H', '0.953 H', '0.600 H'], answer: '0.853 H', fixedExplanation: '**Answer:** 0.953 H', isFlagged: false };
    const rows = {
        c1: { id: 'c1', reason: 'explanation-names-other', detail: { option: '0.953 H' }, resolvedAt: null, question },
        c2: { id: 'c2', reason: 'duplicate-options', detail: { options: [1, 2] }, resolvedAt: null, question: { ...question, id: 'q2' } },
        c3: { id: 'c3', reason: 'learners-chose-other', detail: { option: '0.700 H' }, resolvedAt: new Date(), question },
    };
    beforeEach(() => {
        vi.spyOn(prisma.questionCheck, 'findUnique').mockImplementation(async ({ where }) => rows[where.id] || null);
    });

    it("settles each one the same way; one already closed by its question's other finding counts as done", async () => {
        const out = await keyCheck.resolveMany(['c1', 'c2', 'c3', 'c1'], 'keep', ADMIN);
        expect(out).toMatchObject({ status: 200, settled: 3, failed: [] });
        expect(prisma.questionCheck.updateMany).toHaveBeenCalledTimes(2);
    });

    it("'use the explanation's answer' takes the option each explanation works out, and says which it couldn't do", async () => {
        const replace = vi.spyOn(questionReplace, 'replaceQuestions').mockResolvedValue({ applied: [{ id: 'q1', regraded: 2 }], skipped: [] });
        const out = await keyCheck.resolveMany(['c1', 'c2', 'missing'], 'use-option', ADMIN);
        expect(replace.mock.calls[0][0][0]).toMatchObject({ id: 'q1', answer: '0.953 H', confirmKeyChange: true });
        expect(out).toMatchObject({ settled: 1, regraded: 2 });
        expect(out.failed.map((f) => f.id)).toEqual(['c2', 'missing']);
    });

    it('refuses an action it does not take in bulk', async () => {
        expect(await keyCheck.resolveMany(['c1'], 'edited', ADMIN)).toMatchObject({ status: 400 });
    });
});

describe('routes', () => {
    it('are for admins only', async () => {
        for (const [method, path] of [['get', '/api/questions/key-checks'], ['post', '/api/questions/key-checks/scan'], ['post', '/api/questions/key-checks/c1/resolve'], ['post', '/api/questions/key-checks/resolve-bulk'], ['post', '/api/questions/key-checks/merge-exact']]) {
            const body = path.endsWith('bulk') ? { ids: ['c1'], action: 'keep' } : { action: 'keep' };
            const res = await request(app())[method](path).set(as(USER)).send(body);
            expect(res.status, path).toBe(403);
        }
    });

    it('resolve checks the action, and answers with what happened', async () => {
        expect((await request(app()).post('/api/questions/key-checks/c1/resolve').set(as(ADMIN)).send({ action: 'nuke' })).status).toBe(400);
        vi.spyOn(keyCheck, 'resolveCheck').mockResolvedValue({ status: 200, closed: 1, regraded: 2 });
        const res = await request(app()).post('/api/questions/key-checks/c1/resolve').set(as(ADMIN)).send({ action: 'use-option', answer: 'B' });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ success: true, regraded: 2 });
    });

    it('resolve-bulk checks the ids and action, and answers with how many', async () => {
        expect((await request(app()).post('/api/questions/key-checks/resolve-bulk').set(as(ADMIN)).send({ ids: [], action: 'keep' })).status).toBe(400);
        expect((await request(app()).post('/api/questions/key-checks/resolve-bulk').set(as(ADMIN)).send({ ids: ['c1'], action: 'edited' })).status).toBe(400);
        vi.spyOn(keyCheck, 'resolveMany').mockResolvedValue({ status: 200, settled: 2, regraded: 0, failed: [] });
        const res = await request(app()).post('/api/questions/key-checks/resolve-bulk').set(as(ADMIN)).send({ ids: ['c1', 'c2'], action: 'keep' });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ success: true, settled: 2 });
    });
});
