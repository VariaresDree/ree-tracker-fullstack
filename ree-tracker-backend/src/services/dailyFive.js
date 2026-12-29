// Today's five: five questions a day, the same for the whole class, by board weight. The first
// battle night had 1 of 34 learners, and the class answers at every hour (2026-12-27): this is
// the same set and a result to compare, at whatever time suits. Answered in Practice; nothing
// about a learner is kept here, since their saved answers already say it.
const prisma = require('../config/db');
const { todayManila, manilaMidnight } = require('../utils/manilaDate');
const questionPool = require('./questionPool');
const { lockedQuestionIds } = require('./answerGate');

const SIZE = 5;
const NO_REPEAT_DAYS = 60;
// With two done, each could work out the other's score (as services/assignedExams.js).
const CLASS_MIN = 3;
const SELECT = { id: true, subject: true, subtopic: true, text: true, options: true, answer: true, fixedExplanation: true, type: true, difficulty: true };

class DailyFiveError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

async function drawFor(day) {
    const recent = await prisma.dailySet.findMany({ orderBy: { day: 'desc' }, take: NO_REPEAT_DAYS });
    const made = recent.find((r) => r.day === day);
    if (made) return made.questionIds;
    const drawn = await questionPool.sampleBlendedPool(SIZE, { avoidIds: recent.flatMap((r) => r.questionIds) });
    if (drawn.length < SIZE) return null; // a bank too small to draw from
    // Read back, not trusted: another server may have made the day's set first.
    await prisma.dailySet.createMany({ data: [{ day, questionIds: drawn.map((q) => q.id) }], skipDuplicates: true });
    return (await prisma.dailySet.findUnique({ where: { day } })).questionIds;
}

// The day's ids, read once: everyone opening Today at 7 AM shares one draw.
let kept = { day: null, ids: null };
function idsFor(day) {
    if (kept.day !== day) {
        const mine = { day, ids: drawFor(day) };
        kept = mine;
        const forget = () => { if (kept === mine) kept = { day: null, ids: null }; };
        mine.ids.then((ids) => { if (!ids) forget(); }, forget);
    }
    return kept.ids;
}

/** Each learner's first answer that day to each of `ids`; a blank isn't one. */
const firstAnswers = (ids, day) => prisma.$queryRaw`
    SELECT DISTINCT ON (a."userId", a."questionId") a."userId", a."questionId", a."isCorrect"
    FROM "QuestionAttempt" a
    WHERE a."questionId" = ANY(${ids}) AND a."createdAt" >= ${manilaMidnight(day)} AND a."selectedAnswer" <> ''
    ORDER BY a."userId", a."questionId", a."createdAt"`;

/**
 * How the day stands for a learner: `marks`, one per question in order (true, false, or null
 * while unanswered), and the class: how many have finished, and their average once enough have.
 * Null when the bank can't fill a set.
 */
async function today(userId, day = api.day()) {
    const ids = await idsFor(day);
    if (!ids) return null;
    const byUser = new Map();
    for (const r of await firstAnswers(ids, day)) {
        if (!byUser.has(r.userId)) byUser.set(r.userId, new Map());
        byUser.get(r.userId).set(r.questionId, r.isCorrect);
    }
    const mine = byUser.get(userId);
    // shortcut: a question deleted that same day leaves the set unfinishable until midnight.
    const scores = [...byUser.values()].filter((m) => m.size === ids.length).map((m) => [...m.values()].filter(Boolean).length);
    return {
        day,
        marks: ids.map((id) => mine?.get(id) ?? null),
        done: scores.length,
        average: scores.length >= CLASS_MIN ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
    };
}

/** The questions this learner has left today, with their keys, for Practice; all five once done. */
async function questions(userId, day = api.day()) {
    const ids = await idsFor(day);
    if (!ids) throw new DailyFiveError(404, 'There’s no set today.');
    if ((await lockedQuestionIds(userId, ids)).size > 0) throw new DailyFiveError(409, 'You’re in a battle with some of these questions. Finish it first.');
    const [rows, answers] = await Promise.all([questionPool.byIds(ids, SELECT), firstAnswers(ids, day)]);
    const answered = new Set(answers.filter((a) => a.userId === userId).map((a) => a.questionId));
    const left = rows.filter((q) => !answered.has(q.id));
    return left.length > 0 ? left : rows;
}

const api = { DailyFiveError, day: () => todayManila(), today, questions };
module.exports = api;
