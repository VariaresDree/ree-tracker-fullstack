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

// Photos in memory, most lately asked for last: about 12 kB each.
const MAX_PHOTOS = 300;
const photos = new Map(); // photo id -> Buffer

/** A photo's bytes, or null. One that isn't there is asked for again next time. */
async function photoBytes(id) {
    const kept = photos.get(id);
    if (kept) {
        photos.delete(id);
        photos.set(id, kept);
        return kept;
    }
    const row = await prisma.profilePhoto.findUnique({ where: { id }, select: { bytes: true } });
    if (!row) return null;
    const bytes = Buffer.from(row.bytes);
    if (photos.size >= MAX_PHOTOS) photos.delete(photos.keys().next().value);
    photos.set(id, bytes);
    return bytes;
}

// After any change of picture: lists, the dashboard and the photo store follow.
function pictureChanged(userId, avatar) {
    const old = avatarOf(userId);
    if (old?.startsWith('photo:') && old !== avatar) photos.delete(old.slice(6));
    noteAvatar(userId, avatar);
    dashboardCache.invalidate(userId);
}

/** The learner's own choice of picture. A photo it replaces is deleted, not hidden. */
async function choosePicture(userId, avatar, { photo = null, data = {} } = {}) {
    const user = await prisma.$transaction(async (db) => {
        await db.profilePhoto.deleteMany({ where: { userId } });
        if (photo) await db.profilePhoto.create({ data: { id: photo.id, userId, bytes: photo.bytes } });
        return db.user.update({ where: { id: userId }, data: { ...data, avatar, photoRemovedAt: null } });
    });
    pictureChanged(userId, avatar);
    return user;
}

/** An admin takes a photo down: the plain initial is back and the learner is told. */
async function removePhoto(userId) {
    await prisma.$transaction(async (db) => {
        await db.profilePhoto.deleteMany({ where: { userId } });
        await db.user.updateMany({ where: { id: userId, avatar: { startsWith: 'photo:' } }, data: { avatar: null, photoRemovedAt: new Date() } });
        await db.profileReport.deleteMany({ where: { aboutId: userId } });
    });
    // What memory holds may predate a new pick; ask again rather than guess.
    const old = avatarOf(userId);
    if (!old || old.startsWith('photo:')) pictureChanged(userId, null);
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
    _reset: () => { avatars.clear(); photos.clear(); },
};
