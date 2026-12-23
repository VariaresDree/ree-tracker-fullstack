#!/usr/bin/env node
// Check a module pack before handing it over (docs/module-packs.md):
//   node ree-tracker-backend/scripts/check-module-pack.js path/to/pack.json
// The server's own checks that need no database: the format, every key a
// choice, an explanation in the app's layout whose Answer line gives the key,
// no two choices the same, no unmatched $, unique refs, every set's
// items in the pack, every picture readable and in the pack, and no two sets
// with one title. A repeat inside a set (the
// same item, or one with the same text, choices and key) is a warning, as on
// the server (it is left out once). Topic and subtopic names,
// "already in the bank" and the sets a pack replaces are checked by the app's
// dry run at import. A set's section is checked against the seeded sections
// only as a warning (the admin may have added others).
'use strict';

const fs = require('fs');
const { hasUnbalancedMath } = require('@ree/shared');
const { modulePackSchema, answerOf, choicesKey, explanationProblems, duplicateTitles, repeatInSet } = require('../src/schemas/modulePackSchemas');
const { placeFigures } = require('../src/utils/figures');
const { sectionKey } = require('../src/services/examPlacement');

// The sections every database starts with (migration 20270115000000_assigned_exam_sections).
const SEEDED_SECTIONS = ['Preboard', 'Weekly Exam', 'Refresher', 'Test or Evaluation', 'Practice Problems', 'Quizzes', 'Topic Check'];

function checkPack(raw) {
    const problems = [];
    const warnings = [];
    const parsed = modulePackSchema.safeParse(raw);
    if (!parsed.success) {
        return { problems: parsed.error.issues.map((i) => `${i.path.join('.') || 'pack'}: ${i.message}`), warnings, summary: null };
    }
    const { pack, files, problems: badFigures, warnings: figureWarnings } = placeFigures(parsed.data);
    problems.push(...badFigures);
    warnings.push(...figureWarnings);
    const refs = new Set();
    const itself = new Map(); // ref → its text, choices and key
    for (const q of pack.questions) {
        const label = `Item ${q.ref}`;
        if (refs.has(String(q.ref))) problems.push(`${label} appears twice.`);
        refs.add(String(q.ref));
        const answer = answerOf(q.answer, q.options, q.explanation);
        itself.set(String(q.ref), `${q.text.toLowerCase().replace(/[\s$]/g, '')}>${choicesKey(q.options, answer)}`);
        if (!answer) problems.push(`${label}: the answer "${q.answer}" is none of its choices.`);
        if (new Set(q.options).size !== q.options.length) problems.push(`${label}: two choices read the same.`);
        for (const p of explanationProblems(q.explanation, answer)) problems.push(`${label}: ${p}.`);
        if ([q.text, q.explanation, ...q.options].some(hasUnbalancedMath)) problems.push(`${label}: a $ is unmatched (write \\$ for a dollar sign).`);
    }
    for (const s of pack.sets) {
        if (s.section && !SEEDED_SECTIONS.some((n) => sectionKey(n) === sectionKey(s.section))) {
            warnings.push(`"${s.title}": "${s.section}" isn't one of the default sections (${SEEDED_SECTIONS.join(', ')}); the import refuses it unless the admin added it.`);
        }
        const seen = new Set();
        for (const r of s.items) {
            if (!refs.has(String(r))) problems.push(`"${s.title}" lists item ${r}, which isn't in the pack.`);
            const key = itself.get(String(r));
            if (seen.has(key)) warnings.push(repeatInSet(s.title, r));
            seen.add(key);
        }
    }
    problems.push(...duplicateTitles(pack.sets));
    const summary = `${pack.subject} · ${pack.topic}: ${pack.questions.length} questions${files.length ? `, ${files.length} pictures` : ''}; ${pack.sets.map((s) => `${s.title} (${s.items.length} items, ${s.timeLimitMins} min${s.section ? `, ${s.section}` : ''}${s.topic ? `, ${s.topic}` : ''})`).join('; ') || 'no sets'}`;
    return { problems, warnings, summary };
}

if (require.main === module) {
    const file = process.argv[2];
    if (!file) {
        console.error('Usage: node scripts/check-module-pack.js <pack.json>');
        process.exit(2);
    }
    let raw;
    try {
        raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
        console.error(`Not valid JSON: ${err.message}`);
        process.exit(1);
    }
    const { problems, warnings, summary } = checkPack(raw);
    if (summary) console.log(summary);
    if (warnings.length) console.log(`\n${warnings.length} warning(s), fine to import:\n- ${warnings.join('\n- ')}`);
    if (problems.length) {
        console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
        process.exit(1);
    }
    console.log('OK: ready to import.');
}

module.exports = { checkPack };
