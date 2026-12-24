// src/routes/rankingsRoutes.js
//
// The Rankings page's three lists: Overall (the leaderboard snapshot, ordered
// by the ranking score), and Today and This week (right answers since midnight
// or Monday, Manila). An assigned exam has no list here: a learner sees only
// their own place in it (services/assignedExams.listForLearner) and the
// reviewer sees everyone's (its results), the owner's decision of 2026-12-17.
//
// Percent convention: every score here is an integer 0-100 (the engine's
// toPercent(theta), (theta + 4) / 8 rounded). Subjects show the same cautious
// value the Overall score is built from, toPercent(theta - se), so Overall reads
// as their board-weighted mean; or 'few' when the learner has under 10 first
// tries in it.
//
// Privacy: presence is 'online' | 'today' | null (services/presence.js), never
// a time. A learner who turned presence off is left out of Today for everyone
// else: a row there says they studied today.
//
// Every request here notes leaderboard demand, so the demand-gated rebuild
// (services/leaderboardService.js) keeps running while people browse.

'use strict';

const express = require('express');
const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const { manilaDaySql, manilaMidnight } = require('../utils/manilaDate');
const logger = require('../utils/logger');
const authMiddleware = require('../middlewares/authMiddleware');
const leaderboardService = require('../services/leaderboardService');
const { parseCursor, respondStale, snapshotFreshness, kickRefresh, studiedTodayIds } = require('../services/rankingCursor');
const presence = require('../services/presence');
const { lookOf, looksFor } = require('../services/looks');
const { manilaWeekStart } = require('../services/rankScores');
const { toPercent, RANKED_MIN_ITEMS } = require('../engine/rankScore');
const { fallbackDisplayName, effectiveStreak, dayBefore, manilaDateOf } = require('@ree/shared');

const router = express.Router();
router.use(authMiddleware);
router.use((req, res, next) => {
    leaderboardService.noteLeaderboardDemand();
    next();
});

const SUBJECTS = ['Mathematics', 'ESAS', 'EE'];
const SUBJECT_MIN_N = 10;
const ACTIVE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const PROVISIONAL_MAX = 50;
const PERIOD_CACHE_MS = 45_000;
const PERIOD_MAX = 100; // rows sent; `me` is worked out from everyone

const pct = toPercent; // already an integer 0-100
const nameOf = (id, displayName) => displayName || fallbackDisplayName(id);

function subjectsOf(json) {
    const out = {};
    for (const s of SUBJECTS) {
        const v = json && json[s];
        const se = Number.isFinite(v?.se) ? v.se : 0;
        out[s] = v && Number.isFinite(v.theta) && (v.n ?? 0) >= SUBJECT_MIN_N ? pct(v.theta - se) : 'few';
    }
    return out;
}

const changeOf = (prevRank, rank) => (prevRank == null ? null : prevRank - rank);

// One Overall row. Beside the score: the streak as stored (judged on the
// snapshot's Manila day), whether its owner has answered today (undefined when
// unknown, and JSON then drops it), and the old list's details.
// Learners who turned off "Show when I'm online": their rows never say
// whether they studied today, the same rule as the presence dots.
// Null if the read fails: then no row says it (privacy fails closed, the list stays up).
async function hiddenPresenceIds(ids) {
    if (ids.length === 0) return new Set();
    try {
        const rows = await prisma.user.findMany({ where: { id: { in: ids }, showPresence: false }, select: { id: true } });
        return new Set(rows.map((r) => r.id));
    } catch (err) {
        logger.warn('presence opt-out read failed; leaving out studiedToday', { error: err.message });
        return null;
    }
}

// Looks come from memory: looksFor has run for the page's ids, and the asker's, by now.
const wearing = (me, id) => me && { ...lookOf(id), ...me };
function itemOf(e, dots, studied, hidden = new Set()) {
    return {
        rank: e.rank,
        uid: e.userId,
        displayName: nameOf(e.userId, e.displayName),
        ...lookOf(e.userId),
        score: pct(e.rankScore),
        subjects: subjectsOf(e.subjectScores),
        change: changeOf(e.prevRank, e.rank),
        presence: dots.get(e.userId) ?? null,
        streak: e.globalStreak ?? 0,
        studiedToday: studied && hidden && !hidden.has(e.userId) ? studied.has(e.userId) : undefined,
        activeDays: e.activeDays ?? 0,
        answered: e.questionsAnswered ?? 0,
        accuracy: Math.round((e.accuracy ?? 0) * 100),
    };
}

// Active learners still short of the ranked bar, most items first.
async function provisionalList(now) {
    const rows = await prisma.rankScore.findMany({
        where: { items: { gt: 0, lt: RANKED_MIN_ITEMS }, user: { lastActive: { gte: new Date(now - ACTIVE_WINDOW_MS) } } },
        orderBy: [{ items: 'desc' }, { userId: 'asc' }],
        take: PROVISIONAL_MAX,
        select: { userId: true, items: true, user: { select: { displayName: true } } },
    });
    const ids = rows.map((r) => r.userId);
    const [dots, worn] = await Promise.all([presence.presenceFor(ids, new Date(now)), looksFor(ids)]);
    return rows.map((r) => ({
        uid: r.userId,
        displayName: nameOf(r.userId, r.user?.displayName),
        ...worn.get(r.userId),
        items: r.items,
        needed: Math.max(0, RANKED_MIN_ITEMS - r.items),
        presence: dots.get(r.userId) ?? null,
    }));
}

// "Your standing" from the snapshot: a rank, or provisional with what is still needed.
async function standing(userId, of) {
    const entry = await prisma.leaderboardEntry.findUnique({ where: { userId } });
    if (entry) {
        const above = entry.rank > 1 ? await prisma.leaderboardEntry.findUnique({ where: { rank: entry.rank - 1 } }) : null;
        return {
            rank: entry.rank,
            of,
            topPercent: Math.ceil((entry.rank / Math.max(of, 1)) * 100),
            gapToNext: above ? Math.max(0, pct(above.rankScore) - pct(entry.rankScore)) : null,
            change: changeOf(entry.prevRank, entry.rank),
            score: pct(entry.rankScore),
            provisional: false,
            needed: null,
        };
    }
    return provisionalStanding(userId, of);
}

async function provisionalStanding(userId, of) {
    const row = await prisma.rankScore.findUnique({ where: { userId } });
    const items = row?.items ?? 0;
    return {
        rank: null, of, topPercent: null, gapToNext: null, change: null,
        score: row && items > 0 ? pct(row.score) : null,
        provisional: true,
        needed: Math.max(0, RANKED_MIN_ITEMS - items),
    };
}

// The stale-snapshot path: the RankScore cache, ordered live, in the snapshot
// path's shape. "change" comes from this week's RankSnapshot (null without
// one); the streak is judged from the two study days that can keep it alive,
// and the details are read for this page's learners only.
async function liveOverall(req, res, limit, cursor, now) {
    if (cursor.kind !== 'none' && cursor.kind !== 'live') return respondStale(res);
    const offset = cursor.offset ?? 0;
    const today = manilaDateOf(new Date(now));
    const weekStart = manilaWeekStart(new Date(now));
    const where = { items: { gte: RANKED_MIN_ITEMS }, user: { lastActive: { gte: new Date(now - ACTIVE_WINDOW_MS) } } };
    const rows = await prisma.rankScore.findMany({
        where,
        orderBy: [{ score: 'desc' }, { userId: 'asc' }],
        skip: offset,
        take: limit + 1,
        select: {
            userId: true, score: true, subjects: true, items: true,
            user: {
                select: {
                    displayName: true,
                    globalStreak: true,
                    activityLogs: { where: { date: { gte: dayBefore(today) } }, select: { date: true } },
                },
            },
        },
    });
    const hasMore = rows.length > limit;
    if (hasMore) rows.pop();
    const ids = rows.map((r) => r.userId);
    const inIds = { userId: { in: ids } };
    const [dots, , snaps, dayRows, attemptRows, hidden] = await Promise.all([
        presence.presenceFor(ids, new Date(now)),
        looksFor([...ids, req.user.id]),
        ids.length ? prisma.rankSnapshot.findMany({ where: { weekStart, ...inIds }, select: { userId: true, rank: true } }) : [],
        ids.length ? prisma.activityLog.groupBy({ by: ['userId'], where: inIds, _count: { _all: true } }) : [],
        ids.length ? prisma.questionAttempt.groupBy({ by: ['userId', 'isCorrect'], where: inIds, _count: { _all: true } }) : [],
        hiddenPresenceIds(ids),
    ]);
    const prevRanks = new Map(snaps.map((s) => [s.userId, s.rank]));
    const activeDays = new Map(dayRows.map((r) => [r.userId, r._count._all]));
    const attempts = new Map();
    for (const r of attemptRows) {
        const cur = attempts.get(r.userId) || { total: 0, correct: 0 };
        cur.total += r._count._all;
        if (r.isCorrect) cur.correct += r._count._all;
        attempts.set(r.userId, cur);
    }
    const studied = new Set();
    const items = rows.map((r, i) => {
        const days = (r.user?.activityLogs || []).map((l) => l.date);
        if (days.includes(today)) studied.add(r.userId);
        const lastStudyDay = days.reduce((a, d) => (!a || d > a ? d : a), null);
        const at = attempts.get(r.userId) || { total: 0, correct: 0 };
        return itemOf({
            rank: offset + i + 1, userId: r.userId, displayName: r.user?.displayName, rankScore: r.score,
            subjectScores: r.subjects, prevRank: prevRanks.get(r.userId) ?? null,
            globalStreak: effectiveStreak(r.user?.globalStreak ?? 0, lastStudyDay, today),
            activeDays: activeDays.get(r.userId) ?? 0,
            questionsAnswered: at.total,
            accuracy: at.total > 0 ? at.correct / at.total : 0,
        }, dots, studied, hidden);
    });
    let me = null;
    let provisional = [];
    if (cursor.kind === 'none') {
        const userId = req.user.id;
        const [of, mine] = await Promise.all([prisma.rankScore.count({ where }), prisma.rankScore.findFirst({ where: { ...where, userId } })]);
        if (mine) {
            const above = await prisma.rankScore.findFirst({
                where: { ...where, score: { gt: mine.score } },
                orderBy: [{ score: 'asc' }, { userId: 'desc' }],
                select: { score: true },
            });
            const ahead = above ? await prisma.rankScore.count({ where: { ...where, score: { gt: mine.score } } }) : 0;
            const rank = ahead + 1;
            const snap = await prisma.rankSnapshot.findUnique({ where: { userId_weekStart: { userId, weekStart } }, select: { rank: true } });
            me = {
                rank, of, topPercent: Math.ceil((rank / Math.max(of, 1)) * 100),
                gapToNext: above ? Math.max(0, pct(above.score) - pct(mine.score)) : null,
                change: changeOf(snap?.rank ?? null, rank),
                score: pct(mine.score), provisional: false, needed: null,
            };
        } else {
            me = await provisionalStanding(userId, of);
        }
        provisional = await provisionalList(now);
    }
    return res.status(200).json({
        items, nextCursor: hasMore ? `live:${offset + limit}` : null, me: wearing(me, req.user.id), provisional,
        presence: await presence.presenceCounts(new Date(now)), stale: false,
    });
}

router.get('/overall', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 50, 100);
        const cursor = parseCursor(req.query.cursor);
        const now = Date.now();

        const snapshotAt = await snapshotFreshness();
        if (leaderboardService.isStale(snapshotAt)) {
            kickRefresh();
            return await liveOverall(req, res, limit, cursor, now);
        }
        if (cursor.kind === 'live') return await liveOverall(req, res, limit, cursor, now);
        if (cursor.kind !== 'none' && !(cursor.kind === 'snap' && cursor.at === snapshotAt.getTime())) return respondStale(res);

        const entries = await prisma.leaderboardEntry.findMany({
            where: { rank: { gt: cursor.rank ?? 0 } },
            orderBy: { rank: 'asc' },
            take: limit + 1,
        });
        const hasMore = entries.length > limit;
        if (hasMore) entries.pop();

        const first = cursor.kind === 'none';
        const ids = entries.map((e) => e.userId);
        const [dots, , studied, counts, of, provisional, hidden] = await Promise.all([
            presence.presenceFor(ids, new Date(now)),
            looksFor([...ids, req.user.id]),
            studiedTodayIds(ids),
            presence.presenceCounts(new Date(now)),
            first ? prisma.leaderboardEntry.count() : Promise.resolve(0),
            first ? provisionalList(now) : Promise.resolve([]),
            hiddenPresenceIds(ids),
        ]);
        const me = first ? await standing(req.user.id, of) : null;

        return res.status(200).json({
            items: entries.map((e) => itemOf(e, dots, studied, hidden)),
            nextCursor: hasMore ? `${snapshotAt.getTime()}:${entries[entries.length - 1].rank}` : null,
            me: wearing(me, req.user.id),
            provisional,
            presence: counts,
            stale: false,
        });
    } catch (error) {
        logger.error('rankings/overall error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch the leaderboard.' });
    }
});

// ---------------------------------------------------------------------------
// Today and This week
// ---------------------------------------------------------------------------

// Since when each list counts: a Manila day (YYYY-MM-DD).
const PERIOD_START = { today: (now) => manilaDateOf(new Date(now)), week: (now) => manilaWeekStart(new Date(now)) };
const periodCache = new Map(); // period → { start, at, rows }: one shared copy each

/**
 * Everyone who answered since the period began, best first: most questions got
 * right (each question once, so repeating an easy one adds nothing), then
 * accuracy. Total answers ranked fast guessing above careful work (until
 * 2026-12-17).
 */
async function periodRows(period, now) {
    const start = PERIOD_START[period](now);
    const was = periodCache.get(period);
    if (was && was.start === start && now - was.at < PERIOD_CACHE_MS) return was.rows;
    const raw = await prisma.$queryRaw`
        SELECT qa."userId", u."displayName", u."showPresence",
               COUNT(*)::int AS "answers",
               COUNT(*) FILTER (WHERE qa."isCorrect")::int AS "correct",
               COUNT(DISTINCT qa."questionId") FILTER (WHERE qa."isCorrect")::int AS "right",
               COUNT(DISTINCT ${manilaDaySql(Prisma.sql`COALESCE(qa."answeredAt", qa."createdAt")`)})::int AS "days"
        FROM "QuestionAttempt" qa
        JOIN "User" u ON u."id" = qa."userId"
        WHERE COALESCE(qa."answeredAt", qa."createdAt") >= ${manilaMidnight(start)}
          AND (qa."serverGraded" = true
               OR (qa."selectedAnswer" IS NOT NULL AND qa."selectedAnswer" <> ''))
        GROUP BY qa."userId", u."displayName", u."showPresence"`;
    const rows = raw
        .map((r) => ({ ...r, accuracy: r.answers > 0 ? r.correct / r.answers : 0 }))
        .sort((a, b) => b.right - a.right || b.accuracy - a.accuracy || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0));
    periodCache.set(period, { start, at: now, rows });
    return rows;
}

const periodList = (period) => async (req, res) => {
    try {
        const now = Date.now();
        const all = await periodRows(period, now);
        const rows = period === 'today' ? all.filter((r) => r.showPresence !== false || r.userId === req.user.id) : all;
        const shown = rows.slice(0, PERIOD_MAX);
        const ids = shown.map((r) => r.userId);
        const [dots, worn, counts] = await Promise.all([presence.presenceFor(ids, new Date(now)), looksFor([...ids, req.user.id]), presence.presenceCounts(new Date(now))]);
        const items = shown.map((r, i) => ({
            rank: i + 1,
            uid: r.userId,
            displayName: nameOf(r.userId, r.displayName),
            ...worn.get(r.userId),
            right: r.right,
            answers: r.answers,
            accuracy: Math.round(r.accuracy * 100),
            days: r.days,
            presence: dots.get(r.userId) ?? null,
        }));
        const at = rows.findIndex((r) => r.userId === req.user.id);
        const me = at >= 0
            ? { rank: at + 1, of: rows.length, right: rows[at].right, answers: rows[at].answers, gapToNext: at > 0 ? rows[at - 1].right - rows[at].right : null }
            : { rank: null, of: rows.length, right: 0, answers: 0, gapToNext: null };
        return res.status(200).json({ items, me: wearing(me, req.user.id), presence: counts });
    } catch (error) {
        logger.error(`rankings/${period} error`, { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch the leaderboard.' });
    }
};

router.get('/today', periodList('today'));
router.get('/week', periodList('week'));

module.exports = router;
module.exports._resetPeriodCache = () => periodCache.clear();
