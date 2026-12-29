import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// recordAttempts is the single write choke point for every answered question in
// the product — and, at 400+ lines, was entirely untested. Only its extracted
// helpers had coverage.
//
// This file pins the two structural invariants the production audit found
// broken, both of which are about WHERE the write lands rather than what it
// computes:
//
//   1. The ExamSession upsert must be scoped to its OWNER. It keyed on `id`
//      alone, and sessionId arrives straight from the request body — so a
//      client-supplied id matching another user's row took the UPDATE branch
//      and incremented THEIR score, question count and time, with the attempts
//      parented to their session by the FK.
//
//   2. Everything must commit in ONE transaction per chunk. Attempts used to
//      commit in one transaction and theta/streak in a second, so a failure
//      between them left the attempts durable and the ability update lost
//      permanently: the retry saw every row as a duplicate and took the
//      pure-replay path, which skips the theta update entirely.
const prisma = require('../src/config/db');
const { recordAttempts } = require('../src/services/telemetryService');

const USER = 'uid-owner';
const OTHER = 'uid-other';

// Captures what the handler asked the database to do, without a database.
function makeTxClient(calls) {
    const rec = (name) => (args) => { calls.push({ name, args }); return Promise.resolve({}); };
    return {
        // The row lock, then the one read of everything the batch continues from (readSaved).
        $queryRaw: (...a) => {
            calls.push({ name: '$queryRaw', args: a });
            return Promise.resolve(String(a[0]).includes('FOR UPDATE')
                ? [{ thetaRating: 0.2, standardError: 0.5, globalStreak: 4 }]
                : [{ hasSession, recorded: [], calendar: [], mastery: null, cards: null, abilities: null, lastTheta: null }]);
        },
        $executeRaw: (...a) => { calls.push({ name: '$executeRaw', args: a }); return Promise.resolve(1); },
        questionAttempt: {
            createMany: (args) => { calls.push({ name: 'questionAttempt.createMany', args }); return Promise.resolve({ count: args.data.length }); },
        },
        examSession: {
            // Mirrors the real shape: an owner-filtered updateMany, and a create
            // only when it matched nothing. `count: 0` is the interesting case —
            // a session id that does not belong to this user.
            updateMany: (args) => {
                calls.push({ name: 'examSession.updateMany', args });
                return Promise.resolve({ count: examSessionUpdateCount });
            },
            create: rec('examSession.create'),
        },
        user: { update: rec('user.update') },
        thetaHistory: { create: rec('thetaHistory.create') },
    };
}

let calls;
let txCount;
// Whether the owner-scoped read finds the session, and how many rows the
// owner-scoped updateMany then matches. Not found, or 0 = the session does not
// belong to this caller (or does not exist yet), which is what drives the create.
let hasSession;
let examSessionUpdateCount;

beforeEach(() => {
    calls = [];
    txCount = 0;
    hasSession = false;
    examSessionUpdateCount = 1;

    vi.spyOn(prisma.question, 'findMany').mockResolvedValue([
        { id: 'q1', answer: 'A', difficulty: 1, subject: 'EE', subtopic: 'AC Electric Circuits', irtA: 1, irtB: 0, irtC: 0.2 },
    ]);
    vi.spyOn(prisma.topic, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma, '$transaction').mockImplementation(async (fn) => {
        txCount += 1;
        return fn(makeTxClient(calls));
    });
});

afterEach(() => { vi.restoreAllMocks(); });

const sqlOf = (call) => (Array.isArray(call.args[0]) ? call.args[0].join('?') : String(call.args[0]));

const oneAttempt = (sessionId) => ({
    userId: USER,
    sessionId,
    mode: 'BOARD_SIM',
    targetSubject: 'EE',
    attempts: [{ questionId: 'q1', userAnswer: 'A', clientAttemptId: 'cid-1', timeSpentMs: 4200 }],
});

describe('ExamSession ownership', () => {
    it('carries userId in the read and the update predicate, never keys on id alone', async () => {
        hasSession = true;
        await recordAttempts(oneAttempt('sess-belonging-to-someone-else'));

        const read = calls.filter((c) => c.name === '$queryRaw')[1];
        expect(read.args[0].join('?')).toContain('FROM "ExamSession" WHERE "id" = ? AND "userId" = ?');
        expect(read.args.slice(1, 3)).toEqual(['sess-belonging-to-someone-else', USER]);
        const update = calls.find((c) => c.name === 'examSession.updateMany');
        expect(update).toBeDefined();

        // The whole point: a foreign session id must MATCH NOTHING rather than
        // take an update branch and increment another user's score.
        expect(update.args.where).toEqual({
            id: 'sess-belonging-to-someone-else',
            userId: USER,
        });
    });

    it.each([[false, 1], [true, 0]])('creates the session, owned by the caller, when none of theirs is there (read: %s, updated: %s)', async (found, updated) => {
        hasSession = found;
        examSessionUpdateCount = updated;
        await recordAttempts(oneAttempt('sess-new'));

        const create = calls.find((c) => c.name === 'examSession.create');
        expect(create).toBeDefined();
        expect(create.args.data.userId).toBe(USER);
        // A session id owned by SOMEONE ELSE lands here too — and fails on the
        // primary key, which is the correct outcome: reject the batch rather
        // than corrupt their exam history.
        expect(create.args.data.id).toBe('sess-new');
    });

    it('does NOT create when the owner-scoped update already applied', async () => {
        hasSession = true;
        await recordAttempts(oneAttempt('sess-mine'));

        expect(calls.find((c) => c.name === 'examSession.updateMany')).toBeDefined();
        expect(calls.find((c) => c.name === 'examSession.create')).toBeUndefined();
    });

    it('writes no session at all when none was supplied', async () => {
        await recordAttempts({ ...oneAttempt(null), sessionId: null });
        expect(calls.find((c) => c.name === 'examSession.updateMany')).toBeUndefined();
        expect(calls.find((c) => c.name === 'examSession.create')).toBeUndefined();
    });
});

describe('single-transaction write path', () => {
    it('commits attempts, activity, ability and streak in ONE transaction', async () => {
        await recordAttempts(oneAttempt('sess-1'));

        // One chunk of one attempt => exactly one transaction.
        expect(txCount).toBe(1);

        const names = calls.map((c) => c.name);
        expect(names).toContain('questionAttempt.createMany');
        for (const table of ['ActivityLog', 'UserTopicPerformance', 'UserAbility']) {
            expect(calls.filter((c) => c.name === '$executeRaw' && sqlOf(c).includes(`INSERT INTO "${table}"`))).toHaveLength(1);
        }
        expect(names).toContain('user.update');   // theta + streak
    });

    it('takes the user row lock BEFORE reading what the batch continues from', async () => {
        await recordAttempts(oneAttempt('sess-1'));

        const lockIdx = calls.findIndex((c) => c.name === '$queryRaw');
        const readIdx = calls.findIndex((c, i) => c.name === '$queryRaw' && i > lockIdx);
        const writeIdx = calls.findIndex((c) => c.name === 'questionAttempt.createMany');

        // Ordering is the fix for the streak double-increment: the "is this the
        // first activity today?" decision used to be made in a separate,
        // UNLOCKED transaction and only consumed under the lock, so two tabs
        // flushing the day's first batch both saw "no activity yet" and both
        // incremented — 7 became 9 in a single day.
        expect(lockIdx).toBeGreaterThanOrEqual(0);
        expect(readIdx).toBeLessThan(writeIdx);
        expect(String(calls[lockIdx].args[0])).toContain('FOR UPDATE');
        // In a statement of its own: one that waits for the lock reads the other
        // tables as they were before the wait.
        expect(sqlOf(calls[lockIdx])).not.toContain('ActivityLog');
        expect(sqlOf(calls[readIdx])).toContain('"ActivityLog"');
    });

    it('records the user as its own streak/theta subject', async () => {
        await recordAttempts(oneAttempt('sess-1'));
        const userUpdate = calls.find((c) => c.name === 'user.update');
        expect(userUpdate.args.where).toEqual({ id: USER });
        expect(userUpdate.args.data).toHaveProperty('globalStreak');
        expect(userUpdate.args.data).toHaveProperty('thetaRating');
    });
});

describe('timing is clamped before it reaches the column', () => {
    it('caps an out-of-range duration instead of letting createMany throw', async () => {
        await recordAttempts({
            ...oneAttempt('sess-1'),
            attempts: [{ questionId: 'q1', userAnswer: 'A', clientAttemptId: 'cid-1', timeSpentMs: 5e9 }],
        });

        const create = calls.find((c) => c.name === 'questionAttempt.createMany');
        const row = create.args.data[0];
        // int4 max is 2_147_483_647; an unclamped 5e9 aborted the WHOLE batch.
        expect(row.timeSpentMs).toBeLessThanOrEqual(2_147_483_647);
        expect(row.timeSpentMs).toBe(3_600_000);
    });
});

describe('cross-user isolation of the recorded rows', () => {
    it('stamps every attempt with the calling user, never the payload user', async () => {
        await recordAttempts({
            ...oneAttempt('sess-1'),
            attempts: [{ questionId: 'q1', userAnswer: 'A', clientAttemptId: 'cid-1', userId: OTHER }],
        });

        const create = calls.find((c) => c.name === 'questionAttempt.createMany');
        expect(create.args.data[0].userId).toBe(USER);
    });
});

describe('spaced review is scheduled inside the same transaction', () => {
    it('a missed answer upserts its SRS card in the attempt transaction', async () => {
        await recordAttempts({
            ...oneAttempt('sess-1'),
            attempts: [{ questionId: 'q1', userAnswer: 'B', confidenceLevel: 'HIGH', clientAttemptId: 'cid-9', timeSpentMs: 4200 }],
        });

        expect(txCount).toBe(1);
        const upsert = calls.find((c) => c.name === '$executeRaw' && sqlOf(c).includes('INSERT INTO "SRSCard"'));
        expect(upsert).toBeDefined();
        expect(sqlOf(upsert)).toContain('ON CONFLICT ("userId", "questionId")');
        // Owner-scoped read of the existing cards it continues from.
        const read = calls.filter((c) => c.name === '$queryRaw')[1];
        expect(sqlOf(read)).toContain('FROM "SRSCard" WHERE "userId" = ?');
    });

    it('a confident correct answer to a question with no card schedules nothing', async () => {
        await recordAttempts({
            ...oneAttempt('sess-1'),
            attempts: [{ questionId: 'q1', userAnswer: 'A', confidenceLevel: 'HIGH', clientAttemptId: 'cid-10', timeSpentMs: 4200 }],
        });
        expect(calls.find((c) => c.name === '$executeRaw' && sqlOf(c).includes('"SRSCard"'))).toBeUndefined();
    });

    it('the topic rollup records when the topic was last practised', async () => {
        await recordAttempts(oneAttempt('sess-1'));
        const rollup = calls.find((c) => c.name === '$executeRaw' && sqlOf(c).includes('INSERT INTO "UserTopicPerformance"'));
        expect(sqlOf(rollup)).toContain('"lastPracticedAt"');
        expect(sqlOf(rollup)).toContain('GREATEST');
    });
});

describe('recordAttempts writes serverGraded', () => {
    it('marks an attempt with a userAnswer as server-graded, and a self-graded one as not', async () => {
        await recordAttempts({
            ...oneAttempt('sess-1'),
            attempts: [
                { questionId: 'q1', userAnswer: 'A', clientAttemptId: 'cid-sg-1' },
                { questionId: 'q1', isCorrect: true, clientAttemptId: 'cid-sg-2' },
            ],
        });

        const create = calls.find((c) => c.name === 'questionAttempt.createMany');
        const byCid = Object.fromEntries(create.args.data.map((r) => [r.clientAttemptId, r]));
        expect(byCid['cid-sg-1'].serverGraded).toBe(true);
        expect(byCid['cid-sg-2'].serverGraded).toBe(false);
        // The other transient fields are still stripped before the insert.
        expect(byCid['cid-sg-1']).not.toHaveProperty('_serverGraded');
        expect(byCid['cid-sg-1']).not.toHaveProperty('_difficulty');
    });
});
