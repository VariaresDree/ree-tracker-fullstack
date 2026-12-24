// Badges (services/badges.js), for Progress › Achievements. Mounted under /api/user.
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const { badgesFor, markSeen } = require('../services/badges');
const logger = require('../utils/logger');

router.get('/badges', authMiddleware, async (req, res) => {
    try {
        return res.status(200).json(await badgesFor(req.user.id));
    } catch (error) {
        logger.error('Badges read failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Could not load your badges.' });
    }
});

// The New marks have been on screen.
router.post('/badges/seen', authMiddleware, async (req, res) => {
    try {
        await markSeen(req.user.id);
        return res.status(204).end();
    } catch (error) {
        logger.error('Badges seen failed', { error: error.message });
        return res.status(500).json({ error: 'Could not save that.' });
    }
});

module.exports = router;
