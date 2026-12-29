// src/services/lessonCards.js
//
// Library › Lessons: every question shown in a subtopic's quick check starts a
// review card, and that is all that's kept. A miss comes back tomorrow; one got
// right comes back once, in a month. The answers themselves are never recorded
// (telemetryService): given right after reading, they would lift the forecast,
// the rankings and every topic's results. The card is also how
// rankScores.firstTries knows the solution was shown, right or wrong.
'use strict';

const { randomUUID } = require('crypto');
const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const { manilaDueInstant } = require('../engine/srs');
const { lockedQuestionIds } = require('./answerGate');
const { readSaved, saveReviewCards } = require('./telemetrySteps');

// Where SM-2 would be after a few good reviews: seen again, but not soon.
const RIGHT_CARD = { easeFactor: 2.5, interval: 30, repetitions: 2 };

/** @param {Array<{ questionId: string, userAnswer: string }>} answers marked here, not by the sender */
async function startLessonCards(userId, answers) {
    const ids = answers.map((a) => a.questionId);
    const [bank, locked] = await Promise.all([
        prisma.question.findMany({ where: { id: { in: ids }, isFlagged: false }, select: { id: true, answer: true, options: true } }),
        // A wrong pick and a right one leave different cards, which would give
        // away the key of a battle still being played.
        lockedQuestionIds(userId, ids),
    ]);
    const byId = Object.fromEntries(bank.filter((q) => !locked.has(q.id)).map((q) => [q.id, q]));
    // Required here, not at the top, as telemetryService does: it pulls in the rollups.
    // eslint-disable-next-line global-require
    const { translateStaleAnswers } = require('./questionReplace');
    const now = new Date();
    const shown = (await translateStaleAnswers(answers, byId)).filter((a) => byId[a.questionId]);
    const isRight = (a) => a.userAnswer === byId[a.questionId].answer;
    const missed = shown.filter((a) => !isRight(a))
        .map((a) => ({ questionId: a.questionId, isCorrect: false, confidenceLevel: 'UNRATED', selectedAnswer: a.userAnswer, answeredAt: now }));
    const right = [...new Set(shown.filter(isRight).map((a) => a.questionId))];
    if (shown.length === 0) return;
    await prisma.$transaction(async (db) => {
        // The lock every other card writer takes, so none is moved twice at once.
        await db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
        if (missed.length > 0) {
            const { cards } = await readSaved(db, { userId, rows: missed });
            await saveReviewCards(db, { userId, rows: missed, cards });
        }
        if (right.length > 0) {
            const due = manilaDueInstant(now, RIGHT_CARD.interval);
            const rows = right.map((id) => Prisma.sql`(${randomUUID()}, ${userId}, ${id}, ${RIGHT_CARD.easeFactor}, ${RIGHT_CARD.interval}, ${RIGHT_CARD.repetitions}, ${due}, ${now})`);
            // One it already has keeps its own schedule.
            await db.$executeRaw`
                INSERT INTO "SRSCard" ("id", "userId", "questionId", "easeFactor", "interval", "repetitions", "nextReviewDate", "lastReviewed")
                VALUES ${Prisma.join(rows)}
                ON CONFLICT ("userId", "questionId") DO NOTHING`;
        }
    });
}

module.exports = { startLessonCards };
