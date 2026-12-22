// Admin › Assigned exams › Sections: the lists' sections (Preboard, Test or
// Evaluation, Practice Problems, …), added, renamed, re-ordered, deleted.
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const { validate } = require('../middlewares/validate');
const { examSectionCreateSchema, examSectionUpdateSchema, examSectionOrderSchema } = require('../schemas/examSectionSchemas');
const { AssignedExamError } = require('../services/assignedExams');
const sections = require('../services/examSections');
const logger = require('../utils/logger');
const questionBankCache = require('../services/questionBankCache');

router.use(authMiddleware, adminMiddleware);
// Learners' Assigned list is kept between readers (services/assignedExams).
router.use(questionBankCache.clearOnWrite);

const handle = (what, fn) => async (req, res) => {
    try {
        return await fn(req, res);
    } catch (error) {
        if (error instanceof AssignedExamError) return res.status(error.status).json({ error: error.message });
        logger.error(`Exam section ${what} failed`, { error: error.message });
        return res.status(500).json({ error: `Couldn't ${what} that section.` });
    }
};

router.get('/', handle('list', async (req, res) => res.status(200).json({ items: await sections.list() })));

router.post('/', validate(examSectionCreateSchema), handle('add', async (req, res) => (
    res.status(201).json({ item: await sections.create(req.body) })
)));

router.put('/order', validate(examSectionOrderSchema), handle('re-order', async (req, res) => (
    res.status(200).json({ items: await sections.reorder(req.body.ids) })
)));

router.patch('/:id', validate(examSectionUpdateSchema), handle('save', async (req, res) => (
    res.status(200).json({ item: await sections.update(req.params.id, req.body) })
)));

router.delete('/:id', handle('delete', async (req, res) => (
    res.status(200).json(await sections.remove(req.params.id, typeof req.query.moveTo === 'string' && req.query.moveTo ? req.query.moveTo : null))
)));

module.exports = router;
