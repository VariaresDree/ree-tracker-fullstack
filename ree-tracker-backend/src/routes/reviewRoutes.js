// src/routes/reviewRoutes.js
// AI content review loop (roadmap 3.6): admin approve/edit/reject over the
// QuestionPendingReview queue, with every lifecycle step recorded in
// QuestionVersion. AI submissions never touch the live Question table until an
// admin approves them here (promotion runs through the SAME create path as
// manual creation — services/reviewService.createLiveQuestion).
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const { requireAdmin } = require('../middlewares/roleMiddleware');
const { validate } = require('../middlewares/validate');
const idempotency = require('../middlewares/idempotency');
const { answerChecksSchema, reviewEditSchema, reviewApproveSchema, reviewRejectSchema, bulkIdsSchema } = require('../schemas/reviewSchemas');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const { buildVersionSnapshot, toLiveQuestionData, createLiveQuestion, approveBulk, withStorageOrder, saveAnswerChecks } = require('../services/reviewService');

// Whole surface is admin-only.
router.use(authMiddleware, requireAdmin);

// GET /api/review/queue — pending AI submissions + (transition) legacy
// isFlagged live questions, so ONE UI drains both queues. Legacy items keep
// using the old /questions/quarantine endpoints for their actions.
router.get('/queue', async (req, res) => {
    try {
        // Both list queries are capped. The review queue grows with every AI
        // ingestion run, and unbounded findMany calls here meant one admin page
        // load pulled the entire backlog into memory and down the wire. The cap
        // sits far above a normal batch; the counts below let the client see
        // when it is looking at a truncated view.
        const QUEUE_CAP = 500;
        const [pending, legacy] = await Promise.all([
            prisma.questionPendingReview.findMany({
                take: QUEUE_CAP,
                where: { status: 'PENDING' },
                orderBy: { createdAt: 'desc' },
            }),
            prisma.question.findMany({
                take: QUEUE_CAP,
                // A repeat merged into another copy has been dealt with.
                where: { isFlagged: true, mergedInto: null },
                orderBy: { createdAt: 'desc' },
            }),
        ]);
        return res.status(200).json({
            items: [
                ...pending.map((p) => ({ ...p, legacy: false })),
                ...legacy.map((q) => ({ ...q, legacy: true })),
            ],
            pendingCount: pending.length,
            legacyCount: legacy.length,
        });
    } catch (error) {
        logger.error('review queue fetch failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to fetch review queue.' });
    }
});

// PUT /api/review/:id — edit a pending item in place (auditable).
router.put('/:id', validate(reviewEditSchema), async (req, res) => {
    try {
        const row = await prisma.questionPendingReview.findUnique({ where: { id: req.params.id } });
        if (!row) return res.status(404).json({ error: 'Review item not found.' });
        if (row.status !== 'PENDING') return res.status(409).json({ error: `Item is already ${row.status}.` });

        const edits = toLiveQuestionData(row, req.body); // merged content
        // The check and its note were about the question as it was.
        const changed = ['text', 'options', 'answer'].some((f) => JSON.stringify(edits[f]) !== JSON.stringify(row[f]));
        const updated = await prisma.$transaction(async (tx) => {
            const u = await tx.questionPendingReview.update({
                where: { id: row.id },
                data: changed ? { ...edits, answerCheckedAt: null, reviewNote: null } : edits,
            });
            await tx.questionVersion.create({
                data: { reviewId: row.id, action: 'EDITED', editor: req.user.id, snapshot: buildVersionSnapshot(u) },
            });
            return u;
        });
        return res.status(200).json({ success: true, item: updated });
    } catch (error) {
        logger.error('review edit failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to update review item.' });
    }
});

// PUT /api/review/:id/approve — promote to a live Question (optional inline
// edits ride along). create live + mark APPROVED + version is NOT atomic
// (same deliberate non-atomicity as approveBulk — see reviewService.js): if
// the question publishes but the bookkeeping transaction then fails, a naive
// retry of this same endpoint would call createLiveQuestion again and publish
// a duplicate. Guarded the same way: a row that already carries
// promotedQuestionId (persisted best-effort below on a prior failed attempt)
// skips straight to retrying the bookkeeping.
router.put('/:id/approve', validate(reviewApproveSchema), async (req, res) => {
    try {
        const row = await prisma.questionPendingReview.findUnique({ where: { id: req.params.id } });
        if (!row) return res.status(404).json({ error: 'Review item not found.' });
        if (row.status !== 'PENDING') return res.status(409).json({ error: `Item is already ${row.status}.` });

        let questionId = row.promotedQuestionId || null;
        // A first publish stores the choices in a fresh order (the version
        // snapshot below matches the live row); a bookkeeping retry doesn't.
        const merged = toLiveQuestionData(row, req.body);
        const finalData = questionId ? merged : withStorageOrder(merged);
        if (!questionId) {
            const question = await createLiveQuestion(finalData);
            questionId = question.id;
        }
        try {
            await prisma.$transaction([
                prisma.questionPendingReview.update({
                    where: { id: row.id },
                    data: { ...finalData, status: 'APPROVED', reviewedBy: req.user.id, reviewedAt: new Date(), promotedQuestionId: questionId },
                }),
                prisma.questionVersion.create({
                    data: { reviewId: row.id, questionId, action: 'APPROVED', editor: req.user.id, snapshot: finalData },
                }),
            ]);
        } catch (bookkeepErr) {
            // The live question exists but the bookkeeping failed — surface it
            // loudly rather than leave a silent half-state.
            logger.error('review approve bookkeeping failed (question created)', {
                reviewId: row.id, questionId, error: bookkeepErr.message,
            });
            if (!row.promotedQuestionId) {
                try {
                    await prisma.questionPendingReview.update({ where: { id: row.id }, data: { promotedQuestionId: questionId } });
                } catch (persistErr) {
                    logger.error('review approve: best-effort promotedQuestionId persist failed', {
                        reviewId: row.id, questionId, error: persistErr.message,
                    });
                }
            }
            return res.status(500).json({
                error: 'Question published, but review bookkeeping failed — retry approval to finish (it will not publish a duplicate).',
                reason: 'published-pending-recordkeeping',
                questionId,
            });
        }
        return res.status(200).json({ success: true, questionId });
    } catch (error) {
        if (['INVALID_TAXONOMY', 'UNKNOWN_TOPIC', 'ANSWER_NOT_AN_OPTION'].includes(error.code)) return res.status(400).json({ error: error.message });
        logger.error('review approve failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to approve review item.' });
    }
});

// POST /api/review/answer-checks — the queue's Double-check answers.
router.post('/answer-checks', validate(answerChecksSchema), async (req, res) => {
    try {
        await saveAnswerChecks(req.body.items);
        return res.status(200).json({ success: true });
    } catch (error) {
        logger.error('answer checks save failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: "The checks weren't saved. Try again." });
    }
});

// POST /api/review/approve-bulk — "Accept All": approve a set of PENDING items
// in one batched request. Only CLEAN items are approved (isBulkEligible —
// real subject, non-empty text, >=2 options, sanitized answer ∈ options) whose
// subtopic is a topic in that subject's taxonomy; invalid / unknown-topic /
// already-reviewed / legacy items come back in `failed` with a reason and stay
// in the queue for individual review. Per-item outcomes, so
// one bad item never blocks the rest. Idempotent via the standard middleware
// (the client sends content-hash Idempotency-Keys on every mutation).
router.post('/approve-bulk', validate(bulkIdsSchema), idempotency(), async (req, res) => {
    try {
        const result = await approveBulk(req.body.ids, req.user.id);
        return res.status(200).json({ success: true, ...result });
    } catch (error) {
        logger.error('bulk approve failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Bulk approval failed.' });
    }
});

// PUT /api/review/:id/reject — SOFT reject (auditable, never a delete).
router.put('/:id/reject', validate(reviewRejectSchema), async (req, res) => {
    try {
        const row = await prisma.questionPendingReview.findUnique({ where: { id: req.params.id } });
        if (!row) return res.status(404).json({ error: 'Review item not found.' });
        if (row.status !== 'PENDING') return res.status(409).json({ error: `Item is already ${row.status}.` });

        await prisma.$transaction([
            prisma.questionPendingReview.update({
                where: { id: row.id },
                data: { status: 'REJECTED', reviewNote: req.body?.reviewNote || null, reviewedBy: req.user.id, reviewedAt: new Date() },
            }),
            prisma.questionVersion.create({
                data: { reviewId: row.id, action: 'REJECTED', editor: req.user.id, snapshot: buildVersionSnapshot(row) },
            }),
        ]);
        return res.status(200).json({ success: true });
    } catch (error) {
        logger.error('review reject failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to reject review item.' });
    }
});

module.exports = router;
