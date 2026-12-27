import { describe, it, expect, afterAll, vi } from 'vitest';

// The end of a battle on a real database: every outcome and rating in two writes. One write
// or more per player ran past the transaction's limit for a full class (2026-12-27).
const prisma = require('../../src/config/db');
const { completeBattle } = require('../../src/services/battle/results');

const RUN = `br${Date.now().toString(36)}`;
const ids = Array.from({ length: 30 }, (_, i) => `${RUN}-${String(i).padStart(2, '0')}`);
const GONE = `${RUN}-gone`;

afterAll(async () => {
    await prisma.battle.deleteMany({ where: { id: RUN } });
    await prisma.user.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.$disconnect();
});

describe('a full class finishing', () => {
    it('writes every place and rating once, adding to the rating as it is now', async () => {
        await prisma.user.createMany({ data: ids.map((id, i) => ({ id, email: `${id}@example.test`, eloRating: 1190 + i })) });
        await prisma.battle.create({ data: { id: RUN, hostId: ids[0], config: {}, questions: [], timeLimitSecs: 60, status: 'IN_PROGRESS', startedAt: new Date() } });
        const lobby = {
            answerKey: { q1: 'A' }, questionCount: 1, timeLimitSecs: 60, night: { at: 0 },
            participants: new Map([...ids, GONE].map((id, i) => [id, { id, displayName: id, score: i % 2, timeTakenSecs: i, finished: true, late: id === ids[1], attempts: [] }])),
        };
        const heard = [];
        const ns = { to: () => ({ emit: (event, data) => heard.push({ event, data }) }) };
        // Two callers at once: one completes it.
        const done = await Promise.all([completeBattle(ns, RUN, lobby), completeBattle(ns, RUN, lobby)]);
        expect(done.sort()).toEqual([false, true]);

        const outcomes = await prisma.battleOutcome.findMany({ where: { battleId: RUN }, orderBy: { placement: 'asc' } });
        expect(outcomes.map((o) => o.placement)).toEqual(ids.map((_, i) => i + 1));
        expect(outcomes.some((o) => o.userId === GONE)).toBe(false); // deleted their account mid-battle
        expect(outcomes.find((o) => o.userId === ids[1]).eloDelta).toBe(0); // came late
        const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, eloRating: true, tier: true } });
        for (const u of users) {
            const o = outcomes.find((x) => x.userId === u.id);
            expect([u.id, u.eloRating, u.tier]).toEqual([u.id, o.eloBefore + o.eloDelta, o.tierAfter]);
        }
        expect(outcomes.some((o) => o.eloDelta !== 0)).toBe(true);
        expect(heard.map((h) => h.event)).toEqual(['battle-complete']);
        vi.restoreAllMocks();
    });
});
