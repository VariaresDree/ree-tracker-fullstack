// src/services/bankCounts.js
//
// How many questions the bank holds, counted three ways from ONE grouped scan:
// the Library's summary by subtopic, the number of topics (readiness coverage)
// and the bank totals. Each used to scan the whole bank for itself, 0.15 to 1
// second a time. The groups keep everything the three disagree on: the totals
// include hidden questions, and a topic is the linked one before the label.

'use strict';

const prisma = require('../config/db');
const { toDisplaySubject } = require('@ree/shared');
const questionBankCache = require('./questionBankCache');

// Every edit in the app clears the counts at once (questionBankCache), so this
// only bounds a change made straight in the database.
const TTL_MS = 30 * 60 * 1000;

const TOTALS = {
    math: ['Math', 'Mathematics'],
    esas: ['ESAS', 'Engineering Sciences and Allied Subjects'],
    ee: ['EE', 'Electrical Engineering', 'Electrical Engineering Professional Subjects'],
};

/** Pure: grouped rows ({ subject, subtopic, topic, isFlagged, n }) → the three counts. */
function tally(rows) {
    const vault = {};
    const topics = new Set();
    const stats = { total: 0, math: 0, esas: 0, ee: 0 };
    for (const { subject, subtopic, topic, isFlagged, n } of rows) {
        stats.total += n;
        for (const [key, spellings] of Object.entries(TOTALS)) if (spellings.includes(subject)) stats[key] += n;
        if (isFlagged) continue;
        const key = `${toDisplaySubject(subject)}_${subtopic ? subtopic.trim() : 'Uncategorized'}`;
        vault[key] = (vault[key] || 0) + n;
        const name = topic ?? subtopic;
        if (name != null) topics.add(name);
    }
    return { vault, topicCount: topics.size, stats };
}

/** @returns {Promise<{ vault: Record<string, number>, topicCount: number, stats: {total:number, math:number, esas:number, ee:number} }>} */
const getBankCounts = () => questionBankCache.load('counts', TTL_MS, async () => tally(await prisma.$queryRaw`
    SELECT q."subject", q."subtopic", t."name" AS "topic", q."isFlagged", COUNT(*)::int AS "n"
    FROM "Question" q
    LEFT JOIN "Topic" t ON t."id" = q."topicId"
    GROUP BY 1, 2, 3, 4`));

module.exports = { getBankCounts, tally };
