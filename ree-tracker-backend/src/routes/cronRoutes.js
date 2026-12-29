// Scheduled jobs, called by Supabase pg_cron (docs/ops/scheduled-jobs.sql) and,
// as a backup, GitHub Actions (.github/workflows/reminders.yml) rather than a
// user. Not behind authMiddleware: protected by a shared secret in the
// `x-cron-secret` header, compared in constant time against CRON_SECRET.
// Without CRON_SECRET set the route answers 503 and does nothing. Each run is
// recorded for Admin › App health (services/jobRuns.js).
const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const { sendDueReminders } = require('../services/reminderService');
const { sendNightReminders } = require('../services/nightReminders');
const { runAutoTag } = require('../services/subtopicAutoTag');
const { JOB: ANSWER_CHECK, runAnswerCheck } = require('../services/answerCheck');
const { withJobRun } = require('../services/jobRuns');
const logger = require('../utils/logger');

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();

function cronSecret(req, res, next) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return res.status(503).json({ error: 'Scheduled jobs are not configured.' });
    const given = req.get('x-cron-secret') || '';
    // Hashed first, so the comparison is constant-time whatever the lengths.
    if (!crypto.timingSafeEqual(digest(given), digest(secret))) return res.status(401).json({ error: 'Not allowed.' });
    return next();
}

// POST /api/cron/reminders — this hour's scheduled reminders (services/reminderService.js),
// and the ones before a battle night (services/nightReminders.js).
router.post('/reminders', cronSecret, async (req, res) => {
    try {
        res.status(200).json(await withJobRun('reminders', async () => {
            const nights = await sendNightReminders().catch((error) => {
                logger.error('Battle night reminders failed', { error: error.message });
                return null;
            });
            return { ...await sendDueReminders(), nights };
        }));
    } catch (error) {
        logger.error('Reminders run failed', { error: error.message });
        res.status(500).json({ error: 'Reminders run failed.' });
    }
});

// POST /api/cron/subtopic-tags — a few batches of subtopic tagging
// (services/subtopicAutoTag.js), when the admin switched it on. It answers at
// once and runs after: the AI calls take longer than the caller waits. A run the
// AI cut short counts as failed only when it got nothing done; Admin's front page
// said "failed" of one that had checked 24 questions. One skipped doesn't count.
// The answer check (services/answerCheck.js) goes after it on the same call, one
// after the other: both ask the free AI, and the schedule needs no second job.
const didSome = (out) => !out?.stopped || out.batches > 0 || out.asked > 0;
router.post('/subtopic-tags', cronSecret, (req, res) => {
    withJobRun('subtopic-tags', () => runAutoTag(), didSome)
        .catch((error) => logger.error('Subtopic auto-tag failed', { error: error.message }))
        .then(() => withJobRun(ANSWER_CHECK, () => runAnswerCheck(), didSome))
        .catch((error) => logger.error('Answer check failed', { error: error.message }));
    res.status(202).json({ started: true });
});

module.exports = router;
module.exports.cronSecret = cronSecret;
