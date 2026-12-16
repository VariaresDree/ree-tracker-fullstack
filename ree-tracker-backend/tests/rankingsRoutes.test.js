import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// The Rankings page's three lists. Privacy is the point of several of these:
// an exam's rows are refused (not hidden) until you have sat it, and presence
// is only ever 'online' | 'today' | null.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const presence = require('../src/services/presence');
const leaderboardService = require('../src/services/leaderboardService');
const rankingsRoutes = require('../src/routes/rankingsRoutes');

const UID = 'me';
const SNAP = new Date('2026-12-16T00:00:00Z');
const NOW = new Date('2026-12-16T00:00:20Z');

let app;
beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/rankings', rankingsRoutes);
    rankingsRoutes._resetWeekCache();
    verifyIdToken.mockImplementation(async (t) => ({ uid: t, email: `${t}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
    vi.spyOn(prisma.user, 'updateMany').mockResolvedValue({ count: 1 });
    vi.spyOn(presence, 'presenceFor').mockImplementation(async (ids) => new Map(ids.map((id) => [id, id === 'u1' ? 'online' : null])));
    vi.spyOn(presence, 'presenceCounts').mockResolvedValue({ online: 2, today: 5 });
    // Nobody has turned presence off unless a test says so.
    vi.spyOn(prisma.user, 'findMany').mockResolvedValue([]);
    vi.spyOn(leaderboardService, 'noteLeaderboardDemand');
    vi.spyOn(leaderboardService, 'refreshLeaderboard').mockResolvedValue(0);
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});
const get = (path) => request(app).get(`/api/rankings${path}`).set('Authorization', `Bearer ${UID}`);

const subj = (t, n = 50) => ({ theta: t, se: 0.2, n });
const entry = (rank, extra = {}) => ({
    userId: `u${rank}`, rank, displayName: `User ${rank}`, rankScore: 4 - rank / 10, rankItems: 200, prevRank: rank,
    subjectScores: { Mathematics: subj(1), ESAS: subj(0), EE: subj(-1, 4) },
    globalStreak: rank * 2, activeDays: 10 + rank, questionsAnswered: 300 + rank, accuracy: 0.6234, ...extra,
});

describe('GET /overall', () => {
    const setup = ({ mine = null, rows = [entry(1), entry(2), entry(3)], total = 3, rank = null } = {}) => {
        vi.spyOn(prisma.leaderboardEntry, 'findFirst').mockResolvedValue({ snapshotAt: SNAP });
        const findMany = vi.spyOn(prisma.leaderboardEntry, 'findMany').mockResolvedValue(rows);
        vi.spyOn(prisma.leaderboardEntry, 'count').mockResolvedValue(total);
        vi.spyOn(prisma.leaderboardEntry, 'findUnique').mockImplementation(async ({ where }) => {
            if (where.userId) return mine;
            return rank ? rank(where.rank) : null;
        });
        vi.spyOn(prisma.rankScore, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.rankScore, 'findUnique').mockResolvedValue(null);
        vi.spyOn(prisma.activityLog, 'findMany').mockResolvedValue([{ userId: 'u1' }]);
        return findMany;
    };

    it('a learner with presence off never says whether they studied today', async () => {
        setup({ rows: [entry(1), entry(2)], mine: entry(2, { userId: UID }), rank: (r) => entry(r) });
        prisma.user.findMany.mockResolvedValue([{ id: 'u1' }]); // u1 turned it off (and studied today)
        const res = await get('/overall');
        const [a, b] = res.body.items;
        expect(a).not.toHaveProperty('studiedToday');
        expect(b.studiedToday).toBe(false);
        expect(prisma.user.findMany.mock.calls.at(-1)[0].where).toMatchObject({ showPresence: false });
    });

    it('returns rank, score percent, subject percents and change', async () => {
        setup({
            rows: [entry(1, { prevRank: 3 }), entry(2, { prevRank: null })],
            mine: entry(2, { userId: UID, rankScore: 3.6, prevRank: 1 }),
            rank: (r) => entry(r),
        });
        const res = await get('/overall');
        expect(res.status).toBe(200);
        const [a, b] = res.body.items;
        expect(a).toEqual({
            rank: 1, uid: 'u1', displayName: 'User 1', score: 99, // (3.9+4)/8 = 98.75%
            // Cautious subject values, toPercent(theta - se): (1-0.2+4)/8, (0-0.2+4)/8.
            subjects: { Mathematics: 60, ESAS: 48, EE: 'few' }, change: 2, presence: 'online',
            streak: 2, studiedToday: true, activeDays: 11, answered: 301, accuracy: 62,
        });
        expect(b.change).toBeNull();
        expect(b.presence).toBeNull();
        expect(b.studiedToday).toBe(false);
        expect(prisma.activityLog.findMany.mock.calls[0][0].where).toMatchObject({ userId: { in: ['u1', 'u2'] } });
        expect(res.body.presence).toEqual({ online: 2, today: 5 });
        expect(res.body.me).toEqual({
            rank: 2, of: 3, topPercent: 67, gapToNext: 4, change: -1, score: 95, provisional: false, needed: null,
        });
        expect(res.body.stale).toBeFalsy();
        expect(JSON.stringify(res.body)).not.toMatch(/lastSeen/i);
    });

    it('a provisional learner gets needed, and the list of provisional learners', async () => {
        setup();
        prisma.rankScore.findUnique.mockResolvedValue({ userId: UID, score: 0.5, items: 60, subjects: {} });
        prisma.rankScore.findMany.mockResolvedValue([
            { userId: 'p1', items: 80, user: { displayName: 'Pat' } },
            { userId: 'p2', items: 5, user: { displayName: null } },
        ]);
        const res = await get('/overall');
        expect(res.body.me).toMatchObject({ rank: null, provisional: true, needed: 40, of: 3 });
        expect(res.body.provisional).toEqual([
            { uid: 'p1', displayName: 'Pat', items: 80, needed: 20, presence: null },
            expect.objectContaining({ uid: 'p2', items: 5, needed: 95 }),
        ]);
        const where = prisma.rankScore.findMany.mock.calls[0][0].where;
        expect(where.items).toEqual({ gt: 0, lt: 100 });
    });

    it('pages with the snapshot cursor, and answers stale for an old one', async () => {
        const findMany = setup({ rows: [entry(4), entry(5), entry(6)] });
        const res = await get('/overall').query({ limit: 2 });
        expect(res.body.items).toHaveLength(2);
        expect(res.body.nextCursor).toBe(`${SNAP.getTime()}:5`);
        expect(findMany.mock.calls[0][0].take).toBe(3);
        const next = await get('/overall').query({ cursor: `${SNAP.getTime()}:5` });
        expect(next.body.provisional).toEqual([]);
        expect(findMany.mock.calls[1][0].where).toEqual({ rank: { gt: 5 } });
        const old = await get('/overall').query({ cursor: `${SNAP.getTime() - 1}:5` });
        expect(old.body).toMatchObject({ stale: true, items: [], nextCursor: null });
    });

    it('notes leaderboard demand on every request, so the gated rebuild keeps running', async () => {
        setup();
        await get('/overall');
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
        await get('/week');
        vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue([]);
        await get('/exams');
        expect(leaderboardService.noteLeaderboardDemand).toHaveBeenCalledTimes(3);
    });

    it('a learner whose studiedToday read fails gets no flag, not a false one', async () => {
        setup();
        prisma.activityLog.findMany.mockRejectedValue(new Error('down'));
        const res = await get('/overall');
        expect(res.status).toBe(200);
        expect(res.body.items[0]).not.toHaveProperty('studiedToday');
    });
});

describe('GET /overall on the live path (stale snapshot)', () => {
    const live = (userId, score, extra = {}) => ({
        userId, score, items: 150, subjects: { Mathematics: subj(1), ESAS: subj(0), EE: subj(-1) },
        user: { displayName: userId.toUpperCase(), globalStreak: 4, activityLogs: [{ date: '2026-12-16' }] }, ...extra,
    });
    const setupLive = ({ rows, mine = null, above = null, ahead = 0, snaps = [], mySnap = null }) => {
        vi.spyOn(prisma.leaderboardEntry, 'findFirst').mockResolvedValue(null); // empty snapshot
        vi.spyOn(prisma.rankScore, 'findMany').mockImplementation(async ({ where }) => (where.items.gte ? rows : []));
        vi.spyOn(prisma.rankScore, 'count').mockImplementation(async ({ where }) => (where.score ? ahead : 40));
        vi.spyOn(prisma.rankScore, 'findFirst').mockImplementation(async ({ where }) => (where.userId ? mine : above));
        vi.spyOn(prisma.rankScore, 'findUnique').mockResolvedValue(null);
        vi.spyOn(prisma.rankSnapshot, 'findMany').mockResolvedValue(snaps);
        vi.spyOn(prisma.rankSnapshot, 'findUnique').mockResolvedValue(mySnap);
        vi.spyOn(prisma.activityLog, 'groupBy').mockResolvedValue([{ userId: 'a', _count: { _all: 9 } }]);
        vi.spyOn(prisma.questionAttempt, 'groupBy').mockResolvedValue([
            { userId: 'a', isCorrect: true, _count: { _all: 30 } }, { userId: 'a', isCorrect: false, _count: { _all: 10 } },
        ]);
    };

    it('change comes from this week\'s snapshot, gap from the next-higher live score, and demand is noted', async () => {
        setupLive({
            rows: [
                live('a', 1.2),
                live('b', 0.8, { user: { displayName: 'B', globalStreak: 3, activityLogs: [{ date: '2026-12-15' }] } }),
                live('c', 0.4, { user: { displayName: 'C', globalStreak: 6, activityLogs: [] } }),
            ],
            mine: { userId: UID, score: 0.1, items: 150 },
            above: { score: 0.4 },
            ahead: 3,
            snaps: [{ userId: 'a', rank: 3 }, { userId: 'b', rank: 2 }],
            mySnap: { rank: 2 },
        });
        const res = await get('/overall');
        expect(res.status).toBe(200);
        expect(leaderboardService.refreshLeaderboard).toHaveBeenCalled();
        expect(leaderboardService.noteLeaderboardDemand).toHaveBeenCalled();
        const [a, b, c] = res.body.items;
        expect(a).toEqual({
            rank: 1, uid: 'a', displayName: 'A', score: 65, subjects: { Mathematics: 60, ESAS: 48, EE: 35 },
            change: 2, presence: null, streak: 4, studiedToday: true, activeDays: 9, answered: 40, accuracy: 75,
        });
        expect(b).toMatchObject({ rank: 2, change: 0, streak: 3, studiedToday: false, activeDays: 0, answered: 0, accuracy: 0 });
        // No snapshot row: no change. No study day since yesterday: the streak reads 0.
        expect(c).toMatchObject({ rank: 3, change: null, streak: 0, studiedToday: false });
        // Read for this Manila week and this page only.
        expect(prisma.rankSnapshot.findMany.mock.calls[0][0].where).toEqual({ weekStart: '2026-12-14', userId: { in: ['a', 'b', 'c'] } });
        // #4 of 40: (0.4+4)/8 = 55 against (0.1+4)/8 = 51 is 4 behind; #2 on Monday, so down 2.
        expect(res.body.me).toEqual({
            rank: 4, of: 40, topPercent: 10, gapToNext: 4, change: -2, score: 51, provisional: false, needed: null,
        });
        expect(res.body.nextCursor).toBeNull();
    });

    it('live rows: presence off never says whether they studied today, and a failed opt-out read leaves the flag out for all', async () => {
        const rows = [live('a', 1.2), live('b', 0.8, { user: { displayName: 'B', globalStreak: 3, activityLogs: [{ date: '2026-12-15' }] } })];
        setupLive({ rows, mine: { userId: UID, score: 0.1, items: 150 }, above: { score: 0.4 }, ahead: 3 });
        prisma.user.findMany.mockResolvedValue([{ id: 'a' }]); // a turned it off (and studied today)
        let res = await get('/overall');
        expect(res.body.items[0]).not.toHaveProperty('studiedToday');
        expect(res.body.items[1].studiedToday).toBe(false);

        setupLive({ rows, mine: { userId: UID, score: 0.1, items: 150 }, above: { score: 0.4 }, ahead: 3 });
        prisma.user.findMany.mockRejectedValue(new Error('db hiccup'));
        res = await get('/overall');
        expect(res.status).toBe(200);
        expect(res.body.items.every((i) => !('studiedToday' in i))).toBe(true);
    });

    it('the top learner has no gap; an inactive one is not ranked', async () => {
        setupLive({ rows: [live('a', 1.2)], mine: { userId: UID, score: 1.5, items: 150 }, above: null, ahead: 0 });
        let res = await get('/overall');
        expect(res.body.me).toMatchObject({ rank: 1, gapToNext: null, change: null });

        setupLive({ rows: [live('a', 1.2)], mine: null });
        prisma.rankScore.findUnique.mockResolvedValue({ userId: UID, score: 1.5, items: 150 });
        res = await get('/overall');
        expect(res.body.me).toMatchObject({ rank: null, provisional: true, needed: 0 });
    });
});

const exam = (id, extra = {}) => ({
    id, title: `Exam ${id}`, status: 'published', publishedAt: new Date('2026-12-01T00:00:00Z'),
    opensAt: null, closesAt: null, locked: false, sectionId: 'test-or-evaluation',
    section: { name: 'Test or Evaluation', mode: 'timed' }, ...extra,
});
const sitting = (id, userId, score, extra = {}) => ({
    id, userId, score, totalQuestions: 10, mode: 'assigned', createdAt: new Date(`2026-12-02T0${id % 10}:00:00Z`),
    examId: 'e1', timeTakenSecs: 600, ...extra,
});

describe('GET /week', () => {
    it('orders by answers, then accuracy, then id, and reads this Manila week', async () => {
        const q = vi.spyOn(prisma, '$queryRaw').mockResolvedValue([
            { userId: 'c', displayName: 'C', answers: 50, correct: 25, days: 3 },
            { userId: UID, displayName: 'Me', answers: 80, correct: 40, days: 4 },
            { userId: 'a', displayName: null, answers: 50, correct: 40, days: 2 },
            { userId: 'b', displayName: 'B', answers: 50, correct: 25, days: 1 },
        ]);
        const res = await get('/week');
        expect(res.status).toBe(200);
        expect(res.body.items.map((i) => [i.rank, i.uid])).toEqual([[1, UID], [2, 'a'], [3, 'b'], [4, 'c']]);
        expect(res.body.items[1]).toMatchObject({ answers: 50, accuracy: 80, days: 2, presence: null });
        expect(res.body.me).toEqual({ rank: 1, of: 4, answers: 80, gapToNext: null });
        expect(res.body.presence).toEqual({ online: 2, today: 5 });
        // Monday 2026-12-14 00:00 Manila.
        expect(q.mock.calls[0].flat().some((v) => v instanceof Date && v.toISOString() === '2026-12-13T16:00:00.000Z')).toBe(true);
        await get('/week');
        expect(q).toHaveBeenCalledTimes(1); // cached for 45 s
    });

    it('counts study days on the Manila calendar (naive UTC columns, two-step cast)', async () => {
        const q = vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
        await get('/week');
        const frags = q.mock.calls[0].slice(1).filter((v) => v && typeof v.sql === 'string');
        expect(frags.some((f) => f.sql.includes(`AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Manila'`))).toBe(true);
    });

    it('gives the points behind the learner above', async () => {
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue([
            { userId: 'a', displayName: 'A', answers: 90, correct: 40, days: 2 },
            { userId: UID, displayName: 'Me', answers: 70, correct: 40, days: 4 },
        ]);
        const res = await get('/week');
        expect(res.body.me).toEqual({ rank: 2, of: 2, answers: 70, gapToNext: 20 });
    });
});

describe('GET /exams', () => {
    const picker = (sittings, exams) => {
        vi.spyOn(prisma.assignedExam, 'findMany').mockResolvedValue(exams);
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue(sittings);
    };
    const three = (extra = []) => [sitting(1, 'x', 5), sitting(2, 'y', 6), sitting(3, 'z', 7), ...extra];

    it('marks visibility, needs three takers, and orders Preboard and Weekly first', async () => {
        const exams = [
            exam('e1', { publishedAt: new Date('2026-12-10T00:00:00Z') }),
            exam('e2', { sectionId: 'preboard', section: { name: 'Preboard', mode: 'timed' }, publishedAt: new Date('2026-11-01T00:00:00Z') }),
            exam('e3', { closesAt: new Date('2026-12-10T00:00:00Z') }),
            exam('e4'),
        ];
        const rows = [
            ...three(),
            ...[1, 2, 3].map((i) => sitting(10 + i, ['x', 'y', UID][i - 1], 5, { examId: 'e2' })),
            ...[1, 2, 3].map((i) => sitting(20 + i, ['x', 'y', 'z'][i - 1], 5, { examId: 'e3' })),
            sitting(31, 'x', 5, { examId: 'e4' }), sitting(32, 'y', 5, { examId: 'e4' }),
        ];
        picker(rows, exams);
        const res = await get('/exams');
        expect(res.status).toBe(200);
        expect(res.body.items.map((e) => e.id)).toEqual(['e2', 'e1', 'e3']);
        expect(res.body.items).toEqual([
            { id: 'e2', title: 'Exam e2', sectionName: 'Preboard', takers: 3, visible: true, closed: false },
            { id: 'e1', title: 'Exam e1', sectionName: 'Test or Evaluation', takers: 3, visible: false, closed: false },
            { id: 'e3', title: 'Exam e3', sectionName: 'Test or Evaluation', takers: 3, visible: true, closed: true },
        ]);
        expect(prisma.assignedExam.findMany.mock.calls[0][0].where).toMatchObject({ status: 'published', section: { mode: 'timed' } });
    });
});

describe('GET /exams/:id', () => {
    const open = (sittings, ex = exam('e1')) => {
        vi.spyOn(prisma.assignedExam, 'findUnique').mockResolvedValue(ex);
        vi.spyOn(prisma, '$queryRaw').mockResolvedValue(sittings);
        vi.spyOn(prisma.user, 'findMany').mockResolvedValue([
            { id: 'x', displayName: 'X' }, { id: 'y', displayName: 'Y' }, { id: 'z', displayName: null }, { id: UID, displayName: 'Me' },
        ]);
    };
    const three = [sitting(1, 'x', 8), sitting(2, 'y', 8, { timeTakenSecs: 500 }), sitting(3, 'z', 6)];

    it('hidden until you sit it: refuses the rows, not just hides them', async () => {
        open(three);
        const res = await get('/exams/e1');
        expect(res.status).toBe(403);
        expect(res.body).toEqual({ error: 'Sit it to see the ranking.' });
    });

    it('a closed set is visible to everyone', async () => {
        open(three, exam('e1', { closesAt: new Date('2026-12-10T00:00:00Z') }));
        const res = await get('/exams/e1');
        expect(res.status).toBe(200);
        expect(res.body.me).toBeNull();
    });

    it('is 404 for an unknown or unpublished set', async () => {
        open(three, null);
        expect((await get('/exams/nope')).status).toBe(404);
        open(three, exam('e1', { status: 'draft' }));
        expect((await get('/exams/e1')).status).toBe(404);
    });

    it('exam rows order by score, then time, then when finished', async () => {
        open([...three, sitting(4, UID, 8, { timeTakenSecs: 500, createdAt: new Date('2026-12-03T00:00:00Z') })]);
        const res = await get('/exams/e1');
        expect(res.status).toBe(200);
        expect(res.body.exam).toEqual({ id: 'e1', title: 'Exam e1' });
        expect(res.body.items.map((i) => [i.rank, i.uid, i.score, i.timeSecs])).toEqual([
            [1, 'y', 80, 500], [2, UID, 80, 500], [3, 'x', 80, 600], [4, 'z', 60, 600],
        ]);
        expect(res.body.items[0]).toMatchObject({ displayName: 'Y', presence: null });
        expect(res.body.items[0].finishedAt).toBeTruthy();
        expect(res.body.stats).toEqual({ takers: 4, average: 75, median: 80, top: 80 });
        expect(res.body.me).toMatchObject({ rank: 2, of: 4, score: 80 });
    });

    it('a time of 0 or none is unknown: null, and after every known time', async () => {
        open([
            sitting(1, 'x', 8, { timeTakenSecs: 0 }), sitting(2, 'y', 8, { timeTakenSecs: null }),
            sitting(3, 'z', 8, { timeTakenSecs: 900 }), sitting(4, UID, 6),
        ]);
        const res = await get('/exams/e1');
        expect(res.body.items.map((i) => [i.uid, i.timeSecs])).toEqual([['z', 900], ['x', null], ['y', null], [UID, 600]]);
    });

    it('a deleted first try lets the next one count', async () => {
        // The hidden first sitting (score 2) is already excluded by sittingsFor.
        open([
            sitting(1, 'x', 5), sitting(2, 'y', 6), sitting(3, 'z', 7),
            sitting(5, UID, 9, { createdAt: new Date('2026-12-04T00:00:00Z') }),
        ]);
        const res = await get('/exams/e1');
        expect(res.body.items.find((i) => i.uid === UID)).toMatchObject({ score: 90 });
        const sql = String(prisma.$queryRaw.mock.calls[0][0].join(' '));
        expect(sql).toContain('hiddenFromHistory');
        expect(sql).toContain('timeTakenSecs');
    });
});
