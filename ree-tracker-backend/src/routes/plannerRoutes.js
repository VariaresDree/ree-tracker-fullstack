const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const { validate } = require('../middlewares/validate');
const { plannerTaskCreateSchema, plannerTaskUpdateSchema, plannerGenerateSchema } = require('../schemas/plannerSchemas');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const { Prisma } = require('@prisma/client');
const { todayManila, manilaDateOf, manilaDaySql, manilaMidnight } = require('../utils/manilaDate');
const { normalizeSubject, PLAN_CARRY_DAYS } = require('@ree/shared');
const { buildStudyPlan, cardTasks, taskProgress, PLAN_HORIZON_DAYS } = require('../engine/plan');
const { loadMistakes } = require('../services/mistakeList');
const { loadTopicSignals } = require('../services/topicSignals');
const { loadFlaggedTopics, loadSelfRatings } = require('../services/selfReportSignals');
const { loadPlanCalendar } = require('../services/planCalendar');
const { getSyllabusWeights } = require('../services/questionPool');
const { resolveTopic } = require('../services/topicResolver');
const { LEARNER_CARD_WHERE } = require('../services/referenceCardView');

// Tasks the planner owns: v2 tasks carry a kind; v1 wrote a "[WEAK] …" text
// prefix. Re-planning and "clear plan" touch only these.
const PLANNED_TASKS = [{ kind: { not: null } }, { text: { startsWith: '[' } }];
// The Manila day after a YYYY-MM-DD.
const nextDay = (ymd) => new Date(Date.parse(`${ymd}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
// A board sitting counts toward a planned mock once it has this many items.
const MOCK_MIN_ITEMS = 20;

// Get all planner tasks for user — planned tasks carry their progress, worked
// out from what the learner actually answered on the task's day (Planner v2:
// they complete themselves; free-text tasks are still ticked by hand).
/**
 * The progress of a learner's open planned tasks, from what they answered,
 * sat and rated on each task's day. [] when there are none.
 */
async function plannedProgress(userId, tasks) {
        const planned = tasks.filter((t) => t.kind && t.dueDate && !t.completed);
        let progress = [];
        if (planned.length > 0) {
            const days = planned.map((t) => t.dueDate).sort();
            const from = manilaMidnight(days[0], 0);
            // A missed drill or mock counts the carry days after its own (taskProgress).
            const to = manilaMidnight(days[days.length - 1], 1 + PLAN_CARRY_DAYS);
            const answeredAt = Prisma.sql`COALESCE(qa."answeredAt", qa."createdAt")`;
            const hasCards = planned.some((t) => t.kind === 'cards');
            const [answered, mocks, rated] = await Promise.all([
                prisma.$queryRaw`
                    SELECT ${manilaDaySql(answeredAt)} AS "day",
                           COALESCE(t."name", qa."subtopic") AS "topic",
                           COUNT(*)::int AS "count"
                    FROM "QuestionAttempt" qa
                    JOIN "Question" q ON q."id" = qa."questionId"
                    LEFT JOIN "Topic" t ON t."id" = q."topicId"
                    WHERE qa."userId" = ${userId}
                      AND qa."selectedAnswer" IS DISTINCT FROM '' -- left blank
                      AND ${answeredAt} >= ${from} AND ${answeredAt} < ${to}
                    GROUP BY 1, 2`,
                prisma.examSession.findMany({
                    where: { userId, mode: 'BOARD_SIM', totalQuestions: { gte: MOCK_MIN_ITEMS }, createdAt: { gte: from, lt: to } },
                    select: { createdAt: true },
                }),
                // Formula cards rated per day. Only each card's latest rating
                // is kept, so a day's count is the cards last rated that day;
                // a cards task is ticked off when its day's ratings reach the
                // target (cardReviewRoutes), so a card rated again later
                // doesn't take that day's credit back.
                hasCards
                    ? prisma.cardReview.findMany({
                        where: { userId, lastReviewed: { gte: from, lt: to } },
                        select: { lastReviewed: true },
                    })
                    : Promise.resolve([]),
            ]);
            const cardDays = new Map();
            for (const r of rated) {
                const day = manilaDateOf(r.lastReviewed);
                cardDays.set(day, (cardDays.get(day) || 0) + 1);
            }
            progress = taskProgress(planned, answered, mocks.map((m) => manilaDateOf(m.createdAt)), [...cardDays].map(([day, count]) => ({ day, count })), tasks);
        }
        return progress;
}

router.get('/tasks', authMiddleware, async (req, res) => {
    try {
        // Capped: a plan is at most PLAN_HORIZON_DAYS rows (two a day when
        // topics outnumber days), plus free tasks.
        const tasks = await prisma.plannerTask.findMany({
            take: 1000,
            where: { userId: req.user.id },
            orderBy: [{ completed: 'asc' }, { createdAt: 'desc' }]
        });
        const progress = await plannedProgress(req.user.id, tasks);
        const byId = new Map(progress.map((p) => [p.id, p]));
        // Done by answering is saved, so it stays done once its days pass and
        // the stored column is true (it was written only by a manual tick: 0 of
        // 120 plan tasks read as completed on 2026-11-14). A failed write only
        // means the next read saves it.
        const justDone = progress.filter((p) => p.done).map((p) => p.id);
        if (justDone.length > 0) {
            await prisma.plannerTask.updateMany({ where: { id: { in: justDone }, userId: req.user.id }, data: { completed: true } }).catch(() => {});
        }

        res.status(200).json({ items: tasks.map((t) => (byId.has(t.id) ? { ...t, completed: byId.get(t.id).done, progress: byId.get(t.id) } : t)) });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch planner tasks.' });
    }
});

// Create a planner task
router.post('/tasks', authMiddleware, validate(plannerTaskCreateSchema), async (req, res) => {
    try {
        const { text, dueDate } = req.body; // text is schema-trimmed + non-empty

        const task = await prisma.plannerTask.create({
            data: {
                userId: req.user.id,
                text,
                dueDate: dueDate || null
            }
        });

        res.status(201).json({ success: true, task });
    } catch (error) {
        res.status(500).json({ error: 'Failed to create task.' });
    }
});

// Update a planner task
router.put('/tasks/:id', authMiddleware, validate(plannerTaskUpdateSchema), async (req, res) => {
    try {
        const { text, dueDate, completed } = req.body; // text is schema-trimmed
        const data = {};

        if (text !== undefined) data.text = text;
        if (dueDate !== undefined) data.dueDate = dueDate;
        if (completed !== undefined) data.completed = completed;

        const task = await prisma.plannerTask.update({
            where: { id: req.params.id, userId: req.user.id },
            data
        });

        res.status(200).json({ success: true, task });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ error: 'Task not found.' });
        }
        res.status(500).json({ error: 'Failed to update task.' });
    }
});

// Delete a planner task
// REGISTERED BEFORE /tasks/:id ON PURPOSE. Express matches in registration
// order and :id is a single-segment param that happily matches the literal
// string "clear-plan" — so with the old ordering every
// DELETE /api/user/tasks/clear-plan hit the :id handler, ran
// plannerTask.delete({ where: { id: "clear-plan" } }), threw P2025 and
// returned 404. The handler below was unreachable, so the client's
// "regenerate plan" flow never cleared anything and generate-plan appended
// a duplicate set of tasks on every regeneration.
// Clear all auto-generated plan tasks (for regeneration)
router.delete('/tasks/clear-plan', authMiddleware, async (req, res) => {
    try {
        const result = await prisma.plannerTask.deleteMany({
            where: { userId: req.user.id, OR: PLANNED_TASKS },
        });

        res.status(200).json({ success: true, deleted: result.count });
    } catch (error) {
        logger.error('Clear plan error', { error: error.message, stack: error.stack });
        res.status(500).json({ error: 'Failed to clear plan.' });
    }
});

// Delete a single planner task. Must stay AFTER /tasks/clear-plan (see above).
// It, and generate-plan below, used to sit INSIDE the clear-plan handler body,
// so neither existed until clear-plan had run once — on a fresh instance both
// 404'd — and every later clear-plan call registered them again.
router.delete('/tasks/:id', authMiddleware, async (req, res) => {
    try {
        await prisma.plannerTask.delete({
            where: { id: req.params.id, userId: req.user.id }
        });

        res.status(200).json({ success: true });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ error: 'Task not found.' });
        }
        res.status(500).json({ error: 'Failed to delete task.' });
    }
});

// Auto-generate a study plan (engine/plan.js): drill days shared out by
// (1 − decayed mastery) × syllabus weight, raised by the topic's open
// mistakes and by topics flagged "to improve" on outside scores, and
// interleaved; a timed PRC sitting every seventh study day; light
// review in the final three days; and formula-card days where five or more
// cards fall due. The learner's calendar shapes the days: no task on a rest
// day or a preboard day (the preboard is that stretch's sitting), light review
// on a coaching day. Re-planning replaces the previous plan's tasks, never the
// learner's own.
router.post('/tasks/generate-plan', authMiddleware, validate(plannerGenerateSchema), async (req, res) => {
    try {
        const { examDate, topics } = req.body;
        const exam = new Date(examDate).toISOString().slice(0, 10);

        // The plan's work already done stays (ticked, or done by answering):
        // a re-plan used to delete it, so the Done list emptied and today's
        // finished drill came back as a new one. When today's planned work is
        // done, the new plan starts tomorrow.
        const previous = await prisma.plannerTask.findMany({
            where: { userId: req.user.id, OR: PLANNED_TASKS },
            select: { id: true, kind: true, topic: true, dueDate: true, targetCount: true, completed: true },
        });
        const doneByAnswers = (await plannedProgress(req.user.id, previous)).filter((p) => p.done).map((p) => p.id);
        const keep = new Set([...previous.filter((t) => t.completed).map((t) => t.id), ...doneByAnswers]);
        const todayDone = previous.some((t) => keep.has(t.id) && t.dueDate === todayManila());
        const today = todayDone ? nextDay(todayManila()) : todayManila();

        const daysToExam = Math.round((Date.parse(exam) - Date.parse(today)) / 86400000);
        if (!(daysToExam > 0)) return res.status(400).json({ error: 'Set an exam date in the future.' });
        const span = Math.min(PLAN_HORIZON_DAYS, daysToExam);
        const [user, practised, weights, mistakes, cardsDue, flaggedByTopic, calendar, ratedLow] = await Promise.all([
            prisma.user.findUnique({ where: { id: req.user.id }, select: { dailyTarget: true } }),
            loadTopicSignals(req.user.id),
            getSyllabusWeights(),
            // Only each mistake's topic is used here, so only that is read.
            loadMistakes(req.user.id, { id: true, subject: true, subtopic: true }).catch(() => ({ items: [] })),
            prisma.cardReview.findMany({
                where: { userId: req.user.id, card: LEARNER_CARD_WHERE, nextReviewDate: { lt: manilaMidnight(today, 15) } },
                select: { nextReviewDate: true },
            }),
            loadFlaggedTopics(req.user.id, today).catch(() => new Map()),
            // A calendar that can't be read plans as before rather than not at all.
            loadPlanCalendar(req.user.id, today, span).catch((error) => {
                logger.warn('Plan calendar unavailable', { error: error.message });
                return { restDays: new Set(), eventDays: new Map(), lectures: [], keyDates: 0 };
            }),
            loadSelfRatings(req.user.id).catch(() => new Set()),
        ]);
        // Open mistakes per topic, by name (the plan's topics are names).
        const openByTopic = new Map();
        for (const m of mistakes.items || []) {
            if (m.fixed || !m.topic) continue;
            const key = m.topic.trim().toLowerCase();
            openByTopic.set(key, (openByTopic.get(key) || 0) + 1);
        }

        // Practised topics carry their decayed mastery; syllabus topics never
        // touched join as unmastered, linked to their live Topic row (own
        // subject only) so Start drills by id. Only the subjects the learner
        // chose: practised topics of a subject switched off used to be planned
        // anyway.
        const chosen = new Set((topics || []).map((t) => normalizeSubject(t.subject)));
        const practisedChosen = practised.filter((t) => chosen.has(normalizeSubject(t.subject)));
        const seen = new Set(practisedChosen.map((t) => t.topic.trim().toLowerCase()));
        const untouched = await Promise.all((topics || [])
            .filter((t) => !seen.has(t.subtopic.trim().toLowerCase()))
            .map(async (t) => {
                const subject = normalizeSubject(t.subject);
                const row = await resolveTopic(subject, t.subtopic, { crossSubject: false }).catch(() => null);
                return { topic: t.subtopic, subject, topicId: row?.id ?? null, masteryEffective: null };
            }));
        const planTopics = [...practisedChosen, ...untouched]
            .map((t) => {
                const key = String(t.topic || '').trim().toLowerCase();
                const flag = flaggedByTopic.get(key);
                return { ...t, openMistakes: openByTopic.get(key) || 0, flags: flag?.flags || 0, flaggedBy: flag?.flaggedBy || null, ratedLow: ratedLow.has(key) };
            });

        const days = buildStudyPlan({
            today,
            examDate: exam,
            dailyTarget: user?.dailyTarget || 50,
            topics: planTopics,
            weights,
            calendar,
        });
        // The card window is the plan's span, not its task count: rest and
        // preboard days have no task, so the count would cut the window short.
        const plan = [...days, ...cardTasks({ today, days: span, dueDates: cardsDue.map((c) => manilaDateOf(c.nextReviewDate)), restDays: calendar.restDays })];

        const [, , created] = await prisma.$transaction([
            prisma.plannerTask.deleteMany({ where: { userId: req.user.id, OR: PLANNED_TASKS, id: { notIn: [...keep] } } }),
            // Done by answering, so it stays done whatever happens to the answers' day.
            prisma.plannerTask.updateMany({ where: { userId: req.user.id, id: { in: doneByAnswers } }, data: { completed: true } }),
            prisma.plannerTask.createMany({
                data: plan.map((t) => ({ userId: req.user.id, completed: false, ...t })),
            }),
        ]);

        res.status(201).json({
            success: true,
            tasksCreated: created.count,
            totalDays: span,
            startsOn: today,
            kept: keep.size,
            openMistakes: [...openByTopic.values()].reduce((a, b) => a + b, 0),
            cardsDue: cardsDue.length,
            flaggedTopics: flaggedByTopic.size,
            ratedLow: ratedLow.size,
            restDays: calendar.restDays.size,
            keyDates: calendar.keyDates,
            lectures: new Set((calendar.lectures || []).map((l) => l.on)).size,
            message: `Planned ${span} days of review`,
        });
    } catch (error) {
        logger.error('Study plan generation error', { error: error.message, stack: error.stack });
        res.status(500).json({ error: 'Failed to generate study plan.' });
    }
});

module.exports = router;
