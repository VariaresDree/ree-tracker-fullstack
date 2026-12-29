// src/features/reference/relatedCards.js
//
// Of a topic's formula cards, the one or two closest to a missed question and its
// solution. Questions aren't linked to cards, and a solution mostly
// works in numbers (matching its formulas exactly found a card for 1 in 26), so a
// card is scored by the words of its name, description and symbols that the
// question and its solution use, rarer words in the topic counting for more, and
// by the symbols they share.
//
// The bars were set on 390 live solutions (2026-12-29): a card shows for a third of
// them, and of 74 read by hand about 9 in 10 were the right formula or a close one. The
// rest are near misses (equal distances for a question on equal times), so the screen
// says "Related". A lower bar added cards that were right only two times in three. No
// working in the solution, no card: questions in words matched noise.
const OWN = 3.3; // the question's own subtopic
const OTHER = 4.2; // elsewhere in its topic
const OWN_BONUS = 1.25;
const CLOSE = 0.75; // a second card scores at least this much of the first
const MOST = 2;

const WORKING = /\$[^$]*=[^$]*\$/;
const MATH = /\$[^$]*\$/g;
const COMMON = new Set('the a an of and or to in is are for with at on by from its it be as that this which what find if has have per each when where one two not no than then value total given equal'.split(' '));
const stem = (w) => w.replace(/ies$/, 'y').replace(/(?:ing|ed|es|s)$/, '');
const wordsOf = (...texts) => new Set((texts.filter(Boolean).join(' ').replace(MATH, ' ').toLowerCase().match(/[a-zà-ÿ]{3,}/g) || [])
  .filter((w) => !COMMON.has(w)).map(stem));
const NOT_SYMBOLS = /\\(?:[dt]?frac|sqrt|left|right|text|mathrm|cdot|times|q?quad|approx|Rightarrow|sin|cos|tan|ln|log|begin|end|le|ge|to|sum|int|pi|circ|degree)(?![a-zA-Z])/g;
const symbolsOf = (...texts) => new Set((texts.filter(Boolean).join(' ').match(MATH) || []).join(' ')
  .replace(NOT_SYMBOLS, ' ').match(/\\?[A-Za-z]+(?:_\{?[A-Za-z0-9]+\}?)?/g) || []);

/**
 * @param {{ text?: string, question?: string, fixedExplanation?: string|null, subtopicId?: string|null }|null} question
 * @param {Array<object>} cards  the live cards of the question's topic (cardsForTopic)
 * @returns the cards to show, best first; empty when none is clear enough
 */
export function relatedCards(question, cards) {
  const solution = question?.fixedExplanation || '';
  if (!cards?.length || !WORKING.test(solution)) return [];
  const asked = question.text || question.question || '';
  const inQuestion = wordsOf(asked);
  const inSolution = wordsOf(solution);
  const symbols = symbolsOf(solution, asked);

  const read = cards.map((card) => {
    const name = wordsOf(card.name);
    const about = wordsOf(card.description, ...(Array.isArray(card.variables) ? card.variables : []).map((v) => `${v?.symbol ?? ''} ${v?.meaning ?? ''}`));
    return { card, name, about: [...about].filter((w) => !name.has(w)), symbols: symbolsOf(card.formulaLatex) };
  });
  const holding = new Map(); // how many of the topic's cards use a word
  for (const r of read) for (const w of [...r.name, ...r.about]) holding.set(w, (holding.get(w) || 0) + 1);
  const rarity = (w) => Math.log(1 + read.length / holding.get(w)) / Math.log(1 + read.length);

  const scored = read.map((r) => {
    let named = 0;
    let nameAll = 0;
    for (const w of r.name) {
      nameAll += 2 * rarity(w);
      if (inQuestion.has(w)) named += 2 * rarity(w);
      else if (inSolution.has(w)) named += 1.5 * rarity(w);
    }
    let about = 0;
    let aboutAll = 0;
    for (const w of r.about) {
      aboutAll += rarity(w);
      if (inQuestion.has(w)) about += rarity(w);
      else if (inSolution.has(w)) about += 0.7 * rarity(w);
    }
    const shared = r.symbols.size > 1 ? [...r.symbols].filter((s) => symbols.has(s)).length / r.symbols.size : 0;
    const own = !!question.subtopicId && r.card.subtopic?.id === question.subtopicId;
    const score = (0.8 * named + 1.2 * (nameAll ? named / nameAll : 0) + 0.6 * (aboutAll ? about / Math.sqrt(aboutAll) : 0) + 0.8 * shared) * (own ? OWN_BONUS : 1);
    return { card: r.card, score, bar: own ? OWN : OTHER };
  }).filter((s) => s.score >= s.bar).sort((a, b) => b.score - a.score);
  return scored.filter((s) => s.score >= scored[0].score * CLOSE).slice(0, MOST).map((s) => s.card);
}
