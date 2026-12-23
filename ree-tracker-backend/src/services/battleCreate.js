// src/services/battleCreate.js
//
// Making a battle row: POST /api/battles (a host's new lobby, with the invite
// code the client minted) and POST /api/battles/:id/rematch (the same
// settings again, with a code minted here) both come through createBattle.
//
// The server samples the questions itself from a pool SPEC: clients never
// supply the pool (they'd need answer keys to build one, which is exactly the
// cheating vector this closes). A rematch avoids the last battle's questions,
// whose key every player saw at the end: they come back only when the rest
// of the pool can't fill it (a small subtopic), as few as it must.

'use strict';

const crypto = require('crypto');
const { OPTION_ORDER_VERSION } = require('@ree/shared');
const prisma = require('../config/db');
// Called through the module object (not destructured) so tests can patch it.
const questionPool = require('./questionPool');
const assignedExams = require('./assignedExams');

// The invite-code shape battleSchemas.battleIdSchema accepts.
const ID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const ID_LENGTH = 6;
const MINT_ATTEMPTS = 5;

/** Six random A–Z0–9 characters from the crypto generator. */
function randomBattleId() {
    let id = '';
    for (let i = 0; i < ID_LENGTH; i += 1) id += ID_ALPHABET[crypto.randomInt(ID_ALPHABET.length)];
    return id;
}

/**
 * A free battle id, minted on the server. 36^6 codes make a collision rare;
 * a taken one is skipped and another drawn. The insert can still lose a race
 * for the id, so callers retry a create that fails on it.
 */
async function mintBattleId() {
    for (let i = 0; i < MINT_ATTEMPTS; i += 1) {
        const id = randomBattleId();
        const taken = await prisma.battle.findUnique({ where: { id }, select: { id: true } });
        if (!taken) return id;
    }
    throw new Error('Could not find a free battle id.');
}

/**
 * Sample the questions for `config` and create the battle, hosted by
 * `hostId`. Null when the pool has nothing for that configuration. A taken
 * id (or, for a rematch, a battle that already has one) rejects with the
 * database's unique-constraint error (P2002), as before. `avoidIds` (a
 * rematch: the last battle's questions) are drawn only to fill a short pool.
 * `night`: { nightId, scheduledFor } for a battle night's (services/battleNights).
 */
async function createBattle({ hostId, battleId, config, timeLimitSecs, rematchOfId = null, avoidIds = null, night = null }) {
    if (config.mode === 'assigned') return createAssignedBattle({ hostId, battleId, config, rematchOfId });
    const groups = await questionPool.groupsForDraw(config);
    const avoid = { ...(avoidIds?.length ? { avoidIds } : {}), ...(groups ? { groups } : {}) };
    const pool = config.mode === 'blended'
        ? await questionPool.sampleBlendedPool(config.count, avoid)
        : await questionPool.samplePool({ subject: config.subject, subtopic: config.subtopic, topics: config.topics, subtopicId: config.subtopicId, limit: config.count, ...avoid });

    if (pool.length === 0) return null;

    return prisma.battle.create({
        data: {
            id: battleId,
            hostId,
            // Each player sees the questions and their choices in the seeded
            // order keyed on their sitting (`${battleId}:${userId}`), so the
            // battle's review shows the order each of them saw.
            config: { ...config, count: pool.length, optionOrder: OPTION_ORDER_VERSION },
            questions: pool,
            timeLimitSecs,
            ...(rematchOfId ? { rematchOfId } : {}),
            ...night,
        },
    });
}

/**
 * A battle on an exam the admin published: its questions, in the exam's own
 * numbered order for every player (fixedOrder; each still gets their own order
 * of choices unless the host chose one order), and its time,
 * whatever the client sent. A rematch is the same exam again. Null when the
 * exam isn't published or has no questions left.
 */
async function createAssignedBattle({ hostId, battleId, config, rematchOfId }) {
    const exam = await assignedExams.publishedForBattle(config.assignedExamId);
    if (!exam) return null;
    const pool = await questionPool.byIds(exam.questionIds);
    if (pool.length === 0) return null;
    return prisma.battle.create({
        data: {
            id: battleId,
            hostId,
            config: {
                mode: 'assigned',
                assignedExamId: exam.id,
                title: exam.title,
                subject: exam.subject,
                isPrcStandard: false,
                ...(config.sameOrder ? { sameOrder: true } : {}),
                fixedOrder: true,
                count: pool.length,
                optionOrder: OPTION_ORDER_VERSION,
            },
            questions: pool,
            timeLimitSecs: exam.timeLimitSecs,
            ...(rematchOfId ? { rematchOfId } : {}),
        },
    });
}

module.exports = { createBattle, mintBattleId, randomBattleId };
