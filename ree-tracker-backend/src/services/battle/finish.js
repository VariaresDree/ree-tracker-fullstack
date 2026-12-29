// src/services/battle/finish.js
//
// Finishing one player: grading and closing their battle. Their sitting follows (sittings.js).

'use strict';

const prisma = require('../../config/db');
// Called through the module objects (not destructured) so tests can patch them.
const telemetryService = require('../telemetryService');
const { mergeSubmitAttempts, computeElapsedSecs, recount, answersToJson, fillBlanks } = require('../../utils/battleLogic');
const logger = require('../../utils/logger');
const { fallbackDisplayName } = require('@ree/shared');
const { recordSitting } = require('./sittings');
const { ensureAnswerKey, lobbyTiming, perQuestionOf } = require('./lobby');

async function writeFinishedRow(battleId, participant, data) {
    const { count } = await prisma.battleParticipant.updateMany({
        where: { battleId, userId: participant.id, finishedAt: null },
        data,
    });
    if (count > 0) return;
    const row = await prisma.battleParticipant.findUnique({
        where: { battleId_userId: { battleId, userId: participant.id } },
        select: { id: true },
    });
    if (row) return; // already finished on record
    try {
        await prisma.battleParticipant.create({
            data: {
                battleId,
                userId: participant.id,
                displayName: participant.displayName || fallbackDisplayName(participant.id),
                isHost: !!participant.isHost,
                joinedAt: participant.joinedAt,
                ...data,
            },
        });
    } catch (err) {
        if (err?.code !== 'P2002') throw err;
        await prisma.battleParticipant.updateMany({
            where: { battleId, userId: participant.id, finishedAt: null },
            data,
        });
    }
}

async function runFinish(battleId, lobby, participant, clientAttempts, { timedOut }) {
    const userId = participant.id;
    const answerKey = await ensureAnswerKey(lobby, battleId);
    if (!answerKey) return null;
    const now = Date.now();
    const timing = lobbyTiming(lobby, now);

    // Client-carried attempts fill only the questions the server never saw
    // live (a brief disconnect), graded against the server's key. Not once the
    // battle has closed: by then the server's record is final.
    if (!timedOut && !timing?.closed && clientAttempts?.length > 0) {
        mergeSubmitAttempts(participant, clientAttempts, answerKey);
    }
    const answeredAny = Array.from(participant.answers.values()).some((a) => a.userAnswer != null);
    // At the deadline, every unanswered item is a blank (wrong, as on the
    // board) for a player who answered anything. One who answered nothing is
    // placed last with 0 but gets no sitting: a battle they closed at once
    // shouldn't record twenty blanks against them.
    if (timedOut && answeredAny) fillBlanks(participant, answerKey);
    recount(participant);

    const finalAttempts = Array.from(participant.answers.values());
    const total = lobby.questionCount || Object.keys(answerKey).length;
    // Server-authoritative timing, clamped to the battle's time limit.
    const timeTakenSecs = computeElapsedSecs(lobby.startedAt, now, lobby.timeLimitSecs);

    // Against the bank's answers as they are now (a key corrected since the battle was made
    // counts), as the sitting is graded. Out of reach: against the battle's own copy.
    let score = finalAttempts.filter((a) => a.isCorrect).length;
    try {
        const { mapped } = await telemetryService.gradeAttempts({ userId, attempts: finalAttempts });
        if (mapped.length > 0) score = mapped.filter((m) => m.isCorrect).length;
    } catch (err) {
        logger.warn('battle graded from its own copy of the key', { battleId, userId, error: err.message });
    }

    // Nothing is recorded against someone who answered nothing (above), and their row says so.
    const answers = answeredAny || !timedOut ? answersToJson(participant.answers) : {};
    try {
        await writeFinishedRow(battleId, participant, { answers, finishedAt: new Date(now), score, timeTakenSecs });
    } catch (err) {
        // The result stands in memory; if the process dies before completion,
        // the settle finishes them again from their saved answers (the
        // attempt ids dedupe).
        logger.warn('battle finish row write failed', { battleId, userId, error: err.message });
    }
    // The statistics and the review follow by themselves: nobody's place waits for them.
    if (Object.keys(answers).length > 0) {
        recordSitting({ battleId, userId, answers, finishedAt: new Date(now), assignedExamId: lobby.assignedExamId });
    }

    participant.score = score;
    participant.finished = true;
    participant.timeTakenSecs = timeTakenSecs;
    participant.attempts = perQuestionOf(participant.answers);

    return { participant, score, total, timeTakenSecs, finalAttempts };
}

/**
 * Grade, record and close one participant's battle. Used by `battle-submit`
 * (with the attempts the client carries) and by the settle (`timedOut`, with
 * none: a player who left is scored on the answers the server received).
 *
 * Runs once per player: the promise is kept on the participant before any
 * await, so a second submit, a settle and a late answer all see it. Null when
 * the player is unknown, already finished, or the answer key is gone.
 */
function finishParticipant(battleId, lobby, userId, clientAttempts = [], opts = {}) {
    const participant = lobby.participants.get(userId);
    if (!participant || participant.finished) return Promise.resolve(null);
    if (participant.finishPromise) return participant.finishPromise;
    participant.finishPromise = runFinish(battleId, lobby, participant, clientAttempts, { timedOut: !!opts.timedOut })
        .then((r) => { if (!r) participant.finishPromise = null; return r; },
            (err) => { participant.finishPromise = null; throw err; });
    return participant.finishPromise;
}

/** A finished participant's result, as finishParticipant returns it. */
function resultOf(lobby, participant) {
    return {
        participant,
        score: participant.score,
        total: lobby.questionCount || Object.keys(lobby.answerKey || {}).length,
        timeTakenSecs: participant.timeTakenSecs,
        finalAttempts: Array.from(participant.answers.values()),
    };
}

module.exports = { finishParticipant, resultOf };
