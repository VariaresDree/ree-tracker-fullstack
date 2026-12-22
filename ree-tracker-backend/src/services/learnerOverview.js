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

async function learnerOverview(now = new Date()) {
    const since = new Date(now.getTime() - WEEK_MS);
    const lessonsSince = manilaDateOf(new Date(now.getTime() - LESSON_DAYS * 24 * 60 * 60 * 1000));
    const [users, answers, exams, devices, lessons] = await Promise.all([
        prisma.user.findMany({ where: { role: 'USER' }, select: { id: true, displayName: true, createdAt: true } }),
        prisma.$queryRaw`
            SELECT "userId", "subject", COUNT(*)::int AS "total",
                   COUNT(*) FILTER (WHERE "isCorrect")::int AS "right",
                   COUNT(*) FILTER (WHERE "createdAt" >= ${since})::int AS "week",
                   MAX("createdAt") AS "last"
            FROM "QuestionAttempt" GROUP BY "userId", "subject"`,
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
    ]);
    return { asOf: now.toISOString(), lessons: { days: LESSON_DAYS, learners: lessons[0]?.learners ?? 0, subtopics: lessons[0]?.subtopics ?? 0 }, learners: buildOverview({ users, answers, exams, devices }) };
}

module.exports = { learnerOverview, buildOverview };
