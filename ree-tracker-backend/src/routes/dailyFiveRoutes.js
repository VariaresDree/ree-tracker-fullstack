// Today's five (services/dailyFive.js). Under /api/user, so the service worker never caches it.
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const daily = require('../services/dailyFive');
const logger = require('../utils/logger');

const handle = (fn) => async (req, res) => {
    try {
        return res.status(200).json(await fn(req.user.id));
    } catch (error) {
        if (error instanceof daily.DailyFiveError) return res.status(error.status).json({ error: error.message });
        logger.error('daily five failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t load today’s five.' });
    }
};

router.get('/daily-five', authMiddleware, handle(async (id) => ({ five: await daily.today(id) })));
router.get('/daily-five/questions', authMiddleware, handle(async (id) => ({ questions: await daily.questions(id) })));

module.exports = router;
