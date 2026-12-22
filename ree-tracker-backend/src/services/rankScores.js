// src/services/rankScores.js
// The per-learner ranking-score cache (RankScore) behind the Overall list.
// Only a learner's FIRST graded answer to each question counts, so repeating a
// question cannot lift the score. refreshRankScores runs inside the leaderboard
// rebuild: it recomputes at most a handful of learners per call (new answers, or
// a day-old score so recency decay applies without a cron).
'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const { normalizeSubject } = require('@ree/shared');
const { itemParams } = require('../engine/irt');
const { rankScoreFor, answerWeight, WINDOW_DAYS } = require('../engine/rankScore');
const { getSyllabusWeights } = require('./questionPool');

const DAY_MS = 24 * 60 * 60 * 1000;
// One rebuild stays short: the rest catch up on later rebuilds.
const MAX_USERS_PER_REFRESH = 25;
// Stored item parameters are trusted only once this many answers fed them.
const MIN_CALIBRATION_N = 30;
// Same 30-day "active" window the leaderboard ranks within.
const ACTIVE_DAYS = 30;

/**
 * The learner's graded first tries inside the ranking window, one row per
 * question: the earliest graded attempt (by the day it was answered), kept only
 * if that earliest one is itself in the window. A later retry never replaces it.
 * Graded = the server graded it, or an option was submitted.
 *
 * A question first met in a lesson's quick check has no first try, right or
 * wrong: its solution was shown (services/lessonCards). Those answers aren't
 * stored, but the review card each started is, and only a lesson can make a card
 * older than every answer to its question (telemetry writes both at once; the
 * minute is for long writes). An answer's time is the earlier of when it was
 * given and when it arrived: an offline one can arrive days late, and a device's
 * clock can run ahead.
 */
async function firstTries(userId, now = new Date()) {
    const cutoff = new Date(now.getTime() - WINDOW_DAYS * DAY_MS);
    return prisma.$queryRaw`
        SELECT t."questionId", t."subject", t."isCorrect", t."at",
               t."irtA", t."irtB", t."irtC", t."calibrationN", t."difficulty"
        FROM (
            SELECT DISTINCT ON (qa."questionId")
                   qa."questionId", qa."subject", qa."isCorrect",
                   COALESCE(qa."answeredAt", qa."createdAt") AS "at",
                   q."irtA", q."irtB", q."irtC", q."calibrationN", q."difficulty"
            FROM "QuestionAttempt" qa
            JOIN "Question" q ON q."id" = qa."questionId"
            WHERE qa."userId" = ${userId}
              AND (qa."serverGraded" = true
                   OR (qa."selectedAnswer" IS NOT NULL AND qa."selectedAnswer" <> ''))
            ORDER BY qa."questionId", COALESCE(qa."answeredAt", qa."createdAt") ASC
        ) t
        WHERE t."at" >= ${cutoff}
          AND NOT EXISTS (
              SELECT 1 FROM "SRSCard" c
              WHERE c."userId" = ${userId} AND c."questionId" = t."questionId"
                AND c."createdAt" < (SELECT MIN(LEAST(a."answeredAt", a."createdAt")) FROM "QuestionAttempt" a
                                     WHERE a."userId" = ${userId} AND a."questionId" = t."questionId") - INTERVAL '1 minute')`;
}

/**
 * Rows → { Mathematics: [...], ESAS: [...], EE: [...] } of weighted responses
 * for rankScoreFor. De-duplicates by question (earliest wins) as a guard on top
 * of the SQL, and drops anything older than the window.
 * `params` maps a question to its 3PL parameters: the shared rule for Rankings,
 * the forecast's own scale for the forecast (engine/forecast).
 */
function toResponses(rows, now = new Date(), params = itemParams) {
    const nowMs = now.getTime();
    const cutoffMs = nowMs - WINDOW_DAYS * DAY_MS;
    const sorted = (rows || [])
        .map((r) => ({ r, at: new Date(r.at).getTime() }))
        .filter((x) => Number.isFinite(x.at))
        .sort((x, y) => x.at - y.at);
    const seen = new Set();
    const bySubject = { Mathematics: [], ESAS: [], EE: [] };
    for (const { r, at } of sorted) {
        if (seen.has(r.questionId)) continue;
        seen.add(r.questionId);
        if (at < cutoffMs) continue;
        const subject = normalizeSubject(r.subject);
        if (!bySubject[subject]) continue;
        const calibrated = (r.calibrationN ?? 0) >= MIN_CALIBRATION_N;
        const { a, b, c } = calibrated
            ? params({ irtA: r.irtA, irtB: r.irtB, irtC: r.irtC, difficulty: r.difficulty })
            : params({ difficulty: r.difficulty });
        bySubject[subject].push({
            correct: !!r.isCorrect,
            a, b, c,
            weight: answerWeight((nowMs - at) / DAY_MS),
        });
    }
    return bySubject;
}

/** Monday of the Manila week containing `date`, as 'YYYY-MM-DD'. */
function manilaWeekStart(date = new Date()) {
    // Manila is UTC+8 all year: shift, then read the calendar in UTC.
    const d = new Date(new Date(date).getTime() + 8 * 60 * 60 * 1000);
    const sinceMonday = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - sinceMonday);
    return d.toISOString().slice(0, 10);
}

/**
 * Recompute RankScore for learners who need it: no row yet but some attempt, an
 * attempt newer than the row, or a row over a day old for a learner active in
 * the last 30 days. Oldest first, at most
 * MAX_USERS_PER_REFRESH per call.
 * @returns {Promise<number>} learners recomputed
 */
async function refreshRankScores(now = new Date()) {
    const dayAgo = new Date(now.getTime() - DAY_MS);
    // Decay alone only matters for learners who can be ranked (active in the
    // last 30 days); a dormant learner is recomputed when they answer again.
    const activeSince = new Date(now.getTime() - ACTIVE_DAYS * DAY_MS);
    const due = await prisma.$queryRaw`
        SELECT u."id"
        FROM "User" u
        LEFT JOIN "RankScore" r ON r."userId" = u."id"
        WHERE (r."userId" IS NULL
               AND EXISTS (SELECT 1 FROM "QuestionAttempt" a WHERE a."userId" = u."id"))
           OR (r."userId" IS NOT NULL
               AND ((r."computedAt" < ${dayAgo} AND u."lastActive" >= ${activeSince})
                    OR EXISTS (SELECT 1 FROM "QuestionAttempt" a
                               WHERE a."userId" = u."id" AND a."createdAt" > r."computedAt")))
        ORDER BY COALESCE(r."computedAt", TIMESTAMP 'epoch') ASC
        LIMIT ${MAX_USERS_PER_REFRESH}`;
    if (!due || due.length === 0) return 0;

    const weights = await getSyllabusWeights();
    let done = 0;
    for (const { id } of due) {
        try {
            const rows = await firstTries(id, now);
            const { score, se, subjects, items } = rankScoreFor(toResponses(rows, now), weights);
            await prisma.rankScore.upsert({
                where: { userId: id },
                create: { userId: id, score, se, subjects, items, computedAt: now },
                update: { score, se, subjects, items, computedAt: now },
            });
            done += 1;
        } catch (err) {
            logger.warn('rank score refresh failed for a learner', { userId: id, error: err.message });
        }
    }
    return done;
}

/**
 * True while some learner with answers has no RankScore row yet: the cache is
 * still filling (launch, or a long idle spell). A busy day of new answers from
 * already-scored learners is not a backlog.
 */
async function hasUnscoredLearners() {
    const rows = await prisma.$queryRaw`
        SELECT 1 AS "x" FROM "User" u
        WHERE NOT EXISTS (SELECT 1 FROM "RankScore" r WHERE r."userId" = u."id")
          AND EXISTS (SELECT 1 FROM "QuestionAttempt" a WHERE a."userId" = u."id")
        LIMIT 1`;
    return Array.isArray(rows) && rows.length > 0;
}

module.exports = {
    firstTries,
    hasUnscoredLearners,
    toResponses,
    manilaWeekStart,
    refreshRankScores,
    MAX_USERS_PER_REFRESH,
    MIN_CALIBRATION_N,
};
