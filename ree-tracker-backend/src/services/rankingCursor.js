// src/services/rankingCursor.js
//
// What the paged ranking routes share (/api/leaderboard/paginated and
// /api/rankings/overall): the cursor, the "start again" reply, and the
// snapshot's freshness.

'use strict';

const prisma = require('../config/db');
const { refreshLeaderboard, noteLeaderboardDemand } = require('./leaderboardService');

// The cursor is opaque to the client, which only echoes nextCursor back.
//   snapshot path: "<snapshotAt ms>:<last rank>"  (bound to ONE snapshot)
//   live fallback: "live:<offset>"
function parseCursor(raw) {
    if (raw === undefined || raw === '') return { kind: 'none' };
    if (typeof raw !== 'string') return { kind: 'bad' };
    const live = /^live:(\d{1,9})$/.exec(raw);
    if (live) return { kind: 'live', offset: Number(live[1]) };
    const snap = /^(\d{1,16}):(\d{1,9})$/.exec(raw);
    if (snap) return { kind: 'snap', at: Number(snap[1]), rank: Number(snap[2]) };
    return { kind: 'bad' };
}

// The snapshot was rebuilt (or the cursor is unreadable) since the client got
// its cursor: it must restart from the top rather than glue two snapshots.
const respondStale = (res) => res.status(200).json({ success: true, stale: true, items: [], me: null, nextCursor: null });

// One newest row tells us whether the whole snapshot is fresh (all rows share
// a snapshotAt). Returns null when the table is empty.
async function snapshotFreshness() {
    const newest = await prisma.leaderboardEntry.findFirst({
        orderBy: { snapshotAt: 'desc' },
        select: { snapshotAt: true },
    });
    return newest?.snapshotAt ?? null;
}

// Stale/empty snapshot → serve a live path once and kick a refresh.
// refreshLeaderboard is single-flight, so N concurrent stale requests share one
// rebuild instead of launching N of them.
function kickRefresh() {
    noteLeaderboardDemand();
    refreshLeaderboard().catch(() => {});
}

module.exports = { parseCursor, respondStale, snapshotFreshness, kickRefresh };
