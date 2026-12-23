// src/services/people.js
//
// Learners as other learners see them (docs: 2026-12-23-profiles-design.md).
// Each one's picture is kept in memory, so a list or a battle room costs at
// most one query and a change shows at once. One server runs, so this copy is
// the only one. `avatar` is an id the app draws (@ree/shared/profile).
'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const dashboardCache = require('./dashboardCache');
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

/**
 * A photo's bytes, or null. Read each time, not kept in memory: they are small, a
 * browser holds one for a day, and a kept copy could outlive its removal.
 */
async function photoBytes(id) {
    const row = await prisma.profilePhoto.findUnique({ where: { id }, select: { bytes: true } });
    return row && Buffer.from(row.bytes);
}

/** The learner's own choice of picture. A photo it replaces is deleted, not hidden. */
async function choosePicture(userId, avatar, { photo = null, data = {} } = {}) {
    const user = await prisma.$transaction(async (db) => {
        await db.profilePhoto.deleteMany({ where: { userId } });
        if (photo) await db.profilePhoto.create({ data: { id: photo.id, userId, bytes: photo.bytes } });
        return db.user.update({ where: { id: userId }, data: { ...data, avatar, photoRemovedAt: null } });
    });
    noteAvatar(userId, avatar);
    dashboardCache.invalidate(userId); // it carries the picture too
    return user;
}

/**
 * An admin takes down the photo they saw: the plain initial is back and the
 * learner is told. False when the learner has changed it since.
 */
async function removePhoto(userId, photoId) {
    const removed = await prisma.$transaction(async (db) => {
        const { count } = await db.profilePhoto.deleteMany({ where: { userId, id: photoId } });
        if (count === 0) return false;
        await db.user.updateMany({ where: { id: userId, avatar: `photo:${photoId}` }, data: { avatar: null, photoRemovedAt: new Date() } });
        await db.profileReport.deleteMany({ where: { aboutId: userId, about: 'picture' } });
        return true;
    });
    avatars.delete(userId); // asked for again: a new pick may be landing now
    dashboardCache.invalidate(userId);
    return removed;
}

const MAX_LISTED = 200;

/** For the admin: reported profiles first, then posted photos, newest first. Counts of reports, never who sent them. */
async function profilesToCheck() {
    const rows = await prisma.user.findMany({
        where: { OR: [{ photo: { isNot: null } }, { reportsAbout: { some: {} } }] },
        select: {
            id: true, displayName: true, avatar: true, bio: true, school: true,
            photo: { select: { createdAt: true } }, reportsAbout: { select: { about: true } },
        },
    });
    return rows
        .map((u) => {
            const reports = {};
            for (const r of u.reportsAbout) reports[r.about] = (reports[r.about] || 0) + 1;
            return {
                uid: u.id, displayName: u.displayName || fallbackDisplayName(u.id), avatar: u.avatar ?? null, bio: u.bio ?? null, school: u.school ?? null,
                postedAt: u.photo?.createdAt ?? null, reports, count: u.reportsAbout.length,
            };
        })
        .sort((a, b) => b.count - a.count || new Date(b.postedAt || 0) - new Date(a.postedAt || 0))
        .slice(0, MAX_LISTED);
}

module.exports = {
    avatarOf, avatarsFor, noteAvatar, profileCard, photoBytes, choosePicture, removePhoto, profilesToCheck,
    _reset: () => avatars.clear(),
};
