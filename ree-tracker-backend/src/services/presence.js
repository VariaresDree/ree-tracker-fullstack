// src/services/presence.js
//
// "Online now" and "active today" dots for the Rankings page. The auth
// middleware stamps User.lastSeenAt (noteSeen); the lists ask presenceFor.
// Privacy: a learner with showPresence = false never shows and is never
// counted, and only the words 'online' | 'today' leave this module, never a
// time.

'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const { manilaDateOf } = require('@ree/shared');

// Under the client's 60 s heartbeat, so each beat writes and a learner who is
// still here never drifts past the 2-minute "online" edge between writes.
const WRITE_EVERY_MS = 45_000;
const ONLINE_MS = 2 * 60_000;
const MAX_TRACKED = 5000;

const lastWrite = new Map(); // userId → ms of our last write (oldest first)

const asMs = (now) => (now instanceof Date ? now.getTime() : now ?? Date.now());

/** Stamps lastSeenAt, at most once every 45 s per learner. Fire-and-forget. */
function noteSeen(userId, now = Date.now()) {
    if (!userId) return;
    const ms = asMs(now);
    const was = lastWrite.get(userId);
    if (was !== undefined && ms - was < WRITE_EVERY_MS) return;
    lastWrite.delete(userId);
    lastWrite.set(userId, ms);
    if (lastWrite.size > MAX_TRACKED) lastWrite.delete(lastWrite.keys().next().value);
    Promise.resolve()
        .then(() => prisma.user.updateMany({ where: { id: userId }, data: { lastSeenAt: new Date(ms) } }))
        .catch((err) => logger.warn('presence write failed', { error: err.message }));
}

/** Map<userId, 'online' | 'today' | null>, for opted-in learners only. Two reads. */
async function presenceFor(userIds, now = new Date()) {
    const ids = [...new Set(userIds)];
    const out = new Map(ids.map((id) => [id, null]));
    if (ids.length === 0) return out;
    const ms = asMs(now);
    const [users, logs] = await Promise.all([
        prisma.user.findMany({ where: { id: { in: ids }, showPresence: true }, select: { id: true, lastSeenAt: true } }),
        prisma.activityLog.findMany({ where: { date: manilaDateOf(new Date(ms)), userId: { in: ids } }, select: { userId: true } }),
    ]);
    const studied = new Set(logs.map((l) => l.userId));
    for (const u of users) {
        if (u.lastSeenAt && ms - new Date(u.lastSeenAt).getTime() <= ONLINE_MS) out.set(u.id, 'online');
        else if (studied.has(u.id)) out.set(u.id, 'today');
    }
    return out;
}

/** { online, today }: opted-in learners seen in the last 2 minutes / with a study day today. */
async function presenceCounts(now = new Date()) {
    const ms = asMs(now);
    const [online, today] = await Promise.all([
        prisma.user.count({ where: { showPresence: true, lastSeenAt: { gte: new Date(ms - ONLINE_MS) } } }),
        prisma.user.count({ where: { showPresence: true, activityLogs: { some: { date: manilaDateOf(new Date(ms)) } } } }),
    ]);
    return { online, today };
}

module.exports = {
    noteSeen, presenceFor, presenceCounts,
    _reset: () => lastWrite.clear(),
    _size: () => lastWrite.size,
};
