import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Presence: a learner is "online" for 2 minutes after the app last called us,
// "today" when they have a study day today. Only learners with showPresence
// ever show; nobody ever sees a time.

const prisma = require('../src/config/db');
const presence = require('../src/services/presence');

const NOW = new Date('2026-12-16T04:00:00Z'); // 12:00 in Manila

beforeEach(() => {
    presence._reset();
});
afterEach(() => vi.restoreAllMocks());

describe('noteSeen', () => {
    it('writes at most once every 45 s per learner, so each 60 s heartbeat lands', async () => {
        const update = vi.spyOn(prisma.user, 'updateMany').mockResolvedValue({ id: 'a' });
        presence.noteSeen('a', NOW.getTime());
        presence.noteSeen('a', NOW.getTime() + 30_000);
        presence.noteSeen('b', NOW.getTime() + 30_000);
        presence.noteSeen('a', NOW.getTime() + 44_000);
        presence.noteSeen('a', NOW.getTime() + 46_000);
        await Promise.resolve();
        expect(update).toHaveBeenCalledTimes(3);
        expect(update.mock.calls[0][0].where).toEqual({ id: 'a' });
        expect(update.mock.calls[0][0].data.lastSeenAt).toEqual(new Date(NOW.getTime()));
    });

    it('never throws when the write fails', async () => {
        vi.spyOn(prisma.user, 'updateMany').mockRejectedValue(new Error('down'));
        expect(() => presence.noteSeen('a', NOW.getTime())).not.toThrow();
        await new Promise((r) => setTimeout(r, 0));
    });

    it('keeps at most 5,000 learners in memory', () => {
        vi.spyOn(prisma.user, 'updateMany').mockResolvedValue({});
        for (let i = 0; i < 5100; i += 1) presence.noteSeen(`u${i}`, NOW.getTime());
        expect(presence._size()).toBeLessThanOrEqual(5000);
    });
});

describe('presenceFor', () => {
    it('is online within 2 minutes, today from ActivityLog, else null', async () => {
        vi.spyOn(prisma.user, 'findMany').mockResolvedValue([
            { id: 'on', lastSeenAt: new Date(NOW.getTime() - 90_000) },
            { id: 'day', lastSeenAt: new Date(NOW.getTime() - 3 * 60_000) },
            { id: 'old', lastSeenAt: new Date(NOW.getTime() - 3600_000) },
        ]);
        const logs = vi.spyOn(prisma.activityLog, 'findMany').mockResolvedValue([{ userId: 'day' }, { userId: 'on' }]);
        const map = await presence.presenceFor(['on', 'day', 'old', 'ghost'], NOW);
        expect(map.get('on')).toBe('online');
        expect(map.get('day')).toBe('today');
        expect(map.get('old')).toBeNull();
        expect(map.get('ghost')).toBeNull();
        expect(logs.mock.calls[0][0].where.date).toBe('2026-12-16');
    });

    it('showPresence false hides the dot: the query only reads opted-in learners', async () => {
        const users = vi.spyOn(prisma.user, 'findMany').mockResolvedValue([]);
        vi.spyOn(prisma.activityLog, 'findMany').mockResolvedValue([{ userId: 'hidden' }]);
        const map = await presence.presenceFor(['hidden'], NOW);
        expect(users.mock.calls[0][0].where.showPresence).toBe(true);
        expect(map.get('hidden')).toBeNull();
    });
});

describe('presenceCounts', () => {
    it('showPresence false hides the count: both counts filter on showPresence', async () => {
        const count = vi.spyOn(prisma.user, 'count').mockResolvedValueOnce(4).mockResolvedValueOnce(9);
        const out = await presence.presenceCounts(NOW);
        expect(out).toEqual({ online: 4, today: 9 });
        for (const [arg] of count.mock.calls) expect(arg.where.showPresence).toBe(true);
        expect(count.mock.calls[0][0].where.lastSeenAt.gte).toEqual(new Date(NOW.getTime() - 120_000));
        expect(count.mock.calls[1][0].where.activityLogs).toEqual({ some: { date: '2026-12-16' } });
    });
});
