// The order a question's answer choices are shown in.
//
// Shown in their stored order, the key sat at A far too often (the AI wrote
// it first, and admin edits put it back there), so pressing A scored close to
// half a session. Every screen a learner answers on now shows the choices in
// an order drawn for that sitting: random per sitting and per question, so
// position, spatial memory and elimination by routine stop paying, and the
// answer has to be recalled.
//
// The order comes from a seed, not Math.random:
//   • the same key gives the same order, so a sitting keeps it through
//     re-renders, Next and Back, a resume after reload and a battle rejoin,
//     and the sitting's review can show what was seen without storing it;
//   • a new sitting brings a new key, so a new order.
//
// Grading is untouched: the key is the option's text everywhere, never its
// letter or position.
//
// Two kinds of option keep their place, because moving them changes meaning:
//   • a closing option ("All of the above", "Any of these", "Not in the
//     choices") goes last;
//   • an option that points at particular others ("Both A and B", "either of
//     the above", "the second and third options") means the whole question
//     keeps its stored order.

'use strict';

/** xmur3: a 32-bit hash of a string, as a seed. */
function hashKey(key) {
    const s = String(key ?? '');
    let h = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i += 1) {
        h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
}

/** A repeatable random number generator in [0, 1) for `key` (mulberry32). */
function seededRng(key) {
    let a = hashKey(key);
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** The key for one question in one sitting. */
const optionKey = (sittingKey, questionId) => `${sittingKey ?? ''}|${questionId ?? ''}`;

// The choices as a group: "the above", "these", "the other choices"…
const GROUP = '(?:of\\s+)?(?:the\\s+)?(?:above|theses?|(?:(?:other|given|listed)\\s+)?choices)\\b';
// "All of the above", "None of these", "in any of the above positions", "all
// above", "Any of the given", "Not in the choices". "All these" needs its "of":
// "all these losses" is an ordinary phrase.
const CLOSING_OPTION = new RegExp(
    `\\b(?:all|any|none|neither|either|both)\\s+(?:one\\s+)?(?!these\\b)${GROUP}`
    + '|^\\s*(?:all|any|none|neither|either|both)\\s+of\\s+(?:them|the\\s+(?:given|options))\\s*\\.?\\s*$'
    + '|^\\s*not\\s+(?:in|among)\\s+the\\s+(?:choices|options)\\b',
    'i',
);
// "Both of these", "either of the above": two choices, so which two matters.
const PAIR = new RegExp(`\\b(?:both|either|neither)\\s+(?!these\\b)${GROUP}|^\\s*(?:both|either|neither)\\s+of\\s+(?:them|the\\s+two)\\b`, 'i');
// "Both the second and third options are correct".
const ORDINAL = '(?:first|second|third|fourth|last)';
const BY_POSITION = new RegExp(`\\b${ORDINAL}\\s+(?:and|or|nor)\\s+(?:the\\s+)?${ORDINAL}\\s+(?:options|choices)\\b`, 'i');
// "Both A and B", "A and C", "A, B, and C", "Either of (a) and (b) above",
// "Any combination of (A), (B) and (C)", "Options A and C are correct".
// Lower-case letters count only in brackets or after a word like "both": "a, b"
// is an ordinary choice. The joining words stand apart, so "Core" and "Ford"
// (C-or-e, F-or-d) are too.
const letterList = (letter) => `${letter}(?:(?:\\s*[,&]\\s*|\\s*,?\\s+(?:and|or|nor)\\s+)${letter})+`;
const AFTER = '(?:\\s+only)?(?:\\s+above)?(?:\\s+(?:is|are)\\s+(?:correct|true|right))?\\s*\\.?\\s*$';
const LEAD = '(?:(?:both|either|neither|only|any|all|any\\s+combination|options?|choices?)\\s+(?:of\\s+)?)';
const LETTERS_LED = new RegExp(`^\\s*${LEAD}${letterList('\\(?[a-f]\\)?')}${AFTER}`, 'i');
const LETTERS_BRACKETED = new RegExp(`^\\s*${letterList('\\([a-f]\\)')}${AFTER}`, 'i');
const LETTERS_BARE = new RegExp(`^\\s*${letterList('\\(?[a-f]\\)?')}${AFTER}`, 'i');
const LOWER_LETTER = /(?:^|[^A-Za-z])[a-f](?![A-Za-z])/;

const isClosingOption = (option) => typeof option === 'string' && CLOSING_OPTION.test(option);
/** Does this option point at particular other options, so their order matters? */
const namesOtherOptions = (option) => typeof option === 'string' && (
    LETTERS_LED.test(option) || LETTERS_BRACKETED.test(option)
    || (LETTERS_BARE.test(option) && !LOWER_LETTER.test(option))
    || PAIR.test(option) || BY_POSITION.test(option)
);

/** An unbiased (Fisher–Yates) shuffle of a copy of `items`, driven by `rng`. */
function shuffleWith(items, rng) {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/**
 * The order to show `options` in, as indices into the stored array: the same
 * for the same key, a fresh one for another.
 * @param {string[]} options
 * @param {string} key  optionKey(sittingKey, questionId)
 * @returns {number[]}
 */
function optionOrder(options, key) {
    const list = Array.isArray(options) ? options : [];
    const stored = list.map((_, i) => i);
    if (list.length < 2 || list.some(namesOtherOptions)) return stored;
    const closing = stored.filter((i) => isClosingOption(list[i]));
    const free = stored.filter((i) => !isClosingOption(list[i]));
    return [...shuffleWith(free, seededRng(key)), ...closing];
}

/** `options` in the order to show them (optionOrder). */
function orderOptions(options, key) {
    if (!Array.isArray(options)) return options;
    return optionOrder(options, key).map((i) => options[i]);
}

/** An unbiased, repeatable shuffle of any list (a sitting's questions). */
function shuffleWithKey(items, key) {
    return shuffleWith(Array.isArray(items) ? items : [], seededRng(key));
}

/** A fresh sitting key: random, for a sitting that has no id of its own. */
function newSittingKey() {
    const c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Where the key sits across a set of questions: A, B, C, D, a later letter
 * ('other'), or not among the options at all ('missing'), plus how many keep
 * their stored order because an option points at others.
 */
function answerPositions(questions) {
    const counts = { A: 0, B: 0, C: 0, D: 0, other: 0, missing: 0, fixedOrder: 0 };
    for (const q of questions || []) {
        const options = Array.isArray(q?.options) ? q.options : [];
        if (options.some(namesOtherOptions)) counts.fixedOrder += 1;
        const at = options.indexOf(q?.answer);
        if (at < 0) counts.missing += 1;
        else if (at < 4) counts['ABCD'[at]] += 1;
        else counts.other += 1;
    }
    return counts;
}

/** Order tag a sitting carries when its choices were shown by optionOrder. */
const OPTION_ORDER_VERSION = 'seeded-v1';

/**
 * The key a battle player's questions and choices are ordered by. Each player
 * gets their own order (the battle and the player: their sitting) unless the
 * host chose one order for everyone (config.sameOrder), which is keyed on the
 * battle alone. The battle room and the sitting review both use it, so a
 * review shows the order that player saw.
 */
function battleOrderKey(battleId, userId, config) {
    return config && config.sameOrder ? String(battleId) : `${battleId}:${userId || ''}`;
}

/**
 * The order a battle player's questions are shown in: the battle's own order
 * when it keeps it (config.fixedOrder: a battle on an assigned exam, numbered
 * as its reviewer made it), else shuffled by battleOrderKey. The battle room
 * and the sitting review both use it.
 */
function battleQuestionOrder(questions, battleId, userId, config) {
    const list = Array.isArray(questions) ? questions : [];
    return config && config.fixedOrder ? list : shuffleWithKey(list, battleOrderKey(battleId, userId, config));
}

module.exports = {
    battleOrderKey,
    battleQuestionOrder,
    seededRng,
    optionKey,
    optionOrder,
    orderOptions,
    shuffleWithKey,
    newSittingKey,
    answerPositions,
    isClosingOption,
    namesOtherOptions,
    OPTION_ORDER_VERSION,
};
