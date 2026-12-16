const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const { isStale, refreshLeaderboard, noteLeaderboardDemand } = require('../services/leaderboardService');
const { RANKED_MIN_ITEMS } = require('../engine/rankScore');
const { fallbackDisplayName, effectiveStreak, dayBefore, todayManila } = require('@ree/shared');

// Phase 4.1: reads are served from the materialized LeaderboardEntry snapshot
// (rebuilt every ~45s by leaderboardService) instead of sorting/counting the
// live User table per request. If the snapshot is missing or stale (first boot
// before the initial build, refresh interval died), each endpoint falls back
// to the legacy live query ONCE and fires a refresh in the background.

const SELECT_FIELDS = {
    id: true,
    displayName: true,
    role: true,
    thetaRating: true,
    globalStreak: true,
    lastActive: true,
};

// Streaks on LIVE User rows. The stored streak is only rewritten when answers
// are recorded, so on its own it outlived a missed day ("3 STREAK" days after
// the run broke). Live rows therefore join the ActivityLog rows dated yesterday
// or later — the only days that keep a streak alive, so at most two per user —
// and serve the streak as it stands today. Not lastActive: the profile route
// re-stamps that on every app open. (Snapshot rows already carry the judged
// value; buildEntries applies the same rule at refresh time.)
const liveSelect = (today) => ({
    ...SELECT_FIELDS,
    activityLogs: { where: { date: { gte: dayBefore(today) } }, select: { date: true } },
});

// A live row (one selected with liveSelect) carries its recent ActivityLog
// rows; its streak is judged from them here, in the one function every row
// passes through, so a new live-row path can't serve the stale stored value.
// Snapshot rows (entryToAgent) carry no activityLogs: buildEntries already
// judged them at refresh time.
function rowStreak(u) {
    if (!Array.isArray(u.activityLogs)) return u.globalStreak;
    let lastStudyDay = null;
    for (const { date } of u.activityLogs) {
        if (!lastStudyDay || date > lastStudyDay) lastStudyDay = date;
    }
    return effectiveStreak(u.globalStreak, lastStudyDay, todayManila());
}

// Has this row's owner answered today? A streak alive on yesterday's answers
// looked the same as one already extended today, which read as "the streak
// doesn't reset" (2026-11-14); Rankings greys the flame until today's first
// answer. A live row reads it from the ActivityLog rows it already carries; a
// snapshot row is told (studiedTodayIds). Undefined when it isn't known, and
// then the row says nothing: JSON drops the field.
function rowStudiedToday(u) {
    if (!Array.isArray(u.activityLogs)) return u.studiedToday;
    const today = todayManila();
    return u.activityLogs.some(({ date }) => date === today);
}

/**
 * Which of these users have a study day today: one indexed read for a page of
 * snapshot rows. Null if it fails; the list still answers, without the flag.
 */
async function studiedTodayIds(userIds) {
    if (userIds.length === 0) return new Set();
    try {
        const rows = await prisma.activityLog.findMany({
            where: { date: todayManila(), userId: { in: userIds } },
            select: { userId: true },
        });
        return new Set(rows.map((r) => r.userId));
    } catch {
        return null;
    }
}

function toAgent(u) {
    const streak = rowStreak(u);
    return {
        uid: u.id,
        displayName: u.displayName || fallbackDisplayName(u.id),
        role: u.role,
        thetaRating: u.thetaRating,
        streak,
        globalStreak: streak,
        studiedToday: rowStudiedToday(u),
        // Ranking stats (default 0 for live-fallback User rows that don't carry
        // them; the snapshot path threads the real values via entryToAgent, and the
        // self-row paths merge computeUserStats before calling toAgent).
        activeDays: u.activeDays ?? 0,
        questionsAnswered: u.questionsAnswered ?? 0,
        accuracy: u.accuracy ?? 0,
        lastActive: u.lastActive,
        gauntletLevel: 1,
        ...(typeof u.rank === 'number' ? { rank: u.rank } : {}),
    };
}

// Snapshot rows → the same public agent shape the live path produced.
async function entriesToAgents(entries) {
    const studied = await studiedTodayIds(entries.map((e) => e.userId));
    return entries.map((e) => entryToAgent(e, studied));
}

const entryToAgent = (e, studied) => toAgent({
    id: e.userId,
    rank: e.rank,
    studiedToday: studied ? studied.has(e.userId) : undefined,
    displayName: e.displayName,
    role: e.role,
    thetaRating: e.thetaRating,
    globalStreak: e.globalStreak,
    activeDays: e.activeDays,
    questionsAnswered: e.questionsAnswered,
    accuracy: e.accuracy,
    lastActive: e.lastActive,
});

// Cheap per-user stats for the SELF row (not N+1 — called once for the one
// requesting user, not per leaderboard row). Mirrors the snapshot aggregates.
async function computeUserStats(userId) {
    const [days, grouped] = await Promise.all([
        prisma.activityLog.count({ where: { userId } }),
        prisma.questionAttempt.groupBy({ by: ['isCorrect'], where: { userId }, _count: { _all: true } }),
    ]);
    let total = 0, correct = 0;
    for (const g of grouped) { total += g._count._all; if (g.isCorrect) correct += g._count._all; }
    return { activeDays: days, questionsAnswered: total, accuracy: total > 0 ? correct / total : 0 };
}

// Answers still to give before a learner is ranked (0 once they qualify).
const neededFor = (answered) => Math.max(0, RANKED_MIN_ITEMS - (answered || 0));

// Your own row, read live, for the top of the first page when the page doesn't
// already hold you ("you are here"). It carries your snapshot rank when you
// have one: it used to carry none, so a learner below the first page read "—".
async function selfRow(userId, entry = null) {
    const [me, s] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, select: liveSelect(todayManila()) }),
        computeUserStats(userId),
    ]);
    if (!me) return null;
    return {
        ...toAgent({ ...me, ...s }),
        isSelf: true,
        offBoard: true,
        rank: entry?.rank ?? null,
        needed: neededFor(s.questionsAnswered),
    };
}

// "Active" = touched the app in the last 30 days. We surface this as the
// denominator so a brand-new install isn't stuck on "Out of 0 Agents".
// (The snapshot builder applies the same window.)
const ACTIVE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const activeWindow = () => ({ lastActive: { gte: new Date(Date.now() - ACTIVE_WINDOW_MS) } });

// The snapshot's rule, live, for the stale-snapshot fallbacks: active in 30
// days and at least RANKED_MIN_ITEMS answers. One grouped read of attempts.
async function rankedWhere() {
    const rows = await prisma.questionAttempt.groupBy({
        by: ['userId'],
        _count: { _all: true },
        having: { userId: { _count: { gte: RANKED_MIN_ITEMS } } },
    });
    return { ...activeWindow(), id: { in: (rows || []).map((r) => r.userId) } };
}

// One newest row tells us whether the whole snapshot is fresh (all rows share
// a snapshotAt). Returns null when the table is empty.
async function snapshotFreshness() {
    const newest = await prisma.leaderboardEntry.findFirst({
        orderBy: { snapshotAt: 'desc' },
        select: { snapshotAt: true },
    });
    return newest?.snapshotAt ?? null;
}

// Stale/empty snapshot → serve the legacy live path once and kick a refresh.
// refreshLeaderboard is single-flight, so N concurrent stale requests share one
// rebuild instead of launching N of them.
function kickRefresh() {
    noteLeaderboardDemand();
    refreshLeaderboard().catch(() => {});
}

router.get('/me', authMiddleware, async (req, res) => {
    try {
        const snapshotAt = await snapshotFreshness();
        if (isStale(snapshotAt)) {
            kickRefresh();
            return liveFallbackMe(req, res);
        }

        const today = todayManila();
        const [entry, total, me] = await Promise.all([
            prisma.leaderboardEntry.findUnique({ where: { userId: req.user.id } }),
            prisma.leaderboardEntry.count(),
            prisma.user.findUnique({ where: { id: req.user.id }, select: liveSelect(today) }),
        ]);

        // Unranked = not in the snapshot: fewer than RANKED_MIN_ITEMS answers,
        // or not active in 30 days. Never "θ at or below 0": θ is centred on 0,
        // so that called every below-middle learner unranked (2026-11-26, an
        // account with 3,947 answers at θ −0.8 read "Not ranked yet").
        const unranked = !entry;

        // Self stats: reuse the snapshot row if present, else a cheap live count.
        const s = entry
            ? { activeDays: entry.activeDays, questionsAnswered: entry.questionsAnswered, accuracy: entry.accuracy }
            : await computeUserStats(req.user.id);
        const self = me ? toAgent({ id: req.user.id, ...me, ...s }) : null;

        res.status(200).json({
            rank: unranked ? null : entry.rank,
            total,
            thetaRating: entry?.thetaRating ?? me?.thetaRating ?? 0,
            unranked,
            answered: s.questionsAnswered,
            needed: neededFor(s.questionsAnswered),
            self,
        });
    } catch (error) {
        logger.error('leaderboard/me error', { error: error.message });
        res.status(500).json({ error: 'Failed to compute rank.' });
    }
});

router.get('/', authMiddleware, async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 100, 200);

        const snapshotAt = await snapshotFreshness();
        if (isStale(snapshotAt)) {
            kickRefresh();
            return liveFallbackList(req, res, limit);
        }

        const entries = await prisma.leaderboardEntry.findMany({
            orderBy: { rank: 'asc' },
            take: limit,
        });
        res.status(200).json({ success: true, leaderboard: await entriesToAgents(entries) });
    } catch (error) {
        logger.error('leaderboard error', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch leaderboard.' });
    }
});

// The cursor is opaque to the client, which only echoes nextCursor back.
//   snapshot path: "<snapshotAt ms>:<last rank>"  (bound to ONE snapshot)
//   live fallback: "live:<offset>"
function parseCursor(raw) {
    if (raw === undefined || raw === '') return { kind: 'none' };
    if (typeof raw !== 'string') return { kind: 'bad' };
    const live = /^live:(\d{1,9})$/.exec(raw);
    if (live) return { kind: 'live', offset: Number(live[1]) };
    const snap = /^(\d{1,16}):(\d{1,9})$/.exec(raw);
    if (snap) return { kind: 'snap', at: Number(snap[1]), rank: Number(snap[2]) };
    return { kind: 'bad' };
}

// The snapshot was rebuilt (or the cursor is unreadable) since the client got
// its cursor: it must restart from the top rather than glue two snapshots.
const respondStale = (res) => res.status(200).json({ success: true, stale: true, items: [], me: null, nextCursor: null });

router.get('/paginated', authMiddleware, async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 20, 100);
        const cursor = parseCursor(req.query.cursor);

        const snapshotAt = await snapshotFreshness();
        if (isStale(snapshotAt)) {
            kickRefresh();
            return liveFallbackPaginated(req, res, limit, cursor);
        }

        // A live list keeps paging live even once the snapshot is fresh again:
        // a rebuild must not make the first scroll announce "Rankings updated".
        if (cursor.kind === 'live') return liveFallbackPaginated(req, res, limit, cursor);

        if (cursor.kind !== 'none' && !(cursor.kind === 'snap' && cursor.at === snapshotAt.getTime())) {
            return respondStale(res);
        }

        const entries = await prisma.leaderboardEntry.findMany({
            where: { rank: { gt: cursor.rank ?? 0 } },
            orderBy: { rank: 'asc' },
            take: limit + 1,
        });

        const hasMore = entries.length > limit;
        if (hasMore) entries.pop();

        // First page: your own row rides beside the page (Discord-style "you
        // are here") when the page doesn't already hold you, so you can always
        // find yourself without scrolling through thousands of rows.
        const items = await entriesToAgents(entries);
        let me = null;
        if (cursor.kind === 'none' && !items.some((u) => u.uid === req.user.id)) {
            const entry = await prisma.leaderboardEntry.findUnique({ where: { userId: req.user.id }, select: { rank: true } });
            me = await selfRow(req.user.id, entry);
        }

        res.status(200).json({
            success: true,
            items,
            me,
            nextCursor: hasMore ? `${snapshotAt.getTime()}:${entries[entries.length - 1].rank}` : null,
        });
    } catch (error) {
        logger.error('leaderboard paginated error', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch paginated leaderboard.' });
    }
});

// ---------------------------------------------------------------------------
// Legacy live-query fallbacks — served only while the snapshot is missing or
// stale. Identical response shapes to the snapshot paths.
// ---------------------------------------------------------------------------

async function liveFallbackMe(req, res) {
    try {
        const today = todayManila();
        const [me, stats, ranked] = await Promise.all([
            prisma.user.findUnique({ where: { id: req.user.id }, select: liveSelect(today) }),
            computeUserStats(req.user.id),
            rankedWhere(),
        ]);

        const [total, above] = await Promise.all([
            prisma.user.count({ where: ranked }),
            me ? prisma.user.count({ where: { ...ranked, thetaRating: { gt: me.thetaRating } } }) : Promise.resolve(0),
        ]);

        const unranked = !me || stats.questionsAnswered < RANKED_MIN_ITEMS;

        res.status(200).json({
            rank: unranked ? null : above + 1,
            total,
            thetaRating: me?.thetaRating ?? 0,
            unranked,
            answered: stats.questionsAnswered,
            needed: neededFor(stats.questionsAnswered),
            self: me ? toAgent({ id: req.user.id, ...me, ...stats }) : null,
        });
    } catch (error) {
        logger.error('leaderboard/me fallback error', { error: error.message });
        res.status(500).json({ error: 'Failed to compute rank.' });
    }
}

async function liveFallbackList(req, res, limit) {
    try {
        const today = todayManila();
        const users = await prisma.user.findMany({
            where: await rankedWhere(),
            orderBy: { thetaRating: 'desc' },
            take: limit,
            select: liveSelect(today),
        });
        res.status(200).json({ success: true, leaderboard: users.map((u) => toAgent(u)) });
    } catch (error) {
        logger.error('leaderboard fallback error', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch leaderboard.' });
    }
}

async function liveFallbackPaginated(req, res, limit, cursor) {
    try {
        // Offset paging over the live list. Ties on θ are ordered by id so the
        // same learner never repeats or drops out between two pages.
        if (cursor.kind !== 'none' && cursor.kind !== 'live') return respondStale(res);
        const offset = cursor.offset ?? 0;

        const today = todayManila();
        const users = await prisma.user.findMany({
            where: await rankedWhere(),
            orderBy: [{ thetaRating: 'desc' }, { id: 'asc' }],
            skip: offset,
            take: limit + 1,
            select: liveSelect(today),
        });
        const hasMore = users.length > limit;
        if (hasMore) users.pop();

        const items = users.map((u, i) => toAgent({ ...u, rank: offset + i + 1 }));
        const me = cursor.kind === 'none' && !items.some((u) => u.uid === req.user.id)
            ? await selfRow(req.user.id)
            : null;

        res.status(200).json({
            success: true,
            items,
            me,
            nextCursor: hasMore ? `live:${offset + limit}` : null,
        });
    } catch (error) {
        logger.error('leaderboard paginated fallback error', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch paginated leaderboard.' });
    }
}

module.exports = router;
