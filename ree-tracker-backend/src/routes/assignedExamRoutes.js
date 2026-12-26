// Exams › Assigned: the exams the admin has published, and one's questions to
// take it. A sitting is recorded like any mock (telemetry, then finalize,
// which tags it with the exam: services/examHistory.js).
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const assignedExams = require('../services/assignedExams');
const logger = require('../utils/logger');

router.use(authMiddleware);

const handle = (what, fn) => async (req, res) => {
    try {
        return await fn(req, res);
    } catch (error) {
        if (error instanceof assignedExams.AssignedExamError) return res.status(error.status).json({ error: error.message });
        logger.error(`Assigned exam ${what} failed`, { error: error.message });
        return res.status(500).json({ error: `Couldn't ${what}. Try again.` });
    }
};

// The published sets, with the sections and syllabus topics the list places them by.
router.get('/', handle('load the exams', async (req, res) => {
    const [items, context, seenAt] = await Promise.all([
        assignedExams.listForLearner(req.user.id), assignedExams.listContext(), assignedExams.seenAtFor(req.user.id),
    ]);
    return res.status(200).json({ items, seenAt, ...context });
}));

// The learner has opened the list: stamp it, and say what the time was before.
router.post('/seen', handle('mark the exams seen', async (req, res) => (
    res.status(200).json(await assignedExams.markSeen(req.user.id))
)));

// ?from=1&to=50: one part of a long set. ?left=100: the next hundred not answered yet.
const itemNo = (v) => (/^[1-9]\d{0,3}$/.test(v) ? Number(v) : null);
router.get('/:id/questions', handle('open that exam', async (req, res) => (
    res.status(200).json(await assignedExams.questionsForLearner(req.params.id, req.user.id, { from: itemNo(req.query.from), to: itemNo(req.query.to), left: itemNo(req.query.left) }))
)));

module.exports = router;
