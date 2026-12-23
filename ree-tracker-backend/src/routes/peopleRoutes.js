// Learners' profile cards (services/people.js).
const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const { requireAdmin } = require('../middlewares/roleMiddleware');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const { profileCard } = require('../services/people');

const router = express.Router();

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
        logger.info('profile words cleared', { by: req.user.id, learner: req.params.id });
        return res.status(200).json({ success: true });
    } catch (error) {
        logger.error('clearing profile words failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t clear it. Try again.' });
    }
});

module.exports = router;
