// The prompt and the reply for subtopic tagging: an AI sorts one topic's
// questions into that topic's subtopics. The in-app AI (Admin › Question bank
// › Subtopics), a pasted reply from another AI, and the server's background
// run (services/subtopicAutoTag.js) use the same JSON, so one parser reads all
// three.

'use strict';

const { normSubtopicKey } = require('./subtopics');

const TAG_BATCH = 50;
const STEM_MAX = 500;
const OPTION_MAX = 80;

const clip = (s, n) => {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    return t.length > n ? `${t.slice(0, n)}…` : t;
};

const TAG_SYSTEM = 'You sort engineering board-exam questions into subtopics. Reply with JSON only.';

/**
 * Questions are numbered 1..n rather than sent by id: a model copies a short
 * number back more reliably than a 36-character id.
 */
function buildTagPrompt({ subject, topic, subtopics, items }) {
    const names = subtopics.map((s) => `- ${s.name}`).join('\n');
    const questions = items.map((q, i) => {
        const options = (q.options || []).map((o) => clip(o, OPTION_MAX)).join(' | ');
        return `${i + 1}. ${clip(q.text, STEM_MAX)}${options ? `\n   Options: ${options}` : ''}`;
    }).join('\n');
    return `Topic: ${subject} › ${topic}

Subtopics of this topic:
${names}

For each question below, pick the one subtopic it mainly tests, copying the name exactly as written above. If none of them fits, write "none".
Set "sure" to true only when the question clearly belongs to that subtopic and to no other on the list; otherwise false.

Reply with JSON only, one entry per question, in this shape:
{"tags": [{"n": 1, "subtopic": "<name from the list, or none>", "sure": true}]}

Questions:
${questions}`;
}

/**
 * Matches a reply back to the batch. Each item comes back as
 * { id, guess, subtopicId, sure }: subtopicId is set only when the guess is
 * one of the topic's subtopics by name; sure only when it is set and the AI
 * said so. Questions the reply skipped come back with no guess.
 */
const STOP = new Set(['and', 'the', 'of', 'in', 'for', 'to', 'a', 'an']);
// Words of a name, singular ("Circuits" and "Circuit" match), short ones like
// "AC" and "DC" kept: they are what tells two subtopics apart.
const words = (s) => new Set(normSubtopicKey(s).split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)));

/**
 * The one subtopic a name not quite on the list clearly means: every word of
 * the guess is in it ("Substation Bus Schemes" → "Substation Types and Bus
 * Schemes"). null when none or more than one fit. The first live run named
 * subtopics this way.
 */
function nearSubtopic(guess, subtopics) {
    const g = words(guess);
    if (g.size === 0) return null;
    const fits = subtopics.filter((s) => { const w = words(s.name); return [...g].every((x) => w.has(x)); });
    return fits.length === 1 ? fits[0].id : null;
}

function readTagReply(parsed, items, subtopics) {
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.tags) ? parsed.tags : [];
    const byKey = new Map(subtopics.map((s) => [normSubtopicKey(s.name), s.id]));
    const byN = new Map();
    for (const row of list) {
        const n = Number(row?.n);
        if (Number.isInteger(n) && n >= 1 && n <= items.length && !byN.has(n)) byN.set(n, row);
    }
    return items.map((q, i) => {
        const row = byN.get(i + 1);
        const guess = typeof row?.subtopic === 'string' ? row.subtopic.trim() : '';
        const none = !guess || normSubtopicKey(guess) === 'none';
        const exact = none ? null : byKey.get(normSubtopicKey(guess)) || null;
        // A near name is never a sure pick: it is kept as a suggestion (the
        // server's hourly run saves named suggestions unchecked, to review later).
        const subtopicId = exact || (none ? null : nearSubtopic(guess, subtopics));
        return { id: q.id, guess: none ? null : guess, subtopicId, sure: !!exact && row?.sure === true };
    });
}

/** Sure picks save as they come; everything else waits for the admin. */
function splitTags(read) {
    return {
        apply: read.filter((r) => r.sure).map((r) => ({ id: r.id, subtopicId: r.subtopicId })),
        review: read.filter((r) => !r.sure),
    };
}

/**
 * The second look at questions no subtopic of their topic was found for: every
 * topic of the subject, its subtopics numbered 1.1, 1.2 and so on.
 */
function buildPlacePrompt({ subject, topic, topics, items }) {
    const list = topics.map((t, i) => [`${i + 1}. ${t.name}`, ...t.subtopics.map((s, j) => `  ${i + 1}.${j + 1} ${s.name}`)].join('\n')).join('\n');
    const questions = items.map((q, i) => {
        const options = (q.options || []).map((o) => clip(o, OPTION_MAX)).join(' | ');
        return `${i + 1}. ${clip(q.text, STEM_MAX)}${options ? `\n   Options: ${options}` : ''}`;
    }).join('\n');
    return `Subject: ${subject}. Its topics, each with its numbered subtopics:
${list}

The questions below are filed under "${topic}", but a first pass found no subtopic there for them. Some do fit one of its subtopics after all; others belong to another topic.
For each question, pick the one subtopic it mainly tests: prefer "${topic}" when one of its subtopics fits, otherwise the best one in any other topic. Copy its number and its name exactly as written above. If none fits anywhere, write "none" as the code.
Set "sure" to true only when the question clearly belongs to that subtopic; otherwise false.

Reply with JSON only, one entry per question, in this shape:
{"tags": [{"n": 1, "code": "2.1", "subtopic": "<that subtopic's name>", "sure": true}]}

Questions:
${questions}`;
}

/**
 * Reads that reply, one entry per question: { id, answered, topicId,
 * subtopicId, sure, guess }, guess being the AI's own words or 'none'.
 * The number and the name should be the same subtopic. When they aren't, a name
 * only one subtopic has is taken, and a number without a name too, neither as a
 * sure one; anything else is no place.
 */
function readPlaceReply(parsed, items, topics) {
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.tags) ? parsed.tags : [];
    const byN = new Map();
    for (const row of list) {
        const n = Number(row?.n);
        if (Number.isInteger(n) && n >= 1 && n <= items.length && !byN.has(n)) byN.set(n, row);
    }
    const all = topics.flatMap((t) => t.subtopics.map((s) => ({ topicId: t.id, subtopicId: s.id, key: normSubtopicKey(s.name) })));
    return items.map((q, i) => {
        const row = byN.get(i + 1);
        const code = String(row?.code ?? '').trim();
        const name = String(row?.subtopic ?? '').trim();
        const key = normSubtopicKey(name);
        const m = /^(\d+)\.(\d+)/.exec(code);
        const coded = m && topics[m[1] - 1]?.subtopics[m[2] - 1];
        const byCode = coded && all.find((s) => s.subtopicId === coded.id);
        // endsWith: some models write "Topic › Subtopic" as the name.
        const agrees = !!byCode && !!key && key.endsWith(byCode.key);
        const named = key ? all.filter((s) => s.key === key) : [];
        const place = agrees || (byCode && !key) ? byCode : named.length === 1 ? named[0] : null;
        return {
            id: q.id,
            answered: !!row,
            topicId: place?.topicId ?? null,
            subtopicId: place?.subtopicId ?? null,
            sure: agrees && row.sure === true,
            guess: `${code} ${name}`.trim().slice(0, 140) || 'none',
        };
    });
}

module.exports = { TAG_BATCH, TAG_SYSTEM, buildTagPrompt, readTagReply, splitTags, nearSubtopic, buildPlacePrompt, readPlaceReply };
