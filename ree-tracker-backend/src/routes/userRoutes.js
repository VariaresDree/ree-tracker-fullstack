const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const { validate } = require('../middlewares/validate');
const { profileUpdateSchema, settingsUpdateSchema, deviceTokenSchema } = require('../schemas/userSchemas');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const dashboardCache = require('../services/dashboardCache');
const { fallbackDisplayName } = require('@ree/shared');
const { badgesNeeded } = require('@ree/shared/rewards');
const { choosePicture, hasEarned } = require('../services/people');
const { forgetLook } = require('../services/looks');

const emailPrefix = (email) => (email && email.includes('@') ? email.split('@')[0] : null);

// The caller's account fields, not the raw User row. The row also carries
// globalStreak, which only an answer rewrites, so it can still show a run that
// broke days ago (the dashboard route judges it with effectiveStreak), plus the
// legacy JSON blobs and rating columns. No client reads any of them from here.
const profileView = (u) => ({
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    photoURL: u.photoURL,
    avatar: u.avatar ?? null,
    bio: u.bio ?? null,
    school: u.school ?? null,
    showExam: !!u.showExam,
    frame: u.frame ?? null,
    banner: u.banner ?? null,
    title: u.title ?? null,
    shownBadges: u.shownBadges ?? [],
    photoRemovedAt: u.photoRemovedAt ?? null,
    role: u.role,
    examDate: u.examDate,
    dailyTarget: u.dailyTarget,
    showPresence: u.showPresence,
    createdAt: u.createdAt,
    lastActive: u.lastActive,
});

router.get('/profile', authMiddleware, async (req, res) => {
    try {
        const { id, email, name, picture } = req.user;
        const fallbackName = name || emailPrefix(email) || fallbackDisplayName(id);

        const user = await prisma.user.upsert({
            where: { id },
            update: {
                lastActive: new Date(),
                ...(email ? { email } : {}),
                ...(picture ? { photoURL: picture } : {}),
                // Only set displayName on first-touch if missing — don't overwrite user edits
            },
            create: {
                id,
                email: email || null,
                displayName: fallbackName,
                photoURL: picture || null,
                role: 'USER',
            },
        });

        // If existing row has no displayName, backfill once
        if (!user.displayName) {
            const updated = await prisma.user.update({
                where: { id },
                data: { displayName: fallbackName },
            });
            return res.status(200).json({ success: true, user: profileView(updated) });
        }

        res.status(200).json({ success: true, user: profileView(user) });
    } catch (error) {
        logger.error('User profile sync error', { error: error.message, stack: error.stack });
        res.status(500).json({ error: 'Profile sync failed' });
    }
});

router.put('/profile', authMiddleware, validate(profileUpdateSchema), async (req, res) => {
    try {
        const { avatar, ...rest } = req.body;
        const data = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
        if (!(await hasEarned(req.user.id, badgesNeeded(req.body)))) return res.status(403).json({ error: 'You haven’t earned that yet.' });
        const user = avatar === undefined
            ? await prisma.user.update({ where: { id: req.user.id }, data })
            : await choosePicture(req.user.id, avatar, { data });
        forgetLook(req.user.id);
        res.status(200).json({ success: true, user: profileView(user) });
    } catch (error) {
        logger.error('User profile update error', { error: error.message });
        res.status(500).json({ error: 'Profile update failed.' });
    }
});

// Account deletion — purge the CALLER's Postgres record (self only; the id
// comes from the verified token, never the body). Every dependent table
// cascades via the schema's onDelete: Cascade relations. The client calls
// this right before deleting the Firebase Auth identity; previously no such
// route existed, so "Delete account" left the whole server record orphaned.
//
// Five tables hold a user id with no foreign key, so no cascade reaches them. Their
// rows go first, in one transaction with the user. A battle they hosted stays, because
// it's other players' history too, but its host is no longer them. So does a battle night they set.
const DELETED_HOST = 'deleted-account';
router.delete('/profile', authMiddleware, async (req, res) => {
    const userId = req.user.id;
    try {
        await prisma.$transaction([
            prisma.questionFlag.deleteMany({ where: { userId } }),
            prisma.idempotencyRecord.deleteMany({ where: { userId } }),
            prisma.leaderboardEntry.deleteMany({ where: { userId } }),
            prisma.battle.updateMany({ where: { hostId: userId }, data: { hostId: DELETED_HOST } }),
            prisma.battleNight.updateMany({ where: { createdById: userId }, data: { createdById: DELETED_HOST } }),
            prisma.user.deleteMany({ where: { id: userId } }),
        ]);
        return res.status(200).json({ success: true });
    } catch (error) {
        logger.error('Account deletion failed', { error: error.message, uid: req.user.id });
        return res.status(500).json({ error: 'Account deletion failed.' });
    }
});

router.put('/settings', authMiddleware, validate(settingsUpdateSchema), async (req, res) => {
    try {
        const { examDate, dailyTarget, tourDone, showPresence } = req.body;
        const data = {};
        if (examDate !== undefined) data.examDate = examDate;
        if (dailyTarget !== undefined) data.dailyTarget = dailyTarget;
        if (tourDone !== undefined) data.tourDoneAt = tourDone ? new Date() : null;
        if (showPresence !== undefined) data.showPresence = showPresence;
        await prisma.user.update({ where: { id: req.user.id }, data, select: { id: true } });
        // The dashboard carries these back, and its 30 s cache would undo a
        // change made a moment ago (a skipped Getting started card came back).
        dashboardCache.invalidate(req.user.id);
        res.status(200).json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Settings update failed.' });
    }
});

// FCM device tokens (Phase 4.2) — registered by the Capacitor native app.
// Upsert-by-token: re-registration by a DIFFERENT user reassigns the token
// (the device changed hands), so a stale owner never receives another user's
// notifications.
router.post('/device-token', authMiddleware, validate(deviceTokenSchema), async (req, res) => {
    try {
        const { token, platform } = req.body;
        await prisma.deviceToken.upsert({
            where: { token },
            update: { userId: req.user.id, platform },
            create: { userId: req.user.id, token, platform },
        });
        res.status(200).json({ success: true });
    } catch (error) {
        logger.error('device-token register failed', { error: error.message });
        res.status(500).json({ error: 'Device token registration failed.' });
    }
});

// Logout hook: only the token's current owner may release it.
router.delete('/device-token', authMiddleware, validate(deviceTokenSchema), async (req, res) => {
    try {
        const { token } = req.body;
        await prisma.deviceToken.deleteMany({ where: { token, userId: req.user.id } });
        res.status(200).json({ success: true });
    } catch (error) {
        logger.error('device-token unregister failed', { error: error.message });
        res.status(500).json({ error: 'Device token removal failed.' });
    }
});

module.exports = router;
