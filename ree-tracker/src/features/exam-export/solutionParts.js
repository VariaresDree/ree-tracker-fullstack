// src/features/exam-export/solutionParts.js
//
// A worked solution for paper, as short pieces in reading order: the same labelled parts
// the screens show (structureExplanation), with the numbered steps apart, so a solution
// flows from one column to the next instead of being pushed whole onto a new page.
// Pure: the print preview and the LaTeX file both draw from it.
import { stripChoicePrefix } from '@ree/shared';
import { explanationSections, structureExplanation } from '@ree/shared/explanation';
import { repairMath } from '../../utils/repairMath';

const STEP = /^(\d{1,2})\.\s+(.*)$/;
const SYMBOLS = [[/\\Omega/g, '\u03A9'], [/\\mu/g, '\u03BC'], [/\u00B5/g, '\u03BC'], [/\\times/g, '\u00D7'], [/\^\{?\\circ\}?/g, '\u00B0'], [/\\%/g, '%']];

/** A value as compared, not as printed: no spaces, `$`, \text or grouping commas. */
function loose(s) {
  const text = SYMBOLS.reduce((out, [from, to]) => out.replace(from, to), String(s ?? ''));
  return text
    .replace(/\\(?:text|mathrm|left|right|displaystyle|d?frac|quad)(?![a-zA-Z])/g, '')
    .replace(/\\[,;:! ]/g, '')
    .replace(/\{,\}/g, ',')
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/[\s${}]/g, '')
    .replace(/\.$/, '')
    .toLowerCase();
}

// "7.5 J, matching the 7.5 J option.": what the sentence adds is already in the heading.
const withoutMatching = (s) => s.replace(/,?\s+(?:which\s+)?match(?:es|ing)\s+[^\n]*\b(?:option|choice)\b\.?\s*$/i, '');

/** Whether an "Answer:" line says only what the solution's own heading says. */
function repeatsAnswer(item, body) {
  if (!(item.answerIndex >= 0)) return false;
  const said = loose(stripChoicePrefix(withoutMatching(body)));
  const option = loose(stripChoicePrefix(String(item.options[item.answerIndex] ?? '')));
  return said === '' || said === option || said === loose(item.answerLetter);
}

const opensOrCloses = (line) => (line.match(/\$\$/g) || []).length % 2 === 1;

/** Text into its numbered steps (with what precedes them); one piece, n null, when it has none. */
function steps(text) {
  const out = [];
  let inMath = false;
  for (const line of text.split('\n')) {
    const step = inMath ? null : STEP.exec(line);
    const last = out[out.length - 1];
    if (step && Number(step[1]) === (last?.n || 0) + 1) out.push({ n: Number(step[1]), md: step[2] });
    else if (last) last.md += `\n${line}`;
    else out.push({ n: null, md: line });
    if (opensOrCloses(line)) inMath = !inMath;
  }
  return out.map((s) => ({ ...s, md: s.md.trim() })).filter((s) => s.md);
}

/** Text into paragraphs, each display formula with the words before it, and with formulas straight before it (they line up). */
function paragraphs(text) {
  const out = [];
  let inMath = false;
  let fresh = true;
  for (const line of text.split('\n')) {
    const display = /^\s*\$\$/.test(line);
    if (!inMath && !line.trim()) { fresh = true; continue; }
    const last = out[out.length - 1];
    const joins = inMath || !fresh || (display && last && (!/\$\$/.test(last) || /\$\$\s*$/.test(last)));
    if (joins && last !== undefined) out[out.length - 1] += `${fresh && !inMath ? '\n\n' : '\n'}${line}`;
    else out.push(line);
    fresh = false;
    if (opensOrCloses(line)) inMath = !inMath;
  }
  return out;
}

/**
 * @param {{ explanation?: string, options: string[], answerIndex: number, answerLetter?: string }} item
 * @returns {{ label: string|null, n: number|null, md: string }[]}  [] when no solution is stored.
 *   `label` heads a part (its first piece only); `n` numbers a step
 */
export function solutionParts(item) {
  const sections = explanationSections(structureExplanation(repairMath(item.explanation)));
  return sections.flatMap(({ label, body }) => {
    if (!body || (label === 'Answer' && repeatsAnswer(item, body))) return [];
    const text = label === 'Answer' ? withoutMatching(body) : body;
    const pieces = steps(text);
    const cut = pieces.some((p) => p.n) ? pieces : paragraphs(text).map((md) => ({ n: null, md }));
    // Numbered steps need no "Solution" above them.
    const name = label === 'Solution' && cut[0]?.n ? null : label;
    return cut.map((p, i) => ({ label: i === 0 ? name : null, ...p }));
  });
}
