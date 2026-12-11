// src/services/examPlacement.js
//
// Where an assigned set sits in the lists (2026-12-11): its section (the
// ExamSection rows the admin keeps: Preboard, Weekly Exam, Refresher, Test or
// Evaluation, Practice Problems, Quizzes, Topic Check, and any they add) and
// its syllabus topic (null: the whole subject, as a preboard is). The admin
// picks both; these pure rules only suggest them for a set that names
// neither (a new set, a module pack's set), the same rules as the migration
// that placed the sets made before (20270115000000_assigned_exam_sections).

'use strict';

// The seeded sections' ids (the migration's fixed ids).
const SECTION = {
    preboard: 'preboard',
    weekly: 'weekly-exam',
    refresher: 'refresher',
    test: 'test-or-evaluation',
    practice: 'practice-problems',
    quizzes: 'quizzes',
    topicCheck: 'topic-check',
};

const SECTION_MODES = ['timed', 'practice'];

/** A section name as the unique key compares it: trimmed, one space, any case. */
const sectionKey = (name) => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** The seeded section a set's title and kind suggest. */
function sectionForTitle(title, kind) {
    const t = String(title ?? '');
    if (/topic check/i.test(t)) return SECTION.topicCheck;
    if (/preboard/i.test(t)) return SECTION.preboard;
    if (/weekly|\bweek\s*\d/i.test(t)) return SECTION.weekly;
    if (/refresher/i.test(t)) return SECTION.refresher;
    if (/practice problems|\bterms\b/i.test(t) || kind === 'practice-set') return SECTION.practice;
    if (kind === 'quiz' || /\bquiz/i.test(t)) return SECTION.quizzes;
    return SECTION.test;
}

/**
 * The stored `kind` that goes with a section (kept for battles, packs and old
 * clients): a practice section's sets are practice sets, the Quizzes
 * section's quizzes, every other one's exams.
 */
function kindForSection(section) {
    if (!section) return null;
    if (section.mode === 'practice') return 'practice-set';
    if (section.id === SECTION.quizzes) return 'quiz';
    return 'exam';
}

// A set is about one topic when this share of its items are.
const TOPIC_SHARE = 0.7;

/**
 * The topic a set's items suggest: Map topicId → count. The biggest when it
 * holds TOPIC_SHARE of them (or always, `pooled`: a handout's sets counted
 * together); otherwise null, the whole subject.
 */
function homeTopic(counts, { pooled = false } = {}) {
    let best = null;
    let total = 0;
    for (const [id, n] of counts || []) {
        if (!id) continue;
        total += n;
        if (!best || n > best.n || (n === best.n && id < best.id)) best = { id, n };
    }
    if (!best) return null;
    return pooled || best.n / total >= TOPIC_SHARE ? best.id : null;
}

// "Geometry & Complex - Test (MATH) CG2026A": the handout's name before the dash.
const TITLE_PREFIX = /^(.+?)\s+[-–—]\s+\S/;
const titlePrefix = (title) => TITLE_PREFIX.exec(String(title ?? '').trim())?.[1].trim().toLowerCase() || null;

module.exports = { SECTION, SECTION_MODES, sectionKey, sectionForTitle, kindForSection, homeTopic, titlePrefix, TOPIC_SHARE };
