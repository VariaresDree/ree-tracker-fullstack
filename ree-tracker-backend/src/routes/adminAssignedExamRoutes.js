// Admin › Assigned exams: put an exam together from the question bank, publish
// it for every learner, take it back to draft, delete it.
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const { validate } = require('../middlewares/validate');
const { assignedExamSchema, assignedExamStatusSchema, assignedExamBulkStatusSchema, assignedExamArrangeSchema } = require('../schemas/assignedExamSchemas');
const assignedExams = require('../services/assignedExams');
const { modulePackSchema } = require('../schemas/modulePackSchemas');
const { importPack } = require('../services/modulePack');
const logger = require('../utils/logger');
const questionBankCache = require('../services/questionBankCache');

router.use(authMiddleware, adminMiddleware);
// Learners' Assigned list is kept between readers (services/assignedExams).
router.use(questionBankCache.clearOnWrite);

/** The service's own refusals as they are; anything else is logged and a 500. */
const handle = (what, fn) => async (req, res) => {
    try {
        return await fn(req, res);
    } catch (error) {
        if (error instanceof assignedExams.AssignedExamError) return res.status(error.status).json({ error: error.message });
        logger.error(`Assigned exam ${what} failed`, { error: error.message });
        return res.status(500).json({ error: `Couldn't ${what} that exam.` });
    }
};

// The sets, with the sections and the syllabus topics the list places them by.
router.get('/', handle('list', async (req, res) => {
    const [items, context] = await Promise.all([assignedExams.listForAdmin(), assignedExams.listContext()]);
    return res.status(200).json({ items, ...context });
}));

// The sections and syllabus alone (the builder's Section and Topic fields).
router.get('/context', handle('load', async (req, res) => res.status(200).json(await assignedExams.listContext())));

router.get('/:id', handle('load', async (req, res) => res.status(200).json({ item: await assignedExams.getForAdmin(req.params.id) })));

router.get('/:id/results', handle('load the results of', async (req, res) => res.status(200).json(await assignedExams.results(req.params.id))));

router.get('/:id/proof', handle('load', async (req, res) => res.status(200).json(await assignedExams.proof(req.params.id))));

router.post('/', validate(assignedExamSchema), handle('save', async (req, res) => (
    res.status(201).json({ item: await assignedExams.create(req.body, req.user.id) })
)));

// A module pack: a handout's questions and its sets in one file (services/modulePack).
// 200 with ok:false and the problems when it can't go in; nothing is written then.
router.post('/import-pack', validate(modulePackSchema), handle('import', async (req, res) => (
    res.status(200).json(await importPack(req.body, req.user.id))
)));

// Several sets at once: learners hear once of the ones published for the first time.
router.patch('/', validate(assignedExamBulkStatusSchema), handle('update', async (req, res) => (
    res.status(200).json({ items: await assignedExams.setStatusMany(req.body.ids, req.body.status, { quiet: !!req.body.quiet }) })
)));

// Sets re-ordered, or moved to another section or topic (the list's Arrange).
router.patch('/arrange', validate(assignedExamArrangeSchema), handle('arrange', async (req, res) => (
    res.status(200).json({ items: await assignedExams.arrange(req.body) })
)));

router.put('/:id', validate(assignedExamSchema), handle('save', async (req, res) => (
    res.status(200).json({ item: await assignedExams.update(req.params.id, req.body) })
)));

router.patch('/:id', validate(assignedExamStatusSchema), handle('update', async (req, res) => (
    res.status(200).json({ item: await assignedExams.setStatus(req.params.id, req.body) })
)));

router.delete('/:id', handle('delete', async (req, res) => {
    await assignedExams.remove(req.params.id);
    return res.status(200).json({ success: true });
}));

module.exports = router;
