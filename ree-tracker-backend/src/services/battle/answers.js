// src/services/battle/answers.js
//
// Saving a player's answers as they arrive.

'use strict';

const prisma = require('../../config/db');
const logger = require('../../utils/logger');
const { fallbackDisplayName } = require('@ree/shared');
const { answersToJson } = require('../../utils/battleLogic');
const { sleep } = require('./room');

// One writer per player: at most one write in flight, and it always writes the
// latest whole answer map, so a burst of answers costs one or two writes and
// an older map can never land after a newer one.
const writers = new Map();

async function writeAnswers(battleId, participant, answers) {
    const { count } = await prisma.battleParticipant.updateMany({
        where: { battleId, userId: participant.id, finishedAt: null },
        data: { answers },
    });
    if (count > 0) return;
    // No unfinished row: they have finished (nothing to do), or the row was
    // never made (the upsert at join failed) — make it now.
    const row = await prisma.battleParticipant.findUnique({
        where: { battleId_userId: { battleId, userId: participant.id } },
        select: { id: true },
    });
    if (row) return;
    try {
        await prisma.battleParticipant.create({
            data: {
                battleId,
                userId: participant.id,
                displayName: participant.displayName || fallbackDisplayName(participant.id),
                isHost: !!participant.isHost,
                joinedAt: participant.joinedAt,
                answers,
            },
        });
    } catch (err) {
        if (err?.code !== 'P2002') throw err;
    }
}

function persistAnswers(battleId, participant) {
    const key = `${battleId}:${participant.id}`;
    let w = writers.get(key);
    if (!w) {
        w = { battleId, participant, running: null, dirty: false };
        writers.set(key, w);
    }
    w.participant = participant;
    w.dirty = true;
    if (!w.running) {
        w.running = (async () => {
            while (w.dirty) {
                w.dirty = false;
                try {
                    await writeAnswers(battleId, w.participant, answersToJson(w.participant.answers));
                } catch (err) {
                    // Kept dirty: the next answer, a flush or the finish writes it.
                    w.dirty = true;
                    logger.warn('battle answers save failed', { battleId, userId: participant.id, error: err.message });
                    break;
                }
            }
        })().finally(() => {
            w.running = null;
            if (!w.dirty && writers.get(key) === w) writers.delete(key);
        });
    }
    return w.running;
}

/**
 * Wait for answer writes still in flight (one battle, or all of them on
 * shutdown), retrying a failed one once. Bounded: never holds a settle or the
 * shutdown longer than `timeoutMs`.
 */
async function flushBattleWrites(battleId = null, { timeoutMs = 5000 } = {}) {
    const pending = [];
    for (const w of writers.values()) {
        if (battleId && w.battleId !== battleId) continue;
        if (w.running) pending.push(w.running.then(() => (w.dirty ? persistAnswers(w.battleId, w.participant) : null)));
        else if (w.dirty) pending.push(persistAnswers(w.battleId, w.participant));
    }
    if (pending.length === 0) return;
    await Promise.race([Promise.allSettled(pending), sleep(timeoutMs)]);
}

module.exports = { persistAnswers, flushBattleWrites };
