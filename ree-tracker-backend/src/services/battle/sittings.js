// src/services/battle/sittings.js
//
// A player's battle as a sitting: their answers in the statistics, and the review. Recorded
// after the places, not before them: it takes a few seconds each, and a full room waited for
// everybody's. Nothing is lost if the server stops in between: the finished row holds the
// answers, and the sweep records any that has no sitting.

'use strict';

const { Prisma } = require('@prisma/client');
const prisma = require('../../config/db');
// Called through the module objects (not destructured) so tests can patch them.
const telemetryService = require('../telemetryService');
const examHistory = require('../examHistory');
const logger = require('../../utils/logger');
const { gate } = require('../../utils/gate');
const { emitterFor } = require('./room');

// Recording a sitting holds a database connection for a few seconds, and a full room submits
// together at the end. All at once they took the whole pool (8): the rest timed out waiting,
// and so did anyone else using the app (2026-12-27).
const recording = gate(4);

// It also locks the player's row, which the ratings need, so it waits until nobody has
// finished for this long: the last few of a full room go first, and their places with them.
const pace = { quietMs: 3000 };

const idOf = (battleId, userId) => `${battleId}:${userId}`;
const queued = new Map(); // id → sitting, not started
const running = new Map(); // id → its promise
let quiet = null;

/** The attempt ids are the same every time, so recording one again adds nothing. */
async function persist({ battleId, userId, answers, finishedAt, assignedExamId }) {
    const sessionId = idOf(battleId, userId);
    await telemetryService.recordAttempts({
        userId,
        sessionId,
        mode: 'BATTLE',
        attempts: Object.entries(answers).map(([questionId, a]) => ({
            ...a,
            questionId,
            // A blank is marked so the review says "left blank", not "not recorded".
            blank: a.userAnswer == null,
            clientAttemptId: `${sessionId}:${questionId}`,
            // One recorded late still counts on the day it was played.
            answeredAt: finishedAt,
        })),
    });
    await examHistory.finalizeSession({ userId, sessionId, meta: { kind: 'battle', ...(assignedExamId ? { assignedExamId } : {}) } });
}

/** Record a queued one now; one already on its way is waited for. Whether it is saved. */
function start(id) {
    const sitting = queued.get(id);
    if (!sitting) return running.get(id) ?? Promise.resolve(false);
    queued.delete(id);
    const { battleId, userId } = sitting;
    const p = persist(sitting).then(
        () => { emitterFor(null).to(battleId).emit('sitting-saved', { id: userId }); return true; },
        (err) => { logger.warn('battle sitting not saved; the sweep tries again', { battleId, userId, error: err.message }); return false; },
    ).finally(() => running.delete(id));
    running.set(id, p);
    return p;
}

const startAll = () => Promise.all(Array.from(queued.keys(), (id) => recording(() => (queued.has(id) ? start(id) : null))));

/** Record a player's sitting once the room has gone quiet. Nothing waits for it. */
function recordSitting(sitting) {
    queued.set(idOf(sitting.battleId, sitting.userId), sitting);
    clearTimeout(quiet);
    quiet = setTimeout(startAll, pace.quietMs);
    quiet.unref?.();
}

/**
 * Finished players with answers and no finished sitting. Not one from before the learner
 * reset their statistics: they asked for it to be gone.
 */
const missing = (which) => prisma.$queryRaw`
    SELECT p."battleId", p."userId", p."answers", p."finishedAt", b."config"->>'assignedExamId' AS "assignedExamId"
    FROM "BattleParticipant" p JOIN "Battle" b ON b."id" = p."battleId" JOIN "User" u ON u."id" = p."userId"
    LEFT JOIN "ExamSession" s ON s."id" = p."battleId" || ':' || p."userId"
    WHERE ${which} AND p."finishedAt" IS NOT NULL AND p."answers" <> '{}'::jsonb
      AND (s."id" IS NULL OR s."config"->>'finalizedAt' IS NULL)
      AND (u."analyticsResetAt" IS NULL OR u."analyticsResetAt" < p."finishedAt")
    LIMIT 100`;

/** The review was opened before its sitting was recorded: record it now. */
async function ensureSitting(sessionId) {
    if (queued.has(sessionId) || running.has(sessionId)) return start(sessionId);
    const [battleId, userId] = sessionId.split(':');
    if (!userId) return false;
    const [row] = await missing(Prisma.sql`p."battleId" = ${battleId} AND p."userId" = ${userId}`);
    if (!row) return false;
    queued.set(sessionId, row);
    return start(sessionId);
}

/** The sweep's part: any left behind by a restart or a failed save. Returns how many it saved. */
async function recordMissingSittings() {
    // Two minutes: the ordinary way has had its turn. Two days: the server was down at most that long.
    const rows = await missing(Prisma.sql`p."finishedAt" BETWEEN (now() AT TIME ZONE 'utc') - interval '2 days' AND (now() AT TIME ZONE 'utc') - interval '2 minutes'`);
    const left = rows.filter((r) => !queued.has(idOf(r.battleId, r.userId)) && !running.has(idOf(r.battleId, r.userId)));
    for (const r of left) queued.set(idOf(r.battleId, r.userId), r);
    const saved = (await Promise.all(left.map((r) => recording(() => start(idOf(r.battleId, r.userId)))))).filter(Boolean).length;
    if (saved) logger.info('battle sweep saved sittings left behind', { saved });
    return saved;
}

module.exports = { recordSitting, ensureSitting, recordMissingSittings, pace };
