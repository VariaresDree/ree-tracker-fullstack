// src/services/bankCoverage.js
//
// Progress › Topics › Question bank: how much of the bank a learner has answered,
// by topic, and whether their weeks go on new questions or on ones seen before.
//
// Counted in Postgres: one small row per topic and per week comes back, never
// attempts. A question left blank isn't answered; a flashcard (no option stored) is.

'use strict';

const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const { toDisplaySubject } = require('@ree/shared');
const { getBankCounts } = require('./bankCounts');

const WEEKS = 8;

/** Pure: the bank's visible questions by topic (bankCounts' vault) with the learner's own counts beside them. */
function mergeCoverage(vault, rows) {
    const mine = new Map();
    for (const r of rows) {
        const key = `${toDisplaySubject(r.subject)}_${r.subtopic ? r.subtopic.trim() : 'Uncategorized'}`;
        const had = mine.get(key) || { seen: 0, right: 0 };
        mine.set(key, { seen: had.seen + r.seen, right: had.right + r.right });
    }
    return Object.entries(vault).map(([key, total]) => {
        const cut = key.indexOf('_');
        const { seen, right } = mine.get(key) || { seen: 0, right: 0 };
        // The totals are cached for a while, so a question just added can't show as more than all.
        return { subject: key.slice(0, cut), topic: key.slice(cut + 1), total: Math.max(total, seen), seen, right };
    });
}

/** @returns {Promise<{ topics: Array<{subject, topic, total, seen, right}>, weeks: Array<{week, answered, fresh}> }>} */
async function loadBankCoverage(userId, now = new Date()) {
    const at = Prisma.sql`COALESCE(qa."answeredAt", qa."createdAt")`;
    const since = new Date(now.getTime() - WEEKS * 7 * 86400000);
    const [{ vault }, rows, weeks] = await Promise.all([
        getBankCounts(),
        // `right`: right on the latest answer.
        prisma.$queryRaw`
            SELECT q."subject", q."subtopic", COUNT(*)::int AS "seen", COUNT(*) FILTER (WHERE l."isCorrect")::int AS "right"
            FROM (
                SELECT DISTINCT ON (qa."questionId") qa."questionId", qa."isCorrect"
                FROM "QuestionAttempt" qa
                WHERE qa."userId" = ${userId} AND qa."selectedAnswer" IS DISTINCT FROM ''
                ORDER BY qa."questionId", ${at} DESC
            ) l
            JOIN "Question" q ON q."id" = l."questionId"
            WHERE q."isFlagged" = false
            GROUP BY 1, 2`,
        // `fresh`: the first time this learner answered that question. Weeks are Manila's, Monday first.
        prisma.$queryRaw`
            SELECT to_char(date_trunc('week', a."at" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Manila'), 'YYYY-MM-DD') AS "week",
                   COUNT(*)::int AS "answered", COUNT(*) FILTER (WHERE a."nth" = 1)::int AS "fresh"
            FROM (
                SELECT ${at} AS "at", ROW_NUMBER() OVER (PARTITION BY qa."questionId" ORDER BY ${at}, qa."id") AS "nth"
                FROM "QuestionAttempt" qa
                WHERE qa."userId" = ${userId} AND qa."selectedAnswer" IS DISTINCT FROM ''
            ) a
            WHERE a."at" >= ${since}
            GROUP BY 1 ORDER BY 1`,
    ]);
    return { topics: mergeCoverage(vault, rows), weeks };
}

module.exports = { loadBankCoverage, mergeCoverage };
