import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Delete all analytics has to reach every device, so the server records when it happened.
const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const dashboardCache = require('../src/services/dashboardCache');

const UID = 'uid-purge';
const as = () => ({ Authorization: `Bearer ${UID}` });

function makeApp() {
    delete require.cache[require.resolve('../src/routes/analyticsRoutes')];
    const app = express();
    app.use(express.json());
    app.use('/api/analytics', require('../src/routes/analyticsRoutes'));
    return app;
}

const deleter = () => ({ deleteMany: vi.fn().mockResolvedValue({ count: 0 }) });
const TABLES = ['questionAttempt', 'examSession', 'activityLog', 'userBadge', 'userTopicPerformance', 'forecastSnapshot', 'userAbility', 'studySession', 'thetaHistory', 'readinessSnapshot', 'sRSCard', 'mistakeTag'];

beforeEach(() => {
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
});
afterEach(() => vi.restoreAllMocks());

describe('DELETE /api/analytics/purge', () => {
    const run = async (wore = {}) => {
        const tx = Object.fromEntries(TABLES.map((t) => [t, deleter()]));
        tx.user = { update: vi.fn().mockResolvedValue({}), findUnique: vi.fn().mockResolvedValue({ avatar: null, frame: null, banner: null, title: null, ...wore }) };
        vi.spyOn(prisma, '$transaction').mockImplementation(async (fn) => fn(tx));
        const res = await request(makeApp()).delete('/api/analytics/purge').set(as());
        return { res, tx };
    };

    it('deletes the caller’s rows and records when, in one transaction', async () => {
        const before = Date.now();
        const { res, tx } = await run();
        expect(res.status).toBe(200);
        for (const table of TABLES.filter((t) => t !== 'userBadge')) expect(tx[table].deleteMany).toHaveBeenCalledWith({ where: { userId: UID } });
        // One the reviewer gave was not earned by an answer.
        expect(tx.userBadge.deleteMany).toHaveBeenCalledWith({ where: { userId: UID, badge: { not: { startsWith: 'given-' } } } });
        const { where, data } = tx.user.update.mock.calls[0][0];
        expect(where).toEqual({ id: UID });
        expect(data.analyticsResetAt.getTime()).toBeGreaterThanOrEqual(before);
        // The device that pressed it remembers the same moment, or it would clear itself again.
        expect(res.body.analyticsResetAt).toBe(data.analyticsResetAt.toISOString());
    });

    it('takes off what the deleted badges had earned, and leaves what is free', async () => {
        const worn = async (wore) => { const { res, tx } = await run(wore); return { data: tx.user.update.mock.calls[0][0].data, body: res.body }; };
        const earned = await worn({ avatar: 'art:eagle', frame: 'mathematics-2', banner: 'terraces', title: 'regular' });
        expect(earned.data).toMatchObject({ avatar: null, frame: null, banner: null, title: null, shownBadges: [] });
        expect(earned.body.avatar).toBeNull();
        const given = await worn({ title: 'night-champion', shownBadges: ['ee', 'given-champion'] });
        expect(given.data).not.toHaveProperty('title');
        expect(given.data.shownBadges).toEqual(['given-champion']);
        const free = await worn({ avatar: 'pic:owl', banner: 'waves', title: 'reviewee' });
        for (const k of ['avatar', 'frame', 'banner', 'title']) expect(free.data).not.toHaveProperty(k);
        expect(free.data.shownBadges).toEqual([]);
        expect(free.body).not.toHaveProperty('avatar');
    });

    it('leaves nothing stale in the dashboard cache', async () => {
        const invalidate = vi.spyOn(dashboardCache, 'invalidate');
        await run();
        expect(invalidate).toHaveBeenCalledWith(UID);
    });

    it('a failure records nothing and says so', async () => {
        vi.spyOn(prisma, '$transaction').mockRejectedValue(new Error('db down'));
        const res = await request(makeApp()).delete('/api/analytics/purge').set(as());
        expect(res.status).toBe(500);
        expect(res.body.analyticsResetAt).toBeUndefined();
    });

    it('needs a signed-in user', async () => {
        const res = await request(makeApp()).delete('/api/analytics/purge');
        expect(res.status).toBe(401);
    });
});
