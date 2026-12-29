// src/services/battleLifecycle.js
//
// When a battle starts and ends, apart from the socket handlers
// (sockets/battleSocket.js) that call it. Its parts are in services/battle: the lobbies
// (lobby), who is connected (presence), saving answers (answers), finishing a player
// (finish), their statistics (sittings) and the results (results). Callers use this file, which exports them all.
//
// Players and the answers the server had received used to live only in an
// in-memory lobby, and the battle completed only when every player in memory
// submitted or an in-memory timer fired on a lobby that still existed. A
// restart (Render's free plan sleeps), the idle-lobby clean-up after everyone
// disconnected, or an eviction lost the lobby, the timer then found nothing,
// and the battle stayed IN_PROGRESS for good: the remaining player's review
// said "This sitting isn't finished yet" forever, and the player who left had
// no way back in.
//
// Now each player has a BattleParticipant row holding their answers as they
// arrive, and a battle is settled from those rows once its time limit and the
// grace have passed, whichever comes first of:
//   • the deadline timer (re-armed whenever a lobby is rebuilt);
//   • the sweep (5 s after boot, then every minute);
//   • a read that needs it: the sitting review, GET /api/battles/:id,
//     /api/battles/me/active, a rejoin, or a late submit.
// All of them go through settleBattle, which runs once at a time per battle,
// and the completion itself is one database transaction that only the caller
// who flips IN_PROGRESS → COMPLETED gets to run: outcomes and Elo are written
// exactly once, whoever gets there first.

'use strict';

const prisma = require('../config/db');
const { battleTiming, absentAtStart, LOBBY_TTL_MS } = require('../utils/battleLogic');
const logger = require('../utils/logger');
const { NIGHT_WAIT_MS, NIGHT_MIN_PLAYERS } = require('@ree/shared/battleNights');
const { BATTLE_SELECT, setBattleNamespace, emitterFor, notifyRoom, sleep } = require('./battle/room');
const { markPresent, markGone, isPresent, forgetPlayer } = require('./battle/presence');
const {
    battleLobbies, NIGHT_GATHER_MS, getLobby, serializeParticipants, applyBattleRow, lobbyTiming, timingPayload,
    ensureAnswerKey, participantFromRow, isParticipant,
} = require('./battle/lobby');
const { persistAnswers, flushBattleWrites } = require('./battle/answers');
const { finishParticipant, resultOf } = require('./battle/finish');
const { recordMissingSittings } = require('./battle/sittings');
const { completeBattle, completionFor, participantSnapshot } = require('./battle/results');

/**
 * The lobby for a battle, rebuilt from the database the first time it is
 * needed in this process: the answer key, the timing, and every player's row
 * merged in (a player already in memory keeps their in-memory state, which
 * is newer). Arms the deadline when the battle is running. Concurrent callers
 * share one rebuild. Null when the battle doesn't exist.
 */
async function hydrateLobby(battleId, { battle: given } = {}) {
    const existing = battleLobbies.get(battleId);
    if (existing?.hydrated) { existing.lastActivity = Date.now(); return existing; }
    const lobby = getLobby(battleId);
    if (!lobby.hydrating) {
        lobby.hydrating = (async () => {
            const battle = given && Array.isArray(given.questions)
                ? given
                : await prisma.battle.findUnique({ where: { id: battleId }, select: BATTLE_SELECT });
            if (!battle) return false;
            applyBattleRow(lobby, battle);
            const rows = await prisma.battleParticipant.findMany({ where: { battleId } });
            for (const row of rows || []) {
                if (lobby.participants.has(row.userId)) continue;
                const p = participantFromRow(row, lobby);
                p.connected = isPresent(battleId, row.userId);
                lobby.participants.set(row.userId, p);
            }
            lobby.hydrated = true;
            if (battle.status === 'IN_PROGRESS') armDeadline(null, battleId, lobby);
            if (battle.status === 'WAITING' && lobby.night) armNight(battleId, lobby);
            return true;
        })().finally(() => { lobby.hydrating = null; });
    }
    const found = await lobby.hydrating;
    if (!found) {
        if (battleLobbies.get(battleId) === lobby && lobby.participants.size === 0) battleLobbies.delete(battleId);
        return null;
    }
    return lobby;
}

/**
 * The lobby, rebuilt only for one of its players. An event for a lobby this
 * process doesn't hold (after a restart or the idle clean-up) used to be
 * dropped; a stranger's event must not create one.
 */
async function hydrateIfParticipant(battleId, userId) {
    const existing = battleLobbies.get(battleId);
    if (existing?.participants.has(userId)) return existing;
    if (existing?.hydrated) return existing;
    if (!(await isParticipant(battleId, userId))) return existing || null;
    return hydrateLobby(battleId);
}

// ---------------------------------------------------------------------------
// Settling a battle whose time is up
// ---------------------------------------------------------------------------

const settling = new Map();

async function runSettle(battleId, { ns } = {}) {
    const battle = await prisma.battle.findUnique({ where: { id: battleId }, select: BATTLE_SELECT });
    if (!battle) return 'not-found';
    if (battle.status !== 'IN_PROGRESS') return 'not-in-progress';

    const lobby = await hydrateLobby(battleId, { battle });
    if (!lobby) return 'not-found';
    const timing = lobbyTiming(lobby);
    if (!timing?.closed) return 'not-due';

    await flushBattleWrites(battleId);

    const emitter = emitterFor(ns);
    // Together: one after another, a room that let the clock run out waited for each.
    await Promise.all(Array.from(lobby.participants.values()).map(async (p) => {
        if (p.finished) return;
        // A submit already finishing them: wait for it instead.
        if (p.finishPromise) { await p.finishPromise.catch(() => null); return; }
        const done = await finishParticipant(battleId, lobby, p.id, [], { timedOut: true });
        if (!done) return;
        emitter.to(battleId).emit('participant-finished', {
            id: p.id,
            displayName: p.displayName,
            score: done.score,
            total: done.total,
            timeTakenSecs: done.timeTakenSecs,
            timedOut: true,
        });
    }));
    const completed = await completeBattle(emitter, battleId, lobby);
    if (completed) logger.info('Battle settled after its deadline', { battleId });
    return completed ? 'completed' : 'lost-race';
}

/**
 * Finish everyone who hasn't submitted (on the answers the server received)
 * and complete the battle, once its time limit and the grace have passed.
 * One settle per battle at a time: every caller shares it. Resolves to
 * 'completed' | 'lost-race' (completed by someone else) | 'not-in-progress' |
 * 'not-due' | 'not-found'.
 */
function settleBattle(battleId, opts = {}) {
    const running = settling.get(battleId);
    if (running) return running;
    const p = runSettle(battleId, opts).finally(() => settling.delete(battleId));
    settling.set(battleId, p);
    return p;
}

/** Settle only if the battle row says its time is up (saves a read otherwise). */
function settleBattleIfDue(battle, opts = {}, now = Date.now()) {
    if (!battle || battle.status !== 'IN_PROGRESS') return Promise.resolve('not-in-progress');
    if (!battleTiming(battle, now)?.closed) return Promise.resolve('not-due');
    return settleBattle(battle.id, opts);
}

/**
 * A settle that a request waits on for at most `ms`. It carries on in the
 * background if it takes longer; the caller then answers from the clock.
 */
function settleWithin(battleId, ms, opts = {}) {
    const run = settleBattle(battleId, opts).catch((err) => {
        logger.error('battle settle failed', { battleId, error: err.message });
        return 'error';
    });
    return Promise.race([run, sleep(ms).then(() => 'timeout')]);
}

/** The deadline timer's callback. */
async function finishAtDeadline(ns, battleId) {
    const result = await settleBattle(battleId, { ns });
    if (result === 'not-due') {
        // Fired a moment early (timer rounding): arm it again.
        const lobby = battleLobbies.get(battleId);
        if (lobby) { lobby.deadlineTimer = null; armDeadline(ns, battleId, lobby); }
    }
    return result;
}

/**
 * Arm (once per lobby) the timer that settles the battle at its deadline.
 * A lobby that is dropped keeps its timer, and the settle rebuilds what it
 * needs from the database.
 */
function armDeadline(ns, battleId, lobby, now = Date.now()) {
    if (lobby.deadlineTimer) return;
    const timing = lobbyTiming(lobby, now);
    if (!timing) return;
    lobby.deadlineTimer = setTimeout(() => {
        lobby.deadlineTimer = null;
        finishAtDeadline(ns, battleId).catch((err) => {
            logger.error('Battle deadline settle failed', { battleId, error: err.message });
        });
    }, Math.max(0, timing.closesAt - now));
    lobby.deadlineTimer.unref?.();
}

// ---------------------------------------------------------------------------
// Starting
// ---------------------------------------------------------------------------

/**
 * Start a waiting battle with whoever is connected; the rest are out. Only the
 * call that flips WAITING → IN_PROGRESS goes on. Returns whether this one did.
 */
async function launchBattle(ns, battle) {
    const battleId = battle.id;
    const lobby = await hydrateLobby(battleId, { battle });
    if (!lobby) return false;
    // Whoever isn't connected now is out: they can't answer, and
    // they used to be waited for until the end of time.
    const absent = absentAtStart(lobby.participants);
    const startedAt = Date.now();

    const claimed = await prisma.$transaction(async (tx) => {
        const { count } = await tx.battle.updateMany({
            where: { id: battleId, status: 'WAITING' },
            // startedAt is persisted so a restart or eviction
            // mid-battle keeps everyone's deadline.
            data: { status: 'IN_PROGRESS', startedAt: new Date(startedAt) },
        });
        if (count !== 1) return false;
        if (absent.length > 0) {
            await tx.battleParticipant.deleteMany({ where: { battleId, userId: { in: absent } } });
        }
        return true;
    });
    if (!claimed) return false;

    for (const id of absent) lobby.participants.delete(id);
    lobby.startedAt = startedAt;
    lobby.timeLimitSecs = battle.timeLimitSecs;
    // Every player has a row from here on (a join's upsert may
    // have failed), so the battle can finish without this process.
    for (const p of lobby.participants.values()) persistAnswers(battleId, p);

    const timing = timingPayload(lobby);
    const room = emitterFor(ns).to(battleId);
    room.emit('battle-started', { startedAt, timeLimitSecs: battle.timeLimitSecs, ...timing });
    room.emit('lobby-update', { participants: serializeParticipants(lobby), status: 'IN_PROGRESS', timing });
    armDeadline(ns, battleId, lobby);
    return true;
}

// ---------------------------------------------------------------------------
// Battle nights: a lobby that starts by itself (services/battleNights.js)
// ---------------------------------------------------------------------------

const NIGHT_RETRY_MS = 5 * 1000;

/** What a lobby shows of its night: when it starts, or until when it waits. */
function nightPayload(lobby, now = Date.now()) {
    if (!lobby?.night) return null;
    const { id, at, goAt } = lobby.night;
    return { id, startsAt: at, goAt, waitUntil: at + NIGHT_WAIT_MS, minPlayers: NIGHT_MIN_PLAYERS, serverNow: now };
}

/** (Re)arm the lobby's next look at the clock: its start, or the end of the wait. */
function armNight(battleId, lobby, delayMs = null) {
    clearTimeout(lobby.nightTimer);
    const next = lobby.night.goAt ?? lobby.night.at + NIGHT_WAIT_MS + 1;
    lobby.nightTimer = setTimeout(() => {
        nightTick(battleId).catch((err) => {
            logger.error('battle night start failed; trying again', { battleId, error: err.message });
            armNight(battleId, lobby, NIGHT_RETRY_MS);
        });
    }, delayMs ?? Math.max(0, next - Date.now()));
    lobby.nightTimer.unref?.();
}

/**
 * Start a night's battle if its time has come and enough players are there;
 * otherwise wait, or call it off once the wait is over. Run by the lobby's
 * timer and by anyone joining at or after the time, whichever comes first.
 */
async function nightTick(battleId) {
    const battle = await prisma.battle.findUnique({ where: { id: battleId }, select: BATTLE_SELECT });
    if (!battle?.scheduledFor || battle.status !== 'WAITING') return;
    const lobby = await hydrateLobby(battleId, { battle });
    if (!lobby) return;
    const { night } = lobby;
    const now = Date.now();
    const present = Array.from(lobby.participants.values()).filter((p) => p.connected).length;

    if (now >= night.at) {
        const had = night.goAt;
        if (present < NIGHT_MIN_PLAYERS) night.goAt = null;
        else night.goAt ??= now + NIGHT_GATHER_MS;
        if (now > night.at + NIGHT_WAIT_MS && had == null) return callOff(battleId, lobby, present);
        if (night.goAt !== had) emitterFor(null).to(battleId).emit('lobby-update', { participants: serializeParticipants(lobby), night: nightPayload(lobby) });
        if (night.goAt != null && now >= night.goAt) {
            if (await launchBattle(null, battle)) logger.info('Battle night started', { battleId, players: present });
            return;
        }
    }
    armNight(battleId, lobby);
}

/** Too few came: tell whoever is here, and drop the lobby (nothing was played). */
async function callOff(battleId, lobby, players) {
    clearTimeout(lobby.nightTimer);
    const { count } = await prisma.battle.deleteMany({ where: { id: battleId, status: 'WAITING' } });
    if (!count) return;
    if (battleLobbies.get(battleId) === lobby) battleLobbies.delete(battleId);
    emitterFor(null).to(battleId).emit('night-off', { players });
    logger.info('Battle night called off', { battleId, players });
}

// ---------------------------------------------------------------------------
// The sweep
// ---------------------------------------------------------------------------

let sweeping = false;
let sweepTimer = null;
let firstSweepTimer = null;

/**
 * Settle every running battle whose time is up. Catches the ones no timer,
 * read or rejoin reaches (a restart with nobody coming back). One at a time,
 * and never two sweeps at once. Returns how many it completed.
 */
async function sweepDueBattles(now = Date.now()) {
    if (sweeping) return 0;
    sweeping = true;
    try {
        const running = await prisma.battle.findMany({
            where: { status: 'IN_PROGRESS' },
            select: { id: true, status: true, startedAt: true, timeLimitSecs: true, createdAt: true },
            orderBy: { createdAt: 'asc' },
            take: 100,
        });
        let completed = 0;
        for (const b of running || []) {
            const result = await settleBattleIfDue(b, {}, now).catch((err) => {
                logger.error('battle sweep settle failed', { battleId: b.id, error: err.message });
                return 'error';
            });
            if (result === 'completed') completed += 1;
        }
        if (completed) logger.info('battle sweep completed battles', { completed });
        return completed;
    } finally {
        sweeping = false;
    }
}

/**
 * Remove lobbies nobody started within LOBBY_TTL_MS. A never-started battle
 * has no answers, results or ratings; its players and outcomes go with it
 * (cascade), and a rematch lobby that was never played frees its battle for a
 * new Rematch (a battle has at most one). A lobby still held in memory is
 * left alone, and the delete re-checks it hasn't started. Returns how many.
 */
async function expireStaleLobbies(now = Date.now()) {
    const stale = await prisma.battle.findMany({
        where: { status: 'WAITING', startedAt: null, createdAt: { lt: new Date(now - LOBBY_TTL_MS) } },
        select: { id: true },
        take: 100,
    });
    const ids = (stale || []).map((b) => b.id).filter((id) => !battleLobbies.has(id));
    if (!ids.length) return 0;
    const { count } = await prisma.battle.deleteMany({ where: { id: { in: ids }, status: 'WAITING', startedAt: null } });
    if (count) logger.info('battle sweep removed lobbies that never started', { count });
    return count;
}

// Hourly is plenty for a day-long limit: one small query, not one a minute.
const LOBBY_SWEEP_EVERY_MS = 60 * 60 * 1000;
let lastLobbySweep = 0;
async function sweepStaleLobbiesHourly(now = Date.now()) {
    if (now - lastLobbySweep < LOBBY_SWEEP_EVERY_MS) return 0;
    lastLobbySweep = now;
    return expireStaleLobbies(now);
}

function startBattleSweeper({ firstDelayMs = 5000, intervalMs = 60 * 1000 } = {}) {
    if (sweepTimer) return;
    const run = () => Promise.all([
        sweepDueBattles(),
        sweepStaleLobbiesHourly(),
        recordMissingSittings(),
    ]).catch((err) => logger.error('battle sweep failed', { error: err.message }));
    firstSweepTimer = setTimeout(() => { firstSweepTimer = null; run(); }, firstDelayMs);
    firstSweepTimer.unref?.();
    sweepTimer = setInterval(run, intervalMs);
    sweepTimer.unref?.();
}

function stopBattleSweeper() {
    if (firstSweepTimer) { clearTimeout(firstSweepTimer); firstSweepTimer = null; }
    if (sweepTimer) { clearInterval(sweepTimer); sweepTimer = null; }
}

module.exports = {
    battleLobbies,
    markPresent,
    markGone,
    isPresent,
    forgetPlayer,
    setBattleNamespace,
    notifyRoom,
    getLobby,
    hydrateLobby,
    hydrateIfParticipant,
    isParticipant,
    serializeParticipants,
    ensureAnswerKey,
    lobbyTiming,
    timingPayload,
    launchBattle,
    nightPayload,
    nightTick,
    persistAnswers,
    flushBattleWrites,
    finishParticipant,
    resultOf,
    completeBattle,
    settleBattle,
    settleBattleIfDue,
    settleWithin,
    finishAtDeadline,
    armDeadline,
    completionFor,
    participantSnapshot,
    sweepDueBattles,
    expireStaleLobbies,
    startBattleSweeper,
    stopBattleSweeper,
};
