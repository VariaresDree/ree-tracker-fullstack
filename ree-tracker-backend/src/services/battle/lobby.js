// src/services/battle/lobby.js
//
// The lobbies held in memory: who is in each, and what a battle's row adds to it. A lobby
// dropped from here is rebuilt from the database (battleLifecycle.hydrateLobby).

'use strict';

const prisma = require('../../config/db');
const logger = require('../../utils/logger');
const { fallbackDisplayName } = require('@ree/shared');
const { buildAnswerKey, buildExplanationKey } = require('../../utils/battleSanitizer');
const { battleTiming, recount, answersFromJson } = require('../../utils/battleLogic');
const { lookOf } = require('../looks');
const { BATTLE_SELECT, toMs } = require('./room');

const MAX_LOBBIES = 500;

const battleLobbies = new Map();

// A start after the scheduled time (the third player has just come, or the
// server restarted) gives the others this long to get in too.
const NIGHT_GATHER_MS = 10 * 1000;

// Evict ONE lobby when at capacity. Prefer a lobby that is safe to drop
// (completed or with no connected+unfinished players); only fall back to the
// least-recently-active if every lobby still has a live player. Dropping a
// live lobby no longer loses anything: it is rebuilt from the database.
function evictOneLobby() {
    let lruKey = null;
    let lruAt = Infinity;
    for (const [id, lobby] of battleLobbies) {
        const hasLivePlayer = Array.from(lobby.participants.values())
            .some((p) => p.connected && !p.finished);
        if (!hasLivePlayer) {
            battleLobbies.delete(id);
            logger.warn('lobby cache evicted (idle)', { evicted: id });
            return;
        }
        const at = lobby.lastActivity ?? 0;
        if (at < lruAt) { lruAt = at; lruKey = id; }
    }
    if (lruKey) {
        battleLobbies.delete(lruKey);
        logger.warn('lobby cache evicted (LRU fallback — live battle)', { evicted: lruKey });
    }
}

function getLobby(battleId) {
    if (!battleLobbies.has(battleId)) {
        if (battleLobbies.size >= MAX_LOBBIES) evictOneLobby();
        battleLobbies.set(battleId, {
            participants: new Map(),
            startedAt: null,
            answerKey: null,
            explanationKey: null,
            questionCount: 0,
            timeLimitSecs: null,
            night: null,
            hydrated: false,
            hydrating: null,
            lastActivity: Date.now(),
        });
    }
    const lobby = battleLobbies.get(battleId);
    lobby.lastActivity = Date.now();
    return lobby;
}

// Public view of a participant. A whitelist: the answers, the per-question
// log and the finishing promise never leave the server.
const PUBLIC_FIELDS = ['id', 'displayName', 'score', 'itemsAnswered', 'connected', 'isHost', 'finished', 'timeTakenSecs', 'late'];

function serializeParticipants(lobby) {
    return Array.from(lobby.participants.values()).map((p) => {
        const out = {};
        for (const f of PUBLIC_FIELDS) if (p[f] !== undefined) out[f] = p[f];
        const { avatar, frame } = lookOf(p.id); // read when they joined (battleSocket)
        Object.assign(out, { avatar, frame });
        return out;
    });
}

/** Copy what the lobby needs from a battle row. */
function applyBattleRow(lobby, battle) {
    if (!lobby.answerKey && Array.isArray(battle.questions)) {
        lobby.answerKey = buildAnswerKey(battle.questions);
        lobby.explanationKey = buildExplanationKey(battle.questions);
        lobby.questionCount = battle.questions.length;
    }
    if (battle.timeLimitSecs != null) lobby.timeLimitSecs = battle.timeLimitSecs;
    // A battle on an assigned exam: each player's sitting is tagged with it.
    if (battle.config?.assignedExamId) lobby.assignedExamId = battle.config.assignedExamId;
    if (battle.scheduledFor && !lobby.night) {
        const at = toMs(battle.scheduledFor);
        const now = Date.now();
        // Loaded seconds before the start (a restart): the others need a moment to get back.
        lobby.night = { id: battle.nightId, at, goAt: now < at ? Math.max(at, now + NIGHT_GATHER_MS) : null };
    }
    // Restored too — without it every post-restart submit was timed at 0s and
    // the score-tie placement (which feeds Elo) became arbitrary. A battle row
    // from before startedAt was stored counts from its creation.
    if (!lobby.startedAt) {
        lobby.startedAt = toMs(battle.startedAt)
            ?? (battle.status === 'IN_PROGRESS' ? toMs(battle.createdAt) : null);
    }
}

/** When the lobby's battle ends (see battleLogic.battleTiming). */
function lobbyTiming(lobby, now = Date.now()) {
    if (!lobby) return null;
    return battleTiming({ startedAt: lobby.startedAt, timeLimitSecs: lobby.timeLimitSecs }, now);
}

/** The server's clock for the exam room's timer, while a battle runs. */
function timingPayload(lobby, now = Date.now()) {
    const t = lobbyTiming(lobby, now);
    return t ? { serverNow: now, startedAt: t.startedAt, endsAt: t.endsAt, closesAt: t.closesAt } : null;
}

// The answer key never leaves the server while the battle is live. Lazily
// refetched from the DB if the lobby was evicted or the process restarted.
async function ensureAnswerKey(lobby, battleId) {
    if (lobby.answerKey) return lobby.answerKey;
    const battle = await prisma.battle.findUnique({ where: { id: battleId }, select: BATTLE_SELECT });
    if (!battle || !Array.isArray(battle.questions)) return null;
    applyBattleRow(lobby, battle);
    return lobby.answerKey;
}

/** A player's per-question log, as stored on their BattleOutcome. */
const perQuestionOf = (answers) => Array.from(answers.values()).map((a) => ({
    questionId: a.questionId,
    isCorrect: a.isCorrect,
    timeMs: a.timeSpentMs,
}));

/** Only a battle night takes players once it has started (they are placed, not rated). */
const joinedLate = (row, { night, startedAt }) => !!night && !!startedAt && toMs(row.joinedAt) > startedAt;

/** A lobby participant rebuilt from their BattleParticipant row. */
function participantFromRow(row, lobby) {
    const { answerKey } = lobby;
    const answers = answersFromJson(row.answers, answerKey);
    const p = {
        id: row.userId,
        displayName: row.displayName || fallbackDisplayName(row.userId),
        score: 0,
        itemsAnswered: 0,
        connected: false,
        isHost: !!row.isHost,
        finished: row.finishedAt != null,
        timeTakenSecs: row.timeTakenSecs ?? undefined,
        joinedAt: row.joinedAt,
        late: joinedLate(row, lobby),
        answers,
    };
    recount(p);
    if (p.finished) {
        // The score recorded when they finished was graded against the
        // question bank; keep it rather than the live recount.
        if (row.score != null) p.score = row.score;
        p.attempts = perQuestionOf(answers);
    }
    return p;
}

/** Whether the user is a player in the battle (in memory or on record). */
async function isParticipant(battleId, userId) {
    if (battleLobbies.get(battleId)?.participants.has(userId)) return true;
    const row = await prisma.battleParticipant.findUnique({
        where: { battleId_userId: { battleId, userId } },
        select: { id: true },
    });
    return !!row;
}

module.exports = { battleLobbies, NIGHT_GATHER_MS, getLobby, serializeParticipants, applyBattleRow, lobbyTiming, timingPayload, ensureAnswerKey, perQuestionOf, joinedLate, participantFromRow, isParticipant };
