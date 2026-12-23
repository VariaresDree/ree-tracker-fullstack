import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// The push before a battle night: sent by the hourly job (at five past), once
// per person per date, only to those who said "I'm in" on a device with alerts.

const prisma = require('../src/config/db');
const pushService = require('../src/services/pushService');
const { sendNightReminders } = require('../src/services/nightReminders');

const START = Date.parse('2026-12-27T21:00:00+08:00');
const MIN = 60_000;
const WEEK = 7 * 24 * 60 * MIN;
const NIGHT = { id: 'N1', startsAt: new Date(START), weekly: true, timeLimitSecs: 1800 };
const run = (minsBefore, from = START) => sendNightReminders({ now: new Date(from - minsBefore * MIN) });

let claimed;
let send;
beforeEach(() => {
    claimed = new Set();
    vi.spyOn(prisma.battleNight, 'findMany').mockResolvedValue([NIGHT]);
    vi.spyOn(prisma.battleNightSignup, 'findMany').mockResolvedValue([{ userId: 'ana' }, { userId: 'ben' }]);
    vi.spyOn(prisma.battleNightSignup, 'count').mockResolvedValue(6);
    vi.spyOn(prisma.battleNightSignup, 'updateMany').mockImplementation(async ({ where }) => {
        if (claimed.has(where.userId)) return { count: 0 };
        claimed.add(where.userId);
        return { count: 1 };
    });
    send = vi.spyOn(pushService, 'sendToUser').mockResolvedValue({ delivered: 1 });
});
afterEach(() => { vi.restoreAllMocks(); delete process.env.CRON_SECRET; });

describe('the reminder before a battle night', () => {
    it('says when, how many are going and when the lobby opens, and opens the night', async () => {
        expect(await run(55)).toEqual({ sent: 2 });
        expect(send).toHaveBeenCalledWith('ana', {
            title: 'Battle night at 9:00 PM',
            body: '6 going. The lobby opens at 8:50 PM.',
            data: { route: '/battle-night/N1' },
        });
        expect(prisma.battleNightSignup.findMany.mock.calls[0][0].where).toEqual({
            nightId: 'N1', forStart: new Date(START), remindedAt: null, user: { deviceTokens: { some: {} } },
        });
    });

    // A sleeping server can take a minute or more to answer the job.
    it.each([[0, 0], [0, 4], [4, 0]])('any start is caught once, with runs %i and %i minutes late', async (even, odd) => {
        for (let offset = 0; offset < 60; offset += 1) {
            claimed.clear();
            send.mockClear();
            for (let n = 0; n < 5; n += 1) await run(180 + offset - n * 60 - (n % 2 ? odd : even));
            expect(send, `start ${offset} min past a run`).toHaveBeenCalledTimes(2);
        }
    });

    it('a second run in the same hour sends nothing again', async () => {
        await run(55);
        expect(await run(50)).toEqual({ sent: 0 });
        expect(send).toHaveBeenCalledTimes(2);
    });

    it('goes by this week’s date, and leaves a finished one-off night alone', async () => {
        await run(55, START + 3 * WEEK);
        expect(prisma.battleNightSignup.findMany.mock.calls[0][0].where.forStart).toEqual(new Date(START + 3 * WEEK));
        prisma.battleNight.findMany.mockResolvedValue([{ ...NIGHT, weekly: false }]);
        send.mockClear();
        expect(await run(55, START + WEEK)).toEqual({ sent: 0 });
        expect(send).not.toHaveBeenCalled();
    });

    it('one failed send doesn’t stop the others', async () => {
        send.mockRejectedValueOnce(new Error('down'));
        expect(await run(55)).toEqual({ sent: 1 });
    });
});

describe('POST /api/cron/reminders', () => {
    const post = () => {
        process.env.CRON_SECRET = 'a-long-random-secret-value';
        const app = express();
        app.use('/api/cron', require('../src/routes/cronRoutes'));
        return request(app).post('/api/cron/reminders').set('x-cron-secret', process.env.CRON_SECRET);
    };
    it('runs both, and a failure in the night’s doesn’t cost anyone the daily one', async () => {
        vi.spyOn(prisma.user, 'findMany').mockResolvedValue([]);
        expect((await post()).body).toMatchObject({ candidates: 0, nights: { sent: 0 } });
        prisma.battleNight.findMany.mockRejectedValue(new Error('down'));
        const res = await post();
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ candidates: 0, nights: null });
    });
});
