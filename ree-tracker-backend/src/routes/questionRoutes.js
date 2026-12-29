// src/routes/questionRoutes.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');

const { validate } = require('../middlewares/validate');
const idempotency = require('../middlewares/idempotency');
const { keyCheckResolveSchema, keyCheckBulkSchema, reportResolveSchema, tagBulkSchema, tagClearSchema, tagSuggestSchema, tagResolveSchema, tagMovesSchema, questionReplaceSchema, replacePreviewSchema, questionImportSchema, questionCreateSchema, questionUpdateSchema, questionCacheSchema, isPendingReview } = require('../schemas/questionSchemas');
const { bulkIdsSchema } = require('../schemas/reviewSchemas');
const { requireAdmin, isAdminUser } = require('../middlewares/roleMiddleware');
const prisma = require('../config/db');
const { normalizeSubject } = require('@ree/shared');

// A subtopic tag belongs to the question's topic: moving the question to
// another topic (or to none) drops the tag rather than leave it pointing
// outside. Same topic, tag kept.
const untagIfMoved = (previous, topic) => ((topic?.id ?? null) === previous.topicId ? {} : { subtopicId: null });
const logger = require('../utils/logger');
const { getSubjectFilter, samplePool, topicList } = require('../services/questionPool');
const { openBattleQuestionIds } = require('../services/answerGate');
const { resolveTopic } = require('../services/topicResolver');
const { buildVersionSnapshot, createLiveQuestion, storageOrder, withStorageOrder } = require('../services/reviewService');
const questionBankCache = require('../services/questionBankCache');
const { getBankCounts } = require('../services/bankCounts');
const optionAudit = require('../services/optionAudit');
const { matchOption } = require('../utils/sanitizeOptions');
const { importQuestions } = require('../services/questionImport');
const { questionsForChecking, replacePreview, replaceQuestions } = require('../services/questionReplace');
const keyCheck = require('../services/keyCheck');
const answerCheck = require('../services/answerCheck');
const { taggingOverview, questionsForTagging, applyTags, clearTags } = require('../services/subtopicTagging');
const { autoTagStatus, suggestionGroups, groupItems, recordSuggestions, resolveSuggestions, moveItems, resolveMoves } = require('../services/subtopicAutoTag');
const { openReportCount, openReports, resolveReports } = require('../services/questionReports');

// Any mutation in this router — publish, edit, delete, approve,
// flag, explanation change — can move the vault counts or the pack-manifest
// checksum. Invalidating here, once, is deliberate: the alternative is a call at
// each of the eight write sites, where one would eventually be missed and the
// staleness would be silent.
router.use((req, res, next) => {
    // POST /review draws a session's questions and writes nothing: counted as a
    // write, every Quick review start threw both caches away.
    if (req.path === '/review') return next();
    return questionBankCache.clearOnWrite(req, res, next);
});

// 0. FETCH GLOBAL QUESTION STATS 
router.get('/stats', authMiddleware, async (req, res) => {
    try {
        return res.status(200).json((await getBankCounts()).stats);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to fetch stats.' });
    }
});

// 0b. OFFLINE-PACK MANIFEST — cheap per-subject content checksums so the client
// can delta-refresh its offline pack (re-download only the subjects whose
// questions actually changed), instead of re-fetching the whole bank every time.
// The checksum folds in id + answer + subtopic, so an added/removed question,
// a corrected answer key, or a taxonomy re-tag (Phase 3.3 canonicalization)
// changes it. Raw SQL uses a fully-static string + bound param.
router.get('/pack-manifest', authMiddleware, async (req, res) => {
    try {
        // Cached: this endpoint ran THREE sequential full scans of the question
        // bank, each with a per-row md5 and a string_agg, on every call — and
        // the offline-pack client calls it at startup. The bank only changes on
        // an admin write, and every such path invalidates this cache.
        const cached = questionBankCache.get('pack-manifest');
        if (cached) return res.status(200).json(cached);

        const subjects = ['Mathematics', 'ESAS', 'EE'];
        const manifest = {};
        for (const subj of subjects) {
            const filter = getSubjectFilter(subj);
            const vals = filter ? (filter.in || [filter]) : [subj];
            // Fold the MATERIAL fields (text/options/difficulty/explanation) into
            // the checksum via a per-row md5, so editing a live question — not
            // just its answer or subtopic — changes the subject's checksum and
            // offline clients delta-re-download it (a same-content re-save leaves
            // it unchanged).
            const [row] = await prisma.$queryRawUnsafe(
                'SELECT count(*)::int AS count, md5(coalesce(string_agg("id" || \'~\' || "answer" || \'~\' || "subtopic" || \'~\' || md5("text" || coalesce("options"::text, \'\') || coalesce("difficulty"::text, \'\') || coalesce("fixedExplanation", \'\')), \',\' ORDER BY "id"), \'\')) AS checksum FROM "Question" WHERE "isFlagged" = false AND "subject" = ANY($1::text[])',
                vals,
            );
            manifest[subj] = { count: row?.count ?? 0, checksum: row?.checksum ?? '' };
        }
        const payload = { subjects: manifest, generatedAt: Date.now() };
        questionBankCache.set('pack-manifest', payload);
        return res.status(200).json(payload);
    } catch (error) {
        logger.error('pack-manifest error', { error: error.message });
        return res.status(500).json({ error: 'Failed to build pack manifest.' });
    }
});

/**
 * These lists carry each question's key (Practice grades on the device), so
 * they leave out the questions of a battle the caller is still in, as
 * next-item does (services/answerGate.js): otherwise asking for the battle's
 * subtopic here would show its key mid-battle.
 */
async function withoutOpenBattles(userId, questions) {
    const open = await openBattleQuestionIds(userId);
    return open.size ? questions.filter((q) => !open.has(q.id)) : questions;
}

// 1. FETCH QUESTIONS
// Stratified random sampling lives in services/questionPool (shared with
// battle creation) — see that module for the randomization rationale.
router.get('/', authMiddleware, async (req, res) => {
    try {
        const { subject, subtopic, limit = 50, sort = 'random', offset = 0, q, focus, subtopicId } = req.query;
        // Several topics at once (?topics=Algebra&topics=Trigonometry, 2026-11-16).
        const topics = topicList(req.query.topics);

        // Deterministic ingestion ordering for the admin/library review grid:
        // newest- or oldest-created first, with real offset pagination so
        // "Load More" advances instead of re-rolling. The default 'random' path
        // (samplePool, shared with battle creation) is left untouched — active
        // review & vault sampling depend on it.
        if (sort === 'recent' || sort === 'oldest') {
            const whereClause = { isFlagged: false };
            const subjFilter = getSubjectFilter(subject);
            if (subjFilter) whereClause.subject = subjFilter;
            if (topics.length > 1) whereClause.subtopic = { in: topics };
            else if (topics.length === 1) whereClause.subtopic = topics[0];
            else if (typeof subtopic === 'string' && subtopic !== 'All') whereClause.subtopic = subtopic.trim();
            // Admin search: a question's id, or words in its text. Admins only,
            // since the grid is the only caller.
            const search = typeof q === 'string' ? q.trim().slice(0, 200) : '';
            if (search && await isAdminUser(req.user.id)) {
                whereClause.OR = [{ id: search }, { text: { contains: search, mode: 'insensitive' } }];
            }

            const cap = Math.min(parseInt(limit) || 50, 2000);
            const skip = Math.max(0, parseInt(offset) || 0);
            const questions = await prisma.question.findMany({
                where: whereClause,
                orderBy: { createdAt: sort === 'oldest' ? 'asc' : 'desc' },
                skip,
                take: cap,
            });
            return res.status(200).json({
                success: true,
                items: await withoutOpenBattles(req.user.id, questions),
                // Paged over the bank, not what's shown, so nothing is skipped.
                nextOffset: skip + questions.length,
            });
        }

        const questions = await samplePool({
            subject, subtopic: typeof subtopic === 'string' ? subtopic : null, topics, limit,
            focus: typeof focus === 'string' ? focus : null,
            subtopicId: typeof subtopicId === 'string' ? subtopicId.slice(0, 100) : null,
            // ?fresh=1: only what this learner has never answered.
            freshFor: req.query.fresh === '1' ? req.user.id : null,
        });
        return res.status(200).json({ success: true, items: await withoutOpenBattles(req.user.id, questions) });
    } catch (error) {
        logger.error('Question fetch error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to fetch question bank.' });
    }
});

// 1.5. GET QUARANTINE QUEUE
// Admin only: the rows carry their answer keys.
router.get('/quarantine', authMiddleware, requireAdmin, async (req, res) => {
    try {
        // Capped: grows with every flagged item and had no limit at all.
        const flagged = await prisma.question.findMany({
            take: 500,
            where: { isFlagged: true, mergedInto: null },
            orderBy: { createdAt: 'desc' }
        });
        res.status(200).json(flagged);
    } catch (err) {
        res.status(500).json({ error: "Failed to fetch quarantine queue." });
    }
});

// 1.6. APPROVE QUARANTINED ITEM (legacy path — pre-3.6 flagged rows; new AI
// submissions go through /api/review). Versioned for auditability like every
// other mutation of a live question.
router.put('/quarantine/:id/approve', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const previous = await prisma.question.findUnique({ where: { id: req.params.id } });
        if (!previous) return res.status(404).json({ error: 'Question not found.' });
        // Back into the live pool, so link its topic (within its subject) the
        // same way PUT /:id does — ungated, so a legacy row can always be cleared.
        const subject = req.body.subject ?? previous.subject;
        const subtopic = req.body.subtopic ?? previous.subtopic;
        const topic = await resolveTopic(subject, subtopic, { crossSubject: false });
        await prisma.$transaction([
            prisma.question.update({
                where: { id: req.params.id },
                data: { isFlagged: false, subject: req.body.subject === undefined ? undefined : normalizeSubject(req.body.subject), subtopic: topic?.name || req.body.subtopic, topicId: topic?.id ?? null, ...untagIfMoved(previous, topic) }
            }),
            prisma.questionVersion.create({
                data: { questionId: previous.id, action: 'APPROVED', editor: req.user?.id || null, snapshot: buildVersionSnapshot(previous) },
            }),
        ]);
        res.status(200).json({ success: true });
    } catch (err) {
        res.status(500).json({ error: "Approval validation failed." });
    }
});

// 1.7. GET FLAGGED QUESTIONS 
// Admin only (the bank grid's "flagged" filter): the rows carry their answer keys.
router.get('/flagged', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const { subject, subtopic } = req.query;
        let whereClause = { isFlagged: true, mergedInto: null };
        
        const subjFilter = getSubjectFilter(subject);
        if (subjFilter) whereClause.subject = subjFilter;
        
        if (subtopic && subtopic !== 'All') {
            whereClause.subtopic = subtopic.trim();
        }

        const flaggedQuestions = await prisma.question.findMany({
            where: whereClause,
            orderBy: { createdAt: 'desc' }
        });

        return res.status(200).json(flaggedQuestions);
    } catch (error) {
        logger.error('Flagged questions fetch error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to fetch flagged items.' });
    }
});

// ANSWER POSITIONS — admin only. Where the key sits across the live bank, and
// the rows to fix: keys not among their options, explanations that name an
// option by letter, options that keep their order (services/optionAudit).
router.get('/option-audit', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json(await optionAudit.auditLiveBank());
    } catch (error) {
        logger.error('Option audit error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Could not audit the question bank.' });
    }
});

// Set the listed keys to the option each matches up to form (no `$`, a
// dropped full stop), as the audit's keyFixes propose. Admin only, versioned.
router.post('/option-audit/fix-keys', authMiddleware, requireAdmin, validate(bulkIdsSchema), async (req, res) => {
    try {
        return res.status(200).json(await optionAudit.fixKeys(req.body.ids, req.user?.id));
    } catch (error) {
        logger.error('Key fix error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Could not fix the answers.' });
    }
});

// POST /api/questions/import — questions another AI wrote, for the review queue
// (Admin › Import from another AI). Per-item reasons, like /reference-cards/ai-intake.
router.post('/import', authMiddleware, requireAdmin, validate(questionImportSchema), idempotency(), async (req, res) => {
    try {
        return res.status(200).json({ success: true, ...await importQuestions(req.body.items, req.user.id) });
    } catch (error) {
        logger.error('Question import error', { error: error.message });
        return res.status(500).json({ error: 'Failed to import the questions.' });
    }
});

// Fixing live questions with another AI (Admin › Question bank). A page to
// export, the live rows behind a pasted reply, and the reviewed replacements.
router.get('/for-checking', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const { subject, subtopic, q, unchecked, limit, offset } = req.query;
        const search = typeof q === 'string' ? q.trim().slice(0, 200) : '';
        return res.status(200).json(await questionsForChecking({
            subject, subtopic, search, unchecked: unchecked === '1', limit: parseInt(limit, 10) || 25, offset: Math.max(0, parseInt(offset, 10) || 0),
        }));
    } catch (error) {
        logger.error('Questions for checking error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the questions.' });
    }
});

router.post('/replace-preview', authMiddleware, requireAdmin, validate(replacePreviewSchema), async (req, res) => {
    try {
        return res.status(200).json({ items: await replacePreview(req.body.ids) });
    } catch (error) {
        logger.error('Replace preview error', { error: error.message });
        return res.status(500).json({ error: 'Failed to read the questions.' });
    }
});

router.post('/replace-bulk', authMiddleware, requireAdmin, validate(questionReplaceSchema), idempotency(), async (req, res) => {
    try {
        return res.status(200).json({ success: true, ...await replaceQuestions(req.body.items, req.user.id) });
    } catch (error) {
        logger.error('Question replace error', { error: error.message });
        return res.status(500).json({ error: 'Nothing was changed. Try again.' });
    }
});

// Subtopic tags (Admin › Question bank › Tag subtopics).
router.get('/tagging-overview', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json(await taggingOverview({ subject: req.query.subject }));
    } catch (error) {
        logger.error('Tagging overview error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the topics.' });
    }
});

router.get('/for-tagging', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const { topicId, all, limit, offset } = req.query;
        if (typeof topicId !== 'string' || !topicId) return res.status(400).json({ error: 'Pick a topic.' });
        const page = await questionsForTagging({
            topicId, untagged: all !== '1', limit: parseInt(limit, 10) || 50, offset: Math.max(0, parseInt(offset, 10) || 0),
        });
        if (!page) return res.status(404).json({ error: 'No such topic.' });
        return res.status(200).json(page);
    } catch (error) {
        logger.error('Questions for tagging error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the questions.' });
    }
});

router.post('/tag-bulk', authMiddleware, requireAdmin, validate(tagBulkSchema), idempotency(), async (req, res) => {
    try {
        return res.status(200).json({ success: true, ...await applyTags(req.body.items) });
    } catch (error) {
        logger.error('Tag save error', { error: error.message });
        return res.status(500).json({ error: 'Nothing was saved. Try again.' });
    }
});

router.post('/tag-clear', authMiddleware, requireAdmin, validate(tagClearSchema), idempotency(), async (req, res) => {
    try {
        return res.status(200).json({ success: true, ...await clearTags(req.body) });
    } catch (error) {
        logger.error('Tag clear error', { error: error.message });
        return res.status(500).json({ error: 'Nothing was cleared. Try again.' });
    }
});

// Tagging in the background, and the AI's unsure picks (services/subtopicAutoTag).
router.get('/auto-tag-status', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json(await autoTagStatus());
    } catch (error) {
        logger.error('Auto-tag status error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the tagging status.' });
    }
});

// The review pile in groups: per topic, how many questions point to each subtopic.
router.get('/tag-suggestions/groups', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json(await suggestionGroups());
    } catch (error) {
        logger.error('Tag suggestion groups error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the questions to review.' });
    }
});

// One group's questions: ?topicId=…&subtopicId=… (or subtopicId=none).
router.get('/tag-suggestions', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const { topicId, subtopicId } = req.query;
        if (typeof topicId !== 'string' || !topicId) return res.status(400).json({ error: 'Pick a topic.' });
        const sub = typeof subtopicId === 'string' && subtopicId && subtopicId !== 'none' ? subtopicId : null;
        return res.status(200).json(await groupItems({ topicId, subtopicId: sub }));
    } catch (error) {
        logger.error('Tag suggestions error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the questions to review.' });
    }
});

router.post('/tag-suggestions', authMiddleware, requireAdmin, validate(tagSuggestSchema), async (req, res) => {
    try {
        return res.status(200).json({ success: true, kept: await recordSuggestions(req.body.topicId, req.body.items) });
    } catch (error) {
        logger.error('Tag suggestions save error', { error: error.message });
        return res.status(500).json({ error: 'Nothing was kept. Try again.' });
    }
});

// The second look's moves to another topic: one group's questions, and the admin's answer.
router.get('/tag-moves', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const { from, to } = req.query;
        if (typeof from !== 'string' || !from || typeof to !== 'string' || !to) return res.status(400).json({ error: 'Pick a group.' });
        return res.status(200).json(await moveItems({ fromId: from, toId: to }));
    } catch (error) {
        logger.error('Tag moves error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the questions to move.' });
    }
});

router.post('/tag-moves', authMiddleware, requireAdmin, validate(tagMovesSchema), idempotency(), async (req, res) => {
    try {
        return res.status(200).json({ success: true, ...await resolveMoves(req.body) });
    } catch (error) {
        logger.error('Tag moves save error', { error: error.message });
        return res.status(500).json({ error: 'Nothing was moved. Try again.' });
    }
});

router.post('/tag-suggestions/resolve', authMiddleware, requireAdmin, validate(tagResolveSchema), idempotency(), async (req, res) => {
    try {
        return res.status(200).json({ success: true, ...await resolveSuggestions(req.body.items) });
    } catch (error) {
        logger.error('Tag suggestions resolve error', { error: error.message });
        return res.status(500).json({ error: 'Nothing was saved. Try again.' });
    }
});

// The in-app AI answering unchecked questions in the background, a few batches
// an hour (services/answerCheck.js); the button runs one batch now.
router.get('/answer-check', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json(await answerCheck.answerCheckStatus());
    } catch (error) {
        logger.error('Answer check status error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load how far the check has got.' });
    }
});

router.post('/answer-check/run', authMiddleware, requireAdmin, async (req, res) => {
    const out = await answerCheck.runAnswerCheck({ batches: 1, force: true, task: 'verify' });
    if (out.skipped) return res.status(409).json({ error: 'The hourly check is running now. Try again in a few minutes.' });
    if (out.stopped && !out.checked) return res.status(503).json({ error: 'The AI is busy or out of its free quota. It goes on by itself later.' });
    return res.status(200).json(out);
});

// Learners' reports (Admin › Question bank › Reports, services/questionReports).
// Questions to check (2026-11-16): signs a live key is wrong, and one tap to
// settle each (services/keyCheck.js). The scan reads the whole bank, so it runs
// when an admin asks, not on every visit.
router.get('/key-checks', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json(await keyCheck.openChecks());
    } catch (error) {
        logger.error('Key checks list error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the questions to check.' });
    }
});

router.post('/key-checks/scan', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const out = await keyCheck.scanBank();
        if (out.skipped) return res.status(409).json({ error: 'A check is already running. Try again in a minute.' });
        return res.status(200).json({ success: true, ...out });
    } catch (error) {
        logger.error('Key check scan error', { error: error.message });
        return res.status(500).json({ error: 'The check stopped. Nothing was lost; try again.' });
    }
});

// Many at once: the ones ticked in the list, settled the same way (2026-11-16).
router.post('/key-checks/resolve-bulk', authMiddleware, requireAdmin, validate(keyCheckBulkSchema), idempotency(), async (req, res) => {
    try {
        const { status, error, ...out } = await keyCheck.resolveMany(req.body.ids, req.body.action, req.user.id);
        if (error) return res.status(status).json({ error });
        return res.status(200).json({ success: true, ...out });
    } catch (error) {
        logger.error('Key check bulk resolve error', { error: error.message });
        return res.status(500).json({ error: 'It stopped partway. Reload the list to see what was settled.' });
    }
});

// Every repeat whose text is the same but for typing, merged at once (services/repeats.js).
router.post('/key-checks/merge-exact', authMiddleware, requireAdmin, idempotency(), async (req, res) => {
    try {
        return res.status(200).json({ success: true, ...await keyCheck.mergeExact(req.user.id) });
    } catch (error) {
        logger.error('Repeats merge error', { error: error.message });
        return res.status(500).json({ error: 'It stopped partway. Reload the list to see what was merged.' });
    }
});

router.post('/key-checks/:id/resolve', authMiddleware, requireAdmin, validate(keyCheckResolveSchema), idempotency(), async (req, res) => {
    try {
        const { status, error, ...out } = await keyCheck.resolveCheck(req.params.id, req.body, req.user.id);
        if (error) return res.status(status).json({ error });
        return res.status(200).json({ success: true, ...out });
    } catch (error) {
        logger.error('Key check resolve error', { error: error.message });
        return res.status(500).json({ error: 'Nothing was changed. Try again.' });
    }
});

router.get('/reports/count', authMiddleware, requireAdmin, async (req, res) => {
    try {
        return res.status(200).json({ open: await openReportCount() });
    } catch (error) {
        logger.error('Report count error', { error: error.message });
        return res.status(500).json({ error: 'Failed to count the reports.' });
    }
});

router.get('/reports', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const { subject, offset } = req.query;
        return res.status(200).json(await openReports({ subject, offset: Math.max(0, parseInt(offset, 10) || 0) }));
    } catch (error) {
        logger.error('Reports fetch error', { error: error.message });
        return res.status(500).json({ error: 'Failed to load the reports.' });
    }
});

router.post('/:id/reports/resolve', authMiddleware, requireAdmin, validate(reportResolveSchema), async (req, res) => {
    try {
        const out = await resolveReports(req.params.id, req.body.resolution, req.user.id, req.body.note);
        if (!out) return res.status(404).json({ error: 'Question not found.' });
        return res.status(200).json({ success: true, ...out });
    } catch (error) {
        logger.error('Report resolve error', { error: error.message });
        return res.status(500).json({ error: 'Nothing was changed. Try again.' });
    }
});

// 2. ADD A NEW QUESTION
router.post('/', authMiddleware, validate(questionCreateSchema), async (req, res) => {
    try {
        const data = req.body;

        // AUTHORIZATION, not just authentication. `isPendingReview(data)` is
        // `data.status === 'quarantined'` — entirely client-controlled. Omitting
        // `status` therefore wrote straight into the LIVE shared question bank
        // with a caller-supplied answer key, which every surface then grades
        // against. PUT /:id was hardened with requireAdmin for exactly this
        // reason; POST / was missed.
        //
        // Non-admin submissions are forced into the pending queue rather than
        // rejected, so the contribution flow still works — it just cannot bypass
        // review any more.
        const callerIsAdmin = await isAdminUser(req.user?.id);

        // Phase 3.6: quarantined (AI/vision) submissions land in the
        // pending-review table — NEVER in the live Question table — so a query
        // that forgets an isFlagged filter can't leak an unreviewed item. They
        // go live only through the /api/review approve path.
        if (isPendingReview(data) || !callerIsAdmin) {
            const review = await prisma.questionPendingReview.create({
                data: {
                    subject: data.subject || 'Unknown',
                    subtopic: data.subtopic || 'General',
                    text: data.text || '',
                    // Stored in a fresh order: generated questions lean toward
                    // the key first (reviewService.storageOrder).
                    options: storageOrder(data.options),
                    answer: data.answer || '',
                    difficulty: parseFloat(data.difficulty) || 2.0,
                    fixedExplanation: data.fixedExplanation || null,
                    source: data.source || 'ai',
                    type: data.type || 'conceptual',
                    bloomLevel: data.bloomLevel || 'REMEMBER',
                    difficultyTier: data.difficultyTier || 1,
                    reviewNote: data.reviewNote || null,
                    answerCheckedAt: callerIsAdmin && data.answerChecked ? new Date() : null,
                    submittedBy: req.user?.id || null,
                },
            });
            await prisma.questionVersion.create({
                data: { reviewId: review.id, action: 'SUBMITTED', editor: req.user?.id || null, snapshot: buildVersionSnapshot(review) },
            });
            return res.status(201).json({ success: true, id: review.id, pendingReview: true });
        }

        // Manual/live creation — the same shared path review approval uses
        // (topic resolution + defaults live in reviewService.createLiveQuestion).
        // Stored with its choices in a fresh order, like a publish.
        const newQuestion = await createLiveQuestion(withStorageOrder({ ...data, isFlagged: data.isFlagged || false }));

        return res.status(201).json({ success: true, id: newQuestion.id });
    } catch (error) {
        if (['INVALID_TAXONOMY', 'UNKNOWN_TOPIC', 'ANSWER_NOT_AN_OPTION'].includes(error.code)) return res.status(400).json({ error: error.message });
        logger.error('Question create error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to insert question.' });
    }
});

// 3. UPDATE AN EXISTING QUESTION — admin only. This handler writes the master
// answer key (data.answer, line ~228); leaving it open to any authenticated
// user let a non-admin rewrite the correct answer of any shared question and
// defeat the server-authoritative grading that /grade, /submit and battles all
// rely on. The only client caller passing edit fields is the admin vault-edit
// grid (useVaultGrid.handleUpdateSubmit); user "report anomaly" uses
// PATCH /:id/flag and explanation caching uses PUT /:id/cache — neither hits this.
router.put('/:id', authMiddleware, requireAdmin, validate(questionUpdateSchema), async (req, res) => {
    try {
        const data = req.body;
        // Phase 3.6 auditability: snapshot the row BEFORE the edit so a wrong
        // "correct answer" fix is always traceable (who, when, from what).
        const previous = await prisma.question.findUnique({ where: { id: req.params.id } });
        if (!previous) return res.status(404).json({ error: 'Question not found.' });

        // An edit to the key or the choices must leave the key one of the
        // choices (taking the option's own text when it matches only up to
        // form), or the question can never be graded right.
        let answer = data.answer;
        if (data.answer !== undefined || data.options !== undefined) {
            const matched = matchOption(data.answer ?? previous.answer, data.options ?? previous.options);
            if (!matched) return res.status(400).json({ error: 'The answer must be one of the options.' });
            answer = matched;
        }

        // Choice-label sanitisation ("A."/"b)" prefixes) is applied by the Zod
        // transform in questionUpdateSchema via the validate() middleware above.
        // questionUpdateSchema is a .partial() — absent fields stay undefined,
        // which Prisma skips (the old parseFloat(undefined) wrote NaN).
        // Re-resolve the taxonomy FK only when the subtopic is actually being
        // changed (undefined must stay undefined so Prisma skips the columns).
        // Matched within the question's own subject — the edit's, or the stored
        // one when the edit omits it — so a label from another subject can't
        // attach this question to that subject's drills. Not gated like
        // creation: an edit to one of the legacy untagged questions must still
        // save.
        const topic = data.subtopic !== undefined
            ? await resolveTopic(data.subject ?? previous.subject, data.subtopic, { crossSubject: false })
            : undefined;
        await prisma.$transaction([
            prisma.question.update({
                where: { id: req.params.id },
                data: {
                    subject: data.subject === undefined ? undefined : normalizeSubject(data.subject),
                    subtopic: topic !== undefined ? (topic?.name || data.subtopic) : undefined,
                    topicId: topic !== undefined ? (topic?.id ?? null) : undefined,
                    ...(topic !== undefined ? untagIfMoved(previous, topic) : {}),
                    text: data.text,
                    options: data.options,
                    answer,
                    difficulty: data.difficulty,
                    type: data.type,
                    fixedExplanation: data.fixedExplanation,
                    // A rewritten explanation goes back to Explanation review, as a pack's does.
                    explanationStatus: data.fixedExplanation !== undefined && (data.fixedExplanation || '') !== (previous.fixedExplanation || '') ? 'PENDING' : undefined,
                    isFlagged: data.isFlagged
                }
            }),
            prisma.questionVersion.create({
                data: { questionId: previous.id, action: 'LIVE_EDIT', editor: req.user?.id || null, snapshot: buildVersionSnapshot(previous) },
            }),
        ]);

        return res.status(200).json({ success: true });
    } catch (error) {
        if (error.code === 'P2025') return res.status(404).json({ error: 'Question not found.' });
        return res.status(500).json({ error: 'Failed to update question.' });
    }
});

// 4. UPDATE CACHED EXPLANATION
// Admin only. Despite the "cache" name this writes Question.fixedExplanation —
// a GLOBAL column on the shared question row, served to every user by /grade and
// the bookmark vault. It is not a per-user cache. Any authenticated account could
// therefore overwrite the canonical explanation of any question in the bank, at
// up to the schema's 20 000 characters, one question at a time.
//
// Two further gaps closed here: the write left explanationStatus untouched, so an
// already-APPROVED explanation stayed APPROVED after being silently replaced —
// making the whole explanation-review workflow bypassable by writing AFTER
// approval — and no QuestionVersion row was written, so the change was
// unauditable, unlike every other live-question mutation.
router.put('/:id/cache', authMiddleware, requireAdmin, validate(questionCacheSchema), async (req, res) => {
    try {
        const { cachedExplanation, fixedExplanation } = req.body;
        const nextExplanation = fixedExplanation || cachedExplanation;

        const updated = await prisma.$transaction(async (db) => {
            const previous = await db.question.findUnique({ where: { id: req.params.id } });
            const question = await db.question.update({
                where: { id: req.params.id },
                data: {
                    fixedExplanation: nextExplanation,
                    // Replacing the text invalidates any prior approval.
                    explanationStatus: 'PENDING',
                },
            });
            await db.questionVersion.create({
                data: {
                    questionId: question.id,
                    action: 'LIVE_EDIT',
                    editor: req.user?.id || null,
                    snapshot: buildVersionSnapshot(previous),
                },
            });
            return question;
        });

        return res.status(200).json({ success: true, explanationStatus: updated.explanationStatus });
    } catch (error) {
        if (error?.code === 'P2025') return res.status(404).json({ error: 'Question not found.' });
        logger.error('Explanation cache update failed', { error: error.message });
        return res.status(500).json({ error: 'Failed to update explanation.' });
    }
});

// 5. FETCH ACTIVE RECALL REVIEW QUESTIONS
// Kept consistent with GET / : stratified random across subtopics instead of the
// old `orderBy createdAt desc` (which returned only the latest subtopic).
router.post('/review', authMiddleware, async (req, res) => {
    try {
        const { subject, limit = 20 } = req.body;
        const questions = await samplePool({ subject, limit });
        return res.status(200).json({ success: true, items: await withoutOpenBattles(req.user.id, questions) });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to initialize active recall.' });
    }
});

// 6. FLAG A QUESTION ANOMALY
//
// This used to set Question.isFlagged directly. isFlagged removes an item from
// EVERY sampling path — samplePool, /api/exams, /next-item, smart drill, the
// vault counts, and the readiness coverage denominator — for EVERY user, and
// only an admin can clear it. So any single authenticated account could empty
// the live question bank for the whole product by looping over the ids returned
// by GET /api/questions, after which battle creation starts 422ing. It was a
// global kill switch behind a report-anomaly button.
//
// Flags are now attributable per-user rows. The shared isFlagged bit flips only
// once FLAG_THRESHOLD distinct users agree, or immediately when an admin flags —
// so reporting still works, but one account can no longer act unilaterally.
const FLAG_THRESHOLD = 3;

router.patch('/:id/flag', authMiddleware, async (req, res) => {
    try {
        const questionId = req.params.id;
        const userId = req.user.id;
        const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : null;

        const exists = await prisma.question.findUnique({ where: { id: questionId }, select: { id: true } });
        if (!exists) return res.status(404).json({ error: 'Question not found.' });

        // Unique on (questionId, userId), so a loop from one account is a no-op
        // after the first row rather than N votes.
        await prisma.questionFlag.upsert({
            where: { questionId_userId: { questionId, userId } },
            // A report after an admin closed it is a new one: it opens again.
            update: { reason, resolvedAt: null, resolution: null, resolvedBy: null, resolutionNote: null, seenAt: null },
            create: { questionId, userId, reason },
        });

        const isAdmin = await isAdminUser(userId);
        const flagCount = await prisma.questionFlag.count({ where: { questionId, resolvedAt: null } });
        const shouldQuarantine = isAdmin || flagCount >= FLAG_THRESHOLD;

        if (shouldQuarantine) {
            await prisma.question.update({ where: { id: questionId }, data: { isFlagged: true } });
        }

        return res.status(200).json({ success: true, flagCount, quarantined: shouldQuarantine });
    } catch (error) {
        logger.error('Question flag failed', { error: error.message });
        return res.status(500).json({ error: 'Failed to flag question.' });
    }
});

// 7. EXPLANATION REVIEW QUEUE (Admin only)
router.get('/explanations/pending', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const questions = await prisma.question.findMany({
            where: {
                fixedExplanation: { not: null },
                explanationStatus: 'PENDING'
            },
            select: {
                id: true, subject: true, subtopic: true, text: true,
                fixedExplanation: true, explanationStatus: true
            },
            orderBy: { createdAt: 'desc' },
            take: 50
        });
        res.status(200).json({ items: questions });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch pending explanations.' });
    }
});

// 7.1 APPROVE/REJECT EXPLANATION
router.put('/:id/explanation-status', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const { status } = req.body;
        if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
            return res.status(400).json({ error: 'Status must be APPROVED, REJECTED, or PENDING.' });
        }

        const id = req.params.id;
        if (status === 'REJECTED') {
            // Learners are shown fixedExplanation whatever its status, so rejecting takes
            // the text out and keeps it in the question's history.
            const found = await prisma.$transaction(async (db) => {
                const q = await db.question.findUnique({ where: { id }, select: { fixedExplanation: true } });
                if (!q) return false;
                await db.question.update({ where: { id }, data: { fixedExplanation: null, explanationStatus: status } });
                if (q.fixedExplanation) {
                    await db.questionVersion.create({
                        data: { questionId: id, action: 'EXPLANATION_REJECTED', editor: req.user.id, snapshot: { fixedExplanation: q.fixedExplanation } },
                    });
                }
                return true;
            });
            if (!found) return res.status(404).json({ error: 'Question not found.' });
        } else {
            await prisma.question.update({ where: { id }, data: { explanationStatus: status } });
        }
        res.status(200).json({ success: true });
    } catch (error) {
        if (error.code === 'P2025') return res.status(404).json({ error: 'Question not found.' });
        res.status(500).json({ error: 'Failed to update explanation status.' });
    }
});

// 7.2 BULK APPROVE EXPLANATIONS — "Accept All" over the pending page in one
// batched request. Only rows still PENDING are touched; ids outside that
// subset come back in `failed`. Also writes the audit trail: one
// QuestionVersion row per approval, who and when. Not the text: the question
// holds it, and every edit keeps the text it replaces. Copies of it were 24 MB
// of a 500 MB database by 2026-12-29.
router.post('/explanations/approve-bulk', authMiddleware, requireAdmin, validate(bulkIdsSchema), idempotency(), async (req, res) => {
    try {
        const uniqueIds = [...new Set(req.body.ids)];
        const pending = await prisma.question.findMany({
            where: { id: { in: uniqueIds }, explanationStatus: 'PENDING', fixedExplanation: { not: null } },
            select: { id: true },
        });
        const pendingIds = pending.map((q) => q.id);
        const pendingSet = new Set(pendingIds);
        const failed = uniqueIds.filter((id) => !pendingSet.has(id)).map((id) => ({ id, reason: 'not-pending' }));

        if (pendingIds.length > 0) {
            await prisma.$transaction([
                prisma.question.updateMany({
                    where: { id: { in: pendingIds }, explanationStatus: 'PENDING' },
                    data: { explanationStatus: 'APPROVED' },
                }),
                prisma.questionVersion.createMany({
                    data: pending.map((q) => ({
                        questionId: q.id,
                        action: 'EXPLANATION_APPROVED',
                        editor: req.user.id,
                        snapshot: {},
                    })),
                }),
            ]);
        }
        return res.status(200).json({ success: true, approved: pendingIds, failed });
    } catch (error) {
        logger.error('bulk explanation approve failed', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Bulk explanation approval failed.' });
    }
});

// 8. DELETE QUESTION
router.delete('/:id', authMiddleware, requireAdmin, async (req, res) => {
    try {
        await prisma.question.delete({ where: { id: req.params.id } });
        res.status(200).json({ success: true });
    } catch (err) {
        res.status(500).json({ error: "Deletion failed." });
    }
});

// ONE QUESTION by id, admin only: Admin › Answer positions opens a listed
// question in the editor. Declared last so the named GET routes above match
// first.
router.get('/:id', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const question = await prisma.question.findUnique({ where: { id: req.params.id } });
        if (!question) return res.status(404).json({ error: 'Question not found.' });
        return res.status(200).json(question);
    } catch (error) {
        logger.error('Question read error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Could not load the question.' });
    }
});

module.exports = router;
