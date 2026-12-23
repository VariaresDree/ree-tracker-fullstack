const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const { requireAdmin } = require('../middlewares/roleMiddleware');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const { getSyllabusWeights } = require('../services/questionPool');
const { diffTaxonomySync, invalidateTopicCache } = require('../services/topicResolver');
const { relabelRenamedTopics } = require('../services/topicRelabel');
const questionBankCache = require('../services/questionBankCache');
const dashboardCache = require('../services/dashboardCache');
const readinessCache = require('../services/readinessCache');
const forecastCache = require('../services/forecastCache');
const { invalidateFlagCache, getFlags } = require('../services/featureFlags');
const { getTos, invalidateTosCache } = require('../services/tosCache');
const { getBoardBlueprint, invalidateBoardBlueprint } = require('../services/boardBlueprint');
const { featureFlagSchema } = require('../schemas/configSchemas');

// TOS = { subject: [topicName, ...] }. Since Phase 3.3 the source of truth is
// the Topic taxonomy table; the legacy SystemConfig.tos JSON is only served
// while the table is still unseeded (pre-migrateTaxonomy deploys), so the
// endpoint's shape never changes under the client.
router.get('/tos', async (req, res) => {
    try {
        const payload = await getTos();
        // The only endpoint here worth a real freshness lifetime. It is
        // unauthenticated, identical for every caller, and fetched on every
        // page load, so `public` lets the browser skip the request entirely
        // rather than pay a ~200ms revalidation round-trip for a 304. An admin
        // edit can therefore take up to max-age to reach an open tab, which is
        // the trade this endpoint can afford and the per-user ones cannot.
        res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
        return res.status(200).json(payload);
    } catch (error) {
        logger.error('TOS fetch error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to fetch TOS.' });
    }
});

// The suggested table of contents (Admin › Subtopics), which the device merges
// with the learner's own changes. Retired rows come too, flagged: a learner who
// ticked one keeps it, and it needs its name. `questions`: live questions
// tagged with it, and the topic's name and subject, so Practice, a mock and a
// battle can offer a subtopic once a topic is picked.
router.get('/subtopics', authMiddleware, async (req, res) => {
    try {
        const [rows, counts] = await Promise.all([
            prisma.syllabusSubtopic.findMany({
                select: { id: true, topicId: true, name: true, sortOrder: true, active: true, topic: { select: { name: true, subject: true } } },
                orderBy: [{ topicId: 'asc' }, { sortOrder: 'asc' }],
            }),
            // The same scan of the bank for everyone, on a busy path: the counts can be a few minutes old, the names can't.
            questionBankCache.load('subtopics', questionBankCache.TTL_MS, () => prisma.question.groupBy({ by: ['subtopicId'], where: { isFlagged: false, subtopicId: { not: null } }, _count: { _all: true } })),
        ]);
        const tagged = new Map(counts.map((c) => [c.subtopicId, c._count._all]));
        const items = rows.map(({ topic, ...r }) => ({ ...r, topicName: topic?.name ?? null, subject: topic?.subject ?? null, questions: tagged.get(r.id) || 0 }));
        return res.status(200).json({ items });
    } catch (error) {
        logger.error('Subtopics fetch error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch the subtopics.' });
    }
});

// The board's items per topic (Admin › Syllabus), which PRC papers draw by. The
// same for everyone; the service worker's /api/config rule keeps it for offline.
router.get('/board-blueprint', authMiddleware, async (req, res) => {
    try {
        return res.status(200).json(await getBoardBlueprint());
    } catch (error) {
        logger.error('Board blueprint fetch error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch the board counts.' });
    }
});

// TOS Manager save. Same request contract as before ({ subject: [names] }),
// but instead of overwriting a JSON blob it SYNCS the Topic table: new names
// are created, existing rows are renamed/reordered/reactivated, and rows
// dropped from the list are deactivated — never deleted, so questions keep
// their topicId and historical attempts stay attributable.
//
// A respelling (same normKey, e.g. "electric circuits 2" -> "Electric Circuits
// 2") renames the row in place, so the labels that copy Topic.name follow it in
// the same transaction: the topic's questions' subtopic, and each learner's
// UserTopicPerformance row keyed by the old spelling (services/topicRelabel).
// Left behind, telemetry kept writing the old spelling while backfill:mastery
// folded history under the new one, splitting the topic.
//
// Longer budget than Prisma's 5s default: a save is one round-trip per changed
// row, and a rename adds the relabel reads and writes.
const TOS_TX_OPTS = { maxWait: 5_000, timeout: 30_000 };

router.put('/tos', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const newTOS = req.body;
        if (!newTOS || typeof newTOS !== 'object' || Array.isArray(newTOS)) {
            return res.status(400).json({ error: 'Expected { subject: [topicNames] }.' });
        }

        const existing = await prisma.topic.findMany();
        const { creates, updates, deactivateIds, renames } = diffTaxonomySync(existing, newTOS);

        const relabeled = await prisma.$transaction(async (tx) => {
            if (creates.length) await tx.topic.createMany({ data: creates });
            for (const u of updates) {
                await tx.topic.update({ where: { id: u.id }, data: { name: u.name, sortOrder: u.sortOrder, active: u.active } });
            }
            if (deactivateIds.length) {
                await tx.topic.updateMany({ where: { id: { in: deactivateIds } }, data: { active: false } });
            }
            // After the Topic updates: a merge folds history by the new name.
            return relabelRenamedTopics(tx, renames);
        }, TOS_TX_OPTS);
        invalidateTopicCache();
        invalidateTosCache();
        invalidateBoardBlueprint();
        if (renames.length) {
            // The pack-manifest checksum covers subtopic; the learner caches
            // are built from the rollup rows just renamed or merged.
            questionBankCache.invalidateAll();
            for (const uid of relabeled.userIds) {
                dashboardCache.invalidate(uid);
                readinessCache.invalidate(uid);
                forecastCache.invalidate(uid);
            }
        }

        return res.status(200).json({
            success: true,
            created: creates.length,
            updated: updates.length,
            deactivated: deactivateIds.length,
            relabeled: {
                questions: relabeled.questions,
                rollupsRenamed: relabeled.rollupsRenamed,
                rollupsMerged: relabeled.rollupsMerged,
                rollupsKept: relabeled.rollupsKept,
            },
        });
    } catch (error) {
        logger.error('TOS update error', { error: error.message, stack: error.stack });
        return res.status(500).json({ error: 'Failed to update TOS.' });
    }
});

// Syllabus weights (PRC board TOS) so the client exam builder blends by the same
// config the server sampler uses. Never fails — getSyllabusWeights falls back to
// the default blend if the table is empty.
router.get('/syllabus-weights', authMiddleware, async (req, res) => {
    try {
        return res.status(200).json({ weights: await getSyllabusWeights() });
    } catch (error) {
        logger.error('syllabus-weights fetch error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch syllabus weights.' });
    }
});

// Feature flags (Phase 4.1) — the runtime rollout lever for later phases
// (e.g. the Capacitor/FCM wrapper in 4.2). Clients read the whole map once at
// auth; admins toggle per key. An empty table = all flags off.
router.get('/flags', authMiddleware, async (req, res) => {
    try {
        // Reuses the 60s cache in services/featureFlags.js, which this file
        // already imported for invalidation but never actually read from — so
        // every page load ran a whole-table findMany past a warm cache sitting
        // one import away. getFlags() also fails CLOSED on a DB error (empty
        // map, not a 500), which is the policy isFlagEnabled has always used
        // server-side; the client already treats a failed fetch as "no flags",
        // so this makes one policy out of two.
        return res.status(200).json({ flags: await getFlags() });
    } catch (error) {
        logger.error('flags fetch error', { error: error.message });
        return res.status(500).json({ error: 'Failed to fetch feature flags.' });
    }
});

router.put('/flags/:key', authMiddleware, requireAdmin, async (req, res) => {
    try {
        const parsed = featureFlagSchema.safeParse(req.body || {});
        if (!parsed.success) {
            return res.status(400).json({ error: 'Expected { enabled: boolean, payload?, description? }.' });
        }
        const key = String(req.params.key).trim().slice(0, 80);
        if (!key) return res.status(400).json({ error: 'Flag key required.' });

        const { enabled, payload, description } = parsed.data;
        const flag = await prisma.featureFlag.upsert({
            where: { key },
            update: { enabled, payload: payload ?? undefined, description: description ?? undefined },
            create: { key, enabled, payload: payload ?? null, description: description ?? null },
        });
        // Server-side readers (pushService et al.) cache flags briefly — make
        // an admin toggle take effect immediately in this process.
        invalidateFlagCache();
        return res.status(200).json({ success: true, flag });
    } catch (error) {
        logger.error('flag update error', { error: error.message });
        return res.status(500).json({ error: 'Failed to update feature flag.' });
    }
});

module.exports = router;
