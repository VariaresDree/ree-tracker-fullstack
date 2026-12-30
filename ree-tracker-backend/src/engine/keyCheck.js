// Answer-key check: signs that a live question's key is wrong (2026-11-16).
//
// Every question had been through "Fix questions with another AI", yet two EE
// questions kept a wrong key while their own explanation worked out the right
// option ("The total inductance is 0.953 H"; key 0.853 H). The explanation's
// answer line is the cheapest second opinion there is: no AI, no learners
// needed. Learners' answers add another once enough of them have answered.
//
// Pure and stateless; services/keyCheck.js reads the bank and stores findings.

'use strict';

// At least this many learners before their answers say anything about a key.
const MIN_LEARNERS = 4;
// The wrong option most of them chose must beat the key by this many learners.
const LEARNER_MARGIN = 2;

/** The balanced `{...}` group at s[i] (or one character), and where it ends. */
function readArg(s, i) {
    while (s[i] === ' ') i += 1;
    if (s[i] !== '{') {
        // \frac12, \sqrt3, \frac\pi2: one command or one character.
        if (s[i] === '\\') {
            const m = /^\\[a-z]+/i.exec(s.slice(i));
            if (m) return [m[0], i + m[0].length];
        }
        return [s[i] ?? '', i + 1];
    }
    let depth = 0;
    for (let j = i; j < s.length; j += 1) {
        if (s[j] === '{') depth += 1;
        else if (s[j] === '}') {
            depth -= 1;
            if (depth === 0) return [s.slice(i + 1, j), j + 1];
        }
    }
    return [s.slice(i + 1), s.length];
}

/** \frac{a}{b} → (a)/(b) and \sqrt{x} → sqrt(x), nested ones too. */
function unwrapCommands(s) {
    let out = '';
    let i = 0;
    while (i < s.length) {
        const rest = s.slice(i);
        const frac = /^\\[dt]?frac/.exec(rest);
        if (frac) {
            const [a, j] = readArg(s, i + frac[0].length);
            const [b, k] = readArg(s, j);
            out += `(${unwrapCommands(a)})/(${unwrapCommands(b)})`;
            i = k;
            continue;
        }
        // The index of \sqrt[5]{x}, so the root still covers its whole group.
        const root = /^\\sqrt\s*(\[[^\]]*\])/.exec(rest);
        if (root) {
            const [a, j] = readArg(s, i + root[0].length);
            out += `sqrt${root[1]}(${unwrapCommands(a)})`;
            i = j;
            continue;
        }
        const one = /^\\(sqrt|bar|overline|text|mathrm|mathbf|operatorname|textrm|mbox)\b/.exec(rest);
        if (one) {
            const [a, j] = readArg(s, i + one[0].length);
            const name = one[1] === 'sqrt' ? 'sqrt' : one[1] === 'bar' || one[1] === 'overline' ? 'bar' : '';
            out += `${name}(${unwrapCommands(a)})`;
            i = j;
            continue;
        }
        out += s[i];
        i += 1;
    }
    return out;
}

/**
 * A form of a math answer to compare by: fractions, roots, bars, spacing,
 * \text, brackets and case are spelled one way. "$\frac{8}{3}$ units" and
 * "8/3 units" both become "8/3units".
 */
function normMath(s) {
    let t = String(s ?? '').toLowerCase();
    t = t.replace(/\\(left|right|displaystyle|,|;|!|:| |quad|qquad)/g, ' ').replace(/~/g, ' ');
    t = unwrapCommands(t);
    t = t.replace(/\\(cdot|times)/g, '*')
        .replace(/\^\s*\{?\s*\\circ\s*\}?|°/g, 'deg')
        .replace(/\\(degree)/g, 'deg')
        .replace(/[−–]/g, '-')
        .replace(/\\([a-z]+)/g, '$1') // \pi → pi, \ln → ln
        .replace(/[\s$(){}[\]]/g, '')
        .replace(/\.+$/, '');
    return t;
}

/** The explanation's own final answer: the text after "**Answer:**", or null. */
function answerLine(explanation) {
    const m = /\*\*Answer:?\*\*:?([^\n]*)/i.exec(String(explanation ?? ''));
    const line = m?.[1]?.trim();
    return line ? line : null;
}

const DIGIT = /[\d.]/;
/** Whether `needle` occurs in `hay` with no digit run continuing it ("3" isn't in "13"). */
function containsMath(hay, needle) {
    if (!needle) return false;
    let from = 0;
    for (;;) {
        const at = hay.indexOf(needle, from);
        if (at < 0) return false;
        const before = hay[at - 1];
        const after = hay[at + needle.length];
        const startsDigit = DIGIT.test(needle[0]);
        const endsDigit = DIGIT.test(needle[needle.length - 1]);
        const okBefore = !startsDigit || !before || !/[\d.]/.test(before);
        const okAfter = !endsDigit || !after || !/[\d]/.test(after) || (after === '.' && !/\d/.test(hay[at + needle.length + 1] ?? ''));
        if (okBefore && okAfter) return true;
        from = at + 1;
    }
}

/**
 * The option the explanation's answer line names instead of the key, or null.
 * Only when it names exactly one other option, and not the key in any form; an
 * option that is part of a longer named option ("sqrt3" of "2sqrt3/3") doesn't count.
 */
function explanationNamesOther({ options, answer, fixedExplanation }) {
    const line = answerLine(fixedExplanation);
    if (!line || !Array.isArray(options)) return null;
    const l = normMath(line);
    const key = normMath(answer);
    if (!key || containsMath(l, key)) return null;
    const opts = options.map((o) => ({ o, n: normMath(o) })).filter((x) => x.n.length >= 1 && x.n !== key);
    const named = opts.filter((x) => containsMath(l, x.n)
        && !opts.some((y) => y !== x && y.n.length > x.n.length && y.n.includes(x.n) && containsMath(l, y.n)));
    return named.length === 1 ? named[0].o : null;
}

// How an explanation admits its question doesn't fit (live bank, 2026-12-25): it
// works out a value that is on no choice, then settles for "the intended key".
// Written for both JS and Postgres (services/keyCheck.js runs it there), and
// kept narrow: 32 hits in 41,000 questions, about 3 of them false.
const DOUBT_RE = '(.{0,80}(?:' + [
    'typographical (?:error|mismatch)',
    '(?:likely|contains|containing|assuming) a (?:likely )?(?:typo|misprint)',
    'typo in the (?:original|problem|prompt|source|question)',
    'misprinted',
    'does not match (?:any of )?the (?:listed|given|printed|provided|available) (?:options|choices)',
    // The key defended only by being the key (2026-12-25: 12 hits, all real).
    'in this review (?:set|item)',
    '(?:is keyed as|keyed here|keyed option value|closest key option)',
    '(?:source key|marked (?:code|key|classification))',
    '(?:result|answer) is not (?:listed|among the (?:printed |listed |given )?(?:choices|options))',
    '(?:printed|listed|given) (?:choices|options) do not contain',
    'intended (?:printed )?(?:key|choice|answer)',
    '(?:provided|marked|printed|listed) key',
    'review key value',
    'listed in the answer key',
    'closest (?:matching )?option (?:provided|due to)',
    'none of the (?:choices|options) is right',
    // The result worked out, then the key put in its place (2026-12-29: 19 live hits, all real).
    '(?:adopt|align with|match) the (?:keyed|exam-keyed|intended|specific|standard)[^.]{0,40}(?:value|option|key)',
    'standard (?:problem|listed) value',
    'nearest (?:standard|review) (?:choice|option)',
    'multiple-choice treatment',
    '(?:corresponding|matching) listed',
    'scaled in options',
    'tabulated rounded value',
    '(?:board exam key|exam conditions|see NOTES)',
    '[(]as printed',
    // 2026-12-30: 6 live hits, all real.
    '(?:standard item condition|used in the review problem|the item.s reference convention|value in options|standard effective section)',
    // Missed until 2026-12-28: 8 live hits, all real.
    '(?:option typo|print shift)',
    'keyed options? (?:corresponds? to|is the)',
    'printed (?:option|choice)s? (?:labels|uses|are)[ ]',
    'no (?:listed|given|printed) (?:option|choice) matches',
    // 2026-12-30: 2 live hits, both real.
    '(?:is not an option|aligns with the (?:options|choices)|form in the (?:options|choices))',
].join('|') + ').{0,80})';
const DOUBT = new RegExp(DOUBT_RE, 'i');

// A result written "≈" another number, with the units between them (2026-12-30). For both JS and Postgres.
const NUMBER = '[0-9]+(?:(?:,|[{],[}])[0-9]{3})*(?:[.][0-9]+)?';
const APPROX_RE = `(=\\s*${NUMBER}(?:\\\\ |[\\s,;$~]|\\\\[,;!]|\\\\(?:text|mathrm)[{][^{}]*[}]|\\^[{]?[0-9][}]?)*(?:\\\\approx|≈)[\\s$]*${NUMBER})(?![0-9]|[.,][0-9]|[{],[}][0-9]|\\s*(?:\\\\times|\\\\cdot|\\\\frac|\\\\pi|\\\\sqrt|\\^|/))`;
// A question that asks for the nearest choice may round as it likes.
const NEAREST_RE = 'near(?:est|ly)|closest|approximate';
const NEAREST = new RegExp(NEAREST_RE, 'i');
// Half a percent: under it are last digits; over it, all 32 live hits were a key nobody can work out.
const ROUNDING = 0.005;

/**
 * A result "rounded" to a key it doesn't round to ("3506 ≈ 3480"), or null. `steps`
 * are APPROX_RE's matches. A power of ten is a change of unit (14014 W ≈ 14.0 kW);
 * past a fifth, the two aren't the same quantity (346 s ≈ 5 min 47 s).
 */
function forcedRounding(steps, answer) {
    const key = normMath(answer).replace(/,/g, '');
    for (const step of steps ?? []) {
        const [a, b] = step.split(/\\approx|≈/).map((part) => new RegExp(NUMBER).exec(part)[0].replace(/[{},]/g, ''));
        const near = Number(b) * 10 ** Math.round(Math.log10(a / b));
        const off = Math.abs(a - near);
        const place = b.includes('.') ? -b.split('.')[1].length : /0*$/.exec(b)[0].length;
        const rounds = off <= 0.500001 * 10 ** place * (near / b);
        if (!rounds && off > ROUNDING * a && off < 0.2 * a && containsMath(key, b)) return `${a} ≈ ${b}`;
    }
    return null;
}

/** The words (or the rounding, given the question's `answer`) in which an explanation admits its question doesn't fit, or null. */
function explanationDoubts(explanation, { text, answer } = {}) {
    const s = String(explanation ?? '');
    return DOUBT.exec(s.replace(/\s+/g, ' '))?.[1].trim()
        ?? (answer && !NEAREST.test(text ?? '') ? forcedRounding(Array.from(s.matchAll(new RegExp(APPROX_RE, 'g')), (m) => m[1]), answer) : null);
}

// A question that can't be answered on its own: it leans on another problem, or
// on a figure nobody attached. For both JS and Postgres, like DOUBT_RE.
const CONTEXT_RE = `(${[
    '(?:in|from|of|for|see|to|using) (?:the )?prob(?:lem)?s?\\.? ?(?:no\\.? ?|number )?#? ?[0-9]+',
    '(?:in |from |of |see )?(?:the )?(?:preceding|previous|foregoing|above) (?:problem|question|example|exercise)',
    '(?:in |see )?fig\\.? ?[0-9]+',
    '(?:in|see) figure ?[0-9]+',
    '(?:shown|given|seen|illustrated) (?:in|on) the (?:accompanying |adjacent )?(?:figure|sketch|illustration)',
    '(?:figure|sketch|object|circuit|diagram|drawing) (?:shown )?below',
].join('|')})`;
const CONTEXT = new RegExp(`(?:^|[^a-z])${CONTEXT_RE}`, 'i');

/** The words by which a question leans on something the learner can't see, or null. */
function needsContext({ text, options }) {
    if ([text, ...(options ?? [])].some((s) => String(s ?? '').includes('!['))) return null;
    return CONTEXT.exec(String(text ?? '').replace(/\s+/g, ' '))?.[1] ?? null;
}

/**
 * A strict form of an option, to tell duplicates apart (2026-11-16). Unlike
 * normMath (built to find an answer inside an explanation's sentence), case,
 * brackets and operators stay: "$s^2 R$" and "$s^2 r$", "$1-k^3$" and
 * "$(1-k)^3$", "E \times H" and "E \cdot H" are different options. Only how
 * it's typed is set aside: spacing, $, \left and \right, \frac{a}{b} vs a/b,
 * braces, a bracket around a single token, degree signs and a closing full stop.
 */
function sameOptionForm(s) {
    let t = String(s ?? '').replace(/\\(left|right|displaystyle)\b/g, '').replace(/\\(,|;|!|:| |quad|qquad)/g, ' ').replace(/~/g, ' ');
    t = unwrapCommands(t)
        .replace(/\^\s*\{?\s*\\circ\s*\}?|°|\\degree/g, 'deg')
        .replace(/[−–]/g, '-')
        .replace(/[\s$]/g, '')
        .replace(/[{}]/g, '')
        .replace(/\\(?=[a-z])/gi, ''); // \sqrt3 → sqrt3, \pi → pi; \times and \cdot stay apart
    // (8)/(3) → 8/3 and bold (E) → E: a bracket around one token says nothing,
    // unless it closes a function: (tan x)y is not tan(xy).
    for (let prev = ''; prev !== t;) { prev = t; t = t.replace(/\((?!(?:sin|cos|tan|sec|csc|cot|ln|log|exp))([\w.\\]+)\)/g, '$1'); }
    return t.replace(/\.+$/, '');
}

/**
 * The number an option stands for when it is only a number written out
 * ("$\frac{\sqrt{3}}{3}$", "2π/3", "1.5"), or null: anything with a unit, a
 * variable or a mixed number ("1 1/2", which reads as a product) is left alone.
 */
function constantValue(option) {
    const raw = String(option ?? '').replace(/\\(left|right|displaystyle)\b/g, '').replace(/\\[,;!: ]/g, ' ');
    if (/\d\s*\\[dt]?frac|\d\s+\d|sqrt\s*\[/.test(raw)) return null;
    const t = unwrapCommands(raw)
        .replace(/√\s*(\d+(?:\.\d+)?)/g, 'sqrt($1)').replace(/√/g, 'sqrt')
        .replace(/\\pi\b|π/g, 'p').replace(/\\(?:cdot|times)\b|[×·]/g, '*').replace(/[−–]/g, '-')
        .replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/[{[]/g, '(').replace(/[}\]]/g, ')')
        .replace(/[\s$]/g, '').replace(/\.$/, '');
    const tokens = t.match(/sqrt|p|\d+(?:\.\d+)?|\.\d+|[-+*/^()]/g) || [];
    if (!tokens.length || tokens.join('') !== t) return null;
    let i = 0;
    // NaN from anything malformed runs through to the end.
    const atom = () => {
        const k = tokens[i];
        i += 1;
        if (k === 'p') return Math.PI;
        if (k === '(') { const v = sum(); i += 1; return tokens[i - 1] === ')' ? v : NaN; }
        if (k === 'sqrt') return Math.sqrt(atom());
        return /^[\d.]/.test(k ?? '') ? Number(k) : NaN;
    };
    const power = () => { const base = atom(); if (tokens[i] !== '^') return base; i += 1; return base ** signed(power); };
    const signed = (next) => { if (tokens[i] === '-') { i += 1; return -next(); } return next(); };
    const product = () => {
        let v = signed(power);
        while (i < tokens.length && !/^[-+)]$/.test(tokens[i])) {
            const op = tokens[i];
            if (op === '*' || op === '/') i += 1;
            const w = signed(power);
            v = op === '/' ? v / w : v * w;
        }
        return v;
    };
    const sum = () => {
        let v = product();
        while (tokens[i] === '+' || tokens[i] === '-') { const op = tokens[i]; i += 1; const w = product(); v = op === '+' ? v + w : v - w; }
        return v;
    };
    const value = sum();
    return i === tokens.length && Number.isFinite(value) ? value : null;
}

/**
 * The key and another option that is the same number written another way
 * ("$\frac{\sqrt{3}}{3}$" and "$\frac{1}{\sqrt{3}}$"), as [i, j], or null: a
 * learner who picks the other one is marked wrong for a right answer. Two plain
 * numbers ("1.0" and "1") don't count, nor do two wrong options.
 */
function equalToKey(options, answer) {
    const key = options.indexOf(answer);
    const v = constantValue(answer);
    // Past 1e15 a double can't tell 10^20 - 100 from 10^20.
    if (key < 0 || v === null || Math.abs(v) > 1e15) return null;
    const plain = (o) => /^[\s$\d.,−–-]+$/.test(String(o));
    const twin = options.findIndex((o, i) => {
        const w = i === key || (plain(o) && plain(answer)) ? null : constantValue(o);
        return w !== null && Math.abs(w - v) <= 1e-9 * Math.abs(v);
    });
    return twin < 0 ? null : [Math.min(key, twin), Math.max(key, twin)];
}

/** The first two options that read the same, or the key and its equal, as [i, j], or null. */
function duplicateOptions(options, answer) {
    if (!Array.isArray(options)) return null;
    const seen = new Map();
    for (let i = 0; i < options.length; i += 1) {
        const k = sameOptionForm(options[i]);
        if (seen.has(k)) return [seen.get(k), i];
        seen.set(k, i);
    }
    return equalToKey(options, answer);
}

/**
 * Learners' picks say the key may be wrong: enough of them, and one wrong
 * option chosen by clearly more learners than the key.
 * @param {Array<{option: string, learners: number, isKey: boolean}>} picks
 */
function learnersChoseOther(picks) {
    const rows = (picks || []).filter((p) => p && p.option != null);
    const learners = rows.reduce((n, p) => n + p.learners, 0);
    if (learners < MIN_LEARNERS) return null;
    const right = rows.filter((p) => p.isKey).reduce((n, p) => n + p.learners, 0);
    const top = rows.filter((p) => !p.isKey).sort((a, b) => b.learners - a.learners)[0];
    if (!top || top.learners - right < LEARNER_MARGIN) return null;
    return { option: top.option, chose: top.learners, right, learners };
}

/**
 * Every finding for one question: [{ reason, detail }]. `q.doubt` is
 * explanationDoubts' words already found, `q.approx` its roundings, and `q.context` needsContext (the bank scan does all three in Postgres).
 */
function findIssues(q, picks = null) {
    const out = [];
    const named = explanationNamesOther(q);
    if (named) out.push({ reason: 'explanation-names-other', detail: { option: named, line: answerLine(q.fixedExplanation)?.slice(0, 300) ?? null } });
    const doubt = q.doubt === undefined ? explanationDoubts(q.fixedExplanation, q) : q.doubt ?? forcedRounding(q.approx, q.answer);
    if (doubt) out.push({ reason: 'explanation-doubts', detail: { line: doubt } });
    const context = q.context === undefined ? needsContext(q) : q.context;
    if (context) out.push({ reason: 'needs-context', detail: { line: context } });
    const twins = duplicateOptions(q.options, q.answer);
    if (twins) out.push({ reason: 'duplicate-options', detail: { options: twins } });
    const crowd = learnersChoseOther(picks);
    if (crowd) out.push({ reason: 'learners-chose-other', detail: crowd });
    return out;
}

// 'two-answers' takes two questions to see: engine/repeats.js finds it. AI_DISAGREES
// takes an AI: services/answerCheck.js lists it, and a scan of the bank never does.
const AI_DISAGREES = 'ai-disagrees';
const REASONS = Object.freeze(['explanation-names-other', AI_DISAGREES, 'two-answers', 'needs-context', 'explanation-doubts', 'learners-chose-other', 'duplicate-options']);

module.exports = {
    MIN_LEARNERS, LEARNER_MARGIN, REASONS, AI_DISAGREES, DOUBT_RE, CONTEXT_RE, APPROX_RE, NEAREST_RE, needsContext,
    explanationDoubts, normMath, sameOptionForm, constantValue, answerLine, containsMath, explanationNamesOther, duplicateOptions, learnersChoseOther, findIssues,
};
