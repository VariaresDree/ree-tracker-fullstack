// src/services/badges.js
//
// Badges (Progress › Achievements): what each counts, its levels, and which a learner
// holds. Counted from records there already are when the tab is read, and each level is
// written down the first time it is reached, so nothing is ever taken back. Looks only:
// no score, rank, review or forecast reads any of this.
'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const { forgetLook } = require('./looks');
const { MASTERY_BANDS, longestStreak, normalizeSubject } = require('@ree/shared');
const { LEVELS } = require('@ree/shared/rewards');

const WEEK_MIN = 10; // answers in each subject for a week to count as balanced
const AWAY_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const RIGHT = [25, 150, 600, 2000];

const right = (id, subject) => ({ id, group: 'skill', name: subject, about: `Different ${subject} questions answered right`, one: 'right answer', levels: RIGHT, to: '/practice' });
/** In the order the tab shows them. `one`: a single unit, for "7 more right answers". */
const FAMILIES = [
    right('ee', 'EE'), right('esas', 'ESAS'), right('mathematics', 'Mathematics'),
    { id: 'topics-mastered', group: 'skill', name: 'Topics mastered', about: 'Topics you brought to Mastered', one: 'topic', levels: [1, 5, 15, 30], to: '/progress?tab=topics' },
    { id: 'put-right', group: 'skill', name: 'Put right', about: 'Questions you once missed and have since got right', one: 'question', levels: [5, 25, 100, 300], to: '/library?tab=notebook' },
    { id: 'days-studied', group: 'habit', name: 'Days studied', about: 'Days with at least one answer, in all', one: 'day', levels: [3, 10, 30, 100], to: '/' },
    { id: 'days-in-a-row', group: 'habit', name: 'Days in a row', about: 'Your best run of days', one: 'day', levels: [3, 7, 14, 30], best: true, to: '/' },
    { id: 'balanced-weeks', group: 'habit', name: 'Balanced weeks', about: `Weeks with ${WEEK_MIN} answers or more in each of the three subjects`, one: 'week', levels: [1, 4, 10, 20], to: '/practice' },
    { id: 'mock-boards', group: 'exams', name: 'Mock boards', about: 'Mock boards finished, 20 questions or more', one: 'mock board', levels: [1, 5, 15, 30], to: '/exams' },
    { id: 'assigned-sets', group: 'exams', name: 'Assigned sets', about: 'Different sets your reviewer posted, finished', one: 'set', levels: [1, 5, 20, 60], to: '/exams?tab=assigned' },
    { id: 'battles', group: 'together', name: 'Battles', about: 'Battles finished, win or lose', one: 'battle', levels: [1, 5, 20, 50], to: '/exams?tab=battles' },
    { id: 'battle-nights', group: 'together', name: 'Battle nights', about: 'Battle nights joined and finished', one: 'night', levels: [1, 3, 8, 20], to: '/exams?tab=battles' },
];
const SINGLES = [
    { id: 'placed', group: 'exams', name: 'Placed', about: 'Finish the placement test', to: '/diagnostic' },
    { id: 'pass-mark', group: 'exams', name: 'Pass mark', about: 'Pass a mock board of 50 questions or more', to: '/exams' },
    { id: 'first-lesson', group: 'skill', name: 'First lesson', about: 'Mark a subtopic as read', to: '/library?tab=lessons' },
    { id: 'whole-topic', group: 'skill', name: 'Whole topic', about: 'Mark every subtopic of one topic as read', to: '/library?tab=lessons' },
    { id: 'comeback', group: 'habit', name: 'Comeback', about: 'Come back and study after a week away', to: '/' },
    { id: 'good-eye', group: 'together', name: 'Good eye', about: 'Report a question that gets fixed', to: '/library?tab=notebook&view=reports' },
].map((s) => ({ ...s, single: true, one: 'time', levels: [1] }));
// Given by an admin (Admin › Learners), never counted. Every id starts with `given-`.
const GIVEN = [
    { id: 'given-champion', name: 'Night champion', about: 'From your reviewer, for winning a battle night' },
    { id: 'given-top', name: 'Top of the class', about: 'From your reviewer, for leading the class' },
    { id: 'given-helper', name: 'Helping hand', about: 'From your reviewer, for helping others study' },
    { id: 'given-passer', name: 'Board passer', about: 'From your reviewer, for passing the board exam' },
].map((g) => ({ ...g, group: 'given', given: true, single: true, one: 'time', levels: [1], to: '/profile' }));
const isGiven = (id) => id.startsWith('given-');
const BADGES = [...FAMILIES, ...SINGLES, ...GIVEN];

/** Pure: how many of `levels` a count reaches. */
const levelAt = (levels, count) => levels.filter((n) => count >= n).length;

/** Pure: weeks where each subject has its answers, from [{ week, subject, n }]. */
function balancedWeeks(rows) {
    const weeks = new Map();
    for (const r of rows) {
        const week = weeks.get(r.week) || { Mathematics: 0, ESAS: 0, EE: 0 };
        const subject = normalizeSubject(r.subject);
        if (subject in week) week[subject] += r.n;
        weeks.set(r.week, week);
    }
    return [...weeks.values()].filter((w) => Object.values(w).every((n) => n >= WEEK_MIN)).length;
}

/** Pure: studied again after a week or more with nothing, from the days studied. */
function cameBack(days) {
    const at = days.map((d) => Date.parse(`${d}T00:00:00Z`)).sort((a, b) => a - b);
    return at.some((t, i) => i > 0 && t - at[i - 1] > AWAY_DAYS * DAY_MS);
}

/**
 * Every badge's count now, and the learner's records.
 *
 * An answer is one where a choice was picked, as on the Leaderboard (rankScores.js): not a
 * flashcard they rated themself, nor an item left blank. Its day is when it was answered,
 * not when an offline device sent it.
 */
async function countsFor(userId) {
    const mastered = MASTERY_BANDS[0].min;
    const [subjects, weeks, days, [facts]] = await Promise.all([
        prisma.$queryRaw`
            SELECT "subject", COUNT(DISTINCT "questionId")::int AS "n" FROM "QuestionAttempt"
            WHERE "userId" = ${userId} AND "isCorrect" AND "selectedAnswer" <> '' GROUP BY "subject"`,
        prisma.$queryRaw`
            SELECT to_char(date_trunc('week', COALESCE("answeredAt", "createdAt") AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Manila'), 'YYYY-MM-DD') AS "week", "subject", COUNT(*)::int AS "n"
            FROM "QuestionAttempt" WHERE "userId" = ${userId} AND "selectedAnswer" <> '' GROUP BY 1, 2`,
        prisma.activityLog.findMany({ where: { userId, count: { gt: 0 } }, select: { date: true } }),
        prisma.$queryRaw`
            WITH sat AS (
                SELECT "mode", "verdict", "totalQuestions", "config"->>'kind' AS "kind", "config"->>'assignedExamId' AS "assigned",
                       ("config"->>'generalAverage')::float AS "average", "config"->>'finalizedAt' IS NOT NULL AS "finished"
                FROM "ExamSession" WHERE "userId" = ${userId} AND COALESCE("config"->>'hiddenFromHistory', 'false') <> 'true'
            ), mocks AS (
                SELECT * FROM sat WHERE "mode" = 'BOARD_SIM' AND "finished" AND "totalQuestions" >= 20 AND COALESCE("kind", '') NOT IN ('assigned', 'retake', 'mistakes')
            ), fought AS ( -- the clock finishes a battle for someone who answered nothing, too
                SELECT b."scheduledFor" FROM "BattleParticipant" p JOIN "Battle" b ON b."id" = p."battleId"
                WHERE p."userId" = ${userId} AND p."finishedAt" IS NOT NULL AND p."answers" <> '{}'::jsonb
            ), lessons AS (
                SELECT COUNT(*) AS "all", COUNT(u."id") AS "read" FROM "SyllabusSubtopic" s JOIN "Topic" t ON t."id" = s."topicId" AND t."active"
                LEFT JOIN "UserSubtopic" u ON u."id" = s."id" AND u."userId" = ${userId} AND u."done" AND NOT u."hidden"
                WHERE s."active" GROUP BY s."topicId"
            ), answers AS (
                SELECT "questionId", "isCorrect", COALESCE("answeredAt", "createdAt") AS "at" FROM "QuestionAttempt"
                WHERE "userId" = ${userId} AND "selectedAnswer" IS NOT NULL -- a blank is a miss
            )
            SELECT
                (SELECT COUNT(*) FROM mocks)::int AS "mocks",
                (SELECT COUNT(*) FROM mocks WHERE "verdict" = 'PASSED' AND "totalQuestions" >= 50)::int AS "passed",
                (SELECT MAX("average") FROM mocks) AS "bestMock",
                (SELECT COUNT(DISTINCT "assigned") FROM sat WHERE "finished")::int AS "sets",
                (SELECT COUNT(*) FROM sat WHERE "kind" = 'placement' AND "verdict" = 'COMPLETED')::int AS "placed",
                (SELECT COUNT(*) FROM fought)::int AS "battles",
                (SELECT COUNT(*) FROM fought WHERE "scheduledFor" IS NOT NULL)::int AS "nights", -- kept when the night is removed
                (SELECT COUNT(*) FROM "QuestionFlag" WHERE "userId" = ${userId} AND "resolution" = 'fixed')::int AS "fixed",
                (SELECT COUNT(DISTINCT "topicId") FROM "UserTopicPerformance" WHERE "userId" = ${userId} AND "pMastery" >= ${mastered})::int AS "mastered",
                (SELECT COALESCE(SUM("read"), 0) FROM lessons)::int AS "read",
                (SELECT COUNT(*) FROM lessons WHERE "read" = "all")::int AS "whole",
                (SELECT COUNT(*) FROM (
                    SELECT 1 FROM answers GROUP BY "questionId" HAVING MIN("at") FILTER (WHERE NOT "isCorrect") < MAX("at") FILTER (WHERE "isCorrect")
                ) AS x)::int AS "putRight",
                (SELECT COALESCE(MAX("n"), 0) FROM (
                    SELECT COUNT(DISTINCT "questionId") AS "n" FROM answers WHERE "isCorrect" GROUP BY ("at" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Manila')::date
                ) AS d)::int AS "bestDay"`,
    ]);
    const bySubject = { Mathematics: 0, ESAS: 0, EE: 0 };
    for (const r of subjects) { const s = normalizeSubject(r.subject); if (s in bySubject) bySubject[s] += r.n; }
    const dates = days.map((d) => d.date);
    const run = longestStreak(Object.fromEntries(dates.map((d) => [d, 1])));
    return {
        counts: {
            ee: bySubject.EE, esas: bySubject.ESAS, mathematics: bySubject.Mathematics, 'topics-mastered': facts.mastered, 'put-right': facts.putRight,
            'days-studied': dates.length, 'days-in-a-row': run, 'balanced-weeks': balancedWeeks(weeks),
            'mock-boards': facts.mocks, 'assigned-sets': facts.sets, battles: facts.battles, 'battle-nights': facts.nights,
            placed: facts.placed, 'pass-mark': facts.passed, 'first-lesson': facts.read, 'whole-topic': facts.whole, comeback: cameBack(dates) ? 1 : 0, 'good-eye': facts.fixed,
        },
        records: { run, day: facts.bestDay, mock: facts.bestMock === null ? null : Math.round(facts.bestMock) },
    };
}

/** What the learner holds, after writing down any level reached since the last look. */
async function badgesFor(userId, now = new Date()) {
    const [{ counts, records }, kept] = await Promise.all([countsFor(userId), prisma.userBadge.findMany({ where: { userId } })]);
    const has = new Set(kept.map((k) => `${k.badge}:${k.level}`));
    const fresh = BADGES.flatMap((b) => b.levels.map((_, i) => ({ badge: b.id, level: i + 1 })).slice(0, levelAt(b.levels, counts[b.id] ?? 0)))
        .filter((x) => !has.has(`${x.badge}:${x.level}`)).map((x) => ({ userId, ...x, earnedAt: now }));
    // Two tabs open at once would both write the same rows. A failed write is made again on
    // the next look, so it doesn't cost the learner this one.
    if (fresh.length > 0) {
        await prisma.userBadge.createMany({ data: fresh, skipDuplicates: true }).catch((e) => logger.error('Badges not written', { error: e.message }));
        forgetLook(userId); // the badge others see may have a new level
    }
    const held = [...kept, ...fresh.map((x) => ({ ...x, seenAt: null }))];
    return {
        levels: LEVELS,
        records,
        badges: BADGES.map(({ levels, ...b }) => {
            const mine = held.filter((h) => h.badge === b.id).sort((x, y) => x.level - y.level);
            const level = mine.at(-1)?.level ?? 0;
            return { ...b, levels, count: counts[b.id] ?? level, level, earnedAt: mine.at(-1)?.earnedAt ?? null, isNew: mine.some((h) => !h.seenAt), newLevels: mine.filter((h) => !h.seenAt).length };
        }).filter((b) => !b.given || b.level > 0),
    };
}

const markSeen = (userId, now = new Date()) => prisma.userBadge.updateMany({ where: { userId, seenAt: null }, data: { seenAt: now } });

/** For the admin: how many learners have reached each level of each badge, and how many hold any. */
async function badgeHolders() {
    const learner = { user: { role: 'USER' } };
    const [rows, holders, learners] = await Promise.all([
        prisma.userBadge.groupBy({ by: ['badge', 'level'], where: learner, _count: { _all: true } }),
        prisma.userBadge.findMany({ where: learner, distinct: ['userId'], select: { userId: true } }),
        prisma.user.count({ where: { role: 'USER' } }),
    ]);
    const reached = (badge, level) => rows.find((r) => r.badge === badge && r.level === level)?._count._all ?? 0;
    return {
        learners, holders: holders.length, levels: LEVELS,
        badges: BADGES.map(({ id, name, about, single, given, levels }) => ({ id, name, about, single: !!single, given: !!given, needs: levels, reached: levels.map((_, i) => reached(id, i + 1)) })),
    };
}

module.exports = { badgeHolders, BADGES, GIVEN, isGiven, LEVELS, levelAt, balancedWeeks, cameBack, countsFor, badgesFor, markSeen };
