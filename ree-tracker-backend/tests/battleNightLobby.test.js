import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// A battle night's lobby (2026-12-23): it starts by itself with whoever is
// there, three at least; waits ten minutes for a third, then is called off; and
// takes late joiners, who are placed but not rated. A restart loses nothing.

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: vi.fn() });
const telemetryService = require('../src/services/telemetryService');
const examHistory = require('../src/services/examHistory');
const prisma = require('../src/config/db');
const lifecycle = require('../src/services/battleLifecycle');
const { setupBattleSocket } = require('../src/sockets/battleSocket');
const { installFakeBattleDb } = require('./helpers/fakeBattleDb');

const KEY = { q1: 'A', q2: 'B', q3: 'C' };
const QUESTIONS = Object.entries(KEY).map(([id, answer]) => ({ id, answer, text: `secret ${id}`, options: ['A', 'B', 'C'] }));
const MIN = 60_000;
const T = Date.parse('2026-12-27T21:00:00+08:00');
const ID = 'NIGHT1';

let ns;
let db;
function start() {
    const space = {
        connection: null, sockets: [],
        use() {},
        on(event, fn) { if (event === 'connection') this.connection = fn; },
        to: (room) => ({ emit: (event, data) => { for (const s of space.sockets) if (s.rooms.has(room)) s.received.push({ event, data }); } }),
    };
    ns = space;
    setupBattleSocket({ of: () => space });
}
function connect(userId) {
    const s = {
        id: `${userId}-${Math.random()}`, userId, displayName: userId, handlers: {}, received: [], rooms: new Set(),
        on(event, fn) { this.handlers[event] = fn; },
        emit(event, data) { this.received.push({ event, data }); },
        join(room) { this.rooms.add(room); },
        leave(room) { this.rooms.delete(room); },
        to: (room) => ({ emit: (event, data) => { for (const o of ns.sockets) if (o !== s && o.rooms.has(room)) o.received.push({ event, data }); } }),
    };
    if (!db.state.users.has(userId)) db.addUser(userId);
    ns.sockets.push(s);
    ns.connection(s);
    return s;
}
const join = async (userId) => { const s = connect(userId); await s.handlers['join-battle']({ battleId: ID }); return s; };
const joinAll = async (...ids) => { const out = []; for (const id of ids) out.push(await join(id)); return out; };
const drop = (s) => { ns.sockets = ns.sockets.filter((o) => o !== s); s.handlers.disconnect(); };
const got = (s, event) => s.received.filter((r) => r.event === event).map((r) => r.data);
const last = (s, event) => got(s, event).at(-1);
const status = () => db.state.battles.get(ID)?.status;
const at = (ms) => vi.setSystemTime(T + ms);
const pass = (ms) => vi.advanceTimersByTimeAsync(ms);
/** The process dies: memory and sockets go, the database stays. */
function restart() {
    const now = Date.now();
    vi.clearAllTimers(); // it puts the clock back too
    vi.setSystemTime(now);
    for (const s of ns.sockets) lifecycle.markGone(ID, s.userId, s.id);
    lifecycle.battleLobbies.clear();
    start();
}
const answer = (s, right) => Promise.all(Object.keys(KEY).slice(0, right).map((q) => s.handlers['battle-answer']({ battleId: ID, questionId: q, userAnswer: KEY[q], timeSpentMs: 1000 })));
const submit = (s) => s.handlers['battle-submit']({ battleId: ID, attempts: [] });

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    at(-10 * MIN);
    lifecycle.battleLobbies.clear();
    db = installFakeBattleDb(vi, prisma);
    vi.spyOn(telemetryService, 'recordAttempts').mockImplementation(async ({ attempts }) => ({ graded: attempts.map((a) => ({ isCorrect: a.isCorrect })) }));
    vi.spyOn(examHistory, 'finalizeSession').mockResolvedValue({});
    db.addBattle({ id: ID, hostId: 'admin', questions: QUESTIONS, timeLimitSecs: 1800, nightId: 'n1', scheduledFor: new Date(T) });
    start();
});
afterEach(() => {
    for (const s of ns.sockets) lifecycle.markGone(ID, s.userId, s.id);
    lifecycle.battleLobbies.clear();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('the start', () => {
    it('is on time, with everyone there, and nobody pressing anything', async () => {
        const [a, b, c] = await joinAll('a', 'b', 'c');
        expect(last(a, 'lobby-update').night).toMatchObject({ id: 'n1', startsAt: T, waitUntil: T + 10 * MIN, minPlayers: 3 });
        await pass(10 * MIN - 1000);
        expect(status()).toBe('WAITING');
        await pass(1000);
        expect(status()).toBe('IN_PROGRESS');
        expect(db.state.battles.get(ID).startedAt.getTime()).toBe(T);
        for (const s of [a, b, c]) expect(last(s, 'battle-started')).toMatchObject({ startedAt: T, endsAt: T + 30 * MIN });
    });

    it('can’t be brought forward, by the admin who set it either', async () => {
        const [admin] = await joinAll('admin', 'a', 'b');
        await admin.handlers['start-battle']({ battleId: ID });
        expect(status()).toBe('WAITING');
        expect(last(admin, 'error').message).toMatch(/starts by itself/);
    });

    it('sends no question to anyone waiting', async () => {
        const players = await joinAll('a', 'b', 'c');
        await pass(5 * MIN);
        expect(JSON.stringify(players.map((p) => p.received))).not.toMatch(/secret|answerKey|"questions"/);
    });

    it('takes forty players, so the whole class fits', async () => {
        const all = await joinAll(...Array.from({ length: 41 }, (_, i) => `p${i}`));
        expect(last(all[39], 'error')).toBeUndefined();
        expect(last(all[40], 'error').message).toMatch(/full/);
    });
});

describe('too few at the start', () => {
    it('waits, then starts ten seconds after the third arrives, with the full time', async () => {
        const [a] = await joinAll('a', 'b');
        await pass(14 * MIN); // four minutes past
        expect(status()).toBe('WAITING');
        await join('c');
        expect(last(a, 'lobby-update').night.goAt).toBe(T + 4 * MIN + 10_000);
        await pass(10_000);
        expect(status()).toBe('IN_PROGRESS');
        expect(last(a, 'battle-started').endsAt).toBe(T + 34 * MIN + 10_000);
    });

    it('a third at the very end of the wait still gets a battle', async () => {
        await joinAll('a', 'b');
        await pass(20 * MIN);
        await join('c');
        await pass(10_000);
        expect(status()).toBe('IN_PROGRESS');
    });

    it('is called off after ten minutes, and the lobby is gone', async () => {
        const [a, b] = await joinAll('a', 'b');
        await pass(20 * MIN + 10);
        expect(status()).toBeUndefined();
        for (const s of [a, b]) expect(got(s, 'night-off')).toHaveLength(1);
        expect(lifecycle.battleLobbies.has(ID)).toBe(false);
    });

    it('someone leaving in the last seconds puts it back to waiting', async () => {
        await joinAll('a', 'b');
        await pass(12 * MIN);
        const c = await join('c');
        await pass(5000);
        drop(c);
        await pass(5000);
        expect(status()).toBe('WAITING');
        await join('d');
        await pass(10_000);
        expect(status()).toBe('IN_PROGRESS');
    });
});

describe('a restart', () => {
    it('in the lobby: everyone comes back and it starts on time', async () => {
        await joinAll('a', 'b', 'c');
        at(-3 * MIN);
        restart();
        await joinAll('a', 'b', 'c');
        await pass(3 * MIN);
        expect(status()).toBe('IN_PROGRESS');
        expect(db.state.battles.get(ID).startedAt.getTime()).toBe(T);
    });

    it('at the start time: the first three back wait for the rest, so nobody is late', async () => {
        await joinAll('a', 'b', 'c', 'd', 'e');
        at(-500);
        restart();
        at(20_000);
        await joinAll('a', 'b', 'c');
        await pass(4000);
        await joinAll('d', 'e');
        expect(status()).toBe('WAITING');
        await pass(6000);
        expect(status()).toBe('IN_PROGRESS');
        const lobby = lifecycle.battleLobbies.get(ID);
        expect([...lobby.participants.values()].map((p) => [p.id, !!p.late])).toEqual(['a', 'b', 'c', 'd', 'e'].map((id) => [id, false]));
    });

    it('a failed start is tried again', async () => {
        await joinAll('a', 'b', 'c');
        const real = prisma.$transaction.getMockImplementation();
        prisma.$transaction.mockRejectedValueOnce(new Error('db blip'));
        await pass(10 * MIN);
        expect(status()).toBe('WAITING');
        prisma.$transaction.mockImplementation(real);
        await pass(5000);
        expect(status()).toBe('IN_PROGRESS');
    });
});

describe('a late joiner', () => {
    it('gets the time that’s left, a place, and an unchanged rating; the others are rated without them', async () => {
        const [a, b, c] = await joinAll('a', 'b', 'c');
        await pass(10 * MIN + 8 * MIN);
        const d = await join('d');
        expect(last(d, 'error')).toBeUndefined();
        expect(last(d, 'lobby-update')).toMatchObject({ status: 'IN_PROGRESS', timing: { endsAt: T + 30 * MIN } });
        expect(db.participant(ID, 'd')).toBeTruthy();

        await answer(a, 1); await answer(b, 2); await answer(c, 0); await answer(d, 3);
        for (const s of [a, b, c, d]) await submit(s);
        expect(status()).toBe('COMPLETED');
        const { results } = last(a, 'battle-complete');
        expect(results.map((r) => [r.id, r.placement, !!r.late])).toEqual([['d', 1, true], ['b', 2, false], ['a', 3, false], ['c', 4, false]]);
        expect(Object.fromEntries(results.map((r) => [r.id, r.elo.delta]))).toEqual({ d: 0, b: 15, a: 0, c: -15 });
        expect(db.state.users.get('d')).toMatchObject({ eloRating: 1200 });

        // Opened again later, the results still say so, and which night it was.
        const back = await join('d');
        expect(last(back, 'battle-complete').results[0]).toMatchObject({ id: 'd', late: true });
        expect(last(back, 'lobby-update').night).toMatchObject({ id: 'n1' });
    });

    it('includes a phone that locked in the lobby and came back just after the start', async () => {
        const [, , , d] = await joinAll('a', 'b', 'c', 'd');
        await pass(9 * MIN);
        drop(d);
        await pass(MIN + 3000);
        expect(status()).toBe('IN_PROGRESS');
        const back = await join('d');
        expect(last(back, 'lobby-update').status).toBe('IN_PROGRESS');
        expect(lifecycle.battleLobbies.get(ID).participants.get('d').late).toBe(true);
        // Still late after a restart, while the others still aren't.
        await pass(1000);
        restart();
        await join('a');
        const lobby = lifecycle.battleLobbies.get(ID);
        expect([lobby.participants.get('a').late, lobby.participants.get('d').late]).toEqual([false, true]);
    });

    it('is refused once it has ended, and always in an ordinary battle', async () => {
        await joinAll('a', 'b', 'c');
        await pass(41 * MIN);
        expect(status()).toBe('COMPLETED');
        expect(last(await join('d'), 'error').message).toMatch(/no longer accepting/);
        db.addBattle({ id: ID, hostId: 'a', questions: QUESTIONS, status: 'IN_PROGRESS', startedAt: new Date() });
        lifecycle.battleLobbies.clear();
        expect(last(await join('e'), 'error').message).toMatch(/no longer accepting/);
    });
});
