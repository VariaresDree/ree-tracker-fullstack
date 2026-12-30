// src/services/battleNights.js
//
// Battle nights: a battle an admin sets for a date and time, weekly or once.
// Nothing here runs on its own. A night's date is worked out when someone asks
// (@ree/shared/battleNights), and the first person to open a date's lobby makes
// that date's Battle, so it works on a server that has been asleep. Starting
// it is the lobby's job (battleLifecycle.nightTick).

'use strict';

const prisma = require('../config/db');
// Called through the module object (not destructured) so tests can patch it.
const battleCreate = require('./battleCreate');
const questionPool = require('./questionPool');
const { lockedQuestionIds } = require('./answerGate');
const { battleTiming } = require('../utils/battleLogic');
const { fallbackDisplayName } = require('@ree/shared');
const { LOBBY_OPENS_MS, NIGHT_WAIT_MS, nightStart, followingStart } = require('@ree/shared/battleNights');

/** A refusal with its HTTP status, shown to the caller as it is. */
class NightError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}
const GONE = 'No battle night by that link. It may have been removed.';

/** Where a date's night stands: upcoming, open (the lobby), live or over. */
function phaseOf(start, battle, now) {
    if (battle?.status === 'COMPLETED') return 'over';
    if (battle?.status === 'IN_PROGRESS') return battleTiming(battle, now)?.remainingMs > 0 ? 'live' : 'over';
    if (now < start - LOBBY_OPENS_MS) return 'upcoming';
    return now <= start + NIGHT_WAIT_MS ? 'open' : 'over';
}

/** Each night with its date now or next, that date's battle, and who is going. */
async function withDates(rows, now) {
    const dated = rows.map((night) => ({ night, start: nightStart(night, now) ?? night.startsAt.getTime() }));
    if (dated.length === 0) return [];
    const battles = await prisma.battle.findMany({
        where: { OR: dated.map(({ night, start }) => ({ nightId: night.id, scheduledFor: new Date(start) })) },
        select: { id: true, nightId: true, status: true, startedAt: true, timeLimitSecs: true },
    });
    for (const d of dated) {
        d.battle = battles.find((b) => b.nightId === d.night.id) || null;
        d.phase = phaseOf(d.start, d.battle, now);
        const next = d.phase === 'over' ? followingStart(d.night, d.start) : null;
        if (next) Object.assign(d, { start: next, battle: null, phase: phaseOf(next, null, now) });
    }
    const signups = await prisma.battleNightSignup.findMany({
        where: { OR: dated.map(({ night, start }) => ({ nightId: night.id, forStart: new Date(start) })) },
        select: { nightId: true, userId: true, user: { select: { displayName: true, avatar: true } } },
        orderBy: { createdAt: 'asc' },
    });
    for (const d of dated) d.signups = signups.filter((s) => s.nightId === d.night.id);
    return dated;
}

// How long a date's results and questions are offered: until the next weekly one.
const LAST_FOR_MS = 7 * 24 * 3600 * 1000;
const lastWhere = (ids, now) => ({ nightId: { in: ids }, status: 'COMPLETED', scheduledFor: { gt: new Date(now - LAST_FOR_MS) } });

/** The questions of a battle this learner has answered, in any mode, since it started. */
async function answeredSince(battle, userId) {
    const rows = await prisma.$queryRaw`
        SELECT DISTINCT a."questionId" AS "id" FROM "QuestionAttempt" a
        WHERE a."userId" = ${userId} AND a."createdAt" >= ${battle.startedAt} AND a."selectedAnswer" <> ''
          AND a."questionId" IN (SELECT q->>'id' FROM "Battle" b, jsonb_array_elements(b."questions") q WHERE b."id" = ${battle.id})`;
    return rows.map((r) => r.id);
}

/** How each night's last date went, by night id: who came first, the average, and this learner's part. */
async function lastDates(ids, userId, now) {
    const battles = ids.length === 0 ? [] : await prisma.battle.findMany({
        where: lastWhere(ids, now), orderBy: { scheduledFor: 'asc' }, select: { id: true, nightId: true, scheduledFor: true, startedAt: true },
    });
    const latest = new Map(battles.map((b) => [b.nightId, b])); // the newest of each stays
    return new Map((await Promise.all([...latest.values()].map(async (b) => {
        const [outcomes, answered] = await Promise.all([
            prisma.battleOutcome.findMany({
                where: { battleId: b.id }, orderBy: { placement: 'asc' }, select: { userId: true, score: true, total: true, user: { select: { displayName: true } } },
            }),
            answeredSince(b, userId),
        ]);
        if (outcomes.length === 0) return null;
        return [b.nightId, {
            at: b.scheduledFor.toISOString(),
            count: outcomes[0].total,
            players: outcomes.length,
            average: Math.round(outcomes.reduce((sum, o) => sum + o.score, 0) / outcomes.length),
            // The first three only: a low score stays between its player and the room.
            top: outcomes.slice(0, 3).map((o) => ({ displayName: o.user?.displayName || fallbackDisplayName(o.userId), score: o.score })),
            played: outcomes.some((o) => o.userId === userId),
            answered: answered.length,
        }];
    }))).filter(Boolean));
}

/** The last date's questions, those not answered since (all of them once all are). */
async function lastQuestions(nightId, userId, now = api.now()) {
    const battle = await prisma.battle.findFirst({
        where: lastWhere([nightId], now), orderBy: { scheduledFor: 'desc' }, select: { id: true, startedAt: true, questions: true },
    });
    if (!battle) throw new NightError(404, 'Those questions aren’t offered any more.');
    const ids = (Array.isArray(battle.questions) ? battle.questions : []).map((q) => q?.id).filter(Boolean);
    if ((await lockedQuestionIds(userId, ids)).size > 0) throw new NightError(409, 'You’re in a battle with some of these questions. Finish it first.');
    const [rows, answered] = await Promise.all([
        questionPool.byIds(ids, { id: true, subject: true, subtopic: true, text: true, options: true, answer: true, fixedExplanation: true, type: true, difficulty: true }),
        answeredSince(battle, userId),
    ]);
    // A question can leave the bank in between (a repeat merged): the rest still go.
    if (rows.length === 0) throw new NightError(404, 'Those questions aren’t offered any more.');
    const left = rows.filter((q) => !answered.includes(q.id));
    return left.length > 0 ? left : rows;
}

/** This learner's part in a date's battle while it runs: 'playing', 'done' (submitted), or null. */
async function partIn({ battle, phase }, userId) {
    if (phase !== 'live') return null;
    const row = await prisma.battleParticipant.findUnique({ where: { battleId_userId: { battleId: battle.id, userId } }, select: { finishedAt: true } });
    return row && (row.finishedAt ? 'done' : 'playing');
}

/** A dated night as a learner sees it. */
async function viewOf(d, userId, last = null) {
    const { night, start, battle, phase, signups } = d;
    const live = phase === 'live' ? battleTiming(battle) : null;
    return {
        id: night.id,
        config: night.config,
        timeLimitSecs: night.timeLimitSecs,
        weekly: night.weekly,
        phase,
        startsAt: new Date(start).toISOString(),
        startedAt: live ? new Date(live.startedAt).toISOString() : null,
        endsAt: live ? new Date(live.endsAt).toISOString() : null,
        goingCount: signups.length,
        going: signups.map((s) => ({ id: s.userId, displayName: s.user?.displayName || fallbackDisplayName(s.userId), avatar: s.user?.avatar ?? null })),
        mine: signups.some((s) => s.userId === userId),
        part: await partIn(d, userId),
        last,
    };
}

/** One night, dated. Throws a 404 when there is none by that id. */
async function dated(id, now) {
    const night = await prisma.battleNight.findUnique({ where: { id } });
    if (!night) throw new NightError(404, GONE);
    return (await withDates([night], now))[0];
}

const DAY_MS = 24 * 3600 * 1000;

/** The nights still to come (or on now), soonest first. */
async function listNights(userId, now = api.now()) {
    const rows = await prisma.battleNight.findMany({ where: { OR: [{ weekly: true }, { startsAt: { gt: new Date(now - DAY_MS) } }] } });
    const [dates, lasts] = await Promise.all([withDates(rows, now), lastDates(rows.map((r) => r.id), userId, now)]);
    return Promise.all(dates
        .filter((d) => d.phase !== 'over')
        .sort((a, b) => a.start - b.start)
        .map((d) => viewOf(d, userId, lasts.get(d.night.id))));
}

async function getNight(id, userId, now = api.now()) {
    const [night, lasts] = await Promise.all([dated(id, now), lastDates([id], userId, now)]);
    return viewOf(night, userId, lasts.get(id));
}

/** "I'm in" for the night's date now, or taking it back. */
async function signUp({ nightId, userId, going }, now = api.now()) {
    const { start, phase } = await dated(nightId, now);
    if (phase === 'over') throw new NightError(409, 'This battle night is over.');
    const key = { nightId, userId, forStart: new Date(start) };
    if (going) await prisma.battleNightSignup.upsert({ where: { nightId_userId_forStart: key }, update: {}, create: key });
    else await prisma.battleNightSignup.deleteMany({ where: key });
    return getNight(nightId, userId, now);
}

// A lobby being made: nightId and date -> its promise. The class arrives together, and each
// arrival drew its own questions only to find the lobby was made (2026-12-27).
const opening = new Map();

/** The id of tonight's battle, made here by whoever arrives first. */
async function enterNight(nightId, now = api.now()) {
    const { night, start, phase, battle } = await dated(nightId, now);
    if (phase === 'over') throw new NightError(409, 'This battle night is over.');
    if (phase === 'upcoming') throw new NightError(409, 'The lobby opens 10 minutes before the start.');
    if (battle) return battle.id;
    const key = `${nightId}:${start}`;
    if (!opening.has(key)) opening.set(key, openLobby(night, start).finally(() => opening.delete(key)));
    return opening.get(key);
}

/** Make a date's battle, or find the one made in the meantime. */
async function openLobby(night, start) {
    const nightId = night.id;
    const scheduledFor = new Date(start);
    const [made, last] = await Promise.all([
        // Made and cleared from `opening` since this arrival looked: that one, with no second draw.
        prisma.battle.findUnique({ where: { nightId_scheduledFor: { nightId, scheduledFor } }, select: { id: true } }),
        prisma.battle.findFirst({
            where: { nightId, status: 'COMPLETED' }, orderBy: { scheduledFor: 'desc' }, select: { questions: true },
        }),
    ]);
    if (made) return made.id;
    for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
            const created = await battleCreate.createBattle({
                hostId: night.createdById,
                battleId: await battleCreate.mintBattleId(),
                config: night.config,
                timeLimitSecs: night.timeLimitSecs,
                night: { nightId, scheduledFor },
                avoidIds: (last?.questions || []).map((q) => q.id),
            });
            if (!created) throw new NightError(422, 'There are no questions for this battle night. Tell your reviewer.');
            return created.id;
        } catch (err) {
            if (err?.code !== 'P2002') throw err;
            // Someone else opened it first: theirs is the lobby. Otherwise the
            // new id was taken in the meantime: mint another.
            const theirs = await prisma.battle.findUnique({ where: { nightId_scheduledFor: { nightId, scheduledFor } }, select: { id: true } });
            if (theirs) return theirs.id;
        }
    }
    throw new Error('No free battle id for the night.');
}

/** Refuses a change while people are in the lobby or playing. */
async function changeable(id, now) {
    const { phase } = await dated(id, now);
    if (phase === 'open' || phase === 'live') throw new NightError(409, 'This battle night is on now. Change it once it’s over.');
}

/** Set a night (`id` null), or change one: its date, its settings or both. */
async function saveNight(id, { config, timeLimitSecs, startsAt, weekly }, adminId, now = api.now()) {
    if (startsAt.getTime() <= now) throw new NightError(400, 'Pick a time that hasn’t passed.');
    const data = { config, timeLimitSecs, startsAt, weekly };
    if (id) {
        await changeable(id, now);
        await prisma.battleNight.update({ where: { id }, data });
        return getNight(id, adminId, now);
    }
    const night = await prisma.battleNight.create({ data: { id: battleCreate.randomBattleId(), createdById: adminId, ...data } });
    return getNight(night.id, adminId, now);
}

/** Its sign-ups go with it; battles already played stay. */
async function removeNight(id, now = api.now()) {
    await changeable(id, now);
    await prisma.battleNight.deleteMany({ where: { id } });
}

// `now` is on the module so a test can set the clock.
const api = { NightError, now: () => Date.now(), listNights, getNight, lastQuestions, signUp, enterNight, saveNight, removeNight };
module.exports = api;
