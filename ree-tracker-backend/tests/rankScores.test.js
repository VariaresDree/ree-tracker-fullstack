import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const prisma = require('../src/config/db');
const {
    toResponses, manilaWeekStart, refreshRankScores, MAX_USERS_PER_REFRESH,
} = require('../src/services/rankScores');
const { forecastItemParams } = require('../src/engine/forecast');

const NOW = new Date('2026-07-10T12:00:00Z');
const daysAgo = (d) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000);

const row = (questionId, over = {}) => ({
    questionId, subject: 'Mathematics', isCorrect: true, at: daysAgo(1),
    irtA: null, irtB: null, irtC: null, calibrationN: 0, difficulty: 2, ...over,
});

describe('toResponses', () => {
    it('repeats are ignored: only the first try at a question counts', () => {
        const out = toResponses([
            row('q1', { isCorrect: false, at: daysAgo(10) }),
            row('q1', { isCorrect: true, at: daysAgo(2) }),
        ], NOW);
        expect(out.Mathematics).toHaveLength(1);
        expect(out.Mathematics[0].correct).toBe(false);
    });

    it('a question first tried outside the window never counts, even if retried inside it', () => {
        const out = toResponses([
            row('q1', { at: daysAgo(200) }),
            row('q1', { at: daysAgo(3) }),
        ], NOW);
        expect(out.Mathematics).toHaveLength(0);
    });

    it('groups by canonical subject and drops unknown ones', () => {
        const out = toResponses([
            row('a', { subject: 'Math' }), row('b', { subject: 'ESAS' }),
            row('c', { subject: 'Electrical Engineering Professional Subjects' }), row('d', { subject: 'Cooking' }),
        ], NOW);
        expect(out.Mathematics).toHaveLength(1);
        expect(out.ESAS).toHaveLength(1);
        expect(out.EE).toHaveLength(1);
    });

    it('weights by age: a 60-day-old answer counts half', () => {
        const out = toResponses([row('a', { at: daysAgo(60) }), row('b', { at: daysAgo(0) })], NOW);
        const [old, fresh] = out.Mathematics;
        expect(old.weight).toBeCloseTo(0.5, 6);
        expect(fresh.weight).toBeCloseTo(1, 6);
    });

    it('uses stored item params only once calibrationN reaches 30', () => {
        const out = toResponses([
            row('a', { irtA: 2, irtB: 1.5, irtC: 0.1, calibrationN: 30 }),
            row('b', { irtA: 2, irtB: 1.5, irtC: 0.1, calibrationN: 29 }),
        ], NOW);
        const [a, b] = out.Mathematics;
        expect(a).toMatchObject({ a: 2, b: 1.5, c: 0.1 });
        expect(b.a).not.toBe(2);
        expect(b.b).not.toBe(1.5);
    });

    it('uses the shared difficulty scale unless the caller brings its own', () => {
        expect(toResponses([row('a', { difficulty: 1 })], NOW).Mathematics[0].b).toBe(-1);
        expect(toResponses([row('a', { difficulty: 1 })], NOW, forecastItemParams).Mathematics[0].b).toBe(-0.1);
    });
});

describe('manilaWeekStart', () => {
    it('Sunday 23:30 Manila is still that week; Monday 00:10 Manila starts a new one', () => {
        // 2026-07-12 is a Sunday; Manila is UTC+8.
        expect(manilaWeekStart(new Date('2026-07-12T15:30:00Z'))).toBe('2026-07-06');
        expect(manilaWeekStart(new Date('2026-07-12T16:10:00Z'))).toBe('2026-07-13');
    });
    it('a Monday in Manila is its own week start', () => {
        expect(manilaWeekStart(new Date('2026-07-13T00:00:00Z'))).toBe('2026-07-13');
    });
});

describe('refreshRankScores', () => {
    let queryRaw;
    let upsert;
    beforeEach(() => {
        queryRaw = vi.spyOn(prisma, '$queryRaw');
        upsert = vi.spyOn(prisma.rankScore, 'upsert').mockResolvedValue({});
        vi.spyOn(prisma.syllabusWeight, 'findMany').mockResolvedValue([]);
    });
    afterEach(() => vi.restoreAllMocks());

    // First $queryRaw call is the due-user query; the rest are firstTries.
    const mockDue = (ids, tries = []) => {
        queryRaw.mockImplementation(async (strings) => (
            strings.join('?').includes('LEFT JOIN "RankScore"') ? ids.map((id) => ({ id })) : tries
        ));
    };

    it('recomputes only users with new attempts or a day-old score', async () => {
        mockDue(['u1', 'u2']);
        const n = await refreshRankScores(NOW);
        expect(n).toBe(2);
        expect(upsert).toHaveBeenCalledTimes(2);
        expect(upsert.mock.calls.map((c) => c[0].where.userId)).toEqual(['u1', 'u2']);

        // The candidate query encodes the three rules and the cap.
        const [strings, ...values] = queryRaw.mock.calls[0];
        const sql = strings.join('?');
        expect(sql).toContain('r."userId" IS NULL');
        expect(sql).toContain('a."createdAt" > r."computedAt"');
        expect(sql).toContain('r."computedAt" <');
        // Decay alone is only refreshed for learners active in the last 30 days.
        expect(sql).toContain('u."lastActive" >=');
        expect(sql).toContain('ORDER BY COALESCE(r."computedAt"');
        expect(values).toContainEqual(daysAgo(1));
        expect(values).toContain(MAX_USERS_PER_REFRESH);
        expect(MAX_USERS_PER_REFRESH).toBe(25);
    });

    it('does nothing when nobody is due', async () => {
        mockDue([]);
        expect(await refreshRankScores(NOW)).toBe(0);
        expect(upsert).not.toHaveBeenCalled();
        expect(queryRaw).toHaveBeenCalledTimes(1);
    });

    it('stores the score, se, per-subject estimates and item count', async () => {
        mockDue(['u1'], [row('a'), row('b', { isCorrect: false, subject: 'EE' })]);
        await refreshRankScores(NOW);
        const { create } = upsert.mock.calls[0][0];
        expect(create).toMatchObject({ userId: 'u1', items: 2, computedAt: NOW });
        expect(create.subjects.Mathematics.n).toBe(1);
        expect(create.subjects.EE.n).toBe(1);
        expect(Number.isFinite(create.score)).toBe(true);
    });

    it('one learner failing does not stop the rest', async () => {
        mockDue(['bad', 'ok']);
        upsert.mockRejectedValueOnce(new Error('boom'));
        expect(await refreshRankScores(NOW)).toBe(1);
        expect(upsert).toHaveBeenCalledTimes(2);
    });
});
