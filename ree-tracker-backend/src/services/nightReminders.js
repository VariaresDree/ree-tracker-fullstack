// src/services/nightReminders.js
//
// The push before a battle night, to everyone who said "I'm in" on a device
// that gets alerts. Run by the hourly reminders job (routes/cronRoutes.js), so
// it comes 10 to 75 minutes before the start (@ree/shared/battleNights).

'use strict';

const prisma = require('../config/db');
const pushService = require('./pushService');
const logger = require('../utils/logger');
const { LOBBY_OPENS_MS, NIGHT_REMINDER_SOONEST_MS, NIGHT_REMINDER_LATEST_MS, nightStart } = require('@ree/shared/battleNights');

/** "9:00 PM", Manila. */
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }).replace(/\u202f/g, ' ');

/** Send the reminders due now: { sent }. */
async function sendNightReminders({ now = new Date() } = {}) {
    const at = now.getTime();
    let sent = 0;
    for (const night of await prisma.battleNight.findMany()) {
        const start = nightStart(night, at);
        const ahead = start === null ? -1 : start - at;
        if (ahead < NIGHT_REMINDER_SOONEST_MS || ahead >= NIGHT_REMINDER_LATEST_MS) continue;

        const date = { nightId: night.id, forStart: new Date(start) };
        const [people, going] = await Promise.all([
            prisma.battleNightSignup.findMany({ where: { ...date, remindedAt: null, user: { deviceTokens: { some: {} } } }, select: { userId: true } }),
            prisma.battleNightSignup.count({ where: date }),
        ]);
        const message = {
            title: `Battle night at ${clock(start)}`,
            body: `${going} going. The lobby opens at ${clock(start - LOBBY_OPENS_MS)}.`,
            data: { route: `/battle-night/${night.id}` },
        };
        for (const { userId } of people) {
            // Claimed before the send, so overlapping runs send it once.
            const { count } = await prisma.battleNightSignup.updateMany({ where: { ...date, userId, remindedAt: null }, data: { remindedAt: now } });
            if (count !== 1) continue;
            try {
                if ((await pushService.sendToUser(userId, message))?.delivered > 0) sent += 1;
            } catch (err) {
                logger.warn('battle night reminder failed', { userId, error: err.message });
            }
        }
    }
    return { sent };
}

module.exports = { sendNightReminders };
