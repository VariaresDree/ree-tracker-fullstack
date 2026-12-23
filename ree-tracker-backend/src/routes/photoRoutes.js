// Learners' photos. The app asks for /photos/<id>.jpg on its own address and
// vercel.json passes that here. A picture tag can't send a sign-in, so the id is
// the key: 128 random bits. Kept by the browser that asked, for a day; never by
// a shared cache, so a removed one stops being served at once.
const express = require('express');
const { photoBytes } = require('../services/people');
const logger = require('../utils/logger');

const router = express.Router();
const DAY = 24 * 60 * 60;

router.get('/:file', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
        const id = /^([0-9a-f]{32})\.jpg$/.exec(req.params.file)?.[1];
        const bytes = id && await photoBytes(id);
        if (!bytes) return res.status(404).json({ error: 'Photo not found.' });
        res.set({ 'Cache-Control': `private, max-age=${DAY}`, 'Content-Type': 'image/jpeg' });
        return res.status(200).send(bytes);
    } catch (error) {
        logger.error('photo load failed', { error: error.message });
        return res.status(500).json({ error: 'Couldn’t load that photo.' });
    }
});

module.exports = router;
