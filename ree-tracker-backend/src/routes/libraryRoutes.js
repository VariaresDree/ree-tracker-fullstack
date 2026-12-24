// The Library's front page (GET /api/user/library): services/librarySummary.
// Mounted under /api/user, so the service worker leaves it alone (check-sw-routes).
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const { librarySummary } = require('../services/librarySummary');
const logger = require('../utils/logger');

router.get('/library', authMiddleware, async (req, res) => {
    try {
        return res.status(200).json(await librarySummary(req.user.id));
    } catch (error) {
        logger.error('Library summary failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Could not load the Library.' });
    }
});

module.exports = router;
