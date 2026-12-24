import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { BADGES, balancedWeeks, cameBack, levelAt } = require('../src/services/badges');
const badgeRoutes = require('../src/routes/badgeRoutes');

const FACTS = { mocks: 1, passed: 0, bestMock: 71.6, sets: 0, placed: 1, battles: 4, nights: 0, fixed: 0, mastered: 0, putRight: 6, read: 1, whole: 0, bestDay: 42 };
let app;
let kept;
const get = async () => (await request(app).get('/api/user/badges').set({ Authorization: 'Bearer ana' })).body;
const of = (body, id) => body.badges.find((b) => b.id === id);

beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/user', badgeRoutes);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token }));
    kept = [];
    vi.spyOn(prisma, '$queryRaw').mockImplementation(async (strings) => {
        const sql = strings.join('?');
        if (sql.includes('WITH sat')) return [FACTS];
        if (sql.includes("'week'")) return [];
        return [{ subject: 'EE', n: 30 }, { subject: 'Mathematics', n: 700 }];
    });
    vi.spyOn(prisma.activityLog, 'findMany').mockResolvedValue(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-20'].map((date) => ({ date })));
    vi.spyOn(prisma.userBadge, 'findMany').mockImplementation(async () => kept);
    vi.spyOn(prisma.userBadge, 'createMany').mockImplementation(async ({ data }) => { kept = [...kept, ...data.map((d) => ({ seenAt: null, ...d }))]; return { count: data.length }; });
    vi.spyOn(prisma.userBadge, 'updateMany').mockImplementation(async ({ data }) => { kept = kept.map((k) => ({ ...k, ...data })); return { count: kept.length }; });
});
afterEach(() => vi.restoreAllMocks());

describe('GET /api/user/badges', () => {
    it('needs a sign-in', async () => {
        expect((await request(app).get('/api/user/badges')).status).toBe(401);
        expect((await request(app).post('/api/user/badges/seen')).status).toBe(401);
    });

    it('gives what is already earned, every level on the way included, and the records', async () => {
        const body = await get();
        expect(of(body, 'ee')).toMatchObject({ count: 30, level: 1, isNew: true });
        expect(of(body, 'mathematics')).toMatchObject({ level: 3, newLevels: 3 });
        expect(kept.filter((k) => k.badge === 'mathematics').map((k) => k.level)).toEqual([1, 2, 3]);
        expect(of(body, 'esas')).toMatchObject({ count: 0, level: 0, earnedAt: null, isNew: false });
        expect(of(body, 'days-in-a-row')).toMatchObject({ count: 3, level: 1 });
        expect(of(body, 'comeback').level).toBe(1);
        expect(body.records).toEqual({ run: 3, day: 42, mock: 72 });
    });

    it('writes a level down once, and never takes one back', async () => {
        await get();
        expect(prisma.userBadge.createMany).toHaveBeenCalledTimes(1);
        FACTS.battles = 0;
        const body = await get();
        FACTS.battles = 4;
        expect(prisma.userBadge.createMany).toHaveBeenCalledTimes(1);
        expect(of(body, 'battles')).toMatchObject({ count: 0, level: 1 });
    });

    it('a new level is asked for again by the lists that show it', async () => {
        const looks = require('../src/services/looks');
        looks._reset();
        const read = vi.spyOn(prisma.user, 'findMany').mockResolvedValue([{ id: 'ana' }]);
        await looks.looksFor(['ana']);
        await get();
        await looks.looksFor(['ana']);
        expect(read).toHaveBeenCalledTimes(2);
        await get(); // nothing new
        await looks.looksFor(['ana']);
        expect(read).toHaveBeenCalledTimes(2);
    });

    it('the New marks go once they have been seen', async () => {
        await get();
        expect((await request(app).post('/api/user/badges/seen').set({ Authorization: 'Bearer ana' })).status).toBe(204);
        expect(prisma.userBadge.updateMany.mock.calls[0][0].where).toEqual({ userId: 'ana', seenAt: null });
        expect((await get()).badges.some((b) => b.isNew)).toBe(false);
    });

    it('one given by the reviewer shows only to whoever holds it, and nothing else earns it', async () => {
        expect((await get()).badges.some((b) => b.given)).toBe(false);
        kept.push({ badge: 'given-champion', level: 1, earnedAt: new Date(0), seenAt: null });
        const body = await get();
        expect(body.badges.filter((b) => b.given).map((b) => b.id)).toEqual(['given-champion']);
        expect(of(body, 'given-champion')).toMatchObject({ level: 1, count: 1, group: 'given', isNew: true });
    });

    it('a level that couldn’t be written still shows, and is written next time', async () => {
        prisma.userBadge.createMany.mockRejectedValueOnce(new Error('busy'));
        expect(of(await get(), 'ee')).toMatchObject({ level: 1, isNew: true });
        expect(kept).toEqual([]);
        await get();
        expect(kept.length).toBeGreaterThan(0);
    });

    it('a failure is a plain 500', async () => {
        prisma.$queryRaw.mockRejectedValue(new Error('secret detail'));
        const res = await request(app).get('/api/user/badges').set({ Authorization: 'Bearer ana' });
        expect(res.status).toBe(500);
        expect(JSON.stringify(res.body)).not.toContain('secret');
    });
});

describe('GET /api/admin/badges', () => {
    it('is the admin’s, and counts who reached each level', async () => {
        vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ id: where.id, role: where.id === 'boss-badges' ? 'ADMIN' : 'USER' }));
        prisma.userBadge.findMany.mockResolvedValue([{ userId: 'a' }, { userId: 'b' }]);
        vi.spyOn(prisma.userBadge, 'groupBy').mockResolvedValue([{ badge: 'ee', level: 1, _count: { _all: 2 } }, { badge: 'ee', level: 2, _count: { _all: 1 } }]);
        vi.spyOn(prisma.user, 'count').mockResolvedValue(36);
        const admin = express();
        admin.use('/api/admin', require('../src/routes/adminRoutes'));
        const ask = (who) => request(admin).get('/api/admin/badges').set({ Authorization: `Bearer ${who}` });
        expect((await ask('ana')).status).toBe(403);
        const { body } = await ask('boss-badges');
        expect(body).toMatchObject({ learners: 36, holders: 2 });
        expect(body.badges.find((b) => b.id === 'ee')).toMatchObject({ reached: [2, 1, 0, 0], needs: [25, 150, 600, 2000] });
        expect(body.badges.find((b) => b.id === 'comeback')).toMatchObject({ reached: [0], single: true });
    });
});

describe('the rules', () => {
    it('every badge has its own id, rising levels and somewhere to go', () => {
        expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
        for (const b of BADGES) {
            expect(b.levels).toEqual([...b.levels].sort((x, y) => x - y));
            expect(b.to).toMatch(/^\//);
        }
    });
    it('a level is reached at its number', () => {
        expect([0, 24, 25, 149, 150, 9999].map((n) => levelAt([25, 150, 600, 2000], n))).toEqual([0, 0, 1, 1, 2, 4]);
    });
    it('a balanced week has ten answers in every subject, under any spelling', () => {
        const week = (w, m, e, p) => [{ week: w, subject: 'Math', n: m }, { week: w, subject: 'ESAS', n: e }, { week: w, subject: 'EE', n: p }];
        expect(balancedWeeks([...week('a', 10, 10, 10), ...week('b', 90, 10, 9), { week: 'c', subject: 'EE', n: 50 }])).toBe(1);
    });
    it('coming back means after more than a week with nothing', () => {
        expect(cameBack(['2026-12-09', '2026-12-01'])).toBe(true);
        expect(cameBack(['2026-12-01', '2026-12-08'])).toBe(false);
        expect(cameBack(['2026-12-01'])).toBe(false);
        expect(cameBack([])).toBe(false);
    });
});
