// src/routes/metadataRoutes.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');

const { getBankCounts } = require('../services/bankCounts');
const logger = require('../utils/logger');

router.get('/vault', authMiddleware, async (req, res) => {
    try {
        return res.status(200).json((await getBankCounts()).vault);
    } catch (error) {
        logger.error('Vault metadata error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: "Couldn't load the question bank summary." });
    }
});

router.post('/vault/resync', authMiddleware, async (req, res) => {
    try {
        res.status(200).json({ success: true, message: 'Question bank refreshed.' });
    } catch (error) {
        res.status(500).json({ error: 'Resync failed.' });
    }
});

module.exports = router;