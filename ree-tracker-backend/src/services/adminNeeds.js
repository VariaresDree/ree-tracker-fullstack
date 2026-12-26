// src/services/adminNeeds.js
//
// Admin's front page: how many of each thing is waiting for the reviewer. Counts
// only, each decided as its own screen decides it.
'use strict';

const prisma = require('../config/db');
const battleNights = require('./battleNights');
const { jobHealth } = require('./jobRuns');
const questionBankCache = require('./questionBankCache');

const DAY_MS = 24 * 60 * 60 * 1000;
const QUIET_DAYS = 7;

// This one reads the whole bank, up to two seconds of it, so it's kept until a
// question changes: every write through the question routes clears the cache.
const pendingExplanations = () => questionBankCache.load('pending-explanations', questionBankCache.TTL_MS, () => prisma.question.count({
    where: { explanationStatus: 'PENDING', fixedExplanation: { not: null } },
}));

/**
 * @returns {Promise<{ asOf: string, counts: Record<string, number>, jobs: { job: string, state: 'failed' | 'late' }[] | null }>}
 *   `jobs`: the ones in trouble; null when they couldn't be checked
 */
async function adminNeeds(now = new Date()) {
    const quiet = new Date(now.getTime() - QUIET_DAYS * DAY_MS);
    const longQuiet = new Date(now.getTime() - 2 * QUIET_DAYS * DAY_MS);
    const [[counts], explanations, nights, jobs] = await Promise.all([
        prisma.$queryRaw`
            WITH last AS (
                SELECT MAX(a."createdAt") AS "at" FROM "QuestionAttempt" a
                JOIN "User" u ON u."id" = a."userId" AND u."role" = 'USER'
                GROUP BY a."userId"
            )
            SELECT
                (SELECT COUNT(DISTINCT "questionId") FROM "QuestionFlag" WHERE "resolvedAt" IS NULL)::int AS "reports",
                (SELECT COUNT(DISTINCT "aboutId") FROM "ProfileReport")::int AS "profiles",
                (SELECT COUNT(*) FROM "QuestionPendingReview" WHERE "status" = 'PENDING')::int AS "questions",
                ((SELECT COUNT(*) FROM "ReferenceCard" WHERE "status" = 'PENDING')
                    + (SELECT COUNT(*) FROM "ReferenceCardRevision" WHERE "status" = 'PENDING'))::int AS "cards",
                (SELECT COUNT(*) FROM "QuestionCheck" c
                    JOIN "Question" q ON q."id" = c."questionId" AND q."isFlagged" = false
                    WHERE c."resolvedAt" IS NULL AND c."reason" <> 'repeats-another')::int AS "keyChecks",
                (SELECT COUNT(*) FROM "QuestionCheck" c
                    JOIN "Question" q ON q."id" = c."questionId" AND q."isFlagged" = false
                    WHERE c."resolvedAt" IS NULL AND c."reason" = 'repeats-another')::int AS "repeats",
                (SELECT COUNT(*) FROM "AppError" WHERE "lastSeenAt" >= ${quiet})::int AS "errors",
                (SELECT COUNT(*) FROM last WHERE "at" >= ${quiet})::int AS "active",
                (SELECT COUNT(*) FROM last WHERE "at" < ${quiet})::int AS "quiet",
                (SELECT COUNT(*) FROM last WHERE "at" < ${quiet} AND "at" >= ${longQuiet})::int AS "newlyQuiet"`,
        pendingExplanations(),
        battleNights.listNights(null, now.getTime()), // the one on now included
        jobHealth(now).then((all) => all
            .map((j) => ({ job: j.job, state: j.last && !j.last.ok ? 'failed' : j.late ? 'late' : null }))
            .filter((j) => j.state)).catch(() => null),
    ]);
    return { asOf: now.toISOString(), counts: { ...counts, explanations, nights: nights.length }, jobs };
}

module.exports = { adminNeeds, QUIET_DAYS };
