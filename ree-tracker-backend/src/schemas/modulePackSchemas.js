// A module pack (services/modulePack.js; format in docs/module-packs.md): a
// handout's questions and the assigned sets made from them, in one file.
const { z } = require('zod');
const { matchOption, structureExplanation, explanationSections } = require('@ree/shared');
const { normMath, containsMath } = require('../engine/keyCheck');
const { MAX_FIGURE_BYTES } = require('../utils/figures');
const { EXAM_KINDS, MAX_ITEMS } = require('./assignedExamSchemas');

const PACK_FORMAT = 'ree-module-pack/1';
const MAX_PACK_QUESTIONS = MAX_ITEMS; // a set's questions all travel in its pack

const ref = z.union([z.number().int().positive(), z.string().trim().min(1).max(40)]);

const packQuestionSchema = z.object({
    ref,
    text: z.string().trim().min(1).max(20000),
    options: z.array(z.string().trim().min(1).max(2000)).min(2).max(6),
    // The option's text, or its letter (A to F). See answerOf for a choice that is itself a letter.
    answer: z.string().trim().min(1).max(2000),
    explanation: z.string().trim().min(1).max(20000),
    type: z.enum(['calculation', 'conceptual']).optional(),
    difficulty: z.number().min(1).max(3).optional(),
    // Another topic of the pack's subject, for the odd item outside the module.
    topic: z.string().trim().min(1).max(120).optional(),
    // The bank question this item is (a pack built from the bank): used instead
    // of matching its text, which picks the oldest of two copies.
    id: z.string().trim().min(1).max(100).optional(),
    // The bank must already have this item (its explanation here is only a
    // stand-in): the import is refused, not a copy made, when it doesn't.
    inBank: z.boolean().optional(),
    // A subtopic of the item's topic (Admin › Syllabus), by name: the import
    // tags the question with it, so results can be read by subtopic.
    subtopic: z.string().trim().min(1).max(160).optional(),
});

const packSetSchema = z.object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).optional(),
    kind: z.enum(EXAM_KINDS).default('exam'),
    timeLimitMins: z.number().int().min(1).max(24 * 60),
    items: z.array(ref).min(1).max(MAX_ITEMS),
    // The set with this title already exists: its items, time and description
    // become the pack's (a Topic Check brought up to date). It keeps its id,
    // its status and its learners' sittings.
    replace: z.boolean().default(false),
    // Where it sits in the lists (docs/module-packs.md): a section by name
    // (Preboard, Test or Evaluation, Practice Problems, …), a syllabus topic of
    // the pack's subject or "Whole subject", and its place among its
    // neighbours. Left out: the section its title suggests, and the topic most
    // items of the pack's sets with the same "<Name> - " share.
    section: z.string().trim().min(1).max(60).optional(),
    topic: z.string().trim().min(1).max(120).optional(),
    order: z.number().int().min(0).max(100000).optional(),
});

const modulePackSchema = z.object({
    format: z.literal(PACK_FORMAT),
    subject: z.string().trim().min(1).max(40),
    topic: z.string().trim().min(1).max(120),
    source: z.string().regex(/^[a-z0-9-]{1,60}$/, 'lowercase letters, digits and dashes').optional(),
    publish: z.boolean().default(false),
    questions: z.array(packQuestionSchema).min(1).max(MAX_PACK_QUESTIONS),
    sets: z.array(packSetSchema).max(12).default([]),
    // Pictures, by a name the items' text uses: ![what it shows](figure:name).
    // Each is a PNG, WebP or JPEG as base64, with or without data:…;base64,
    figures: z.record(z.string().regex(/^[A-Za-z0-9._-]{1,60}$/, 'letters, digits, dots and dashes'), z.string().min(1).max(MAX_FIGURE_BYTES * 1.4)).default({}),
    // For a question already in the bank with the same key, replace its
    // explanation with the pack's (a pack re-done in the app's layout).
    updateExplanations: z.boolean().default(false),
    // Check and preview only; nothing is written.
    dryRun: z.boolean().default(false),
});

const LETTERS = 'ABCDEF';

/**
 * Pure: the option an answer names, by its text or (failing that) its letter;
 * null when none. When a choice itself reads "C", the answer "C" could mean it
 * or the third choice: the explanation's **Answer:** line then settles it.
 */
function answerOf(answer, options, explanation = '') {
    const byText = matchOption(answer, options);
    const letter = /^\(?([A-Fa-f])[).]?$/.exec(String(answer).trim());
    const byLetter = (letter && options[LETTERS.indexOf(letter[1].toUpperCase())]) || null;
    if (!byText || !byLetter || byText === byLetter) return byText || byLetter;
    const line = normMath(answerLineOf(explanation));
    const [text, other] = [normMath(byText), normMath(byLetter)];
    // "2C/3" also contains "C", so the longer of two choices the line gives is the one it means.
    return containsMath(line, other) && (other.length > text.length || !containsMath(line, text)) ? byLetter : byText;
}

const answerLineOf = (explanation) => explanationSections(structureExplanation(explanation)).find((s) => s.label === 'Answer')?.body || '';

/**
 * Pure: what keeps an explanation from the app's layout (aiPrompts
 * EXPLANATION_RULES, read back by ExplanationBody): a **Key idea:**, the worked
 * part (**Solution:**, or **Why:** for a conceptual item), and an **Answer:**
 * line that gives the key. That line is also what Questions to check reads, so
 * a pack can't bring in an explanation that works out a different option.
 */
function explanationProblems(explanation, answer) {
    const parts = new Map(explanationSections(structureExplanation(explanation)).map((s) => [s.label, s.body]));
    const missing = [];
    if (!parts.get('Key idea')) missing.push('**Key idea:**');
    if (!parts.get('Solution') && !parts.get('Why')) missing.push('**Solution:** (or **Why:** for a conceptual item)');
    const line = parts.get('Answer');
    if (!line) missing.push('**Answer:**');
    const out = missing.length ? [`the explanation needs ${missing.join(', ')}`] : [];
    if (line && answer && !containsMath(normMath(line), normMath(answer))) out.push(`the explanation's **Answer:** line doesn't give the key "${answer}"`);
    return out;
}

/** A choice compared loosely: no spaces, no `$` or `\(`/`\)` math markers, any case. */
const choiceKey = (s) => String(s ?? '').replace(/\\\(|\\\)/g, '').replace(/[\s$]/g, '').toLowerCase();

/**
 * Pure: what makes two questions with the same text one question: the same
 * choices, in any order, and the same key. The text alone isn't enough:
 * "Which of the following statements is FALSE?" heads many questions.
 */
const choicesKey = (options, answer) => `${(options || []).map(choiceKey).sort().join('|')}>${choiceKey(answer)}`;

/** Pure: a problem for each title two of the pack's sets share (case aside); the checker and the server say the same. */
function duplicateTitles(sets) {
    const seen = new Set();
    const out = [];
    for (const s of sets || []) {
        const key = s.title.trim().toLowerCase();
        if (seen.has(key)) out.push(`Two sets are named "${s.title}".`);
        seen.add(key);
    }
    return out;
}

/** The warning for an item a set lists twice: the server leaves the repeat out once. */
const repeatInSet = (title, ref) => `"${title}": item ${ref} repeats an earlier item, so it's left out once.`;

module.exports = { modulePackSchema, answerOf, choicesKey, explanationProblems, duplicateTitles, repeatInSet, PACK_FORMAT, MAX_PACK_QUESTIONS };
