// src/services/people.js
//
// Learners as other learners see them (docs: 2026-12-23-profiles-design.md). What they wear in
// a list or a battle room is services/looks.js. `avatar` is an id the app draws (@ree/shared/profile).
'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const dashboardCache = require('./dashboardCache');
const { fallbackDisplayName } = require('@ree/shared');
const { badgesNeeded } = require('@ree/shared/rewards');
const { BADGES, GIVEN } = require('./badges');
const { forgetLook } = require('./looks');

/** What a learner still wears once some badges are gone: the change, for a User update. `isGone` takes a badge's id. */
function withoutBadges(user, isGone) {
    const off = ['avatar', 'frame', 'banner', 'title'].filter((k) => user[k] && badgesNeeded({ [k]: user[k] }).some((n) => isGone(n.badge)));
    return { ...Object.fromEntries(off.map((k) => [k, null])), shownBadges: (user.shownBadges ?? []).filter((id) => !isGone(id)) };
}

/** Whether the learner holds every badge asked for, [{ badge, level }]. */
async function hasEarned(userId, needed) {
    if (needed.length === 0) return true;
    const held = await prisma.userBadge.findMany({ where: { userId }, select: { badge: true, level: true } });
    return needed.every((n) => held.some((h) => h.badge === n.badge && h.level >= n.level));
}

/**
 * The card anyone signed in can open, or null. Never the email, the sign-in photo or the exam's
 * day, and only the badges they put on display: one can say how a mock went.
 */
async function profileCard(id) {
    const [u, place, held] = await Promise.all([
        prisma.user.findUnique({ where: { id }, select: { id: true, displayName: true, avatar: true, bio: true, school: true, examDate: true, showExam: true, frame: true, banner: true, title: true, shownBadges: true } }),
        prisma.leaderboardEntry.findUnique({ where: { userId: id }, select: { rank: true } }),
        prisma.userBadge.findMany({ where: { userId: id }, select: { badge: true, level: true } }),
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
        frame: u.frame ?? null,
        banner: u.banner ?? null,
        title: u.title ?? null,
        badges: (u.shownBadges ?? []).flatMap((badge) => {
            const about = BADGES.find((b) => b.id === badge);
            const level = Math.max(0, ...held.filter((h) => h.badge === badge).map((h) => h.level));
            return about && level > 0 ? [{ id: badge, name: about.name, level, single: !!about.single }] : [];
        }),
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
    forgetLook(userId);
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
    forgetLook(userId);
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

/** The badges only a reviewer gives, and which this learner holds. */
async function givenBadges(userId) {
    const held = await prisma.userBadge.findMany({ where: { userId }, select: { badge: true } });
    return GIVEN.map(({ id, name, about }) => ({ id, name, about, held: held.some((h) => h.badge === id) }));
}

async function giveBadge(userId, badge) {
    const key = { userId, badge, level: 1 };
    await prisma.userBadge.upsert({ where: { userId_badge_level: key }, create: key, update: {} });
}

/** Taken back, with whatever it brought. */
async function takeBadge(userId, badge) {
    await prisma.userBadge.deleteMany({ where: { userId, badge } });
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { avatar: true, frame: true, banner: true, title: true, shownBadges: true } });
    if (user) await prisma.user.update({ where: { id: userId }, data: withoutBadges(user, (id) => id === badge) });
    forgetLook(userId);
}

module.exports = { withoutBadges, hasEarned, profileCard, photoBytes, choosePicture, removePhoto, profilesToCheck, givenBadges, giveBadge, takeBadge };
