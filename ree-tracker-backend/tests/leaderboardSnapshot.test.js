import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// The rebuild's ranking steps: refresh the score cache, read it, order the
// board by it, and keep a once-a-week rank snapshot for the "up N" arrows.
const prisma = require('../src/config/db');
const { refreshLeaderboard } = require('../src/services/leaderboardService');
const rankScores = require('../src/services/rankScores');

const { manilaWeekStart } = rankScores;

const subjects = { Mathematics: { theta: 0, se: 1, n: 0 }, ESAS: { theta: 0, se: 1, n: 0 }, EE: { theta: 0, se: 1, n: 0 } };
const user = (id) => ({
    id, displayName: id, role: 'USER', thetaRating: 0, eloRating: 1200, tier: 'BRONZE',
    globalStreak: 0, lastActive: new Date(),
});

let snapshotRows;
let createManySnapshot;
let createManyEntries;
let queryRaw;

beforeEach(() => {
    snapshotRows = [];
    vi.spyOn(prisma.user, 'findMany').mockResolvedValue([user('a'), user('b'), user('c')]);
    vi.spyOn(prisma.activityLog, 'groupBy').mockResolvedValue([]);
    vi.spyOn(prisma.questionAttempt, 'groupBy').mockResolvedValue([]);
    vi.spyOn(prisma.rankScore, 'findMany').mockResolvedValue([
        { userId: 'a', score: 0.1, se: 0.2, subjects, items: 120 },
        { userId: 'b', score: 0.9, se: 0.2, subjects, items: 150 },
        { userId: 'c', score: 0.5, se: 0.2, subjects, items: 99 }, // too few items
    ]);
    vi.spyOn(prisma.rankSnapshot, 'findMany').mockImplementation(async () => snapshotRows);
    createManySnapshot = vi.spyOn(prisma.rankSnapshot, 'createMany').mockResolvedValue({ count: 2 });
    createManyEntries = vi.spyOn(prisma.leaderboardEntry, 'createMany').mockResolvedValue({ count: 2 });
    vi.spyOn(prisma.leaderboardEntry, 'deleteMany').mockResolvedValue({ count: 0 });
    vi.spyOn(prisma, '$transaction').mockImplementation(async (ops) => Promise.all(ops));
    queryRaw = vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
});
afterEach(() => vi.restoreAllMocks());

describe('the rebuild with ranking scores', () => {
    it('ranks by the cached score and writes the entries', async () => {
        const n = await refreshLeaderboard();
        expect(n).toBe(2);
        const { data } = createManyEntries.mock.calls[0][0];
        expect(data.map((e) => [e.rank, e.userId, e.rankScore, e.rankItems])).toEqual([[1, 'b', 0.9, 150], [2, 'a', 0.1, 120]]);
    });

    it('refreshes the score cache first, and a failure there keeps the old scores', async () => {
        queryRaw.mockRejectedValue(new Error('db hiccup'));
        const n = await refreshLeaderboard();
        expect(n).toBe(2); // still built from the cached RankScore rows
        expect(prisma.rankScore.findMany).toHaveBeenCalled();
    });

    it('the first rebuild of a week writes a snapshot, later ones don\'t', async () => {
        await refreshLeaderboard();
        expect(createManySnapshot).toHaveBeenCalledTimes(1);
        const arg = createManySnapshot.mock.calls[0][0];
        expect(arg.skipDuplicates).toBe(true);
        expect(arg.data).toEqual([
            { userId: 'b', weekStart: manilaWeekStart(new Date()), rank: 1, score: 0.9 },
            { userId: 'a', weekStart: manilaWeekStart(new Date()), rank: 2, score: 0.1 },
        ]);

        createManySnapshot.mockClear();
        snapshotRows = [{ userId: 'b', rank: 1, score: 0.9 }];
        await refreshLeaderboard();
        expect(createManySnapshot).not.toHaveBeenCalled();
    });

    it('the week\'s first rebuild is its own baseline: prevRank equals rank', async () => {
        await refreshLeaderboard();
        const { data } = createManyEntries.mock.calls[0][0];
        expect(data.map((e) => [e.userId, e.rank, e.prevRank])).toEqual([['b', 1, 1], ['a', 2, 2]]);
    });

    it('prevRank on each entry is the learner\'s rank in this week\'s snapshot', async () => {
        snapshotRows = [{ userId: 'a', rank: 1, score: 0.8 }, { userId: 'b', rank: 2, score: 0.7 }];
        await refreshLeaderboard();
        const { data } = createManyEntries.mock.calls[0][0];
        expect(data.map((e) => [e.userId, e.rank, e.prevRank])).toEqual([['b', 1, 2], ['a', 2, 1]]);
        // The snapshot is read for the current Manila week only.
        expect(prisma.rankSnapshot.findMany.mock.calls[0][0].where).toEqual({ weekStart: manilaWeekStart(new Date()) });
    });

    it('skips the week\'s snapshot while the score cache still has a backlog, and writes it once caught up', async () => {
        const refresh = vi.spyOn(rankScores, 'refreshRankScores').mockResolvedValue(rankScores.MAX_USERS_PER_REFRESH);
        const unscored = vi.spyOn(rankScores, 'hasUnscoredLearners').mockResolvedValue(true);
        await refreshLeaderboard();
        expect(createManySnapshot).not.toHaveBeenCalled();
        // The board still treats this rebuild as the baseline: no arrows yet.
        const { data } = createManyEntries.mock.calls[0][0];
        expect(data.map((e) => [e.userId, e.rank, e.prevRank])).toEqual([['b', 1, 1], ['a', 2, 2]]);

        refresh.mockResolvedValue(3);
        await refreshLeaderboard();
        expect(createManySnapshot).toHaveBeenCalledTimes(1);
        expect(unscored).toHaveBeenCalledTimes(1); // only asked after a full batch
    });

    it('a full batch of already-scored learners (a busy day) is not a backlog: the snapshot is written', async () => {
        vi.spyOn(rankScores, 'refreshRankScores').mockResolvedValue(rankScores.MAX_USERS_PER_REFRESH);
        vi.spyOn(rankScores, 'hasUnscoredLearners').mockResolvedValue(false);
        await refreshLeaderboard();
        expect(createManySnapshot).toHaveBeenCalledTimes(1);
    });
});
