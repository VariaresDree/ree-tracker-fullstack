// src/services/modulePack.js
//
// Module packs (Admin › Assigned exams › Import pack): a handout's questions
// and the assigned sets made from them, in one file. A cloud session writes
// the pack (docs/module-packs.md); the admin picks it on a phone, sees the
// preview (a dry run), and imports it in one request.
//
// All or nothing: any problem (an answer that is no option, unbalanced math,
// a topic outside the subject, a set naming a missing item or an existing
// title, unless the pack marks that set to replace it) refuses the whole pack,
// with every problem listed. A question whose
// text, choices and key are already live is reused, not copied, so importing
// the same pack twice adds nothing twice; so is one the bank asks in other
// words, with a warning that shows them (services/repeats.js). A repeat inside
// the pack points at its first. A set already there with the pack's title and
// items is that set, so an import whose reply was lost can be sent again.

'use strict';

const { randomUUID } = require('crypto');
const { hasUnbalancedMath, normalizeSubject } = require('@ree/shared');
const prisma = require('../config/db');
const { resolveQuestionTopic } = require('./topicResolver');
const { buildQuestionCreateData, storageOrder } = require('./reviewService');
const { answerOf, choicesKey, explanationProblems, duplicateTitles, repeatInSet } = require('../schemas/modulePackSchemas');
const { SUBJECT_VARIANTS } = require('../utils/subject');
const questionBankCache = require('./questionBankCache');
const assignedExams = require('./assignedExams');
const { placeFigures } = require('../utils/figures');
const { saveFigures } = require('./figures');
const { stemKey } = require('./questionImport');
const { alreadyAsked } = require('./repeats');
const { needsContext, explanationDoubts } = require('../engine/keyCheck');
const { TX_OPTS } = require('../utils/txOpts');
const { sectionForTitle, sectionKey, homeTopic, titlePrefix } = require('./examPlacement');

const WHOLE_SUBJECT = 'whole subject';

const CREATE_CHUNK = 100;

/** The live questions whose stems are among `keys`: Map stem → ids, oldest first. */
async function liveStems(keys) {
    if (keys.length === 0) return new Map();
    const rows = await prisma.$queryRaw`
        SELECT "id", k FROM (
            SELECT "id", lower(regexp_replace("text", '[[:space:]$]', '', 'g')) AS k, "createdAt" FROM "Question"
        ) q WHERE k = ANY(${keys}::text[]) ORDER BY k, "createdAt" ASC`;
    const out = new Map();
    for (const r of rows) out.set(r.k, [...(out.get(r.k) || []), r.id]);
    return out;
}

/** The pack with its pictures' addresses in the text, and the pictures to save; an address already in the text must be one the app has. */
async function placePackFigures(pack, problems, warnings) {
    const placed = placeFigures(pack);
    problems.push(...placed.problems);
    warnings.push(...placed.warnings);
    if (placed.linked.size) {
        const rows = await prisma.figure.findMany({ where: { id: { in: [...placed.linked.keys()] } }, select: { id: true } });
        const have = new Set(rows.map((r) => r.id));
        for (const [id, ref] of placed.linked) if (!have.has(id)) problems.push(`Item ${ref}: its picture isn't in the app. Put the picture in the pack's figures.`);
    }
    return { pack: placed.pack, files: placed.files };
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

/** The active subtopics of `topicIds`: Map topicId → Map(lower-case name → id). */
async function subtopicsOf(topicIds) {
    const out = new Map(topicIds.map((id) => [id, new Map()]));
    if (!topicIds.length) return out;
    const rows = await prisma.syllabusSubtopic.findMany({ where: { topicId: { in: topicIds }, active: true }, select: { id: true, topicId: true, name: true } });
    for (const r of rows) out.get(r.topicId).set(r.name.trim().toLowerCase(), r.id);
    return out;
}

/**
 * Where each set goes (mutates `sets`): its section, by name or else the one
 * its title suggests; its topic, by name ("Whole subject": none) or else the
 * one most items of the pack's sets with the same "<Name> - " share. Unknown
 * names become problems. Sets `sectionId`/`sectionName` and `topicId`/`topicName`.
 */
async function placeSets(sets, pack, byRef, topics, problems) {
    if (!sets.length) return;
    const all = await prisma.examSection.findMany({ select: { id: true, name: true, normKey: true } });
    const byKey = new Map(all.map((x) => [x.normKey, x]));
    const byId = new Map(all.map((x) => [x.id, x]));
    // Each item's topic id, to pool a handout's sets.
    const topicOfRef = (r) => {
        const x = byRef.get(String(r));
        return x ? topics.get(x.q.topic || pack.topic)?.id || null : null;
    };
    const pools = new Map();
    for (const st of sets) {
        const k = titlePrefix(st.title) || `\u0000${st.title}`;
        if (!pools.has(k)) pools.set(k, new Map());
        const counts = pools.get(k);
        for (const r of st.items) { const t = topicOfRef(r); if (t) counts.set(t, (counts.get(t) || 0) + 1); }
    }
    for (const st of sets) {
        if (st.section !== undefined) {
            const found = byKey.get(sectionKey(st.section));
            if (!found) problems.push(`"${st.title}": no section is named "${st.section}". Sections: ${all.map((x) => x.name).join(', ')}.`);
            st.sectionId = found?.id ?? null;
            st.sectionName = found?.name ?? st.section;
        } else {
            const found = byId.get(sectionForTitle(st.title, st.kind));
            st.sectionId = found?.id ?? null;
            st.sectionName = found?.name ?? null;
        }
        if (st.topic !== undefined) {
            if (st.topic.trim().toLowerCase() === WHOLE_SUBJECT) {
                st.topicId = null;
                st.topicName = 'Whole subject';
            } else {
                const t = topics.get(st.topic);
                st.topicId = t?.id ?? null;
                st.topicName = t?.name ?? st.topic;
            }
        } else {
            const k = titlePrefix(st.title) || `\u0000${st.title}`;
            const pooled = !!titlePrefix(st.title);
            st.topicId = homeTopic(pools.get(k), { pooled });
            st.topicName = st.topicId ? [...topics.values()].find((t) => t?.id === st.topicId)?.name ?? null : 'Whole subject';
        }
    }
}

/**
 * Check a pack (already schema-valid) and, unless it is a dry run or has
 * problems, write it. Returns { ok, problems, warnings, preview, created?, sets? }.
 */
async function importPack(given, userId) {
    const problems = [];
    const warnings = [];
    // First, so the items are compared with the bank's by their final text.
    const { pack, files } = await placePackFigures(given, problems, warnings);
    const subject = normalizeSubject(pack.subject);
    if (!SUBJECT_VARIANTS[subject]) problems.push(`"${pack.subject}" isn't a subject. Use Mathematics, ESAS or EE.`);

    const setTopics = pack.sets.map((st) => st.topic).filter((t) => t && t.trim().toLowerCase() !== WHOLE_SUBJECT);
    const topicNames = [...new Set([pack.topic, ...pack.questions.map((q) => q.topic).filter(Boolean), ...setTopics])];
    const topics = problems.length ? new Map() : await resolveTopics(subject, topicNames, problems);

    // Each question: its key, its stem, and whether it is new.
    const byRef = new Map();
    for (const q of pack.questions) {
        const label = `Item ${q.ref}`;
        if (byRef.has(String(q.ref))) { problems.push(`${label} appears twice in the pack.`); continue; }
        const answer = answerOf(q.answer, q.options, q.explanation);
        if (!answer) problems.push(`${label}: the answer "${q.answer}" is none of its choices.`);
        if (new Set(q.options).size !== q.options.length) problems.push(`${label}: two choices read the same.`);
        if ([q.text, q.explanation, ...q.options].some(hasUnbalancedMath)) problems.push(`${label}: a $ is unmatched (write \\$ for a dollar sign).`);
        const context = needsContext(q);
        if (context) problems.push(`${label} leans on something a learner can't see ("${context}"). Put what it needs in its own text, or attach the picture.`);
        const doubt = explanationDoubts(q.explanation, { text: q.text, answer });
        if (doubt) problems.push(`${label}: its explanation says its numbers or choices don't fit ("${doubt}"). Correct the question, not the explanation.`);
        for (const p of explanationProblems(q.explanation, answer)) problems.push(`${label}: ${p}.`);
        byRef.set(String(q.ref), { q, answer, key: stemKey(q.text), same: choicesKey(q.options, answer) });
    }

    // An item may name a subtopic of its topic; the import tags its question with it.
    const subs = pack.questions.some((q) => q.subtopic) ? await subtopicsOf([...new Set([...topics.values()].map((t) => t?.id).filter(Boolean))]) : new Map();
    for (const [ref, x] of byRef) {
        if (!x.q.subtopic) continue;
        const topic = topics.get(x.q.topic || pack.topic);
        if (!topic) continue;
        const id = subs.get(topic.id)?.get(x.q.subtopic.trim().toLowerCase());
        if (id) { x.subtopicId = id; x.topicId = topic.id; } else problems.push(`Item ${ref}: ${topic.name} has no subtopic "${x.q.subtopic}" (see Admin › Syllabus).`);
    }

    // An item that names its bank question (a pack built from the bank) is that
    // question, whatever older copy shares its text; the text must still match.
    const namedIds = [...new Set([...byRef.values()].map((x) => x.q.id).filter(Boolean))];
    const namedRows = namedIds.length ? await prisma.question.findMany({ where: { id: { in: namedIds } }, select: { id: true, text: true, mergedInto: true } }) : [];
    const rowById = new Map(namedRows.map((r) => [r.id, r]));
    for (const [ref, x] of byRef) {
        if (!x.q.id) continue;
        const row = rowById.get(x.q.id);
        if (!row) problems.push(`Item ${ref}: no question in the bank has the id "${x.q.id}".`);
        else if (stemKey(row.text) !== x.key) problems.push(`Item ${ref}: the bank question "${x.q.id}" has different text. Copy its text exactly, or leave the id out.`);
        else x.named = row.mergedInto || row.id; // a copy since merged: the one that took its place
    }

    const live = await liveStems([...new Set([...byRef.values()].filter((x) => !x.named).map((x) => x.key))]);

    // A live question is reused only when it is the same question: same choices
    // and key, not just the same stem, whichever of the bank's copies that is.
    // Another question under the same stem would otherwise stand in for the
    // handout's. The pack's own subject's copy comes first, then the oldest, so an
    // ESAS paper doesn't take the EE copy of a question ESAS has too. (An explanation pack falls back to the oldest copy; its key
    // check below decides.)
    const liveKey = new Map();
    if (live.size) {
        const rows = await prisma.question.findMany({ where: { id: { in: [...new Set([...live.values()].flat())] } }, select: { id: true, subject: true, options: true, answer: true, mergedInto: true } });
        for (const r of rows) liveKey.set(r.id, { same: choicesKey(r.options, r.answer), own: normalizeSubject(r.subject) === subject, mergedInto: r.mergedInto });
    }
    const liveFor = (x) => {
        const ids = live.get(x.key) || [];
        const same = ids.filter((id) => liveKey.get(id)?.same === x.same);
        const id = same.find((x) => liveKey.get(x).own) ?? same[0] ?? (pack.updateExplanations ? ids[0] : undefined);
        return liveKey.get(id)?.mergedInto || id;
    };

    // What is left may still be in the bank, or earlier in the pack, in other
    // words or with other wrong choices. An explanation pack is about the wording it names, so it skips this.
    const unmatched = pack.updateExplanations || problems.length ? [] : [...byRef].filter(([, x]) => !x.named && x.answer && !liveFor(x));
    const asked = await alreadyAsked(unmatched.map(([, x]) => ({ subject, text: x.q.text, options: x.q.options, answer: x.answer })));
    const askedBy = new Map(unmatched.map(([ref], i) => [ref, asked[i]]));

    const firstOf = new Map(); // a new question's text, choices and key → its first item
    let reused = 0;
    let repeats = 0;
    for (const [ref, x] of byRef) {
        if (x.named) { x.id = x.named; reused += 1; continue; }
        const liveId = liveFor(x);
        if (liveId) { x.id = liveId; reused += 1; continue; }
        const itself = `${x.key}>${x.same}`;
        const first = firstOf.get(itself);
        if (first) { x.id = first.id; x.repeatOf = first.ref; repeats += 1; continue; }
        const other = askedBy.get(ref);
        const earlier = other?.index === undefined ? null : unmatched[other.index][0];
        if (other?.id || earlier) {
            const words = other.text.replace(/\s+/g, ' ');
            warnings.push(`Item ${ref}: ${earlier ? `item ${earlier} asks` : 'the bank asks'} this ${other.otherChoices ? 'with other wrong choices' : 'in other words'}, so that question is used: "${words.length > 160 ? `${words.slice(0, 160)}…` : words}"`);
            if (earlier) { x.id = byRef.get(earlier).id; x.repeatOf = earlier; repeats += 1; } else { x.id = other.id; reused += 1; }
            continue;
        }
        if (x.q.inBank) {
            problems.push(live.has(x.key)
                ? `Item ${ref}: the bank has this question with other choices or another key now. Take it from the bank again.`
                : `Item ${ref}: the pack says the bank has this question, but it isn't there. Take the wording from the bank again, or write its explanation and leave inBank out.`);
            continue;
        }
        if (live.has(x.key)) warnings.push(`Item ${ref}: an older bank question has this text with different choices, so the pack's version is added as a new question.`);
        x.id = randomUUID();
        x.isNew = true;
        firstOf.set(itself, { id: x.id, ref });
    }

    // A reused question takes the item's subtopic only when it has none yet, and
    // only in its own topic; a different tag already on it stays.
    const tags = [];
    const toTag = [...byRef].filter(([, x]) => x.subtopicId && !x.isNew && !x.repeatOf);
    if (toTag.length) {
        const rows = await prisma.question.findMany({ where: { id: { in: [...new Set(toTag.map(([, x]) => x.id))] } }, select: { id: true, topicId: true, subtopicId: true } });
        const rowOf = new Map(rows.map((r) => [r.id, r]));
        const seen = new Set();
        for (const [ref, x] of toTag) {
            const row = rowOf.get(x.id);
            if (!row || seen.has(x.id)) continue;
            seen.add(x.id);
            if (row.topicId !== x.topicId) warnings.push(`Item ${ref}: the bank question is filed under another topic, so its subtopic isn't set.`);
            else if (!row.subtopicId) tags.push({ id: x.id, subtopicId: x.subtopicId });
            else if (row.subtopicId !== x.subtopicId) warnings.push(`Item ${ref}: the bank question is already tagged with another subtopic; that tag stays.`);
        }
    }

    // A question already live keeps its row; with updateExplanations its
    // explanation becomes the pack's, but only where the bank's key is the pack's.
    const updates = [];
    if (pack.updateExplanations) {
        const reusedIds = [...new Set([...byRef.values()].filter((x) => !x.isNew && !x.repeatOf).map((x) => x.id))];
        const rows = reusedIds.length ? await prisma.question.findMany({ where: { id: { in: reusedIds } }, select: { id: true, answer: true, fixedExplanation: true } }) : [];
        const liveRow = new Map(rows.map((r) => [r.id, r]));
        const seen = new Set();
        for (const [ref, x] of byRef) {
            const row = liveRow.get(x.id);
            if (!row || seen.has(x.id) || !x.answer) continue;
            seen.add(x.id);
            if (String(row.answer).trim() !== x.answer.trim()) {
                problems.push(`Item ${ref}: the bank's key is "${row.answer}" but the pack's is "${x.answer}". Settle the key in Questions to check first.`);
            } else if ((row.fixedExplanation || '').trim() !== x.q.explanation.trim()) {
                updates.push({ id: x.id, explanation: x.q.explanation, before: row.fixedExplanation });
            }
        }
    }

    // Each set: its items as ids, a repeat left out once.
    const existing = new Map((await prisma.assignedExam.findMany({ select: { id: true, title: true } })).map((e) => [e.title.trim().toLowerCase(), e.id]));
    const takenIds = pack.sets.filter((s) => !s.replace).map((s) => existing.get(s.title.toLowerCase())).filter(Boolean);
    const takenRows = takenIds.length ? await prisma.assignedExam.findMany({ where: { id: { in: takenIds } }, select: { id: true, status: true, questionIds: true } }) : [];
    const sets = pack.sets.map((s) => {
        const taken = existing.has(s.title.toLowerCase());
        const replaces = taken ? existing.get(s.title.toLowerCase()) : null;
        if (s.replace && !taken) problems.push(`"${s.title}" is marked to replace a set, but no set has that title.`);
        const ids = [];
        for (const r of s.items) {
            const x = byRef.get(String(r));
            if (!x) { problems.push(`"${s.title}" lists item ${r}, which isn't in the pack.`); continue; }
            if (ids.includes(x.id)) { warnings.push(repeatInSet(s.title, r)); continue; }
            ids.push(x.id);
        }
        const there = taken && !s.replace ? takenRows.find((e) => e.id === existing.get(s.title.toLowerCase())) : null;
        const already = there && there.questionIds?.join() === ids.join() ? there : null;
        if (!s.replace && taken && !already) problems.push(`A set named "${s.title}" already exists with other items. Rename it in the pack, delete the old one, or mark the pack's set "replace": true to update it.`);
        return { ...s, ids, already, replaces: s.replace ? replaces : null };
    });

    problems.push(...duplicateTitles(pack.sets));
    await placeSets(sets, pack, byRef, topics, problems);

    const preview = {
        subject,
        topic: topics.get(pack.topic)?.name || pack.topic,
        questions: { total: pack.questions.length, new: firstOf.size, reused, repeats, updated: updates.length, tagged: tags.length },
        sets: sets.map((s) => ({
            title: s.title, kind: s.kind, items: s.ids.length, minutes: s.timeLimitMins,
            // How many the pack lists, when some are left out as repeats.
            ...(s.items.length !== s.ids.length ? { listed: s.items.length } : {}),
            // A replaced set keeps its place unless the pack names one (null: kept).
            section: s.replaces && s.section === undefined ? null : s.sectionName ?? null,
            topic: s.replaces && s.topic === undefined ? null : s.topicName ?? null,
            ...(s.replaces ? { replaces: true } : {}),
            ...(s.already ? { already: s.already.status } : {}),
        })),
        publish: pack.publish,
        ...(files.length ? { pictures: files.length } : {}),
    };
    if (problems.length || pack.dryRun) return { ok: problems.length === 0, problems, warnings, preview };

    const rows = [...byRef.values()].filter((x) => x.isNew).map(({ q, answer, id, subtopicId }) => {
        const topic = topics.get(q.topic || pack.topic);
        const data = buildQuestionCreateData({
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
        return subtopicId ? { ...data, subtopicId } : data;
    });
    // One transaction for the questions, the explanations and the sets: a set
    // that can't be made (a title another import just took) leaves nothing behind.
    const made = await prisma.$transaction(async (tx) => {
        if (files.length) await saveFigures(files, tx);
        for (let i = 0; i < rows.length; i += CREATE_CHUNK) await tx.question.createMany({ data: rows.slice(i, i + CREATE_CHUNK) });
        if (updates.length) {
            // One statement for every explanation, and the old text kept in QuestionVersion.
            const ids = updates.map((u) => u.id);
            const texts = updates.map((u) => u.explanation);
            await tx.$executeRaw`
                UPDATE "Question" AS q SET "fixedExplanation" = v.e, "explanationStatus" = 'PENDING'
                FROM unnest(${ids}::text[], ${texts}::text[]) AS v(id, e) WHERE q."id" = v.id`;
            await tx.questionVersion.createMany({
                data: updates.map((u) => ({ questionId: u.id, action: 'LIVE_EDIT', editor: userId || null, snapshot: { fixedExplanation: u.before, via: 'module-pack' } })),
            });
        }
        const bySub = new Map();
        for (const t of tags) bySub.set(t.subtopicId, [...(bySub.get(t.subtopicId) || []), t.id]);
        for (const [subtopicId, ids] of bySub) await tx.question.updateMany({ where: { id: { in: ids }, subtopicId: null }, data: { subtopicId } });
        const out = [];
        for (const s of sets) {
            if (s.already) {
                out.push({ ...(await assignedExams.publishDraft(s.already.id, { tx, publish: pack.publish })), already: s.already.status });
                continue;
            }
            if (s.replaces) {
                out.push({
                    ...(await assignedExams.replaceItems(s.replaces, {
                        questionIds: s.ids, timeLimitSecs: s.timeLimitMins * 60, description: s.description, kind: s.kind,
                        // A replaced set keeps its place unless the pack names one.
                        ...(s.section !== undefined ? { sectionId: s.sectionId } : {}),
                        ...(s.topic !== undefined ? { topicId: s.topicId } : {}),
                        ...(s.order !== undefined ? { sortOrder: s.order } : {}),
                    }, { tx })),
                    replaced: true,
                });
                continue;
            }
            out.push(await assignedExams.create({
                title: s.title,
                description: s.description,
                questionIds: s.ids,
                timeLimitSecs: s.timeLimitMins * 60,
                status: pack.publish ? 'published' : 'draft',
                kind: s.kind,
                sectionId: s.sectionId,
                topicId: s.topicId,
                sortOrder: s.order ?? 0,
            }, userId, { tx, quiet: true }));
        }
        return out;
    }, TX_OPTS);
    questionBankCache.invalidateAll();
    // Learners hear once of every set this pack published, after it is saved.
    assignedExams.announceMany(made.filter((e) => e.status === 'published' && !e.replaced && e.already !== 'published'));

    return {
        ok: true, problems, warnings, preview, created: rows.length, updated: updates.length, tagged: tags.length,
        sets: made.map((e) => ({ id: e.id, title: e.title, items: e.questionIds.length, status: e.status, ...(e.replaced ? { replaced: true } : {}) })),
    };
}

module.exports = { importPack, answerOf };
