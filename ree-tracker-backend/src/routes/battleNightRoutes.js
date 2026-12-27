// Battle nights (services/battleNights.js), under /api/battles/nights. Any
// learner sees them, says "I'm in" and opens the lobby; an admin sets them.
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const { validate } = require('../middlewares/validate');
const { battleNightSchema, signupSchema } = require('../schemas/battleNightSchemas');
const nights = require('../services/battleNights');
const logger = require('../utils/logger');

/** The service's own refusals as they are; anything else is logged and a 500. */
const handle = (what, fn) => async (req, res) => {
    try {
        return await fn(req, res);
    } catch (error) {
        if (error instanceof nights.NightError) return res.status(error.status).json({ error: error.message });
        logger.error(`battle night ${what} failed`, { error: error.message });
        return res.status(500).json({ error: `Couldn’t ${what} the battle night.` });
    }
};
// The server's clock goes with every night, for the countdown.
const send = (res, night, status = 200) => res.status(status).json({ night, serverNow: Date.now() });

router.get('/', authMiddleware, handle('load', async (req, res) => (
    res.status(200).json({ items: await nights.listNights(req.user.id), serverNow: Date.now() })
)));

router.get('/:id', authMiddleware, handle('load', async (req, res) => send(res, await nights.getNight(req.params.id, req.user.id))));

// The last date's questions, with their keys: it is over. For whoever missed it.
router.get('/:id/last', authMiddleware, handle('open', async (req, res) => (
    res.status(200).json({ questions: await nights.lastQuestions(req.params.id, req.user.id) })
)));

router.post('/:id/signup', authMiddleware, validate(signupSchema), handle('update', async (req, res) => (
    send(res, await nights.signUp({ nightId: req.params.id, userId: req.user.id, going: req.body.going }))
)));

// Opens tonight's lobby: { battleId }, the same one for everyone. It names no
// player: joining is the battle socket's job.
router.post('/:id/enter', authMiddleware, handle('open', async (req, res) => (
    res.status(200).json({ battleId: await nights.enterNight(req.params.id) })
)));

router.post('/', authMiddleware, adminMiddleware, validate(battleNightSchema), handle('set', async (req, res) => (
    send(res, await nights.saveNight(null, req.body, req.user.id), 201)
)));

router.put('/:id', authMiddleware, adminMiddleware, validate(battleNightSchema), handle('change', async (req, res) => (
    send(res, await nights.saveNight(req.params.id, req.body, req.user.id))
)));

router.delete('/:id', authMiddleware, adminMiddleware, handle('remove', async (req, res) => {
    await nights.removeNight(req.params.id);
    return res.status(204).end();
}));

module.exports = router;
