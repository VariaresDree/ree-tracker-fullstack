// src/services/telemetryService.js
// Shared telemetry-writing helper used by /api/analytics/telemetry-bulk,
// /api/exams/grade, and /api/battles/:id/submit so every answered question
// from anywhere in the app lands in QuestionAttempt + ActivityLog and updates
// the user's IRT theta + lastActive.
const prisma = require('../config/db');
const { mapAttemptRows, partitionNewAttempts, aggregateTopicRollups } = require('./telemetryHelpers');
const { saveSession, saveActivity, nextStreak, saveTopics, saveReviewCards, saveAbility } = require('./telemetrySteps');
const { resolveTopic } = require('./topicResolver');
const dashboardCache = require('./dashboardCache');
const readinessCache = require('./readinessCache');
const forecastCache = require('./forecastCache');
const logger = require('../utils/logger');

// Manila calendar-day helpers — single source of truth in utils/manilaDate.js
// (also used by the raw-SQL bucketing in analyticsRoutes.js, which needs a
// different, two-step expression than these JS-side ones do — see that file
// for why).
const { todayManila } = require('../utils/manilaDate');

/**
 * How many attempts are written per transaction. An offline outbox flush can
 * carry up to 500 attempts (telemetrySchemas cap); writing them in ONE
 * interactive transaction meant ~45 sequential round-trips (one ActivityLog
 * upsert per Manila day + one UserTopicPerformance update per topic), which on
 * a Render->Supabase RTT blew Prisma's transaction budget. The whole batch then
 * rolled back, the endpoint 500'd, and the client retried the same oversized
 * batch forever. Chunking bounds the work per transaction so a large flush
 * makes forward progress instead of failing as a unit.
 */
const ATTEMPT_CHUNK_SIZE = 100;

// Interactive-transaction budget. Prisma's defaults (maxWait 2s / timeout 5s)
// are tuned for same-host Postgres; this service talks to Supabase over the
// public internet, so a chunk of 100 attempts legitimately needs longer than 5s
// under load. Explicit values make the budget a decision rather than a default.
const TX_OPTS = { maxWait: 5_000, timeout: 20_000 };

function chunkRows(rows, size) {
    const out = [];
    for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
    return out;
}

/**
 * A batch graded against the bank, as recordAttempts stores it: one read, nothing written.
 * A battle takes a player's score from here before their sitting is recorded.
 */
async function gradeAttempts({ userId, attempts, sessionId = null, mode = 'LEGACY' }) {
    const questionIds = attempts.map((a) => a.questionId).filter(Boolean);
    const masterQuestions = questionIds.length
        ? await prisma.question.findMany({
            where: { id: { in: questionIds } },
            select: { id: true, answer: true, options: true, difficulty: true, subject: true, subtopic: true, irtA: true, irtB: true, irtC: true },
        })
        : [];
    const qMap = Object.create(null);
    for (const q of masterQuestions) qMap[q.id] = q;
    // Required here, not at the top: questionReplace pulls in the rollup services.
    // eslint-disable-next-line global-require
    const { translateStaleAnswers } = require('./questionReplace');

    // Mapping is a pure helper (telemetryHelpers.mapAttemptRows) so the
    // server-canonical naming/grading rules are unit-testable: master-question
    // subject/subtopic win over the client's copy (Phase 3.3 — a stale offline
    // pack may still send a pre-taxonomy label), and grading discrepancies are
    // surfaced, not silent.
    return mapAttemptRows(await translateStaleAnswers(attempts, qMap), qMap, { userId, sessionId, mode });
}

/**
 * Record a batch of answered questions for a user.
 *
 * The attempt rows, the ActivityLog ledger, the topic rollups, the BKT fold,
 * theta and the streak all commit as ONE transaction per chunk, under a
 * `SELECT ... FOR UPDATE` row lock on the user. Splitting them across two
 * transactions (the previous design) produced two defects: concurrent first
 * batches of a Manila day each decided "this is the first activity today"
 * before either had committed its ActivityLog row and both incremented the
 * streak; and a failure between the two transactions committed the attempts
 * but lost the ability update permanently, because the retry saw every row as
 * a duplicate and took the pure-replay path.
 *
 * If a non-null `sessionId` is provided but no matching ExamSession row exists
 * (the common case — frontend mints a UUID per session), the ExamSession is
 * upserted FIRST so the QuestionAttempt FK is satisfied.
 *
 * @param {object} opts
 * @param {string} opts.userId
 * @param {Array<{questionId, userAnswer?, isCorrect?, confidenceLevel?, timeSpentMs?, subject?, subtopic?}>} opts.attempts
 * @param {string} [opts.sessionId] — optional ExamSession id; auto-created if needed
 * @param {string} [opts.mode] — quiz mode tag (ACTIVE_REVIEW | BOARD_SIM | GAUNTLET | COMBAT | BATTLE)
 * @param {string} [opts.targetSubject] — subject the session is targeting (for the auto-created ExamSession)
 * @returns {Promise<{ written: number, updatedTheta: number, sessionId: string|null }>}
 */
async function recordAttempts({ userId, attempts, sessionId = null, mode = 'LEGACY', targetSubject = null }) {
    if (!Array.isArray(attempts) || attempts.length === 0) {
        return { written: 0, updatedTheta: null, sessionId: null, graded: [] };
    }

    const { mapped, gradeDiscrepancies } = await gradeAttempts({ userId, attempts, sessionId, mode });

    if (gradeDiscrepancies.length > 0) {
        logger.warn('telemetry grading discrepancy (server score is canonical)', {
            userId, mode, count: gradeDiscrepancies.length, samples: gradeDiscrepancies.slice(0, 10),
        });
    }

    // `skipped` makes silent drops observable: attempts whose questionId
    // isn't in the Question table (e.g. unsaved AI-generated items) used to
    // vanish without a trace, undercounting sessions.
    const skipped = attempts.length - mapped.length;

    if (mapped.length === 0) {
        return { written: 0, received: attempts.length, skipped, deduped: 0, updatedTheta: null, sessionId: null, graded: [] };
    }

    const today = todayManila();

    // Resolve taxonomy FKs BEFORE opening any transaction. resolveTopic reads a
    // TTL-cached index, but a cache miss issues prisma.topic.findMany on the
    // MODULE-level client — a second pool checkout. Doing that from inside an
    // interactive transaction (which already holds a connection) deadlocks the
    // pool once concurrent writers reach its size: every transaction ends up
    // waiting for a connection only a transaction can release. Resolution reads
    // slow-moving reference data, so hoisting it costs nothing in correctness
    // and removes the cycle entirely.
    const topicIdByKey = new Map();
    for (const r of aggregateTopicRollups(mapped)) {
        const key = `${r.subject}\u0000${r.topic}`;
        if (topicIdByKey.has(key)) continue;
        topicIdByKey.set(key, (await resolveTopic(r.subject, r.topic))?.id ?? null);
    }

    let resolvedSessionId = sessionId;
    let writtenCount = 0;
    let dedupedCount = 0;
    let updatedTheta = null;
    let sawAnyWrite = false;

    /**
     * Write one chunk. Ordering is load-bearing: the `SELECT ... FOR UPDATE` on
     * User is taken FIRST, before the ActivityLog read that decides
     * `addedDay` (saveActivity), so a concurrent writer observes this one's
     * committed ActivityLog row instead of racing it.
     */
    const runChunk = async (db, rows) => {
        // 1. Serialize same-user writers.
        const [user] = await db.$queryRaw`SELECT "thetaRating", "standardError", "globalStreak" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;

        // 2. Hard dedupe: rows whose clientAttemptId this user already recorded
        //    are replays (retry after a timeout the server actually completed,
        //    app-reopen re-flush, etc.) — grade them, but write NOTHING.
        const claimedIds = rows.map((m) => m.clientAttemptId).filter(Boolean);
        const existing = claimedIds.length
            ? await db.questionAttempt.findMany({
                where: { userId, clientAttemptId: { in: claimedIds } },
                select: { clientAttemptId: true },
            })
            : [];
        const partition = partitionNewAttempts(new Set(existing.map((e) => e.clientAttemptId)), rows);
        const newOnly = partition.newOnly;
        dedupedCount += partition.duplicates.length;

        if (newOnly.length === 0) return; // pure replay — nothing to write

        sawAnyWrite = true;

        // 3. The session row, so the QuestionAttempt FK is satisfied.
        if (sessionId) await saveSession(db, { userId, sessionId, mode, targetSubject, rows: newOnly });
        resolvedSessionId = sessionId || null;

        const attemptsData = newOnly.map(({ _difficulty, _a, _b, _c, _serverGraded, sessionId: _s, ...rest }) => ({
            ...rest,
            // Persisted so the rankings can tell an answer the server graded
            // from one the learner marked themselves.
            serverGraded: Boolean(_serverGraded),
            sessionId: resolvedSessionId,
        }));
        // skipDuplicates backstops the race where two identical batches pass
        // the pre-select simultaneously — the (userId, clientAttemptId) unique
        // index turns the loser's insert into a no-op.
        //
        // `count` is how many rows were ACTUALLY inserted, which can be fewer
        // than newOnly.length when that race fires. The ActivityLog increments
        // below MUST use it: incrementing by the intended count instead was how
        // the streak ledger drifted permanently above the real attempt count.
        const { count: insertedCount } = await db.questionAttempt.createMany({
            data: attemptsData,
            skipDuplicates: true,
        });
        writtenCount += insertedCount;

        // 4 to 6. Everything counted from the new rows (services/telemetrySteps).
        const { addedDay } = await saveActivity(db, { userId, rows: attemptsData, insertedCount });
        await saveTopics(db, { userId, rows: newOnly, topicIdByKey });
        await saveReviewCards(db, { userId, rows: newOnly });
        const streak = await nextStreak(db, { userId, user, addedDay });
        const ability = await saveAbility(db, { userId, user, rows: newOnly, streak, today });
        updatedTheta = ability.theta;
    };

    for (const rows of chunkRows(mapped, ATTEMPT_CHUNK_SIZE)) {
        await prisma.$transaction(async (db) => { await runChunk(db, rows); }, TX_OPTS);
    }

    // One choke point for cache freshness: every write surface funnels through
    // recordAttempts (telemetry-bulk, exams/grade, exams/submit, battle-submit),
    // so neither the dashboard NOR the readiness score serves a stale payload
    // after ANY kind of session. readinessCache was never busted here, so
    // /api/readiness lagged the dashboard by up to 60s post-session.
    dashboardCache.invalidate(userId);
    readinessCache.invalidate(userId);
    forecastCache.invalidate(userId);

    // Pure replay across every chunk: grade from the master answers but leave
    // every aggregate untouched, and report the user's CURRENT theta so clients
    // don't clobber their local value with null.
    if (!sawAnyWrite) {
        const user = await prisma.user.findUnique({ where: { id: userId }, select: { thetaRating: true } });
        return {
            written: 0,
            received: attempts.length,
            skipped,
            deduped: dedupedCount,
            updatedTheta: user?.thetaRating ?? null,
            sessionId: resolvedSessionId,
            graded: mapped.map((m) => ({ questionId: m.questionId, isCorrect: m.isCorrect })),
        };
    }

    return {
        written: writtenCount,
        received: attempts.length,
        skipped,
        deduped: dedupedCount,
        updatedTheta,
        sessionId: resolvedSessionId,
        // Server-side grading verdicts (from Question.answer) for the FULL
        // batch — replayed battle submits still need their score.
        graded: mapped.map((m) => ({ questionId: m.questionId, isCorrect: m.isCorrect })),
    };
}

module.exports = { recordAttempts, gradeAttempts, todayManila };
