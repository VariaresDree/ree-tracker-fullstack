import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Pins the ONE property that makes GET /analytics/dashboard/:uid fast: its
// queries are issued together, not one after another.
//
// This is worth a test rather than a comment because the regression is silent.
// Turning any of those `Promise.all` entries back into a sequential `await`
// changes no output at all — every field still computes correctly — it just
// re-adds a network round-trip per query. In production that is ~180ms each
// (Render runs in Oregon, the database is in ap-southeast-1), which is how the
// endpoint reached 2.9s while its heaviest query executed in 1.9ms.
//
// The assertion is therefore about TIMING SHAPE, not values: every query must
// be invoked before any of them resolves. Under the old sequential code exactly
// one would have been invoked at that point.
//
// The count is five, not eight: the daily-subject counter, per-day rollup,
// confidence matrix and per-mode breakdown were folded into a single statement
// (one materialised CTE, four aggregates reading it). That merge is a CPU win on
// a 0.1-CPU instance rather than a latency win — see the note on the query.
//
// firebase-admin/auth is patched before the router is required, and the Prisma
// singleton is spied on — the same pattern as questionRoutes.authz.test.js.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const dashboardCache = require('../src/services/dashboardCache');
const analyticsRoutes = require('../src/routes/analyticsRoutes');

const { todayManila, dayBefore } = require('@ree/shared');

const UID = 'uid-dash';

function makeApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/analytics', analyticsRoutes);
    return app;
}

/** A query mock that records its invocation and resolves only when released. */
function makeGate(log, label, value) {
    return vi.fn(() => {
        log.push(label);
        return new Promise((resolve) => {
            log.releases.push(() => resolve(value));
        });
    });
}

let app;

beforeEach(() => {
    app = makeApp();
    dashboardCache.invalidate(UID);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
});

afterEach(() => {
    vi.restoreAllMocks();
    dashboardCache.invalidate(UID);
});

describe('GET /analytics/dashboard/:uid query concurrency', () => {
    it('issues every query before any of them resolves', async () => {
        const log = [];
        log.releases = [];

        const user = {
            id: UID, displayName: 'Dash', role: 'USER', globalStreak: 3, thetaRating: 0.5,
            lastActive: new Date(), examDate: null, dailyTarget: 50, sessions: [],
        };

        vi.spyOn(prisma.user, 'findUnique').mockImplementation(makeGate(log, 'user', user));
        vi.spyOn(prisma, '$queryRaw').mockImplementation(makeGate(log, 'queryRaw', []));
        const groupBy = vi.spyOn(prisma.questionAttempt, 'groupBy').mockImplementation(makeGate(log, 'groupBy', []));
        vi.spyOn(prisma.userTopicPerformance, 'findMany').mockImplementation(makeGate(log, 'mastery', []));
        vi.spyOn(prisma.thetaHistory, 'findMany').mockImplementation(makeGate(log, 'theta', []));
        vi.spyOn(prisma.questionFlag, 'count').mockImplementation(makeGate(log, 'reports', 0));

        const pending = request(app)
            .get(`/api/analytics/dashboard/${UID}`)
            .set('Authorization', `Bearer ${UID}`);
        pending.end(() => {});

        // Let the handler run up to its first suspension point. Nothing has been
        // released, so anything invoked by now was invoked concurrently.
        for (let i = 0; i < 50; i += 1) await Promise.resolve();
        await new Promise((r) => setTimeout(r, 50));

        // 6 queries: user, attemptRollup, topicRows, mastery, theta, answered reports.
        expect(log.length).toBe(6);
        expect(log.filter((l) => l === 'queryRaw').length).toBe(2); // rollup, topicRows
        // The four attempt aggregates are now ONE statement. Asserting groupBy was
        // never reached is what stops them being quietly split back apart: doing so
        // would still produce a correct payload, just with four extra round-trips.
        expect(groupBy).not.toHaveBeenCalled();
        expect(log).not.toContain('groupBy');

        log.releases.forEach((release) => release());
    });

    it('still assembles the payload correctly once the queries resolve', async () => {
        const now = new Date();
        vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
            id: UID, displayName: 'Dash', role: 'USER', globalStreak: 7, thetaRating: 1.25,
            lastActive: now, examDate: null, dailyTarget: 50, sessions: [],
        });
        // $queryRaw is called twice: the merged attempt rollup, then the topic
        // rollup — in the order Promise.all invokes them.
        vi.spyOn(prisma, '$queryRaw')
            .mockResolvedValueOnce([
                { kind: 'day', k1: '2026-09-02', k2: null, n: 10 },
                { kind: 'daily', k1: 'Mathematics', k2: null, n: 4 },
                { kind: 'week', k1: 'Mathematics', k2: null, n: 7 },
                { kind: 'week', k1: 'Math', k2: null, n: 1 },
                { kind: 'week', k1: 'Electrical Engineering', k2: null, n: 2 },
                { kind: 'matrix', k1: 'high', k2: true, n: 3 },
                // No confidence chosen: left out of the matrix.
                { kind: 'matrix', k1: 'UNRATED', k2: true, n: 5 },
                { kind: 'mode', k1: 'BOARD_SIM', k2: true, n: 3 },
            ])
            .mockResolvedValueOnce([{
                topic: 'Algebra', subject: 'Mathematics', totalAttempts: 10,
                correctHits: 4, totalTimeMs: 90000n, timedAttempts: 9,
            }]);
        vi.spyOn(prisma.userTopicPerformance, 'findMany')
            .mockResolvedValue([{ topic: 'Algebra', pMastery: 0.42, masteryN: 10 }]);
        vi.spyOn(prisma.thetaHistory, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.questionFlag, 'count').mockResolvedValue(2);

        const res = await request(app)
            .get(`/api/analytics/dashboard/${UID}`)
            .set('Authorization', `Bearer ${UID}`);

        expect(res.status).toBe(200);
        const d = res.body.data;
        expect(d.profile.dailyMath).toBe(4);
        // The last week of study by subject, old spellings folded in (Today's short subject).
        expect(d.weekAnswers).toEqual({ Mathematics: 8, ESAS: 0, EE: 2 });
        // Answered reports not yet seen: Today links to Account › Your reports.
        expect(d.profile.reportsAnswered).toBe(2);
        expect(prisma.questionFlag.count).toHaveBeenCalledWith({ where: { userId: UID, resolvedAt: { not: null }, seenAt: null } });
        expect(d.profile.totalAnswered).toBe(10);          // Σ activityCalendar
        expect(d.activityCalendar['2026-09-02']).toBe(10);
        expect(d.matrix.hc).toBe(3);
        expect(d.matrix).toEqual({ hc: 3, hw: 0, lc: 0, lw: 0 });
        expect(d.modeBreakdown.BOARD_SIM).toEqual({ attempts: 3, correct: 3 });
        expect(d.microTopics.Algebra.totalAttempts).toBe(10);
        expect(d.microTopics.Algebra.totalTimeSecs).toBe(90);  // ms -> s at the boundary
        expect(d.microTopics.Algebra.mastery).toBe(0.42);      // BKT merged on by name
    });

    // It read the OLDEST 120 study days, so a learner past 120 stopped seeing
    // new ones: the ability chart froze.
    it('sends the newest 120 ability points, oldest first', async () => {
        vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
            id: UID, displayName: 'Dash', role: 'USER', globalStreak: 0, thetaRating: 0.5, lastActive: new Date(), examDate: null, dailyTarget: 50, sessions: [],
        });
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
        vi.spyOn(prisma.userTopicPerformance, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.questionFlag, 'count').mockResolvedValue(0);
        const day = (d, theta) => ({ theta, recordedAt: new Date(`2026-12-${d}T04:00:00Z`) });
        const read = vi.spyOn(prisma.thetaHistory, 'findMany').mockResolvedValue([day(22, 0.3), day(21, 0.2), day(20, 0.1)]);
        const res = await request(app).get(`/api/analytics/dashboard/${UID}`).set('Authorization', `Bearer ${UID}`);
        expect(read.mock.calls[0][0]).toMatchObject({ orderBy: { recordedAt: 'desc' }, take: 120 });
        expect(res.body.data.thetaHistory.map((p) => p.theta)).toEqual([0.1, 0.2, 0.3]);
    });

    // The streak is only written when answers are recorded, so the stored value
    // outlives a missed day. The dashboard serves it as it stands today, judged
    // from the calendar in the same payload: a study day yesterday or today
    // keeps it, anything older reads 0 (live report: last answers 2026-10-05,
    // "3-day streak" still shown on 2026-10-08).
    it.each([
        ['today', 0, 3],
        ['yesterday', 1, 3],
        ['three days ago', 3, 0],
    ])('serves the streak as it stands today — last study day %s', async (_label, daysBack, expected) => {
        let lastStudyDay = todayManila();
        for (let i = 0; i < daysBack; i++) lastStudyDay = dayBefore(lastStudyDay);
        vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
            id: UID, displayName: 'Dash', role: 'USER', globalStreak: 3, thetaRating: 0.5,
            // Re-stamped on every app open, so it must NOT keep the streak alive.
            lastActive: new Date(), examDate: null, dailyTarget: 50, sessions: [],
        });
        vi.spyOn(prisma, '$queryRaw')
            .mockResolvedValueOnce([
                { kind: 'day', k1: '2026-01-02', k2: null, n: 5 },
                { kind: 'day', k1: lastStudyDay, k2: null, n: 3 },
            ])
            .mockResolvedValueOnce([]);
        vi.spyOn(prisma.userTopicPerformance, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.thetaHistory, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.questionFlag, 'count').mockResolvedValue(2);

        const res = await request(app)
            .get(`/api/analytics/dashboard/${UID}`)
            .set('Authorization', `Bearer ${UID}`);

        expect(res.status).toBe(200);
        expect(res.body.data.profile.globalStreak).toBe(expected);
    });

    it('404s when the user row is missing', async () => {
        vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
        vi.spyOn(prisma.userTopicPerformance, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.thetaHistory, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.questionFlag, 'count').mockResolvedValue(2);

        const res = await request(app)
            .get(`/api/analytics/dashboard/${UID}`)
            .set('Authorization', `Bearer ${UID}`);

        expect(res.status).toBe(404);
    });
});
