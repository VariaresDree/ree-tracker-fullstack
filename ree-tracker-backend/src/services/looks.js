// src/services/looks.js
//
// What each learner wears in a list or a battle room: picture, frame, banner, title and their
// badges on display (`badge`, the first of them, is for apps from before 2026-12-25). Kept in memory, so a list reads only the learners it hasn't seen, and a change
// marks that learner's copy to be read again. A room that can't wait shows the old one. One server runs, so this copy is the only one.
// The ids are drawn by the app (@ree/shared/profile and rewards).
'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const { SHOWN_MAX } = require('@ree/shared/rewards');

const MAX_KEPT = 5000;
const PLAIN = Object.freeze({ avatar: null, frame: null, banner: null, title: null, badge: null, badges: Object.freeze([]) });
const looks = new Map(); // userId -> look
const stale = new Set(); // ids whose copy is to be read again
let changes = 0;

const lookOf = (id) => looks.get(id) ?? PLAIN;

/** Something they wear changed: ask again next time. */
function forgetLook(id) {
    stale.add(id);
    changes += 1;
}

function lookFrom(u) {
    const levelOf = (id) => Math.max(0, ...(u.badges ?? []).filter((b) => b.badge === id).map((b) => b.level));
    const badges = (u.shownBadges ?? []).slice(0, SHOWN_MAX).map((id) => ({ id, level: levelOf(id) })).filter((b) => b.level > 0);
    return { avatar: u.avatar ?? null, frame: u.frame ?? null, banner: u.banner ?? null, title: u.title ?? null, badge: badges[0] ?? null, badges };
}

/** Each id's look, plain when they wear nothing. A failed read leaves initials, never a broken list. */
async function looksFor(ids) {
    // Three tries: a change made during a read may be newer than what the read found.
    for (let tries = 0; tries < 3; tries += 1) {
        const missing = [...new Set(ids)].filter((id) => id && (!looks.has(id) || stale.has(id)));
        if (missing.length === 0) break;
        const before = changes;
        try {
            const rows = await prisma.user.findMany({
                where: { id: { in: missing } },
                select: { id: true, avatar: true, frame: true, banner: true, title: true, shownBadges: true, badges: { select: { badge: true, level: true } } },
            });
            if (changes !== before) continue;
            if (looks.size + missing.length > MAX_KEPT) { looks.clear(); stale.clear(); }
            const found = new Map(rows.map((u) => [u.id, lookFrom(u)]));
            for (const id of missing) { looks.set(id, found.get(id) ?? PLAIN); stale.delete(id); }
        } catch (err) {
            logger.warn('pictures read failed; showing initials', { error: err.message });
            break;
        }
    }
    return new Map(ids.map((id) => [id, lookOf(id)]));
}

module.exports = { lookOf, looksFor, forgetLook, _reset: () => { looks.clear(); stale.clear(); } };
