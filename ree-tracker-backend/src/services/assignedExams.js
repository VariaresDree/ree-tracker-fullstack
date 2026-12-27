// src/services/assignedExams.js
//
// Exams the admin puts together from the question bank (Admin › Assigned exams)
// for every learner to take (Exams › Assigned). An exam keeps question IDS: a
// key fixed in the bank is fixed here too, and a question deleted from the
// bank drops out when the exam is read (`missing` counts them for the admin).
//
// A sitting of an exam is an ordinary ExamSession, tagged in its config with
// `assignedExamId` by examHistory.finalizeSession (tagFor checks it belongs).
// The reviewer's results and the class average read those tags.

'use strict';

const prisma = require('../config/db');
const { normalizeSubject, mainSubject, fallbackDisplayName, matchOption } = require('@ree/shared');
const { explanationProblems } = require('../schemas/modulePackSchemas');
const questionPool = require('./questionPool');
const { lockedQuestionIds } = require('./answerGate');
const pushService = require('./pushService');
const logger = require('../utils/logger');
const questionBankCache = require('./questionBankCache');
const { MIN_ITEMS } = require('../schemas/assignedExamSchemas');
const { sectionForTitle, kindForSection, homeTopic } = require('./examPlacement');

class AssignedExamError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const LIST_SELECT = {
    id: true, title: true, description: true, subject: true, questionIds: true, timeLimitSecs: true,
    status: true, publishedAt: true, createdAt: true, updatedAt: true, opensAt: true, closesAt: true, locked: true, kind: true,
    // Where it sits in the lists: its section, its syllabus topic (null: the whole subject), its place.
    sectionId: true, topicId: true, sortOrder: true, section: { select: { name: true } },
};

const SECTION_SELECT = { id: true, name: true, mode: true, sortOrder: true };

// What a push calls each kind of set.
const KIND_NAME = { exam: 'exam', quiz: 'quiz', 'problem-set': 'problem set', 'practice-set': 'practice set' };

/**
 * Whether learners may start it now: 'open', 'locked' (the admin's lock),
 * 'upcoming' (before it opens) or 'closed' (from when it closes).
 */
function availabilityOf(exam, now = new Date()) {
    if (exam.locked) return 'locked';
    if (exam.opensAt && new Date(exam.opensAt) > now) return 'upcoming';
    if (exam.closesAt && new Date(exam.closesAt) <= now) return 'closed';
    return 'open';
}

const NOT_OPEN = {
    locked: 'Your reviewer has locked this exam for now.',
    upcoming: 'This exam isn’t open yet.',
    closed: 'This exam has closed.',
};

/** Refuses a start (alone or as a battle) unless the exam is open now. */
function assertOpen(exam) {
    const state = availabilityOf(exam);
    if (state !== 'open') throw new AssignedExamError(409, NOT_OPEN[state]);
}

// What the builder shows of each picked question (the admin sees the key).
const ADMIN_QUESTION_SELECT = {
    id: true, subject: true, subtopic: true, text: true, options: true, answer: true,
    fixedExplanation: true, difficulty: true, difficultyTier: true, irtB: true, type: true, isFlagged: true,
};

// What a learner's device needs to run the exam (the retake path's shape).
const RUN_SELECT = {
    id: true, subject: true, subtopic: true, text: true, options: true, answer: true, fixedExplanation: true, type: true, difficulty: true,
    // The finer syllabus tag, for the results by subtopic.
    syllabusSubtopic: { select: { name: true } },
};

// A learner sees the class average only once this many have taken the exam:
// with two, each could work out the other's score.
const CLASS_MIN = 3;
const PASS = 70;

/**
 * Pure: an exam's questions counted by subject and label (topicsByExam) → what
 * it covers, [{ subject, topic, count }], biggest share first. The lists sort and
 * filter by these; `subtopic` holds the topic's name.
 */
function topicsOf(groups) {
    const counts = new Map();
    for (const g of groups || []) {
        const subject = normalizeSubject(g.subject);
        const key = `${subject}\u0000${g.subtopic}`;
        const was = counts.get(key);
        if (was) was.count += g.n;
        else counts.set(key, { subject, topic: g.subtopic, count: g.n });
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

/**
 * Every listed exam's topics, counted in the database: a few rows a set, not one
 * per question (15,444 of them crossed the network). The bank is scanned once
 * and matched, which beats looking each question up. A question gone from the
 * bank isn't counted.
 */
async function topicsByExam(exams) {
    const rows = exams.length ? await prisma.$queryRaw`
        WITH "bank" AS MATERIALIZED (SELECT "id", "subject", "subtopic" FROM "Question")
        SELECT e."id" AS "setId", b."subject", b."subtopic", COUNT(*)::int AS "n"
        FROM "AssignedExam" e
        CROSS JOIN LATERAL unnest(e."questionIds") AS picked("id")
        JOIN "bank" b ON b."id" = picked."id"
        WHERE e."id" = ANY(${exams.map((e) => e.id)}::text[])
        GROUP BY 1, 2, 3` : [];
    const bySet = new Map(exams.map((e) => [e.id, []]));
    for (const r of rows) bySet.get(r.setId)?.push(r);
    return new Map([...bySet].map(([id, groups]) => [id, topicsOf(groups)]));
}

/** The ids still in the bank, in the exam's order, and how many dropped out. */
async function liveQuestions(questionIds, select, client = prisma) {
    const questions = await questionPool.byIds(questionIds, select, client);
    return { questions, missing: (questionIds?.length || 0) - questions.length };
}

/**
 * Finished sittings tagged with these exams, oldest first. A sitting the
 * learner deleted from Past sittings (`hiddenFromHistory`) is left out: it is
 * no longer a try, a best or a first score, the exam goes back to "To take",
 * and the reviewer's results and the class average drop it (owner's decision,
 * 2026-11-26; it used to count on). Its answers still count toward ability
 * and analytics. Undo (examHistory.unhideSession) brings it back.
 */
async function sittingsFor(examIds) {
    if (!examIds.length) return [];
    return prisma.$queryRaw`
        SELECT "id", "userId", "score", "totalQuestions", "mode", "createdAt", "timeTakenSecs",
               "config"->>'finalizedAt' AS "finalizedAt",
               "config"->>'assignedExamId' AS "examId"
        FROM "ExamSession"
        WHERE "config"->>'assignedExamId' = ANY(${examIds}::text[])
          AND "config"->>'finalizedAt' IS NOT NULL
          AND COALESCE("config"->>'hiddenFromHistory', 'false') <> 'true'
          AND "totalQuestions" > 0
        ORDER BY "createdAt" ASC`;
}

const pctOf = (row) => Math.round((row.score / row.totalQuestions) * 100);

/**
 * Pure: sittings (oldest first) → per exam, per learner, the first sitting
 * (the honest one), the best, how many and the last; and the class's numbers,
 * from first sittings.
 */
function summarize(rows) {
    const byExam = new Map();
    for (const r of rows || []) {
        if (!byExam.has(r.examId)) byExam.set(r.examId, new Map());
        const learners = byExam.get(r.examId);
        const pct = pctOf(r);
        const was = learners.get(r.userId);
        if (!was) {
            learners.set(r.userId, { userId: r.userId, first: pct, firstSessionId: r.id, firstMode: r.mode, firstTimeSecs: r.timeTakenSecs ?? null, firstAt: r.finalizedAt || r.createdAt, best: pct, attempts: 1, last: r.createdAt, lastSessionId: r.id });
        } else {
            Object.assign(was, { best: Math.max(was.best, pct), attempts: was.attempts + 1, last: r.createdAt, lastSessionId: r.id });
        }
    }
    const out = {};
    for (const [examId, learners] of byExam) {
        const list = [...learners.values()];
        const firsts = list.map((l) => l.first);
        out[examId] = {
            learners: list,
            takers: list.length,
            average: Math.round(firsts.reduce((a, b) => a + b, 0) / list.length),
            passed: firsts.filter((p) => p >= PASS).length,
        };
    }
    return out;
}

// A time of 0 or none is unknown (an older sitting, or a clock that never ran): it sorts after every known time.
const knownTime = (secs) => (Number.isFinite(secs) && secs > 0 ? secs : null);
const byTime = (a, b) => (knownTime(a) ?? Infinity) - (knownTime(b) ?? Infinity) || 0;

/**
 * Pure: a set's learners (summarize) in ranking order, each with `rank`: first
 * try's score, then its time, then who finished first.
 */
function rankFirsts(learners) {
    return [...learners]
        .sort((a, b) => b.first - a.first
            || byTime(a.firstTimeSecs, b.firstTimeSecs)
            || new Date(a.firstAt) - new Date(b.firstAt)
            || (a.userId < b.userId ? -1 : 1))
        .map((l, i) => ({ ...l, rank: i + 1 }));
}

async function listForAdmin() {
    const exams = await prisma.assignedExam.findMany({ orderBy: { updatedAt: 'desc' }, select: LIST_SELECT });
    const [rows, topics] = await Promise.all([sittingsFor(exams.map((e) => e.id)), topicsByExam(exams)]);
    const stats = summarize(rows);
    return exams.map((e) => ({
        ...e, itemCount: e.questionIds.length, availability: availabilityOf(e), topics: topics.get(e.id),
        takers: stats[e.id]?.takers || 0, average: stats[e.id]?.average ?? null,
    }));
}

async function getForAdmin(id) {
    const exam = await prisma.assignedExam.findUnique({ where: { id }, select: LIST_SELECT });
    if (!exam) throw new AssignedExamError(404, 'That exam isn’t there any more.');
    const [{ questions, missing }, rows] = await Promise.all([liveQuestions(exam.questionIds, ADMIN_QUESTION_SELECT), sittingsFor([id])]);
    return { ...exam, questions, missing, takers: summarize(rows)[id]?.takers || 0 };
}

/**
 * The fields to store for `input` (already validated), with the questions
 * deleted from the bank since the admin picked them left out. Refuses an exam
 * that would be left too short.
 */
async function prepare(input, prior = null, client = prisma) {
    const { questions } = await liveQuestions(input.questionIds, { id: true, subject: true, topicId: true }, client);
    if (questions.length < MIN_ITEMS) {
        throw new AssignedExamError(422, questions.length === 0
            ? 'None of those questions are still in the bank. Pick others.'
            : `Only ${questions.length} of those questions are still in the bank. Pick at least ${MIN_ITEMS}.`);
    }
    const publishing = input.status === 'published';
    // Most of its questions' subject: a paper may reuse a few filed under another.
    const subject = mainSubject(questions) || questions[0].subject;
    const place = await placement(input, prior, questions, subject, client);
    return {
        title: input.title,
        description: input.description,
        questionIds: questions.map((q) => q.id),
        subject,
        timeLimitSecs: input.timeLimitSecs,
        status: input.status,
        ...place,
        opensAt: input.opensAt ?? null,
        closesAt: input.closesAt ?? null,
        // Posted once: re-saving a published exam keeps its date in learners' lists.
        publishedAt: publishing ? (prior?.publishedAt || new Date()) : null,
    };
}

// `undefined` (left out) keeps what the set had, or for a new set takes the suggestion; null clears.
const given = (value, prior, key) => (value !== undefined ? value : prior && prior[key] !== undefined ? prior[key] : undefined);

/** A syllabus topic for a set of `subject`, or a refusal the admin can act on. */
async function checkedTopic(topicId, subject, client = prisma) {
    const topic = await client.topic.findUnique({ where: { id: topicId }, select: { id: true, subject: true, name: true, active: true } });
    if (!topic || !topic.active) throw new AssignedExamError(422, 'That topic isn’t in the syllabus any more. Pick another.');
    if (normalizeSubject(topic.subject) !== subject) {
        throw new AssignedExamError(422, `${topic.name} is under ${normalizeSubject(topic.subject)}; most of this set's questions are ${subject}.`);
    }
    return topic;
}

/**
 * Where a set sits: its section (as given or as it was; a new set's from its
 * title, examPlacement.sectionForTitle), its topic (likewise; a new set's the
 * one 70% of its items share, else the whole subject), its place, and the
 * stored kind its section implies.
 */
async function placement(input, prior, questions, subject, client = prisma) {
    let sectionId = given(input.sectionId, prior, 'sectionId');
    let section = null;
    if (sectionId === undefined) {
        section = await client.examSection.findUnique({ where: { id: sectionForTitle(input.title, input.kind) }, select: SECTION_SELECT });
        sectionId = section?.id ?? null;
    } else if (sectionId) {
        section = await client.examSection.findUnique({ where: { id: sectionId }, select: SECTION_SELECT });
        if (!section) throw new AssignedExamError(422, 'That section isn’t there any more. Pick another.');
    }
    let topicId = given(input.topicId, prior, 'topicId');
    if (topicId === undefined) {
        const counts = new Map();
        for (const q of questions) if (q.topicId) counts.set(q.topicId, (counts.get(q.topicId) || 0) + 1);
        topicId = homeTopic(counts);
    } else if (topicId) {
        await checkedTopic(topicId, subject, client);
    }
    return {
        sectionId,
        topicId,
        sortOrder: given(input.sortOrder, prior, 'sortOrder') ?? 0,
        kind: kindForSection(section) ?? input.kind ?? prior?.kind ?? 'exam',
    };
}

/** "Fri, Nov 28, 8:00 AM", Philippine time: a push is read away from the app. */
const manilaWhen = (at) => new Date(at).toLocaleString('en-US', {
    timeZone: 'Asia/Manila', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

/**
 * What a push says about `exams` (those learners can start or will soon): one
 * names its kind, items and when it opens; several are named together. Null
 * when there is nothing to start: a locked or already closed exam says nothing.
 */
const NAMED = 3;
function noticeFor(exams) {
    const live = exams.filter((e) => !['locked', 'closed'].includes(availabilityOf(e)));
    if (live.length === 0) return null;
    if (live.length === 1) {
        const [exam] = live;
        const items = `${exam.questionIds.length} items`;
        return {
            title: exam.section?.name ? `${exam.section.name}: a new set from your reviewer` : `New ${KIND_NAME[exam.kind] || 'exam'} from your reviewer`,
            body: availabilityOf(exam) === 'upcoming'
                ? `${exam.title} · ${items}. Opens ${manilaWhen(exam.opensAt)}.`
                : `${exam.title} · ${items}. Take it on Exams › Assigned.`,
        };
    }
    const named = live.slice(0, NAMED).map((e) => e.title).join(' · ');
    const rest = live.length > NAMED ? ` and ${live.length - NAMED} more` : '';
    return { title: 'New sets from your reviewer', body: `${live.length} sets: ${named}${rest}. Take them on Exams › Assigned.` };
}

/**
 * Learners who turned on notifications hear of exams the first time they are
 * published: one push per learner, however many sets a module pack adds. Best
 * effort; callers don't wait for it.
 */
function announceMany(exams) {
    const notice = noticeFor(exams || []);
    if (!notice) return Promise.resolve();
    return prisma.deviceToken.findMany({ where: { user: { role: 'USER' } }, distinct: ['userId'], select: { userId: true } })
        .then((rows) => Promise.all(rows.map((r) => pushService.sendToUser(r.userId, { ...notice, data: { route: '/exams?tab=assigned' } }))))
        .catch((err) => logger.warn('assigned exam announce failed', { examIds: exams.map((e) => e.id), error: err.message }));
}

const announce = (exam) => announceMany([exam]);

/**
 * `tx`: a transaction's client (a module pack writes its questions and sets in
 * one); `quiet`: the caller announces, once for all its sets.
 */
async function create(input, userId, { tx = prisma, quiet = false } = {}) {
    const data = await prepare(input, null, tx);
    const exam = await tx.assignedExam.create({ data: { ...data, createdBy: userId }, select: LIST_SELECT });
    if (exam.status === 'published' && !quiet) announce(exam);
    return exam;
}

/**
 * A set's items replaced (a module pack's `replace` set): its time and, when
 * given, its description, kind, section, topic and place change with them;
 * its title, status, dates and sittings stay. Inside the pack's transaction, so it is never announced.
 */
async function replaceItems(id, { questionIds, timeLimitSecs, description, kind, sectionId, topicId, sortOrder }, { tx = prisma } = {}) {
    const prior = await tx.assignedExam.findUnique({ where: { id }, select: LIST_SELECT });
    if (!prior) throw new AssignedExamError(404, 'That exam isn’t there any more.');
    const { section: _section, ...was } = prior;
    const data = await prepare({
        ...was,
        description: description ?? prior.description,
        kind: kind ?? prior.kind,
        // A pack that names where the set sits moves it; otherwise it stays.
        ...(sectionId !== undefined ? { sectionId } : {}),
        ...(topicId !== undefined ? { topicId } : {}),
        ...(sortOrder !== undefined ? { sortOrder } : {}),
        questionIds,
        timeLimitSecs,
    }, prior, tx);
    return tx.assignedExam.update({ where: { id }, data, select: LIST_SELECT });
}

/** A set as it is, or published when it is a draft and `publish` is on. Inside a pack's transaction, so it is never announced here. */
async function publishDraft(id, { tx = prisma, publish }) {
    const exam = await tx.assignedExam.findUnique({ where: { id }, select: LIST_SELECT });
    if (!exam) throw new AssignedExamError(404, 'That exam isn’t there any more.');
    if (!publish || exam.status !== 'draft') return exam;
    return tx.assignedExam.update({ where: { id }, data: { status: 'published', publishedAt: exam.publishedAt || new Date() }, select: LIST_SELECT });
}

async function update(id, input, { quiet = false } = {}) {
    const prior = await prisma.assignedExam.findUnique({ where: { id }, select: { publishedAt: true, sectionId: true, topicId: true, sortOrder: true, kind: true } });
    if (!prior) throw new AssignedExamError(404, 'That exam isn’t there any more.');
    const exam = await prisma.assignedExam.update({ where: { id }, data: await prepare(input, prior), select: LIST_SELECT });
    // Published for the first time: a re-save or a republish after a draft spell keeps its date and stays quiet.
    const first = exam.status === 'published' && !prior.publishedAt;
    if (first && !quiet) announce(exam);
    return quiet ? { exam, first } : exam;
}

/**
 * A module's sets published or taken back together (the list's card More):
 * each saved quietly, then learners hear once of the ones published for the
 * first time, as after a module pack.
 */
async function setStatusMany(ids, status, { quiet = false } = {}) {
    const saved = [];
    const firsts = [];
    try {
        for (const id of ids) {
            const exam = await prisma.assignedExam.findUnique({ where: { id }, select: LIST_SELECT });
            if (!exam) throw new AssignedExamError(404, 'One of those exams isn’t there any more.');
            const { exam: done, first } = await update(id, { ...exam, status }, { quiet: true });
            saved.push(done);
            if (first) firsts.push(done);
        }
    } finally {
        // Refused partway, the sets before it are saved, and the router's hook skips a refusal.
        questionBankCache.invalidateAll();
    }
    if (!quiet) announceMany(firsts);
    return saved;
}

/** Publish or take back to draft, lock or unlock, re-sort, without resending the questions. */
async function setStatus(id, { status, locked, kind }) {
    const exam = await prisma.assignedExam.findUnique({ where: { id }, select: LIST_SELECT });
    if (!exam) throw new AssignedExamError(404, 'That exam isn’t there any more.');
    const rest = { ...(locked !== undefined ? { locked } : {}), ...(kind !== undefined ? { kind } : {}) };
    if (status === undefined) return prisma.assignedExam.update({ where: { id }, data: rest, select: LIST_SELECT });
    const saved = await update(id, { ...exam, ...(kind !== undefined ? { kind } : {}), status });
    return locked === undefined ? saved : prisma.assignedExam.update({ where: { id }, data: { locked }, select: LIST_SELECT });
}

/**
 * Sets arranged (Admin › Assigned exams › Arrange): `ids` in their new order
 * (each set's sortOrder is its place, unless `keepOrder`), and, when given,
 * moved to a section and/or a topic (null: Unsorted, or the whole subject).
 * One transaction.
 */
async function arrange({ ids, sectionId, topicId, keepOrder = false }) {
    return prisma.$transaction(async (tx) => {
        const exams = await tx.assignedExam.findMany({ where: { id: { in: ids } }, select: { id: true, subject: true } });
        if (exams.length !== ids.length) throw new AssignedExamError(404, 'One of those exams isn’t there any more.');
        let section = null;
        if (sectionId) {
            section = await tx.examSection.findUnique({ where: { id: sectionId }, select: SECTION_SELECT });
            if (!section) throw new AssignedExamError(422, 'That section isn’t there any more. Pick another.');
        }
        if (topicId) for (const subject of new Set(exams.map((e) => e.subject))) await checkedTopic(topicId, subject, tx);
        for (const [i, id] of ids.entries()) {
            await tx.assignedExam.update({
                where: { id },
                data: {
                    ...(keepOrder ? {} : { sortOrder: i }),
                    ...(sectionId !== undefined ? { sectionId, ...(section ? { kind: kindForSection(section) } : {}) } : {}),
                    ...(topicId !== undefined ? { topicId } : {}),
                },
            });
        }
        const saved = await tx.assignedExam.findMany({ where: { id: { in: ids } }, select: LIST_SELECT });
        const byId = new Map(saved.map((e) => [e.id, e]));
        return ids.map((id) => byId.get(id));
    }, { timeout: 30000 });
}

/**
 * What both lists place sets by: the sections in order and the syllabus's
 * active topics (each subject's in its order), so a topic with no sets yet
 * still shows for the admin.
 */
async function listContext() {
    const [sections, topics] = await Promise.all([
        prisma.examSection.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: SECTION_SELECT }),
        prisma.topic.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, subject: true, name: true, sortOrder: true } }),
    ]);
    return { sections, syllabus: topics.map((t) => ({ ...t, subject: normalizeSubject(t.subject) })) };
}

/**
 * When the learner last opened Exams › Assigned: the stored time, else when
 * they joined, else the epoch (no user row).
 */
async function seenAtFor(userId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { assignedSeenAt: true, createdAt: true } });
    return user?.assignedSeenAt || user?.createdAt || new Date(0);
}

/** Stamp "now" as the learner's seen time; `previous` is what it was before. */
async function markSeen(userId) {
    const previous = await seenAtFor(userId);
    const seenAt = new Date();
    await prisma.user.update({ where: { id: userId }, data: { assignedSeenAt: seenAt } });
    return { seenAt, previous };
}

async function remove(id) {
    const { count } = await prisma.assignedExam.deleteMany({ where: { id } });
    if (count === 0) throw new AssignedExamError(404, 'That exam isn’t there any more.');
}

/** This learner's latest answer to each question of these exams, in one read: Map questionId → isCorrect. */
async function latestAnswers(userId, exams) {
    const ids = [...new Set(exams.flatMap((e) => e.questionIds || []))];
    if (!userId || !ids.length) return new Map();
    const rows = await prisma.questionAttempt.findMany({
        where: { userId, questionId: { in: ids } },
        orderBy: { createdAt: 'desc' },
        distinct: ['questionId'],
        select: { questionId: true, isCorrect: true },
    });
    return new Map(rows.map((r) => [r.questionId, r.isCorrect]));
}

// The published sets and what each covers: the same for every learner. It reads
// all the sets and what each covers (6.7 s a visit on 2026-12-22), so it is
// kept until a set or a question changes. Whether a set is open is judged per
// request, never kept. `stamp` tells a set changed by a script or another server,
// which can't drop this one's copy.
const BOARD_TTL_MS = 12 * 60 * 60 * 1000; // a question changed straight in the database shows by then
const boardStamp = async () => {
    const { _count, _max } = await prisma.assignedExam.aggregate({ _count: true, _max: { updatedAt: true } });
    return `${_count}:${_max.updatedAt?.getTime()}`;
};
const publishedBoard = (stamp) => questionBankCache.load(`assigned-board:${stamp}`, BOARD_TTL_MS, async () => {
    const exams = await prisma.assignedExam.findMany({
        where: { status: 'published' },
        orderBy: { publishedAt: 'desc' },
        select: {
            id: true, title: true, description: true, subject: true, questionIds: true, timeLimitSecs: true, publishedAt: true, opensAt: true, closesAt: true, locked: true, kind: true,
            sectionId: true, topicId: true, sortOrder: true,
        },
    });
    return { exams, topics: await topicsByExam(exams) };
});

/** This learner's latest answer to every question they've met: Map questionId → isCorrect. */
async function allLatestAnswers(userId) {
    const rows = await prisma.$queryRaw`
        SELECT DISTINCT ON ("questionId") "questionId", "isCorrect"
        FROM "QuestionAttempt"
        WHERE "userId" = ${userId}
        ORDER BY "questionId", "createdAt" DESC`;
    return new Map(rows.map((r) => [r.questionId, r.isCorrect]));
}

/** The published exams, each with this learner's tries and, once they've sat it, the class's. */
async function listForLearner(userId) {
    const [{ exams, topics }, latest] = await Promise.all([boardStamp().then(publishedBoard), allLatestAnswers(userId)]);
    const rows = await sittingsFor(exams.map((e) => e.id));
    const stats = summarize(rows);
    return exams.map(({ questionIds, ...e }) => {
        const s = stats[e.id];
        const me = s?.learners.find((l) => l.userId === userId);
        const mineHere = questionIds.filter((id) => latest.has(id));
        return {
            ...e,
            itemCount: questionIds.length,
            availability: availabilityOf(e),
            topics: topics.get(e.id),
            mine: me ? { attempts: me.attempts, best: me.best, first: me.first, lastSessionId: me.lastSessionId, lastAt: me.last } : null,
            // Answered in any mode (untimed practice included), each item by its latest answer.
            practised: mineHere.length ? { answered: mineHere.length, right: mineHere.filter((id) => latest.get(id)).length } : null,
            // Their own place only: the whole list is the reviewer's (results).
            class: me && s.takers >= CLASS_MIN ? { average: s.average, takers: s.takers, rank: rankFirsts(s.learners).find((l) => l.userId === userId).rank } : null,
        };
    });
}

/**
 * A published exam's questions, ready to run, with their keys: the device
 * grades for its own results screen, as Practice does, and the server grades
 * again. Refused while the learner is in a battle that holds any of them.
 * A 1,000-item set is over a megabyte, so a part sends only its own: `from`,
 * `to` (items numbered from 1), or `left`, that many they haven't answered yet.
 */
async function questionsForLearner(id, userId, { from = null, to = null, left = null } = {}) {
    const exam = await prisma.assignedExam.findFirst({
        where: { id, status: 'published' },
        select: { id: true, title: true, questionIds: true, timeLimitSecs: true, opensAt: true, closesAt: true, locked: true },
    });
    if (!exam) throw new AssignedExamError(404, 'That exam isn’t available any more.');
    assertOpen(exam);
    if ((await lockedQuestionIds(userId, exam.questionIds)).size > 0) {
        throw new AssignedExamError(409, 'You’re in a battle with some of these questions. Finish it first.');
    }
    const latest = await latestAnswers(userId, [exam]);
    const unanswered = left ? exam.questionIds.filter((q) => !latest.has(q)).slice(0, left) : [];
    const wanted = from && to ? exam.questionIds.slice(from - 1, to) : unanswered.length ? unanswered : exam.questionIds;
    const rows = await questionPool.byIds(wanted, RUN_SELECT);
    const questions = rows.map(({ syllabusSubtopic, ...q }) => ({ ...q, subtopicName: syllabusSubtopic?.name || null }));
    // The ones they've answered before, in any mode, so practice can carry on with the rest.
    return { id: exam.id, title: exam.title, timeLimitSecs: exam.timeLimitSecs, questions, answeredIds: exam.questionIds.filter((q) => latest.has(q)) };
}

/**
 * A published exam's questions and time, for a battle on it; null when there
 * is no such exam. Refused (AssignedExamError) while it isn't open.
 */
async function publishedForBattle(id) {
    if (!id) return null;
    const exam = await prisma.assignedExam.findFirst({
        where: { id, status: 'published' },
        select: { id: true, title: true, subject: true, questionIds: true, timeLimitSecs: true, opensAt: true, closesAt: true, locked: true },
    });
    if (exam) assertOpen(exam);
    return exam;
}

/**
 * The tag for a sitting of `examId`, or null: only when every question the
 * learner answered in it is one of the exam's, so no other sitting lands in
 * the reviewer's results.
 */
async function tagFor(examId, userId, sessionId) {
    const exam = await prisma.assignedExam.findUnique({ where: { id: examId }, select: { id: true, title: true, questionIds: true } });
    if (!exam) return null;
    const answered = await prisma.questionAttempt.findMany({ where: { userId, sessionId }, select: { questionId: true } });
    const inExam = new Set(exam.questionIds);
    if (answered.length === 0 || !answered.every((a) => inExam.has(a.questionId))) return null;
    return { assignedExamId: exam.id, assignedExamTitle: exam.title };
}

/**
 * How each question went on these first sittings: Map questionId →
 * { answered, correct, pct, topWrong: { text, count } | null } (the wrong
 * choice picked most, by its text: the app shuffles letters).
 */
async function itemStats(firstIds) {
    if (!firstIds.length) return new Map();
    const perItem = await prisma.$queryRaw`
        SELECT "questionId", COUNT(*)::int AS "answered", COUNT(*) FILTER (WHERE "isCorrect")::int AS "correct"
        FROM "QuestionAttempt"
        WHERE "sessionId" = ANY(${firstIds}::text[])
        GROUP BY "questionId"`;
    if (!perItem.length) return new Map();
    const picks = await prisma.$queryRaw`
        SELECT "questionId", "selectedAnswer", COUNT(*)::int AS "n"
        FROM "QuestionAttempt"
        WHERE "sessionId" = ANY(${firstIds}::text[]) AND NOT "isCorrect" AND "selectedAnswer" IS NOT NULL AND btrim("selectedAnswer") <> ''
        GROUP BY "questionId", "selectedAnswer"
        ORDER BY "n" DESC, "selectedAnswer"`;
    const topWrong = new Map();
    for (const p of picks || []) {
        // A blank (time ran out, or skipped) is no choice: the reviewer wants the distractor.
        if (!String(p.selectedAnswer ?? '').trim()) continue;
        const was = topWrong.get(p.questionId);
        if (!was || p.n > was.count) topWrong.set(p.questionId, { text: p.selectedAnswer, count: p.n });
    }
    return new Map(perItem.map((r) => [r.questionId, {
        answered: r.answered, correct: r.correct, pct: Math.round((r.correct / r.answered) * 100), topWrong: topWrong.get(r.questionId) || null,
    }]));
}

// Learners seen in this many days are the ones the reviewer expects to take a set.
const ACTIVE_DAYS = 30;

/** Learners active lately who have no counted sitting of the exam, by name. */
async function notTakenBy(learnerIds) {
    const since = new Date(Date.now() - ACTIVE_DAYS * 24 * 60 * 60 * 1000);
    const took = new Set(learnerIds);
    const active = await prisma.user.findMany({ where: { role: 'USER', lastActive: { gte: since } }, select: { id: true, displayName: true } });
    return active
        .filter((u) => !took.has(u.id))
        .map((u) => ({ userId: u.id, displayName: u.displayName || fallbackDisplayName(u.id) }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

async function examForAdmin(id) {
    const exam = await prisma.assignedExam.findUnique({ where: { id }, select: LIST_SELECT });
    if (!exam) throw new AssignedExamError(404, 'That exam isn’t there any more.');
    return exam;
}

/**
 * For the reviewer: each learner's first, best and number of sittings, how
 * each question went on first sittings (hardest first, with its place in the
 * exam and the wrong choice picked most), and who hasn't taken it yet.
 */
async function results(id) {
    const exam = await examForAdmin(id);
    const s = summarize(await sittingsFor([id]))[id] || { learners: [], takers: 0, average: null, passed: 0 };
    const users = s.learners.length
        ? await prisma.user.findMany({ where: { id: { in: s.learners.map((l) => l.userId) } }, select: { id: true, displayName: true } })
        : [];
    const nameOf = new Map(users.map((u) => [u.id, u.displayName]));
    const [stats, notTaken] = await Promise.all([itemStats(s.learners.map((l) => l.firstSessionId)), notTakenBy(s.learners.map((l) => l.userId))]);
    const shown = await questionPool.byIds([...stats.keys()], { id: true, subject: true, subtopic: true, text: true });
    const questionOf = new Map(shown.map((q) => [q.id, q]));
    const place = new Map(exam.questionIds.map((qid, i) => [qid, i + 1]));
    const items = [...stats]
        .map(([questionId, st]) => ({ questionId, n: place.get(questionId) ?? null, ...st, question: questionOf.get(questionId) || null }))
        .sort((a, b) => a.pct - b.pct || b.answered - a.answered);
    return {
        exam: { ...exam, itemCount: exam.questionIds.length },
        takers: s.takers,
        average: s.takers ? s.average : null,
        passed: s.passed,
        learners: rankFirsts(s.learners)
            .map(({ firstSessionId: _first, ...l }) => ({ ...l, firstTimeSecs: knownTime(l.firstTimeSecs), displayName: nameOf.get(l.userId) || fallbackDisplayName(l.userId) })),
        items,
        notTaken,
    };
}

/** What keeps a question from going to learners as it is: a key that is no choice, an explanation out of the layout. */
function proofProblems(q) {
    const key = matchOption(q.answer, q.options || []);
    const out = key ? [] : [`the key "${q.answer}" is none of its choices`];
    return [...out, ...explanationProblems(q.fixedExplanation || '', key || q.answer)];
}

/**
 * Proofread (Admin › Assigned exams): every item of the exam in its order, as
 * the reviewer checks it before learners do, with what keeps it from the
 * app's layout and, once learners have sat it, how it went on first tries.
 */
async function proof(id) {
    const exam = await examForAdmin(id);
    const [{ questions, missing }, rows] = await Promise.all([liveQuestions(exam.questionIds, ADMIN_QUESTION_SELECT), sittingsFor([id])]);
    const s = summarize(rows)[id];
    const stats = await itemStats((s?.learners || []).map((l) => l.firstSessionId));
    return {
        exam: { ...exam, itemCount: exam.questionIds.length, takers: s?.takers || 0 },
        missing,
        items: questions.map((q, i) => ({ n: i + 1, question: q, problems: proofProblems(q), stats: stats.get(q.id) || null })),
    };
}

module.exports = {
    AssignedExamError, LIST_SELECT, CLASS_MIN, availabilityOf, sittingsFor, topicsOf, summarize, rankFirsts, listForAdmin, getForAdmin, create, update, setStatus, remove,
    listForLearner, questionsForLearner, publishedForBattle, tagFor, results, proof, announce, announceMany, setStatusMany, replaceItems, publishDraft,
    arrange, listContext, checkedTopic, seenAtFor, markSeen,
};
