// src/services/modulePack.js
//
// Module packs (Admin › Assigned exams › Import pack): a handout's questions
// and the assigned sets made from them, in one file. A cloud session writes
// the pack (docs/module-packs.md); the admin picks it on a phone, sees the
// preview (a dry run), and imports it in one request.
//
// All or nothing: any problem (an answer that is no option, unbalanced math,
// a topic outside the subject, a set naming a missing item or an existing
// title) refuses the whole pack, with every problem listed. A question whose
// stem is already live is reused, not copied, so importing the same pack
// twice adds nothing twice; a repeat inside the pack points at its first.

'use strict';

const { randomUUID } = require('crypto');
const { hasUnbalancedMath, normalizeSubject } = require('@ree/shared');
const prisma = require('../config/db');
const { resolveQuestionTopic } = require('./topicResolver');
const { buildQuestionCreateData, storageOrder } = require('./reviewService');
const { answerOf } = require('../schemas/modulePackSchemas');
const { SUBJECT_VARIANTS } = require('../utils/subject');
const questionBankCache = require('./questionBankCache');
const assignedExams = require('./assignedExams');
const { stemKey, TX_OPTS } = require('./questionImport');

const CREATE_CHUNK = 100;

/** The live questions whose stems are among `keys`: Map stem → id. */
async function liveStems(keys) {
    if (keys.length === 0) return new Map();
    const rows = await prisma.$queryRaw`
        SELECT DISTINCT ON (k) "id", k FROM (
            SELECT "id", lower(regexp_replace("text", '[[:space:]$]', '', 'g')) AS k, "createdAt" FROM "Question"
        ) q WHERE k = ANY(${keys}::text[]) ORDER BY k, "createdAt" ASC`;
    return new Map(rows.map((r) => [r.k, r.id]));
}

/** Each distinct topic the pack names, resolved in its subject; unknown ones become problems. */
async function resolveTopics(subject, names, problems) {
    const topics = new Map();
    for (const name of names) {
        try {
            topics.set(name, await resolveQuestionTopic(subject, name));
        } catch (err) {
            if (err.code !== 'UNKNOWN_TOPIC') throw err;
            problems.push(err.message);
        }
    }
    return topics;
}

/**
 * Check a pack (already schema-valid) and, unless it is a dry run or has
 * problems, write it. Returns { ok, problems, warnings, preview, created?, sets? }.
 */
async function importPack(pack, userId) {
    const problems = [];
    const warnings = [];
    const subject = normalizeSubject(pack.subject);
    if (!SUBJECT_VARIANTS[subject]) problems.push(`"${pack.subject}" isn't a subject. Use Mathematics, ESAS or EE.`);

    const topicNames = [...new Set([pack.topic, ...pack.questions.map((q) => q.topic).filter(Boolean)])];
    const topics = problems.length ? new Map() : await resolveTopics(subject, topicNames, problems);

    // Each question: its key, its stem, and whether it is new.
    const byRef = new Map();
    for (const q of pack.questions) {
        const label = `Item ${q.ref}`;
        if (byRef.has(String(q.ref))) { problems.push(`${label} appears twice in the pack.`); continue; }
        const answer = answerOf(q.answer, q.options);
        if (!answer) problems.push(`${label}: the answer "${q.answer}" is none of its choices.`);
        if (new Set(q.options).size !== q.options.length) problems.push(`${label}: two choices read the same.`);
        if ([q.text, q.explanation, ...q.options].some(hasUnbalancedMath)) problems.push(`${label}: a $ is unmatched (write \\$ for a dollar sign).`);
        byRef.set(String(q.ref), { q, answer, key: stemKey(q.text) });
    }

    const live = await liveStems([...new Set([...byRef.values()].map((x) => x.key))]);
    const firstOfStem = new Map();
    let reused = 0;
    let repeats = 0;
    for (const [ref, x] of byRef) {
        if (live.has(x.key)) { x.id = live.get(x.key); reused += 1; continue; }
        if (firstOfStem.has(x.key)) { x.id = firstOfStem.get(x.key).id; x.repeatOf = firstOfStem.get(x.key).ref; repeats += 1; continue; }
        x.id = randomUUID();
        x.isNew = true;
        firstOfStem.set(x.key, { id: x.id, ref });
    }

    // Each set: its items as ids, a repeat left out once.
    const existingTitles = new Set((await prisma.assignedExam.findMany({ select: { title: true } })).map((e) => e.title.trim().toLowerCase()));
    const sets = pack.sets.map((s) => {
        if (existingTitles.has(s.title.toLowerCase())) problems.push(`A set named "${s.title}" already exists. Rename it in the pack, or delete the old one.`);
        const ids = [];
        for (const r of s.items) {
            const x = byRef.get(String(r));
            if (!x) { problems.push(`"${s.title}" lists item ${r}, which isn't in the pack.`); continue; }
            if (ids.includes(x.id)) { warnings.push(`"${s.title}": item ${r} repeats an earlier item, so it's left out once.`); continue; }
            ids.push(x.id);
        }
        return { ...s, ids };
    });

    const preview = {
        subject,
        topic: topics.get(pack.topic)?.name || pack.topic,
        questions: { total: pack.questions.length, new: firstOfStem.size, reused, repeats },
        sets: sets.map((s) => ({ title: s.title, kind: s.kind, items: s.ids.length, minutes: s.timeLimitMins })),
        publish: pack.publish,
    };
    if (problems.length || pack.dryRun) return { ok: problems.length === 0, problems, warnings, preview };

    const rows = [...byRef.values()].filter((x) => x.isNew).map(({ q, answer, id }) => {
        const topic = topics.get(q.topic || pack.topic);
        return buildQuestionCreateData({
            subject,
            subtopic: topic?.name || q.topic || pack.topic,
            text: q.text,
            // Stored in a fresh order, as every new live question is.
            options: storageOrder(q.options),
            answer,
            fixedExplanation: q.explanation,
            difficulty: q.difficulty ?? 2,
            type: q.type || 'calculation',
            bloomLevel: q.type === 'conceptual' ? 'UNDERSTAND' : 'APPLY',
            source: pack.source || 'module-pack',
        }, topic, id);
    });
    const chunks = [];
    for (let i = 0; i < rows.length; i += CREATE_CHUNK) chunks.push(prisma.question.createMany({ data: rows.slice(i, i + CREATE_CHUNK) }));
    if (chunks.length) await prisma.$transaction(chunks, TX_OPTS);
    questionBankCache.invalidateAll();

    const made = [];
    for (const s of sets) {
        const exam = await assignedExams.create({
            title: s.title,
            description: s.description,
            questionIds: s.ids,
            timeLimitSecs: s.timeLimitMins * 60,
            status: pack.publish ? 'published' : 'draft',
            kind: s.kind,
        }, userId);
        made.push({ id: exam.id, title: exam.title, items: exam.questionIds.length, status: exam.status });
    }
    return { ok: true, problems, warnings, preview, created: rows.length, sets: made };
}

module.exports = { importPack, answerOf };
