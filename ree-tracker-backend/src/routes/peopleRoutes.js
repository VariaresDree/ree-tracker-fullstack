// Learners' profile cards (services/people.js).
const express = require('express');
const { z } = require('zod');
const authMiddleware = require('../middlewares/authMiddleware');
const { requireAdmin } = require('../middlewares/roleMiddleware');
const { validate } = require('../middlewares/validate');
const { MAX_PHOTO_BYTES, readPhoto } = require('../utils/photos');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const { profileCard, choosePicture, removePhoto, profilesToCheck, givenBadges, giveBadge, takeBadge } = require('../services/people');
const { GIVEN } = require('../services/badges');

const router = express.Router();

// The learner's own photo. It shows at once, with no approval (the owner's rule).
router.post('/me/photo', authMiddleware, validate(z.object({ data: z.string().min(1).max(MAX_PHOTO_BYTES * 1.4) })), async (req, res) => {
    try {
        const photo = readPhoto(req.body.data);
        if (!photo) return res.status(400).json({ error: 'That photo couldn’t be used. Try another.' });
        const avatar = `photo:${photo.id}`;
        await choosePicture(req.user.id, avatar, { photo });
        return res.status(201).json({ avatar });
    } catch (error) {
        logger.error('photo save failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t save your photo. Try again.' });
    }
});

// Admin › Learners › Profiles: posted photos and reported profiles.
router.get('/photos', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json({ items: await profilesToCheck() });
    } catch (error) {
        logger.error('profiles list failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t load the profiles.' });
    }
});

router.get('/:id', authMiddleware, async (req, res) => {
    try {
        const card = await profileCard(req.params.id);
        if (!card) return res.status(404).json({ error: 'No learner found.' });
        return res.status(200).json(card);
    } catch (error) {
        logger.error('profile card failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t load this profile. Try again.' });
    }
});

// An admin takes a bio and school down.
router.delete('/:id/words', authMiddleware, requireAdmin, async (req, res) => {
    try {
        await prisma.user.updateMany({ where: { id: req.params.id }, data: { bio: null, school: null } });
        await prisma.profileReport.deleteMany({ where: { aboutId: req.params.id, about: 'words' } });
        logger.info('profile words cleared', { by: req.user.id, learner: req.params.id });
        return res.status(200).json({ success: true });
    } catch (error) {
        logger.error('clearing profile words failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t clear it. Try again.' });
    }
});

router.delete('/:id/photo/:photoId', authMiddleware, requireAdmin, async (req, res) => {
    try {
        if (!(await removePhoto(req.params.id, req.params.photoId))) return res.status(409).json({ error: 'They have changed their picture since. Open this page again to see it.' });
        logger.info('profile photo removed', { by: req.user.id, learner: req.params.id });
        return res.status(200).json({ success: true });
    } catch (error) {
        logger.error('removing a photo failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t remove it. Try again.' });
    }
});

// The badges only a reviewer gives: which this learner holds, give one, take one back.
const givenBadge = z.object({ badge: z.enum(GIVEN.map((b) => b.id)) });
router.get('/:id/badges', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json({ items: await givenBadges(req.params.id) });
    } catch (error) {
        logger.error('given badges read failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t load the badges.' });
    }
});
router.post('/:id/badges', authMiddleware, requireAdmin, validate(givenBadge), async (req, res) => {
    try {
        await giveBadge(req.params.id, req.body.badge);
        logger.info('badge given', { by: req.user.id, learner: req.params.id, badge: req.body.badge });
        return res.status(201).json({ success: true });
    } catch (error) {
        if (error.code === 'P2003') return res.status(404).json({ error: 'No learner found.' });
        logger.error('giving a badge failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t give it. Try again.' });
    }
});
router.delete('/:id/badges/:badge', authMiddleware, requireAdmin, async (req, res) => {
    if (!givenBadge.safeParse(req.params).success) return res.status(400).json({ error: 'Only a badge you gave can be taken back.' });
    try {
        await takeBadge(req.params.id, req.params.badge);
        logger.info('badge taken back', { by: req.user.id, learner: req.params.id, badge: req.params.badge });
        return res.status(200).json({ success: true });
    } catch (error) {
        logger.error('taking a badge back failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t take it back. Try again.' });
    }
});

// Nothing wrong with it: the reports are settled.
router.delete('/:id/reports', authMiddleware, requireAdmin, async (req, res) => {
    try {
        await prisma.profileReport.deleteMany({ where: { aboutId: req.params.id } });
        return res.status(200).json({ success: true });
    } catch (error) {
        logger.error('settling profile reports failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t save that. Try again.' });
    }
});

router.post('/:id/report', authMiddleware, validate(z.object({ about: z.enum(['picture', 'name', 'words']) })), async (req, res) => {
    const key = { userId: req.user.id, aboutId: req.params.id };
    if (key.userId === key.aboutId) return res.status(400).json({ error: 'That’s your own profile.' });
    try {
        await prisma.profileReport.upsert({ where: { userId_aboutId: key }, create: { ...key, about: req.body.about }, update: { about: req.body.about } });
        return res.status(201).json({ success: true });
    } catch (error) {
        if (error.code === 'P2003') return res.status(404).json({ error: 'No learner found.' });
        logger.error('profile report failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t send your report. Try again.' });
    }
});

module.exports = router;
