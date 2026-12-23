// src/services/people.js
//
// Learners as other learners see them (docs: 2026-12-23-profiles-design.md).
// Each one's picture is kept in memory, so a list or a battle room costs at
// most one query and a change shows at once. One server runs, so this copy is
// the only one. `avatar` is an id the app draws (@ree/shared/profile).
'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const { fallbackDisplayName } = require('@ree/shared');

const MAX_KEPT = 5000;
const avatars = new Map(); // userId -> avatar or null

const avatarOf = (id) => avatars.get(id) ?? null;

function noteAvatar(id, avatar) {
    if (avatars.size >= MAX_KEPT && !avatars.has(id)) avatars.clear();
    avatars.set(id, avatar ?? null);
}

/** Each id's picture, null for the plain initial. A failed read leaves initials, never a broken list. */
async function avatarsFor(ids) {
    const missing = [...new Set(ids)].filter((id) => id && !avatars.has(id));
    if (missing.length > 0) {
        try {
            const rows = await prisma.user.findMany({ where: { id: { in: missing } }, select: { id: true, avatar: true } });
            const found = new Map(rows.map((r) => [r.id, r.avatar]));
            // A save during the read is newer than what the read found.
            for (const id of missing) if (!avatars.has(id)) noteAvatar(id, found.get(id));
        } catch (err) {
            logger.warn('pictures read failed; showing initials', { error: err.message });
        }
    }
    return new Map(ids.map((id) => [id, avatarOf(id)]));
}

/** The card anyone signed in can open, or null. Never the email, the sign-in photo or the exam's day. */
async function profileCard(id) {
    const [u, place] = await Promise.all([
        prisma.user.findUnique({ where: { id }, select: { id: true, displayName: true, avatar: true, bio: true, school: true, examDate: true, showExam: true } }),
        prisma.leaderboardEntry.findUnique({ where: { userId: id }, select: { rank: true } }),
    ]);
    if (!u) return null;
    return {
        uid: u.id,
        displayName: u.displayName || fallbackDisplayName(u.id),
        avatar: u.avatar ?? null,
        bio: u.bio ?? null,
        school: u.school ?? null,
        examMonth: u.showExam && u.examDate ? u.examDate.slice(0, 7) : null,
        rank: place?.rank ?? null,
    };
}

module.exports = { avatarOf, avatarsFor, noteAvatar, profileCard, _reset: () => avatars.clear() };
