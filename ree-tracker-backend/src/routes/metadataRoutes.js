// src/routes/metadataRoutes.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');

const { requireAdmin } = require('../middlewares/roleMiddleware');
const { getBankCounts } = require('../services/bankCounts');
const questionBankCache = require('../services/questionBankCache');
const logger = require('../utils/logger');

router.get('/vault', authMiddleware, async (req, res) => {
    try {
        return res.status(200).json((await getBankCounts()).vault);
    } catch (error) {
        logger.error('Vault metadata error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: "Couldn't load the question bank summary." });
    }
});

// "Refresh counts" on the admin's Question bank page. Every edit in the app
// clears the counts already; this is for a change made straight in the database.
// The new numbers come back in the reply: a GET could be answered by the app's
// offline cache on a slow connection, with the old ones.
router.post('/vault/resync', authMiddleware, requireAdmin, async (req, res) => {
    questionBankCache.invalidateAll();
    try {
        const { vault, stats } = await getBankCounts();
        return res.status(200).json({ success: true, message: 'Question bank refreshed.', vault, stats });
    } catch (error) {
        logger.error('Question counts refresh error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: "Couldn't refresh the question counts. Try again." });
    }
});

module.exports = router;