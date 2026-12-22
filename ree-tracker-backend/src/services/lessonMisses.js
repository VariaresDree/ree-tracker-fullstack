// src/services/lessonMisses.js
//
// Library › Lessons: the questions missed in a subtopic's quick check start
// review cards, and that is all that's kept. The answers themselves are never
// recorded (telemetryService): given right after reading, they would lift the
// forecast, the rankings and every topic's results. When such a card is
// reviewed, rankScores.firstTries knows the question was seen in a lesson.
'use strict';

const prisma = require('../config/db');
const { saveReviewCards } = require('./telemetrySteps');

/**
 * @param {string} userId
 * @param {Array<{ questionId: string, userAnswer: string }>} answers
 * @returns {Promise<number>} cards started or moved: the answers the SERVER marks wrong
 */
async function startLessonCards(userId, answers) {
    const bank = await prisma.question.findMany({
        where: { id: { in: answers.map((a) => a.questionId) }, isFlagged: false },
        select: { id: true, answer: true, options: true },
    });
    const byId = Object.fromEntries(bank.map((q) => [q.id, q]));
    // Required here, not at the top, as telemetryService does: it pulls in the rollups.
    // eslint-disable-next-line global-require
    const { translateStaleAnswers } = require('./questionReplace');
    const now = new Date();
    const rows = (await translateStaleAnswers(answers, byId))
        .filter((a) => byId[a.questionId] && a.userAnswer !== byId[a.questionId].answer)
        .map((a) => ({ questionId: a.questionId, isCorrect: false, confidenceLevel: 'UNRATED', selectedAnswer: a.userAnswer, answeredAt: now }));
    if (rows.length === 0) return 0;
    await prisma.$transaction(async (db) => {
        // The lock every other card writer takes, so none is moved twice at once.
        await db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
        await saveReviewCards(db, { userId, rows });
    });
    return rows.length;
}

module.exports = { startLessonCards };
