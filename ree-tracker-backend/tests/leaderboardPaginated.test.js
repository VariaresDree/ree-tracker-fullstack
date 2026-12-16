import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Rankings paging is owned by the server: a cursor tied to one snapshot, a rank
// on every row, and the requester's own row (`me`) beside the page, never in it.
// A rebuild between two page requests must answer `stale`, never a page from the
// new snapshot glued to the old one.
//
// Same setup as leaderboardStreak.test.js: firebase-admin/auth is patched before
// the router is required and the Prisma singleton is spied on.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const leaderboardRoutes = require('../src/routes/leaderboardRoutes');

const UID = 'uid-paged';
const SNAP = new Date('2026-12-16T00:00:00Z');
const STALE_SNAP = new Date('2026-12-15T23:50:00Z');
const STALE_REPLY = { success: true, stale: true, items: [], me: null, nextCursor: null };

const entry = (rank) => ({
    userId: `u${rank}`, rank, displayName: `User ${rank}`, role: 'USER', thetaRating: 2 - rank / 100,
    globalStreak: 1, activeDays: 2, questionsAnswered: 30, accuracy: 0.5, lastActive: new Date(),
});
const entries = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => entry(from + i));

const liveUser = (id) => ({
    id, displayName: `User ${id}`, role: 'USER', thetaRating: 1.2, globalStreak: 1,
    lastActive: new Date(), activityLogs: [],
});

const get = (app, cursor) => {
    const req = request(app).get('/api/leaderboard/paginated').set('Authorization', `Bearer ${UID}`);
    return cursor === undefined ? req : req.query({ cursor });
};

let app;
let findMany;

beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/leaderboard', leaderboardRoutes);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
    // Self-row stats and today's study days: not under test here.
    vi.spyOn(prisma.activityLog, 'count').mockResolvedValue(4);
    vi.spyOn(prisma.activityLog, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.questionAttempt, 'groupBy').mockResolvedValue([]);
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(liveUser(UID));
    vi.spyOn(prisma.leaderboardEntry, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma.leaderboardEntry, 'findFirst').mockResolvedValue({ snapshotAt: SNAP });
    findMany = vi.spyOn(prisma.leaderboardEntry, 'findMany').mockResolvedValue([]);
    // The background rebuild a stale read kicks off.
    vi.spyOn(prisma, '$transaction').mockResolvedValue([]);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T00:00:20Z') });
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('GET /leaderboard/paginated — the snapshot path', () => {
    beforeEach(() => {
        // Not the requester, who is on neither page below.
        prisma.leaderboardEntry.findUnique.mockResolvedValue({ rank: 99 });
    });

    it('exactly 20 ranked: one page, every row carries its rank, nextCursor null', async () => {
        findMany.mockResolvedValue(entries(1, 20));

        const res = await get(app);

        expect(res.status).toBe(200);
        expect(res.body.items.map((a) => a.rank)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
        expect(res.body.nextCursor).toBeNull();
    });

    it('21 ranked: page one ends with "<snapshot ms>:20", page two holds rank 21 only', async () => {
        findMany.mockResolvedValueOnce(entries(1, 21));
        const first = await get(app);
        expect(first.body.items).toHaveLength(20);
        expect(first.body.nextCursor).toBe(`${SNAP.getTime()}:20`);

        findMany.mockResolvedValueOnce(entries(21, 21));
        const second = await get(app, first.body.nextCursor);

        expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { rank: { gt: 20 } } }));
        expect(second.body.items.map((a) => a.uid)).toEqual(['u21']);
        expect(second.body.items[0].rank).toBe(21);
        expect(second.body.nextCursor).toBeNull();
        expect(second.body.me).toBeNull();
    });

    it('a cursor from an older snapshot returns stale', async () => {
        const res = await get(app, `${SNAP.getTime() - 45000}:20`);

        expect(res.status).toBe(200);
        expect(res.body).toEqual(STALE_REPLY);
        expect(findMany).not.toHaveBeenCalled();
    });

    it('a garbled cursor returns stale', async () => {
        const res = await get(app, 'abc');

        expect(res.status).toBe(200);
        expect(res.body).toEqual(STALE_REPLY);
        expect(findMany).not.toHaveBeenCalled();
    });

    it('a live cursor against a fresh snapshot keeps paging live', async () => {
        const users = Array.from({ length: 3 }, (_, i) => liveUser(`l${i}`));
        const userFindMany = vi.spyOn(prisma.user, 'findMany').mockResolvedValue(users);

        const res = await get(app, 'live:20');

        expect(res.status).toBe(200);
        expect(res.body.stale).toBeUndefined();
        expect(res.body.items.map((a) => a.rank)).toEqual([21, 22, 23]);
        expect(res.body.nextCursor).toBeNull();
        expect(userFindMany).toHaveBeenCalledWith(expect.objectContaining({
            skip: 20, orderBy: [{ thetaRating: 'desc' }, { id: 'asc' }],
        }));
        expect(findMany).not.toHaveBeenCalled();
    });

    it('a snapshot cursor from another snapshot is still stale', async () => {
        const res = await get(app, `${SNAP.getTime() - 1}:20`);

        expect(res.body).toEqual(STALE_REPLY);
    });

    it.each([`${SNAP.getTime()}:123456789012`, 'live:123456789012'])('an absurd cursor %s returns stale, not 500', async (cursor) => {
        const res = await get(app, cursor);

        expect(res.status).toBe(200);
        expect(res.body).toEqual(STALE_REPLY);
    });

    it('me sits beside the page, never inside items', async () => {
        findMany.mockResolvedValue(entries(1, 3));
        prisma.leaderboardEntry.findUnique.mockResolvedValue({ rank: 27 });

        const res = await get(app);

        expect(res.body.items.some((a) => a.uid === UID)).toBe(false);
        expect(res.body.me).toMatchObject({ uid: UID, isSelf: true, offBoard: true, rank: 27 });
    });

    it('me is null when the learner is on the first page', async () => {
        findMany.mockResolvedValue([entry(1), { ...entry(2), userId: UID }]);

        const res = await get(app);

        expect(res.body.items.map((a) => a.uid)).toEqual(['u1', UID]);
        expect(res.body.me).toBeNull();
    });

    it('me is only looked up on the first page', async () => {
        findMany.mockResolvedValue(entries(21, 22));

        const res = await get(app, `${SNAP.getTime()}:20`);

        expect(res.body.me).toBeNull();
        expect(prisma.leaderboardEntry.findUnique).not.toHaveBeenCalled();
    });
});

describe('GET /leaderboard/paginated — the live fallback while the snapshot is stale', () => {
    // The stale read also kicks a background rebuild, which reads User too; only
    // the paging read (the one with a skip) is under test.
    let pages;
    let pagingCalls;

    beforeEach(() => {
        prisma.leaderboardEntry.findFirst.mockResolvedValue({ snapshotAt: STALE_SNAP });
        vi.spyOn(prisma.activityLog, 'groupBy').mockResolvedValue([]);
        pages = [];
        const spy = vi.spyOn(prisma.user, 'findMany').mockImplementation(async (args) => (
            args.skip === undefined ? [] : (pages.shift() ?? [])));
        pagingCalls = () => spy.mock.calls.map((c) => c[0]).filter((a) => a.skip !== undefined);
    });

    const liveUsers = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => liveUser(`l${from + i}`));

    it('pages with live:<offset> cursors and numbers rows from the offset', async () => {
        pages.push(liveUsers(1, 21));
        const first = await get(app);

        expect(pagingCalls()[0]).toMatchObject({ skip: 0, take: 21, orderBy: [{ thetaRating: 'desc' }, { id: 'asc' }] });
        expect(first.body.items).toHaveLength(20);
        expect(first.body.items[0].rank).toBe(1);
        expect(first.body.nextCursor).toBe('live:20');

        pages.push(liveUsers(21, 25));
        const second = await get(app, 'live:20');

        expect(pagingCalls()[1]).toMatchObject({ skip: 20, take: 21 });
        expect(second.body.items[0].rank).toBe(21);
        expect(second.body.items).toHaveLength(5);
        expect(second.body.nextCursor).toBeNull();
        expect(second.body.me).toBeNull();
    });

    it('fallback orders ties by id', async () => {
        await get(app);

        expect(pagingCalls()[0].orderBy).toEqual([{ thetaRating: 'desc' }, { id: 'asc' }]);
    });

    it('me sits beside the live page too', async () => {
        pages.push(liveUsers(1, 3));

        const res = await get(app);

        expect(res.body.items.some((a) => a.uid === UID)).toBe(false);
        expect(res.body.me).toMatchObject({ uid: UID, isSelf: true, offBoard: true, rank: null });
    });

    it('a snapshot cursor while the snapshot is stale returns stale', async () => {
        const res = await get(app, `${SNAP.getTime()}:20`);

        expect(res.status).toBe(200);
        expect(res.body).toEqual(STALE_REPLY);
        expect(pagingCalls()).toHaveLength(0);
    });

    it('a garbled cursor returns stale', async () => {
        const res = await get(app, 'live:-3');

        expect(res.body).toEqual(STALE_REPLY);
        expect(pagingCalls()).toHaveLength(0);
    });
});
