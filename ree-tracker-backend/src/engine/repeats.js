// src/engine/repeats.js
//
// Whether two questions are the same question (Admin › Question bank › Fix ›
// Questions to check, 2026-12-26). The import reuses a question only when it is
// word for word the same, so papers from different years left the bank with the
// same question in other words, and a learner could meet it twice.
//
// The caller has already matched subject, choices and key (services/repeats.js);
// `sameQuestion` compares the stems. With only the key matched, `sameAsked` tells.
// Pure and stateless.

'use strict';

const DIGITS = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9, '₀': 0, '₁': 1, '₂': 2, '₃': 3, '₄': 4, '₅': 5, '₆': 6, '₇': 7, '₈': 8, '₉': 9 };
// LaTeX that stands for one character, so "\\theta" and "θ" read alike and √2 is still not 2.
const SYMBOLS = { sqrt: '√', int: '∫', le: '≤', leq: '≤', ge: '≥', geq: '≥', times: '×', cdot: '·', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', eta: 'η', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω' };
// Same words but for typing: super- and subscripts, dashes, LaTeX spacing and text wrappers.
const plain = (text) => String(text ?? '')
    .replace(/[⁰¹²³⁴-⁹₀-₉]/g, (c) => `^${DIGITS[c]}`)
    .replace(/[−–—]/g, '-')
    .replace(/\\(?:text|mathrm)\s*\{-/g, ' {') // "10\text{-ohm}": a hyphen, not a minus
    .replace(/\\(?:text|mathrm|mathbf|mathit|displaystyle|left|right|quad|qquad)(?![a-zA-Z])|\\[,;:! ]/g, ' ')
    .replace(/\\[dt]frac/g, '\\frac')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/\^?\s*\{?\s*\\circ\b\s*\}?|°/g, ' degree ')
    .replace(/(\d[\s-]*[kKmM]?|\})\s*(?:\\Omega\b|[ΩΩ])/g, '$1ohm ')
    .replace(/\\([a-z]+)/g, (all, name) => (Object.hasOwn(SYMBOLS, name) ? ` ${SYMBOLS[name]} ` : all))
    .replace(/\\?%/g, ' percent ')
    .toLowerCase();

/** The stem with only spacing, $, quotes and its closing punctuation set aside. */
const stemForm = (text) => plain(text).replace(/[\s$"'“”‘’]/g, '').replace(/[.?!:_]+$/, '');

const FILLER = new Set('a an the of is are was be been in to and at by on for from with as it its that this these what which who how find determine calculate compute evaluate give given following'.split(' '));
// Words that turn a question around: a stem that has one and another that doesn't ask different things.
const TURNS = new Set('not non off except incorrect false wrong true correct least most maximum minimum largest smallest greatest highest lowest increase decrease increasing decreasing before after without never always positive negative zero primary secondary series parallel leading lagging sin cos tan cot sec csc inside outside above below first second third last horizontal vertical major minor input output stator rotor real imaginary'.split(' '));

// LaTeX that says nothing beside its numbers, and short forms of a unit.
const TYPING = /\\(?:frac|[lcd]?dots|mathcal)(?![a-z])/g;
const LONG = { lbs: 'lb', hr: 'hour', hrs: 'hour', yr: 'year', yrs: 'year', min: 'minute', mins: 'minute', deg: 'degree', amp: 'ampere', amps: 'ampere', ft: 'feet', foot: 'feet', metre: 'meter', metres: 'meter' };

/** Its words in order, plurals as singulars, fillers left out. */
function wordsOf(text) {
    const words = plain(text).replace(TYPING, ' ').replace(/(\d)(?=[a-z])/g, '$1 ').replace(/[^a-z0-9.]+/g, ' ').split(' ').map((w) => w.replace(/^\.+|\.+$/g, '')).filter(Boolean).map((w) => LONG[w] ?? w);
    return words.filter((w) => !FILLER.has(w)).map((w) => (/[a-z]{3,}s$/.test(w) && !w.endsWith('ss') ? w.slice(0, -1) : w));
}
/** The signs `wordsOf` drops that can turn a question around, in order: < is not >, and sin α is not sin β. */
const signsOf = (text) => (plain(text).normalize('NFKC').match(/[<>≤≥=√∫×·α-ω]/g) || []).join('');
/** Its numbers in order of size, then how many plus and minus signs it has: 3x + 4y = 5 is not 3x + 4y = -5. */
function numbersOf(text) {
    const t = plain(text);
    const numbers = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number).sort((a, b) => a - b).join(' ');
    // A minus stands before a number, a bracket, a command or a variable; the hyphen of "120-V" or "two-pole" doesn't count.
    const minus = t.match(/-\s*[\d({\\]|[a-z)}]\s*-\s*[a-z](?![a-z])|[{(=^]\s*-\s*[a-z]/g) || [];
    return `${numbers}|${(t.match(/\+/g) || []).length}|${minus.length}`;
}

/** Its numbers in order, each with its own sign: slope 3 and intercept -2 are not slope -3 and intercept 2. */
const signedOf = (text) => (plain(text).replace(/[$\s]/g, '').match(/-?\d+(?:\.\d+)?/g) || []).join(' ');

/** Where the brackets of its math stand, when it has any: A × (B × C) is not (A × B) × C. */
const bracketsOf = (text) => (plain(text).match(/\$[^$]*\([^$]*\$/g) || []).join('').replace(/\\[a-z]+|[^a-z0-9()]/g, '');

// Stems this close are the same question reworded (checked on the bank, 2026-12-26).
const ALIKE = 0.7;

/** What `sameQuestion` reads of a stem, worked out once per question. */
function readStem(text) {
    const said = wordsOf(text);
    return { form: stemForm(text), numbers: numbersOf(text), said, words: new Set(said), signs: `${signsOf(text)}|${signedOf(text)}`, brackets: bracketsOf(text) };
}

// A copy may leave this many words out ("a thin-walled cylinder", "a thin-walled").
const LEFT_OUT = 2;

/** Whether two stems say the same words in the same order, signs and numbers too, but for a word or two that one leaves out. */
function sameWords(a, b) {
    if (a.form === b.form) return true;
    if (a.numbers !== b.numbers || a.signs !== b.signs) return false;
    if (a.brackets && b.brackets && a.brackets !== b.brackets) return false;
    const [short, long] = [a.said, b.said].sort((x, y) => x.length - y.length);
    if (long.length - short.length > LEFT_OUT || short.length < ALIKE * long.length) return false;
    let at = 0;
    for (const w of long) {
        if (w === short[at]) at += 1;
        else if (w.length < 2 || TURNS.has(w)) return false; // "load B", "not"
    }
    return at === short.length;
}

/**
 * 'exact' (the same words in the same order, typing, fillers and a word or two
 * that one copy leaves out aside: 300 of 958 reworded pairs were only that,
 * 2026-12-28), 'alike' (the same question reworded) or null. The order counts: the integral of |x|
 * from -3 to 1 and from -1 to 3 share every word, number and answer.
 */
function sameQuestion(a, b) {
    if (sameWords(a, b)) return 'exact';
    if (a.numbers !== b.numbers) return null;
    let shared = 0;
    for (const w of a.words) if (b.words.has(w)) shared += 1; else if (TURNS.has(w)) return null;
    for (const w of b.words) if (!a.words.has(w) && TURNS.has(w)) return null;
    return shared / (a.words.size + b.words.size - shared) >= ALIKE ? 'alike' : null;
}

// One sign for each way of typing it (2026-12-29): "$133.55\ \text{m/s}$" and
// "133.55 m/s", or √5 and \sqrt{5}, kept about 60 repeats in 24,000 questions
// apart. Plain swaps, in order, because Postgres makes the same ones (formSql).
const WRAP = '\u0001'; // stands for the brace a \text{ opens
const NOTATION = Object.freeze([
    ['\\text{', WRAP], ['\\mathrm{', WRAP], ['\\dfrac', '\\frac'], ['\\tfrac', '\\frac'], ['\\left', ''], ['\\right', ''],
    ['\\,', ''], ['\\ ', ''], ['\\%', '%'], ['\\$', ''], ['{,}', ','], ['^{\\circ}', '°'], ['^\\circ', '°'],
    ['⁻', '^-'], ['⁰', '^0'], ['¹', '^1'], ['²', '^2'], ['³', '^3'], ['⁴', '^4'], ['⁵', '^5'], ['⁶', '^6'], ['⁷', '^7'], ['⁸', '^8'], ['⁹', '^9'], ['-^', '-'],
    ['\\sqrt', '√'], ['\\pi', 'π'], ['\\theta', 'θ'], ['\\times', '×'], ['\\cdot', '·'], ['\\infty', '∞'],
    ['\\Omega', 'Ω'], ['\\omega', 'ω'], ['\\mu', 'μ'], ['\u00b5', 'μ'], ['\u2126', 'Ω'],
].map(Object.freeze));
// A brace around one number or letter says nothing (10^{-3}, √{5}), unless what
// follows would then join it: \sqrt{5} x is not \sqrt{5x}. Same patterns in SQL.
const LONE = '([\\^√_])\\{(-?[A-Za-z0-9]+)\\}(?!\\s*[A-Za-z0-9])';
const THOUSANDS = '([0-9]),(?=[0-9]{3}(?![0-9]))';
// A full stop, not a decimal point: 28.28 is not 282.8.
const STOP = '\\.(?![0-9])';

/** A choice, key or text with its typing set aside: spacing, $, dots and how its math is written. */
function form(value) {
    let s = String(value);
    for (const [from, to] of NOTATION) s = s.replaceAll(from, to);
    s = s.replace(new RegExp(LONE, 'g'), '$1$2').replace(new RegExp(THOUSANDS, 'g'), '$1').replace(new RegExp(STOP, 'g'), '');
    // Any other brace may hold a root or a fraction together, so then all stay.
    s = s.includes('{') ? s.replaceAll(WRAP, '{') : s.replace(/[}\u0001]/g, '');
    return s.replace(/[−–]/g, '-').replace(/[\s$]/g, '').toLowerCase();
}
// A key that points at the other choices: "All of these", "Both A and B", "B".
const POINTS = /\b(?:all|any|none|both|neither|either)\b.*\b(?:above|below|these|those|choices|options|statements|[a-e])\b|^\W*[a-e]\W*$/i;
// A stem of nothing but these ("Which of the following statements is false?") only asks something with its choices.
const BARE = new Set('statement true false correct incorrect right wrong not one option choice answer best describe about'.split(' '));

/**
 * Whether two questions ({ text, answer }) are the same one whatever their wrong
 * choices are: the same text, typing aside, and the same key (2026-12-27).
 * Papers from different years give one question other wrong choices.
 */
function sameAsked(a, b) {
    return form(a.answer) === form(b.answer) && stemForm(a.text) === stemForm(b.text)
        && !POINTS.test(a.answer) && wordsOf(a.text).some((w) => !BARE.has(w));
}

/** How often each digit from 1 to 9 stands in a stem: the same in any order and typing. Zeros don't count, since 1.00 is 1. */
function digitsOf(text) {
    const digits = String(text ?? '').replace(/[¹²³⁴-⁹₁-₉]/g, (c) => DIGITS[c]).replace(/[^1-9]/g, '');
    return [...'123456789'].map((d) => digits.replaceAll(d, '').length).join(',');
}

// Fewer numbers than this could be shared by chance, and so could the key.
const SUMS_MIN = 3;
const SUMS_ALIKE = 0.35;

/**
 * Whether two questions ({ text, answer }) are one problem, whatever their wrong
 * choices are (2026-12-31): the same key and three or more equal numbers, signs
 * included, and a third of the words. 'exact' when the words match as
 * `sameQuestion` has it, else 'alike', or null. Read on the live bank: nearly all
 * the reworded ones were the same, but a load factor and a capacity factor can
 * share it all, so someone looks at those.
 */
function sameSums(a, b) {
    if (form(a.answer) !== form(b.answer) || POINTS.test(a.answer)) return null;
    const [x, y] = [a.stem ?? readStem(a.text), b.stem ?? readStem(b.text)];
    if (x.numbers !== y.numbers || new Set(x.numbers.split('|')[0].split(' ')).size < SUMS_MIN) return null;
    if (sameWords(x, y)) return 'exact';
    const shared = [...x.words].filter((w) => y.words.has(w)).length;
    return shared / (x.words.size + y.words.size - shared) >= SUMS_ALIKE ? 'alike' : null;
}

/** `sameSums` sure enough to act on with nobody looking (the imports): nearly the same words too. */
const surelySameSums = (a, b) => {
    const kind = sameSums(a, b);
    return kind === 'exact' || (!!kind && !!sameQuestion(a.stem ?? readStem(a.text), b.stem ?? readStem(b.text)));
};

/**
 * Whether two questions ({ text, options, answer }) are the same one with two
 * keys, so that one of them teaches a wrong answer (2026-12-28). Each key has to
 * be a choice of the other, and the stems the same words in the same order but
 * for a word or two that one leaves out: a stem reworded further often asks
 * something else, and here the keys don't vouch for it.
 */
function twoAnswers(a, b) {
    const [keyA, keyB] = [form(a.answer), form(b.answer)];
    const [ofA, ofB] = [a, b].map((q) => new Set(q.options.map(form)));
    if (keyA === keyB || !ofA.has(keyB) || !ofB.has(keyA)) return false;
    // "All of these" says something else beside other choices.
    if ((POINTS.test(a.answer) || POINTS.test(b.answer)) && [...ofA].some((o) => !ofB.has(o))) return false;
    return sameWords(readStem(a.text), readStem(b.text));
}

/** The words only one of two stems has: { stays, goes }, for a quick look before merging. */
function wordsApart(stays, goes) {
    const [a, b] = [new Set(wordsOf(stays)), new Set(wordsOf(goes))];
    return { stays: [...a].filter((w) => !b.has(w)), goes: [...b].filter((w) => !a.has(w)) };
}

/**
 * The spare copies among `rows` ({ id, text }, the one to keep first), each with
 * the copy it repeats: [{ id, keep, kind }]. Every spare is compared with the
 * kept copy itself, so a chain of small rewordings can't join two questions.
 */
function findRepeats(rows) {
    const kept = [];
    const out = [];
    for (const row of rows) {
        const stem = readStem(row.text);
        let match = null;
        for (const k of kept) {
            const kind = sameQuestion(k.stem, stem);
            if (kind && (!match || kind === 'exact')) match = { id: row.id, keep: k.id, kind };
            if (kind === 'exact') break;
        }
        if (match) out.push(match); else kept.push({ id: row.id, stem });
    }
    return out;
}

module.exports = { NOTATION, LONE, THOUSANDS, STOP, WRAP, form, stemForm, readStem, sameQuestion, sameAsked, digitsOf, sameSums, surelySameSums, twoAnswers, wordsApart, findRepeats };
