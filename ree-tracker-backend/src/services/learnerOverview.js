// Admin › Learners: every learner, when they last answered and how their
// answers split across the board's subjects, so the reviewer can see who has
// gone quiet. Counted in the database: one row per learner and subject comes back.
'use strict';

const prisma = require('../config/db');
const { CANONICAL_SUBJECTS, fallbackDisplayName, manilaDateOf, normalizeSubject } = require('@ree/shared');

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const LESSON_DAYS = 30;

/** Pure: the query's rows as one entry per learner, the longest quiet last. */
function buildOverview({ users, answers, exams, devices }) {
    const of = new Map(users.map((u) => [u.id, {
        userId: u.id, displayName: u.displayName || fallbackDisplayName(u.id), joinedAt: u.createdAt,
        lastAnsweredAt: null, answers: 0, right: 0, week: 0, subjects: Object.fromEntries(CANONICAL_SUBJECTS.map((s) => [s, 0])),
        exams: 0, notifications: false,
    }]));
    for (const r of answers) {
        const l = of.get(r.userId);
        if (!l) continue;
        l.answers += r.total;
        l.right += r.right;
        l.week += r.week;
        const subject = normalizeSubject(r.subject);
        if (subject in l.subjects) l.subjects[subject] += r.total;
        if (!l.lastAnsweredAt || r.last > l.lastAnsweredAt) l.lastAnsweredAt = r.last;
    }
    for (const e of exams) if (of.has(e.userId)) of.get(e.userId).exams = e.n;
    for (const d of devices) if (of.has(d.userId)) of.get(d.userId).notifications = true;
    return [...of.values()].sort((a, b) => (b.lastAnsweredAt?.getTime() ?? 0) - (a.lastAnsweredAt?.getTime() ?? 0) || a.displayName.localeCompare(b.displayName));
}

/** Pure: the class's last 7 days beside the 7 before, from the grouped rows (`subject` null: all of them). */
function buildWeek(rows) {
    const of = (recent) => rows.find((r) => r.recent === recent && r.whole) ?? { learners: 0, answers: 0, right: 0 };
    const subjects = Object.fromEntries(CANONICAL_SUBJECTS.map((s) => [s, 0]));
    for (const r of rows) if (r.recent && !r.whole && normalizeSubject(r.subject) in subjects) subjects[normalizeSubject(r.subject)] += r.answers;
    const [now, before] = [of(true), of(false)];
    return { learners: now.learners, answers: now.answers, right: now.right, subjects, before: { learners: before.learners, answers: before.answers } };
}

async function learnerOverview(now = new Date()) {
    const since = new Date(now.getTime() - WEEK_MS);
    const lessonsSince = manilaDateOf(new Date(now.getTime() - LESSON_DAYS * 24 * 60 * 60 * 1000));
    const [users, answers, exams, devices, lessons, weeks] = await Promise.all([
        prisma.user.findMany({ where: { role: 'USER' }, select: { id: true, displayName: true, createdAt: true } }),
        prisma.$queryRaw`
            SELECT "userId", "subject", COUNT(*)::int AS "total",
                   COUNT(*) FILTER (WHERE "isCorrect")::int AS "right",
                   COUNT(*) FILTER (WHERE "createdAt" >= ${since})::int AS "week",
                   MAX("createdAt") AS "last"
            FROM "QuestionAttempt" WHERE "selectedAnswer" IS DISTINCT FROM '' -- not the ones left blank
            GROUP BY "userId", "subject"`,
        // Different posted exams taken, alone or in a battle; a deleted try doesn't count.
        prisma.$queryRaw`
            SELECT "userId", COUNT(DISTINCT "config"->>'assignedExamId')::int AS "n"
            FROM "ExamSession"
            WHERE "config"->>'assignedExamId' IS NOT NULL AND COALESCE("config"->>'hiddenFromHistory', 'false') <> 'true'
            GROUP BY "userId"`,
        prisma.deviceToken.findMany({ distinct: ['userId'], select: { userId: true } }),
        // Lessons: subtopics learners ticked as read (or a quick check did).
        prisma.$queryRaw`
            SELECT COUNT(DISTINCT s."userId")::int AS "learners", COUNT(*)::int AS "subtopics"
            FROM "UserSubtopic" s JOIN "User" u ON u."id" = s."userId"
            WHERE s."done" AND s."doneOn" >= ${lessonsSince} AND u."role" = 'USER'`,
        // The class's week, for the note to its group chat; admins' own answers aren't the class's.
        prisma.$queryRaw`
            SELECT x."recent", x."subject", GROUPING(x."subject") = 1 AS "whole", COUNT(*)::int AS "answers",
                   COUNT(*) FILTER (WHERE x."isCorrect")::int AS "right", COUNT(DISTINCT x."userId")::int AS "learners"
            FROM (SELECT a."createdAt" >= ${since} AS "recent", a."subject", a."isCorrect", a."userId"
                  FROM "QuestionAttempt" a JOIN "User" u ON u."id" = a."userId"
                  WHERE a."createdAt" >= ${new Date(since.getTime() - WEEK_MS)} AND a."createdAt" <= ${now} AND u."role" = 'USER'
                    AND a."selectedAnswer" IS DISTINCT FROM '') x
            GROUP BY GROUPING SETS ((x."recent"), (x."recent", x."subject"))`,
    ]);
    return { asOf: now.toISOString(), week: buildWeek(weeks), lessons: { days: LESSON_DAYS, learners: lessons[0]?.learners ?? 0, subtopics: lessons[0]?.subtopics ?? 0 }, learners: buildOverview({ users, answers, exams, devices }) };
}

module.exports = { learnerOverview, buildOverview, buildWeek };
