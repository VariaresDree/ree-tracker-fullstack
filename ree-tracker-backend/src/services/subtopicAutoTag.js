// src/services/subtopicAutoTag.js
//
// Subtopic tagging in the background (Admin › Question bank › Subtopics ›
// In the background). The in-page tool only ran while an admin kept the page
// open, 50 questions an AI call, about 344 calls for the bank, and its unsure
// picks lived in the page: on 2026-11-12 no question of 17,185 was tagged, so
// studying by subtopic (#253) had never shown for anyone.
//
// Each hourly scheduled run (POST /api/cron/subtopic-tags, from the reminders
// workflow) asks the in-app AI about a few batches of questions nobody has
// asked about yet: sure picks with a listed name are saved at once, the rest
// are kept as SubtopicSuggestion rows for the admin to review. Since
// 2026-11-14 an unsure pick that names a subtopic is saved too (saveOpenPicks)
// and stays listed to check: 1,668 waited untagged, none reviewed, and of 20
// unsure picks read by hand about 17 were right. Off unless the
// `subtopic-autotag` switch is on. A few calls an hour, so the free AI
// providers' daily limits stay mostly for learners' own AI features.
//
// Second look (2026-12-28): 5,109 live questions, a tenth of the bank, had been
// asked about once, answered "none of these", and were never asked again. Some
// did fit; most sat in the wrong topic (transformers under Electrical
// Apparatus, code questions under Computer Programming). Once the first pass
// has nothing left, a run asks again with every topic of the subject offered:
// a place in the question's own topic is saved like any pick, and a place in
// another topic waits for the admin (moveTo, resolveMoves). Its first two runs
// asked 50 at a time, stopped when a reply skipped most of them, and dropped
// every move the AI wasn't sure of: 57 asked, none listed. Now 30 at a time,
// whatever was answered is kept, and an unsure move is listed unticked.

'use strict';

const prisma = require('../config/db');
const { isFlagEnabled } = require('./featureFlags');
const { applyTags } = require('./subtopicTagging');
const { runTask, AiUnavailableError } = require('./ai/aiRouter');
const { TAG_BATCH, TAG_SYSTEM, buildTagPrompt, readTagReply, splitTags, nearSubtopic, buildPlacePrompt, readPlaceReply } = require('@ree/shared/subtopicTagPrompt');
const { parseModelJson } = require('@ree/shared/modelJson');
const logger = require('../utils/logger');

const FLAG = 'subtopic-autotag';
// AI calls per run: 3 an hour, 18 runs a day, about 2,700 questions a day.
const CALLS_PER_RUN = 3;
// The second look offers some 200 subtopics, so it asks fewer questions at a time.
const PLACE_BATCH = 30;
const UNSURE = 'unsure: ';
const SUBTOPICS_SELECT = { where: { active: true }, select: { id: true, name: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] };

/**
 * The next batch nobody has asked about: one topic's untagged live questions
 * with no suggestion for their current topic, topics in syllabus order. null
 * when every question has been looked at.
 */
async function nextBatch(limit = TAG_BATCH) {
    const [first] = await prisma.$queryRaw`
        SELECT q."topicId"
        FROM "Question" q
        JOIN "Topic" t ON t."id" = q."topicId" AND t."active" = true
        WHERE q."isFlagged" = false AND q."subtopicId" IS NULL
          AND EXISTS (SELECT 1 FROM "SyllabusSubtopic" s WHERE s."topicId" = q."topicId" AND s."active" = true)
          AND NOT EXISTS (SELECT 1 FROM "SubtopicSuggestion" g WHERE g."questionId" = q."id" AND g."topicId" = q."topicId")
        ORDER BY t."subject", t."sortOrder", t."name"
        LIMIT 1`;
    if (!first) return null;
    const topicId = first.topicId;
    const [topic, items] = await Promise.all([
        prisma.topic.findUnique({
            where: { id: topicId },
            select: {
                id: true, subject: true, name: true,
                subtopics: { where: { active: true }, select: { id: true, name: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] },
            },
        }),
        prisma.$queryRaw`
            SELECT q."id", q."text", q."options"
            FROM "Question" q
            WHERE q."topicId" = ${topicId} AND q."isFlagged" = false AND q."subtopicId" IS NULL
              AND NOT EXISTS (SELECT 1 FROM "SubtopicSuggestion" g WHERE g."questionId" = q."id" AND g."topicId" = q."topicId")
            ORDER BY q."createdAt", q."id"
            LIMIT ${limit}`,
    ]);
    if (!topic || !items.length) return null;
    const { subtopics, ...rest } = topic;
    return { topic: rest, subtopics, items };
}

/**
 * Keeps the AI's unsure picks for one topic's questions: [{ id, subtopicId,
 * guess }]. A question asked again (it moved topic) replaces its old row.
 */
async function recordSuggestions(topicId, rows) {
    if (!rows.length) return 0;
    const ids = [...new Set(rows.map((r) => r.id))];
    // Only questions still in that topic: a pick for a moved one would be stale.
    const live = new Set((await prisma.question.findMany({ where: { id: { in: ids }, topicId }, select: { id: true } })).map((q) => q.id));
    const data = rows.filter((r) => live.has(r.id)).map((r) => ({
        questionId: r.id, topicId, subtopicId: r.subtopicId || null, guess: r.guess ? String(r.guess).slice(0, 160) : null,
    }));
    if (!data.length) return 0;
    await prisma.$transaction([
        prisma.subtopicSuggestion.deleteMany({ where: { questionId: { in: data.map((d) => d.questionId) } } }),
        prisma.subtopicSuggestion.createMany({ data }),
    ]);
    return data.length;
}

/** One batch: ask, save the sure picks, keep the rest for review. */
async function tagBatch(batch, { run = runTask } = {}) {
    const res = await run({
        task: 'classify',
        contents: buildTagPrompt({ subject: batch.topic.subject, topic: batch.topic.name, subtopics: batch.subtopics, items: batch.items }),
        system: TAG_SYSTEM,
        json: true,
        temperature: 0,
    }, { logger });
    const parsed = parseModelJson(res.text);
    // Nothing is recorded, so the same batch is asked again next run.
    if (!parsed.ok) throw new Error(`The AI's reply wasn't JSON (${parsed.message}).`);
    const read = readTagReply(parsed.value, batch.items, batch.subtopics);
    const { apply, review } = splitTags(read);
    let saved = 0;
    if (apply.length) {
        const res2 = await applyTags(apply);
        saved = res2.saved;
        const refused = new Set(res2.refused.map((r) => r.id));
        review.push(...read.filter((r) => refused.has(r.id)));
    }
    const queued = await recordSuggestions(batch.topic.id, review);
    return { saved, queued };
}

/**
 * The next batch for the second look: one topic's questions that were asked
 * about once and got no subtopic, with every topic of the subject. null when
 * none are left. A second look always keeps the AI's words (guess), so a row
 * without them was marked by the first version and is asked again.
 */
async function secondBatch(limit = PLACE_BATCH) {
    const [first] = await prisma.$queryRaw`
        SELECT q."topicId"
        FROM "SubtopicSuggestion" g
        JOIN "Question" q ON q."id" = g."questionId" AND q."topicId" = g."topicId"
        JOIN "Topic" t ON t."id" = q."topicId" AND t."active" = true
        WHERE (g."lookedAgainAt" IS NULL OR g."guess" IS NULL) AND g."moveTo" IS NULL AND g."subtopicId" IS NULL AND g."resolvedAt" IS NULL
          AND q."isFlagged" = false AND q."subtopicId" IS NULL
        ORDER BY t."subject", t."sortOrder", t."name"
        LIMIT 1`;
    if (!first) return null;
    const { topicId } = first;
    const [topic, items] = await Promise.all([
        prisma.topic.findUnique({ where: { id: topicId }, select: { id: true, subject: true, name: true } }),
        prisma.$queryRaw`
            SELECT q."id", q."text", q."options"
            FROM "SubtopicSuggestion" g
            JOIN "Question" q ON q."id" = g."questionId" AND q."topicId" = g."topicId"
            WHERE g."topicId" = ${topicId} AND (g."lookedAgainAt" IS NULL OR g."guess" IS NULL) AND g."moveTo" IS NULL AND g."subtopicId" IS NULL AND g."resolvedAt" IS NULL
              AND q."isFlagged" = false AND q."subtopicId" IS NULL
            ORDER BY q."createdAt", q."id"
            LIMIT ${limit}`,
    ]);
    if (!topic || !items.length) return null;
    const topics = await prisma.topic.findMany({
        where: { subject: topic.subject, active: true, subtopics: { some: { active: true } } },
        select: { id: true, name: true, subtopics: SUBTOPICS_SELECT },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return { topic, topics, items };
}

/** One second-look batch: ask, then mark the questions answered, each with its pick or its move. */
async function placeBatch({ topic, topics, items }, { run = runTask } = {}) {
    const res = await run({
        task: 'classify',
        contents: buildPlacePrompt({ subject: topic.subject, topic: topic.name, topics, items }),
        system: TAG_SYSTEM,
        json: true,
        temperature: 0,
    }, { logger });
    const parsed = parseModelJson(res.text);
    if (!parsed.ok) throw new Error(`The AI's reply wasn't JSON (${parsed.message}).`);
    const read = readPlaceReply(parsed.value, items, topics);
    const answered = read.filter((p) => p.answered);
    if (!answered.length) throw new Error(`The AI answered none of ${items.length} questions.`);
    // A reply that skipped most of the batch keeps its answers, and the rest are
    // asked again. A few skipped count as "none": asking for them for ever would
    // hold up the others.
    const places = answered.length * 2 < items.length ? answered : read;
    const picks = places.map((p) => (p.topicId === topic.id ? p.subtopicId : ''));
    const moves = places.map((p) => (p.subtopicId && p.topicId !== topic.id ? p.subtopicId : ''));
    const guesses = places.map((p, i) => (moves[i] && !p.sure ? UNSURE + p.guess : p.guess));
    // One statement for the batch: a write each would be 50 trips of ~200 ms.
    await prisma.$executeRaw`
        UPDATE "SubtopicSuggestion" g
        SET "lookedAgainAt" = ${new Date()}, "subtopicId" = NULLIF(v."pick", ''), "moveTo" = NULLIF(v."move", ''), "guess" = v."guess"
        FROM (SELECT unnest(${places.map((p) => p.id)}::text[]) AS "id", unnest(${picks}::text[]) AS "pick", unnest(${moves}::text[]) AS "move", unnest(${guesses}::text[]) AS "guess") v
        WHERE g."questionId" = v."id" AND g."topicId" = ${topic.id} AND g."resolvedAt" IS NULL AND g."subtopicId" IS NULL`;
    return { placed: picks.filter(Boolean).length, moves: moves.filter(Boolean).length };
}

// Unsure picks saved per run: the first runs work through the pile already waiting.
const PICKS_PER_RUN = 500;

/**
 * Saves the open suggestions that name a subtopic as their question's tag, and
 * marks them saved. They stay open, so the admin still sees them to check; a
 * question with no pick stays untagged. applyTags refuses a pick whose subtopic
 * was retired or isn't in the question's topic, and those stay as they are.
 */
async function saveOpenPicks(limit = PICKS_PER_RUN, errors = []) {
    const rows = await prisma.subtopicSuggestion.findMany({
        where: { resolvedAt: null, savedAt: null, subtopicId: { not: null }, question: { subtopicId: null, isFlagged: false } },
        orderBy: [{ createdAt: 'asc' }, { questionId: 'asc' }],
        take: limit,
        select: { questionId: true, topicId: true, subtopicId: true, question: { select: { topicId: true } } },
    });
    const bySubtopic = new Map();
    for (const r of rows) {
        if (r.question.topicId !== r.topicId) continue;
        if (!bySubtopic.has(r.subtopicId)) bySubtopic.set(r.subtopicId, []);
        bySubtopic.get(r.subtopicId).push(r.questionId);
    }
    // One subtopic at a time, each kept as it's saved (2026-11-15): the first
    // live run sent 500 picks over 48 subtopics in one transaction, 48 updates at
    // ~200 ms each to the database, past Prisma's 5 s transaction limit, and saved
    // none of 1,754.
    // A group that fails is left for the next run and named in `errors`.
    let total = 0;
    for (const [subtopicId, ids] of bySubtopic) {
        try {
            const { refused } = await applyTags(ids.map((id) => ({ id, subtopicId })));
            const bad = new Set(refused.map((r) => r.id));
            const saved = ids.filter((id) => !bad.has(id));
            if (!saved.length) continue;
            await prisma.subtopicSuggestion.updateMany({ where: { questionId: { in: saved }, resolvedAt: null }, data: { savedAt: new Date() } });
            total += saved.length;
        } catch (error) {
            errors.push(String(error.message || error).slice(0, 200));
        }
    }
    return total;
}

let running = false;

/**
 * One scheduled run: up to CALLS_PER_RUN batches. Stops at the first AI
 * failure (the providers are busy or out of quota; the next run tries again).
 * Never throws.
 */
async function runAutoTag({ calls = CALLS_PER_RUN, run = runTask } = {}) {
    if (running) return { skipped: 'running' };
    if (!(await isFlagEnabled(FLAG).catch(() => false))) return { skipped: 'off' };
    running = true;
    const out = { batches: 0, saved: 0, queued: 0, picks: 0, placed: 0, moves: 0, done: false };
    try {
        for (let i = 0; i < calls; i++) {
            const batch = await nextBatch();
            if (!batch) {
                const again = await secondBatch();
                if (!again) { out.done = true; break; }
                const { placed, moves } = await placeBatch(again, { run });
                out.batches += 1;
                out.placed += placed;
                out.moves += moves;
                continue;
            }
            const { saved, queued } = await tagBatch(batch, { run });
            out.batches += 1;
            out.saved += saved;
            out.queued += queued;
        }
    } catch (error) {
        out.stopped = error instanceof AiUnavailableError ? error.reason || 'unavailable' : 'error';
        // Said on App health: the logs aren't on a screen.
        if (out.stopped === 'error') out.error = String(error.message || error).slice(0, 200);
        logger.warn('Subtopic auto-tag run stopped', { error: error.message, ...out });
    }
    // Also after a run the AI cut short: the pile needs no AI.
    // A failure goes in the run's summary too, so App health shows it: the logs aren't on a screen.
    const errors = [];
    try {
        out.picks = await saveOpenPicks(PICKS_PER_RUN, errors);
    } catch (error) {
        errors.push(String(error.message || error).slice(0, 200));
    } finally {
        running = false;
    }
    if (errors.length) {
        out.picksError = errors[0];
        logger.warn('Saving unsure subtopic picks failed', { errors: errors.length, error: errors[0] });
    }
    logger.info('Subtopic auto-tag run', out);
    return out;
}

/** The switch, and how far the bank has got. */
async function autoTagStatus() {
    const [enabled, [counts]] = await Promise.all([
        isFlagEnabled(FLAG).catch(() => false),
        prisma.$queryRaw`
            SELECT COUNT(*)::int AS "total",
                   COUNT(*) FILTER (WHERE q."subtopicId" IS NOT NULL)::int AS "tagged",
                   COUNT(*) FILTER (WHERE q."subtopicId" IS NULL AND g."resolvedAt" IS NULL AND g."topicId" = q."topicId" AND g."moveTo" IS NULL)::int AS "toReview",
                   COUNT(*) FILTER (WHERE q."subtopicId" IS NULL AND g."resolvedAt" IS NULL AND g."topicId" = q."topicId" AND g."subtopicId" IS NULL AND g."moveTo" IS NULL AND (g."lookedAgainAt" IS NULL OR g."guess" IS NULL))::int AS "toLookAgain",
                   COUNT(*) FILTER (WHERE q."subtopicId" IS NULL AND (g."questionId" IS NULL OR g."topicId" <> q."topicId"))::int AS "notAsked"
            FROM "Question" q
            JOIN "Topic" t ON t."id" = q."topicId" AND t."active" = true
            LEFT JOIN "SubtopicSuggestion" g ON g."questionId" = q."id"
            WHERE q."isFlagged" = false
              AND EXISTS (SELECT 1 FROM "SyllabusSubtopic" s WHERE s."topicId" = q."topicId" AND s."active" = true)`,
    ]);
    return { enabled, running, callsPerRun: CALLS_PER_RUN, batch: TAG_BATCH, ...counts };
}

const GROUP_MAX = 200;

/**
 * The open suggestions still worth answering, each with the subtopic it points
 * to: the AI's pick, or the one subtopic a near name clearly means. The
 * question is in the topic it was asked under, not flagged, and either
 * untagged or still carrying the pick that was saved unchecked (`saved`). A
 * saved pick the admin has since changed elsewhere is no longer open.
 */
async function liveSuggestions(where = {}, withText = false) {
    const rows = await prisma.subtopicSuggestion.findMany({
        // One waiting to move to another topic is in openMoves, not here.
        where: { resolvedAt: null, moveTo: null, ...where, question: { isFlagged: false }, OR: [{ question: { subtopicId: null } }, { savedAt: { not: null } }] },
        orderBy: [{ createdAt: 'asc' }, { questionId: 'asc' }],
        select: {
            questionId: true, topicId: true, subtopicId: true, guess: true, savedAt: true,
            question: { select: { topicId: true, subtopicId: true, ...(withText ? { text: true, options: true } : {}) } },
        },
    });
    const live = rows.filter((r) => r.question.topicId === r.topicId
        && (r.question.subtopicId == null || (r.savedAt && r.question.subtopicId === r.subtopicId)));
    const topics = live.length
        ? await prisma.topic.findMany({
            where: { id: { in: [...new Set(live.map((r) => r.topicId))] } },
            select: { id: true, subject: true, name: true, subtopics: SUBTOPICS_SELECT },
        })
        : [];
    const subsOf = new Map(topics.map((t) => [t.id, t.subtopics]));
    const pickOf = (r) => r.subtopicId || (r.guess ? nearSubtopic(r.guess, subsOf.get(r.topicId) || []) : null);
    return { rows: live.map((r) => ({ ...r, pick: pickOf(r), saved: r.question.subtopicId != null })), topics };
}

/**
 * The review pile in groups (Admin › Question bank › Subtopics › To review):
 * per topic, how many questions point to each subtopic, and how many to none.
 * Reviewing 561 questions one at a time was a chore; a group can be checked
 * and accepted in one go.
 */
async function suggestionGroups() {
    const { rows, topics } = await liveSuggestions();
    const counts = new Map(); // topicId -> Map(pick|'' -> { count, saved })
    for (const r of rows) {
        const byPick = counts.get(r.topicId) || new Map();
        const g = byPick.get(r.pick || '') || { count: 0, saved: 0 };
        g.count += 1;
        if (r.saved) g.saved += 1;
        byPick.set(r.pick || '', g);
        counts.set(r.topicId, byPick);
    }
    const out = topics
        .filter((t) => counts.has(t.id))
        .map((t) => {
            const nameOf = new Map(t.subtopics.map((s) => [s.id, s.name]));
            const groups = [...counts.get(t.id)]
                // saved: how many of them already carry the pick as their tag, unchecked.
                .map(([pick, g]) => ({ subtopicId: pick || null, name: pick ? nameOf.get(pick) || null : null, count: g.count, saved: g.saved }))
                // Most first; "no suggestion" last.
                .sort((a, b) => (a.subtopicId ? 0 : 1) - (b.subtopicId ? 0 : 1) || b.count - a.count);
            return { id: t.id, subject: t.subject, name: t.name, subtopics: t.subtopics, count: groups.reduce((n, g) => n + g.count, 0), groups };
        })
        .sort((a, b) => a.subject.localeCompare(b.subject) || a.name.localeCompare(b.name));
    return { total: rows.length, saved: rows.filter((r) => r.saved).length, topics: out, moves: await moveGroups() };
}

const OPEN_MOVE = { resolvedAt: null, moveTo: { not: null }, question: { isFlagged: false, subtopicId: null } };

/** The open moves among `where`, each with the subtopic it goes to; one whose question or subtopic has since changed is left out. */
async function openMoves(where = {}, withText = false) {
    const rows = await prisma.subtopicSuggestion.findMany({
        where: { ...where, ...OPEN_MOVE },
        orderBy: [{ createdAt: 'asc' }, { questionId: 'asc' }],
        select: { questionId: true, topicId: true, moveTo: true, guess: true, question: { select: { topicId: true, subject: true, ...(withText ? { text: true } : {}) } } },
    });
    const subs = rows.length
        ? await prisma.syllabusSubtopic.findMany({
            where: { id: { in: [...new Set(rows.map((r) => r.moveTo))] }, active: true, topic: { active: true } },
            select: { id: true, name: true, topicId: true, topic: { select: { name: true, subject: true } } },
        })
        : [];
    const subOf = new Map(subs.map((s) => [s.id, s]));
    return rows
        .map((r) => ({ ...r, to: subOf.get(r.moveTo) }))
        .filter((r) => r.to && r.question.topicId === r.topicId && r.to.topic.subject === r.question.subject);
}

/** The open moves by the topic they leave and the topic they go to, most first. */
async function moveGroups() {
    const rows = await openMoves();
    if (!rows.length) return [];
    const from = new Map((await prisma.topic.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.topicId))] } }, select: { id: true, name: true } })).map((t) => [t.id, t.name]));
    const groups = new Map();
    for (const r of rows) {
        const key = `${r.topicId}>${r.to.topicId}`;
        const g = groups.get(key) || { fromId: r.topicId, from: from.get(r.topicId) || '', toId: r.to.topicId, to: r.to.topic.name, subject: r.to.topic.subject, count: 0 };
        g.count += 1;
        groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => b.count - a.count || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

/** One of those groups' questions, up to GROUP_MAX. */
async function moveItems({ fromId, toId }) {
    const rows = (await openMoves({ topicId: fromId }, true)).filter((r) => r.to.topicId === toId);
    return { items: rows.slice(0, GROUP_MAX).map((r) => ({ id: r.questionId, text: r.question.text, subtopic: r.to.name, sure: !r.guess?.startsWith(UNSURE) })) };
}

/**
 * The admin's answer to moves. move: the question goes to the other topic, with
 * its label and its tag; past answers keep the topic they were given under.
 * Otherwise it stays where it is and goes back to those to sort. The closed
 * suggestion keeps the topic it left, so a move can be traced.
 */
async function resolveMoves({ ids, move }) {
    if (!move) {
        const { count } = await prisma.subtopicSuggestion.updateMany({ where: { questionId: { in: ids }, resolvedAt: null, moveTo: { not: null } }, data: { moveTo: null } });
        return { moved: 0, kept: count ?? ids.length, refused: [] };
    }
    const rows = await openMoves({ questionId: { in: ids } });
    const groups = new Map();
    for (const r of rows) {
        const key = `${r.topicId}>${r.moveTo}`;
        if (!groups.has(key)) groups.set(key, { topicId: r.topicId, to: r.to, ids: [] });
        groups.get(key).ids.push(r.questionId);
    }
    const moving = rows.map((r) => r.questionId);
    if (!moving.length) return { moved: 0, kept: 0, refused: ids };
    const results = await prisma.$transaction([
        ...[...groups.values()].map((g) => prisma.question.updateMany({
            // topicId in the WHERE: one moved by hand since keeps its place.
            where: { id: { in: g.ids }, topicId: g.topicId, isFlagged: false },
            data: { topicId: g.to.topicId, subtopic: g.to.topic.name, subtopicId: g.to.id },
        })),
        prisma.subtopicSuggestion.updateMany({ where: { questionId: { in: moving }, resolvedAt: null }, data: { resolvedAt: new Date() } }),
    ], { timeout: 20_000 });
    const known = new Set(moving);
    return { moved: results.slice(0, -1).reduce((n, r) => n + r.count, 0), kept: 0, refused: ids.filter((id) => !known.has(id)) };
}

/** One group's questions (subtopicId null: those with no suggestion), oldest first, up to GROUP_MAX. */
async function groupItems({ topicId, subtopicId = null }) {
    const { rows, topics } = await liveSuggestions({ topicId }, true);
    const items = rows
        .filter((r) => (r.pick || null) === (subtopicId || null))
        .slice(0, GROUP_MAX)
        .map((r) => ({ id: r.questionId, topicId: r.topicId, subtopicId: r.pick, guess: r.guess, saved: r.saved, text: r.question.text, options: r.question.options || [] }));
    return { items, topic: topics[0] || null };
}

/**
 * The admin's answers to open suggestions: a subtopicId tags the question
 * (applyTags checks it), null skips it, taking back a pick that was saved
 * unchecked. Either way the suggestion is closed, so neither the list nor the
 * background run brings it back.
 */
async function resolveSuggestions(items) {
    const toTag = items.filter((i) => i.subtopicId);
    const skipped = items.filter((i) => !i.subtopicId).map((i) => i.id);
    if (skipped.length) {
        // Only where the question still carries that pick: a tag the admin set since stays.
        const savedPicks = await prisma.subtopicSuggestion.findMany({
            where: { questionId: { in: skipped }, resolvedAt: null, savedAt: { not: null }, subtopicId: { not: null } },
            select: { questionId: true, subtopicId: true },
        });
        const bySub = new Map();
        for (const r of savedPicks) bySub.set(r.subtopicId, [...(bySub.get(r.subtopicId) || []), r.questionId]);
        for (const [subtopicId, ids] of bySub) {
            await prisma.question.updateMany({ where: { id: { in: ids }, subtopicId }, data: { subtopicId: null } });
        }
    }
    const { saved, refused } = toTag.length ? await applyTags(toTag) : { saved: 0, refused: [] };
    const bad = new Set(refused.map((r) => r.id));
    const closed = items.filter((i) => !bad.has(i.id)).map((i) => i.id);
    if (closed.length) {
        await prisma.subtopicSuggestion.updateMany({ where: { questionId: { in: closed }, resolvedAt: null }, data: { resolvedAt: new Date() } });
    }
    return { saved, skipped: skipped.length, refused };
}

module.exports = {
    FLAG, CALLS_PER_RUN, GROUP_MAX, PICKS_PER_RUN, nextBatch, recordSuggestions, tagBatch, secondBatch, placeBatch, saveOpenPicks, runAutoTag, autoTagStatus, suggestionGroups, groupItems, resolveSuggestions, moveItems, resolveMoves,
};
