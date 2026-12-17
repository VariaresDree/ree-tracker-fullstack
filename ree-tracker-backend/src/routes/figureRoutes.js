// Pictures in questions. The app asks for /figures/<file> on its own address;
// vercel.json passes that here and Vercel keeps the answer for a year.
const express = require('express');
const { z } = require('zod');
const router = express.Router();
const { parseFigurePath } = require('@ree/shared/figures');
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const { validate } = require('../middlewares/validate');
const { readFigure, MAX_FIGURE_BYTES } = require('../utils/figures');
const { saveFigures, getFigure } = require('../services/figures');
const logger = require('../utils/logger');

const YEAR = 365 * 24 * 60 * 60;

router.get('/:file', async (req, res) => {
    // A miss is never kept: the picture may be saved a moment later.
    res.set('Cache-Control', 'no-store');
    try {
        const named = parseFigurePath(`/figures/${req.params.file}`);
        const figure = named && await getFigure(named.id);
        if (!figure) return res.status(404).json({ error: 'Picture not found.' });
        // The id is the hash of the bytes, so this address never changes.
        res.set({ 'Cache-Control': `public, max-age=${YEAR}, immutable`, 'CDN-Cache-Control': `public, max-age=${YEAR}`, 'Content-Type': figure.mime });
        return res.status(200).send(Buffer.from(figure.bytes));
    } catch (error) {
        logger.error('Picture load failed', { error: error.message });
        return res.status(500).json({ error: "Couldn't load that picture." });
    }
});

// One picture from the question editor: { data: base64 or a data URL } → { path }.
router.post('/', authMiddleware, adminMiddleware, validate(z.object({ data: z.string().min(1).max(MAX_FIGURE_BYTES * 1.4) })), async (req, res) => {
    try {
        const figure = readFigure(req.body.data);
        if (figure.error) return res.status(400).json({ error: `That file ${figure.error}.` });
        await saveFigures([figure]);
        return res.status(201).json({ path: figure.path, width: figure.width, height: figure.height });
    } catch (error) {
        logger.error('Picture save failed', { error: error.message });
        return res.status(500).json({ error: "Couldn't save that picture." });
    }
});

module.exports = router;
