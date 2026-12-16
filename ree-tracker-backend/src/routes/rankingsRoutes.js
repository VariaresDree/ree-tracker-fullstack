// src/routes/rankingsRoutes.js
//
// The Rankings page's three lists: Overall (the leaderboard snapshot, ordered
// by the ranking score), This week (answers since Monday, Manila) and Exams
// (each assigned exam's first sittings).
//
// Percent convention: every score here is an integer 0-100 (the engine's
// toPercent(theta), (theta + 4) / 8 rounded). Subjects likewise,
// or 'few' when the learner has under 10 first tries in it.
//
// Privacy: presence is 'online' | 'today' | null (services/presence.js), never
// a time. An exam's rows are refused (403) until the requester has sat it.

'use strict';

const express = require('express');
const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const { manilaDaySql } = require('../utils/manilaDate');
const logger = require('../utils/logger');
const authMiddleware = require('../middlewares/authMiddleware');
const { isStale } = require('../services/leaderboardService');
const { parseCursor, respondStale, snapshotFreshness, kickRefresh } = require('../services/rankingCursor');
const presence = require('../services/presence');
const { manilaWeekStart } = require('../services/rankScores');
const { toPercent, RANKED_MIN_ITEMS } = require('../engine/rankScore');
const { sittingsFor, summarize, availabilityOf, CLASS_MIN } = require('../services/assignedExams');
const { SECTION } = require('../services/examPlacement');
const { fallbackDisplayName } = require('@ree/shared');

const router = express.Router();
router.use(authMiddleware);

const SUBJECTS = ['Mathematics', 'ESAS', 'EE'];
const SUBJECT_MIN_N = 10;
const ACTIVE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const PROVISIONAL_MAX = 50;
const WEEK_CACHE_MS = 45_000;

const pct = toPercent; // already an integer 0-100
const nameOf = (id, displayName) => displayName || fallbackDisplayName(id);

function subjectsOf(json) {
    const out = {};
    for (const s of SUBJECTS) {
        const v = json && json[s];
        out[s] = v && Number.isFinite(v.theta) && (v.n ?? 0) >= SUBJECT_MIN_N ? pct(v.theta) : 'few';
    }
    return out;
}

const changeOf = (prevRank, rank) => (prevRank == null ? null : prevRank - rank);

function itemOf(e, dots) {
    return {
        rank: e.rank,
        uid: e.userId,
        displayName: nameOf(e.userId, e.displayName),
        score: pct(e.rankScore),
        subjects: subjectsOf(e.subjectScores),
        change: changeOf(e.prevRank, e.rank),
        presence: dots.get(e.userId) ?? null,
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
    const dots = await presence.presenceFor(rows.map((r) => r.userId), new Date(now));
    return rows.map((r) => ({
        uid: r.userId,
        displayName: nameOf(r.userId, r.user?.displayName),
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

// The stale-snapshot path: the RankScore cache, ordered live. Same shape, no "change".
async function liveOverall(req, res, limit, cursor, now) {
    if (cursor.kind !== 'none' && cursor.kind !== 'live') return respondStale(res);
    const offset = cursor.offset ?? 0;
    const where = { items: { gte: RANKED_MIN_ITEMS }, user: { lastActive: { gte: new Date(now - ACTIVE_WINDOW_MS) } } };
    const rows = await prisma.rankScore.findMany({
        where,
        orderBy: [{ score: 'desc' }, { userId: 'asc' }],
        skip: offset,
        take: limit + 1,
        select: { userId: true, score: true, subjects: true, items: true, user: { select: { displayName: true } } },
    });
    const hasMore = rows.length > limit;
    if (hasMore) rows.pop();
    const dots = await presence.presenceFor(rows.map((r) => r.userId), new Date(now));
    const items = rows.map((r, i) => itemOf({
        rank: offset + i + 1, userId: r.userId, displayName: r.user?.displayName, rankScore: r.score,
        subjectScores: r.subjects, prevRank: null,
    }, dots));
    let me = null;
    let provisional = [];
    if (cursor.kind === 'none') {
        const [of, mine] = await Promise.all([prisma.rankScore.count({ where }), prisma.rankScore.findUnique({ where: { userId: req.user.id } })]);
        if (mine && mine.items >= RANKED_MIN_ITEMS) {
            const ahead = await prisma.rankScore.count({ where: { ...where, score: { gt: mine.score } } });
            me = { rank: ahead + 1, of, topPercent: Math.ceil(((ahead + 1) / Math.max(of, 1)) * 100), gapToNext: null, change: null, score: pct(mine.score), provisional: false, needed: null };
        } else {
            me = await provisionalStanding(req.user.id, of);
        }
        provisional = await provisionalList(now);
    }
    return res.status(200).json({
        items, nextCursor: hasMore ? `live:${offset + limit}` : null, me, provisional,
        presence: await presence.presenceCounts(new Date(now)), stale: false,
    });
}

router.get('/overall', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 50, 100);
        const cursor = parseCursor(req.query.cursor);
        const now = Date.now();

        const snapshotAt = await snapshotFreshness();
        if (isStale(snapshotAt)) {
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
        const [dots, counts, of, provisional] = await Promise.all([
            presence.presenceFor(entries.map((e) => e.userId), new Date(now)),
            presence.presenceCounts(new Date(now)),
            first ? prisma.leaderboardEntry.count() : Promise.resolve(0),
            first ? provisionalList(now) : Promise.resolve([]),
        ]);
        const me = first ? await standing(req.user.id, of) : null;

        return res.status(200).json({
            items: entries.map((e) => itemOf(e, dots)),
            nextCursor: hasMore ? `${snapshotAt.getTime()}:${entries[entries.length - 1].rank}` : null,
            me,
            provisional,
            presence: counts,
            stale: false,
        });
    } catch (error) {
        logger.error('rankings/overall error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch rankings.' });
    }
});

// ---------------------------------------------------------------------------
// This week
// ---------------------------------------------------------------------------

let weekCache = null; // { weekStart, at, rows } one shared copy

async function weekRows(now) {
    const weekStart = manilaWeekStart(new Date(now));
    if (weekCache && weekCache.weekStart === weekStart && now - weekCache.at < WEEK_CACHE_MS) return weekCache.rows;
    const since = new Date(`${weekStart}T00:00:00+08:00`);
    const raw = await prisma.$queryRaw`
        SELECT qa."userId", u."displayName",
               COUNT(*)::int AS "answers",
               COUNT(*) FILTER (WHERE qa."isCorrect")::int AS "correct",
               COUNT(DISTINCT ${manilaDaySql(Prisma.sql`COALESCE(qa."answeredAt", qa."createdAt")`)})::int AS "days"
        FROM "QuestionAttempt" qa
        JOIN "User" u ON u."id" = qa."userId"
        WHERE COALESCE(qa."answeredAt", qa."createdAt") >= ${since}
          AND (qa."serverGraded" = true
               OR (qa."selectedAnswer" IS NOT NULL AND qa."selectedAnswer" <> ''))
        GROUP BY qa."userId", u."displayName"`;
    const rows = raw
        .map((r) => ({ ...r, accuracy: r.answers > 0 ? r.correct / r.answers : 0 }))
        .sort((a, b) => b.answers - a.answers || b.accuracy - a.accuracy || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0));
    weekCache = { weekStart, at: now, rows };
    return rows;
}

router.get('/week', async (req, res) => {
    try {
        const now = Date.now();
        const rows = await weekRows(now);
        const [dots, counts] = await Promise.all([presence.presenceFor(rows.map((r) => r.userId), new Date(now)), presence.presenceCounts(new Date(now))]);
        const items = rows.map((r, i) => ({
            rank: i + 1,
            uid: r.userId,
            displayName: nameOf(r.userId, r.displayName),
            answers: r.answers,
            accuracy: Math.round(r.accuracy * 100),
            days: r.days,
            presence: dots.get(r.userId) ?? null,
        }));
        const at = rows.findIndex((r) => r.userId === req.user.id);
        const me = at >= 0
            ? { rank: at + 1, of: rows.length, answers: rows[at].answers, gapToNext: at > 0 ? rows[at - 1].answers - rows[at].answers : null }
            : { rank: null, of: rows.length, answers: 0, gapToNext: null };
        return res.status(200).json({ items, me, presence: counts });
    } catch (error) {
        logger.error('rankings/week error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch this week.' });
    }
});

// ---------------------------------------------------------------------------
// Exams
// ---------------------------------------------------------------------------

const EXAM_SELECT = {
    id: true, title: true, status: true, publishedAt: true, opensAt: true, closesAt: true, locked: true,
    sectionId: true, section: { select: { name: true, mode: true } },
};
const FIRST_SECTIONS = new Set([SECTION.preboard, SECTION.weekly]);

const isRankable = (e) => e && e.status === 'published' && e.section?.mode === 'timed';
const newest = (a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0);

router.get('/exams', async (req, res) => {
    try {
        const exams = await prisma.assignedExam.findMany({
            where: { status: 'published', section: { mode: 'timed' } },
            select: EXAM_SELECT,
        });
        const stats = summarize(await sittingsFor(exams.map((e) => e.id)));
        const items = exams
            .filter((e) => (stats[e.id]?.takers || 0) >= CLASS_MIN)
            .sort((a, b) => Number(FIRST_SECTIONS.has(b.sectionId)) - Number(FIRST_SECTIONS.has(a.sectionId)) || newest(a, b))
            .map((e) => {
                const closed = availabilityOf(e) === 'closed';
                return {
                    id: e.id,
                    title: e.title,
                    sectionName: e.section.name,
                    takers: stats[e.id].takers,
                    visible: closed || stats[e.id].learners.some((l) => l.userId === req.user.id),
                    closed,
                };
            });
        return res.status(200).json({ items });
    } catch (error) {
        logger.error('rankings/exams error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch exams.' });
    }
});

const byTime = (a, b) => (a ?? Infinity) - (b ?? Infinity);

router.get('/exams/:id', async (req, res) => {
    try {
        const exam = await prisma.assignedExam.findUnique({ where: { id: req.params.id }, select: EXAM_SELECT });
        if (!isRankable(exam)) return res.status(404).json({ error: 'That exam isn’t there.' });

        const stat = summarize(await sittingsFor([exam.id]))[exam.id];
        const learners = stat?.learners || [];
        // Same bar as the class average: with fewer takers, scores would identify people.
        if (learners.length < CLASS_MIN) return res.status(404).json({ error: 'That exam isn’t there.' });
        const visible = availabilityOf(exam) === 'closed' || learners.some((l) => l.userId === req.user.id);
        if (!visible) return res.status(403).json({ error: 'Sit it to see the ranking.' });

        const sorted = [...learners].sort((a, b) =>
            b.first - a.first
            || byTime(a.firstTimeSecs, b.firstTimeSecs)
            || new Date(a.firstAt) - new Date(b.firstAt)
            || (a.userId < b.userId ? -1 : 1));
        const [users, dots] = await Promise.all([
            prisma.user.findMany({ where: { id: { in: sorted.map((l) => l.userId) } }, select: { id: true, displayName: true } }),
            presence.presenceFor(sorted.map((l) => l.userId), new Date()),
        ]);
        const names = new Map(users.map((u) => [u.id, u.displayName]));
        const items = sorted.map((l, i) => ({
            rank: i + 1,
            uid: l.userId,
            displayName: nameOf(l.userId, names.get(l.userId)),
            score: l.first,
            timeSecs: l.firstTimeSecs,
            finishedAt: l.firstAt,
            presence: dots.get(l.userId) ?? null,
        }));

        const scores = sorted.map((l) => l.first);
        const mid = Math.floor(scores.length / 2);
        const median = scores.length % 2 ? scores[mid] : Math.round((scores[mid - 1] + scores[mid]) / 2);
        const mine = items.find((i) => i.uid === req.user.id);
        return res.status(200).json({
            exam: { id: exam.id, title: exam.title },
            stats: { takers: stat.takers, average: stat.average, median, top: scores[0] },
            items,
            me: mine ? { rank: mine.rank, of: items.length, score: mine.score, timeSecs: mine.timeSecs } : null,
        });
    } catch (error) {
        logger.error('rankings/exams/:id error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch the ranking.' });
    }
});

module.exports = router;
module.exports._resetWeekCache = () => { weekCache = null; };
