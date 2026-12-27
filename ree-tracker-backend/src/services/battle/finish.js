// src/services/battle/finish.js
//
// Finishing one player: grading, recording and closing their battle.

'use strict';

const prisma = require('../../config/db');
// Called through the module objects (not destructured) so tests can patch them.
const telemetryService = require('../telemetryService');
const examHistory = require('../examHistory');
const { mergeSubmitAttempts, computeElapsedSecs, recount, answersToJson, fillBlanks } = require('../../utils/battleLogic');
const logger = require('../../utils/logger');
const { fallbackDisplayName } = require('@ree/shared');
const { gate } = require('../../utils/gate');
const { retryInBackground } = require('../retryInBackground');
const { persistAnswers } = require('./answers');
const { ensureAnswerKey, lobbyTiming, perQuestionOf } = require('./lobby');

// Recording a sitting holds a database connection for a few seconds, and a full room submits
// together at the end. All at once they took the whole pool (8): the rest timed out waiting,
// and so did anyone else using the app (2026-12-27).
const recording = gate(4);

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

async function runFinish(battleId, lobby, participant, clientAttempts, { timedOut, onScored }) {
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

    // The player's own score doesn't wait for the statistics: their answers are graded, and
    // once those are saved, nothing can lose them.
    if (onScored) {
        await persistAnswers(battleId, participant);
        onScored({ participant, score: finalAttempts.filter((a) => a.isCorrect).length, total, timeTakenSecs, finalAttempts });
    }

    // Persist per-question attempts so battle results feed the dashboard and
    // the sitting review. recordAttempts re-grades against Question.answer in
    // the DB — its `graded` output is the authoritative score source.
    let graded = null;
    if (finalAttempts.length > 0 && (answeredAny || !timedOut)) {
        // One ExamSession per player per battle, finalised once its attempts land.
        const battleSessionId = `${battleId}:${userId}`;
        const record = () => telemetryService.recordAttempts({
            userId,
            sessionId: battleSessionId,
            mode: 'BATTLE',
            // Deterministic per-attempt ids: a replayed submit, a second
            // settle, or the background retry below dedupes instead of
            // double-counting the battle.
            attempts: finalAttempts.map((a) => ({
                ...a,
                // A blank is marked so the review says "left blank", not "not recorded".
                blank: a.userAnswer == null,
                clientAttemptId: `${battleId}:${userId}:${a.questionId}`,
            })),
        });
        const persist = async () => {
            const recorded = await record();
            try {
                await examHistory.finalizeSession({
                    userId,
                    sessionId: battleSessionId,
                    meta: { kind: 'battle', ...(lobby.assignedExamId ? { assignedExamId: lobby.assignedExamId } : {}) },
                });
            } catch (finErr) {
                logger.warn('battle session finalise failed', { battleId, userId, error: finErr.message });
            }
            return recorded;
        };
        try {
            const result = await recording(persist);
            graded = result?.graded || null;
        } catch (telErr) {
            logger.warn('battle telemetry persist failed; retrying in background', {
                battleId, userId, error: telErr.message,
            });
            retryInBackground(`battle ${battleId}/${userId} telemetry`, persist);
        }
    }

    const score = graded
        ? graded.filter((g) => g.isCorrect).length
        : finalAttempts.filter((a) => a.isCorrect).length;

    try {
        await writeFinishedRow(battleId, participant, {
            answers: answersToJson(participant.answers),
            finishedAt: new Date(now),
            score,
            timeTakenSecs,
        });
    } catch (err) {
        // The result stands in memory; if the process dies before completion,
        // the settle finishes them again from their saved answers (the
        // attempt ids dedupe).
        logger.warn('battle finish row write failed', { battleId, userId, error: err.message });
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
 * the player is unknown, already finished, or the answer key is gone. `onScored` gets the
 * same result early, before it is on record.
 */
function finishParticipant(battleId, lobby, userId, clientAttempts = [], opts = {}) {
    const participant = lobby.participants.get(userId);
    if (!participant || participant.finished) return Promise.resolve(null);
    if (participant.finishPromise) return participant.finishPromise;
    participant.finishPromise = runFinish(battleId, lobby, participant, clientAttempts, { timedOut: !!opts.timedOut, onScored: opts.onScored })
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
