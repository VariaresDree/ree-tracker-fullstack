import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// A cache that is never READ is indistinguishable from no cache: same output,
// same correctness, just the full query cost every time. That is exactly the
// defect being fixed in /api/config/flags — a warm 60s cache sat one import
// away from a handler that queried the whole table anyway — so the forecast
// route gets a test that drives real HTTP and counts database calls, rather
// than trusting that the wiring is there because the module is.
//
// firebase-admin/auth patched before the router is required, Prisma singleton
// spied — same pattern as analyticsDashboardConcurrency.test.js.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const forecastCache = require('../src/services/forecastCache');
const referenceFormCache = require('../src/services/referenceFormCache');
const forecastRoutes = require('../src/routes/forecastRoutes');

const UID = 'uid-forecast';

function makeApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/forecast', forecastRoutes);
    return app;
}

let app;
let findUnique;
let snapshotFindFirst;
let snapshotCreate;
let snapshotUpdate;
let abilityRows;

beforeEach(() => {
    app = makeApp();
    forecastCache.invalidate(UID);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });

    // lastActive is AFTER the snapshot, which is the normal state for anyone
    // who is actually studying — so the route takes the recompute path. That
    // is the case that used to run five queries on every single call.
    findUnique = vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        lastActive: new Date('2026-09-04T12:00:00Z'),
    });
    snapshotFindFirst = vi.spyOn(prisma.forecastSnapshot, 'findFirst').mockResolvedValue({
        id: 'snap-1', userId: UID, createdAt: new Date('2026-09-01T00:00:00Z'), passProbability: 0.6, modelVersion: 'v3-first-tries',
    });
    abilityRows = vi.spyOn(prisma.userAbility, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.userTopicPerformance, 'findMany').mockResolvedValue([
        { topic: 'Algebra', subject: 'Mathematics', correct: 6, attempts: 10, pMastery: 0.4, masteryN: 10, lastPracticedAt: new Date() },
    ]);
    // Forecast inputs: first tries, per-topic signals, the review queue, syllabus
    // weights and the bank's reference forms.
    vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
    vi.spyOn(prisma.sRSCard, 'count').mockResolvedValue(0);
    vi.spyOn(prisma.syllabusWeight, 'findMany').mockResolvedValue([]);
    snapshotCreate = vi.spyOn(prisma.forecastSnapshot, 'create').mockResolvedValue({});
    snapshotUpdate = vi.spyOn(prisma.forecastSnapshot, 'update').mockResolvedValue({});
});

afterEach(() => {
    vi.restoreAllMocks();
    forecastCache.invalidate(UID);
});

const get = () => request(app).get('/api/forecast').set('Authorization', `Bearer ${UID}`);

describe('the day’s forecast is kept, so pass chance has a trend', () => {
    it('a computed forecast is saved as the day’s snapshot, once: the cached reply saves nothing', async () => {
        const first = await get();
        expect(snapshotCreate).toHaveBeenCalledTimes(1);
        const { data } = snapshotCreate.mock.calls[0][0];
        expect(data).toMatchObject({ userId: UID, modelVersion: 'v3-first-tries', passProbability: first.body.snapshot.passProbability });
        expect(data).not.toHaveProperty('id');
        expect(data).not.toHaveProperty('createdAt');
        await get();
        expect(snapshotCreate).toHaveBeenCalledTimes(1);
        expect(snapshotUpdate).not.toHaveBeenCalled();
    });

    it('a second value on the same Manila day replaces the first', async () => {
        snapshotFindFirst.mockResolvedValue({ id: 'today', userId: UID, createdAt: new Date(Date.now() - 1000), passProbability: 0.6, modelVersion: 'v3-first-tries' });
        findUnique.mockResolvedValue({ lastActive: new Date() });
        await get();
        expect(snapshotCreate).not.toHaveBeenCalled();
        expect(snapshotUpdate.mock.calls[0][0]).toMatchObject({ where: { id: 'today' }, data: { modelVersion: 'v3-first-tries', createdAt: expect.any(Date) } });
    });

    it('a failed save never fails the forecast', async () => {
        snapshotCreate.mockRejectedValue(new Error('db down'));
        expect((await get()).status).toBe(200);
    });

    it('GET /history gives one point per Manila day, the day’s last, from this model and learner only', async () => {
        const findMany = vi.spyOn(prisma.forecastSnapshot, 'findMany').mockResolvedValue([
            { createdAt: new Date('2026-11-01T02:00:00Z'), passProbability: 0.31 },
            { createdAt: new Date('2026-11-01T09:00:00Z'), passProbability: 0.35 },
            // 17:00 UTC is already the next day in Manila.
            { createdAt: new Date('2026-11-01T17:00:00Z'), passProbability: 0.4 },
        ]);
        const res = await request(app).get('/api/forecast/history').set('Authorization', `Bearer ${UID}`);
        expect(res.status).toBe(200);
        expect(res.body.items).toEqual([{ day: '2026-11-01', passProbability: 0.35 }, { day: '2026-11-02', passProbability: 0.4 }]);
        const args = findMany.mock.calls[0][0];
        expect(args.where).toMatchObject({ userId: UID, modelVersion: 'v3-first-tries' });
        expect(args.select).toEqual({ createdAt: true, passProbability: true });
    });
});

describe('GET /api/forecast is served from cache after the first call', () => {
    it('hits the database once across two identical requests', async () => {
        const first = await get();
        expect(first.status).toBe(200);
        const callsAfterFirst = findUnique.mock.calls.length;
        expect(callsAfterFirst).toBeGreaterThan(0);         // it really did compute

        const second = await get();
        expect(second.status).toBe(200);
        expect(second.body).toEqual(first.body);
        // The assertion that matters: no additional queries at all.
        expect(findUnique.mock.calls.length).toBe(callsAfterFirst);
        expect(snapshotFindFirst).toHaveBeenCalledTimes(1);
    });

    it('recomputes once the cache is invalidated, as a write would', async () => {
        await get();
        // Stands in for recordAttempts, which busts all three page-load caches.
        forecastCache.invalidate(UID);
        await get();
        expect(snapshotFindFirst).toHaveBeenCalledTimes(2);
    });

    it('keeps one user out of another user\'s forecast', async () => {
        await get();
        const other = await request(app).get('/api/forecast').set('Authorization', 'Bearer uid-other');
        expect(other.status).toBe(200);
        // A uid-keyed cache must not answer for a different caller.
        expect(snapshotFindFirst).toHaveBeenCalledTimes(2);
        forecastCache.invalidate('uid-other');
    });

    it('does not cache a failure', async () => {
        snapshotFindFirst.mockRejectedValueOnce(new Error('db down'));
        const bad = await get();
        expect(bad.status).toBe(500);

        // A 500 stored in the cache would pin the error for the whole TTL.
        const good = await get();
        expect(good.status).toBe(200);
    });
});

describe('forecast payload', () => {
    it('serves the PRC-rule projection and a prescription naming real topics', async () => {
        const res = await get();
        expect(res.status).toBe(200);
        const snap = res.body.snapshot;
        expect(snap.modelVersion).toBe('v3-first-tries');
        expect(snap.subjectForecasts.subjects).toHaveProperty('EE');
        expect(snap.subjectForecasts.projectedGWA).toHaveProperty('mean');
        expect(snap.recommendedActions[0].payload.topic).toBe('Algebra');
    });

    it('reads the learner’s first tries, not the running ability estimate', async () => {
        prisma.$queryRaw.mockImplementation(async (strings) => (strings.join('?').includes('DISTINCT ON')
            ? ['q1', 'q2', 'q3'].map((questionId) => ({ questionId, subject: 'EE', isCorrect: true, at: new Date(), difficulty: 2, irtA: null, irtB: null, irtC: 0.2, calibrationN: 0 }))
            : []));
        const { subjects } = (await get()).body.snapshot.subjectForecasts;
        expect([subjects.EE.answered, subjects.ESAS.answered, subjects.Mathematics.answered]).toEqual([3, 0, 0]);
        expect(subjects.EE.expected).toBeGreaterThan(subjects.ESAS.expected);
        expect(abilityRows).not.toHaveBeenCalled();
        for (const [args] of findUnique.mock.calls) expect(args.select).not.toHaveProperty('thetaRating');
    });

    it('projects on the forecast’s difficulty scale, not the placement test’s', async () => {
        // An all-complex bank: at θ 0 about 54% on the forecast's scale, 42% on the shared one.
        referenceFormCache._reset();
        prisma.$queryRaw.mockImplementation(async (strings) => (strings.join('?').includes('GROUP BY 1, 2, 3, 4, 5')
            ? [{ subject: 'EE', irtA: null, irtB: null, irtC: 0.2, difficulty: 3, n: 100 }]
            : []));
        const { EE } = (await get()).body.snapshot.subjectForecasts.subjects;
        referenceFormCache._reset();
        expect(EE.answered).toBe(0);
        expect(EE.expected).toBeGreaterThan(50);
        expect(EE.expected).toBeLessThan(60);
    });

    it('treats a snapshot from an older model as stale even when the learner is idle', async () => {
        findUnique.mockResolvedValue({ lastActive: new Date('2026-08-01T00:00:00Z') });
        snapshotFindFirst.mockResolvedValue({ id: 'old', userId: UID, createdAt: new Date('2026-09-01T00:00:00Z'), passProbability: 0.9, modelVersion: 'v2-prc' });
        const res = await get();
        expect(res.body.fresh).toBe(true);
        expect(res.body.snapshot.modelVersion).toBe('v3-first-tries');
    });
});
