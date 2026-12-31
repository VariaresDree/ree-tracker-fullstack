// src/components/ReadingMarkdown.jsx
//
// Markdown and math set for reading: a lesson's text, a question, its choices and its
// solution. What sits in a sentence goes through readingText (full-size fractions, a number
// kept with its unit). A formula on a line of its own, $…$ or $$…$$, is set by FitLines as on
// a formula card, and formulas straight after one another are one group: their "=" signs
// stand in one column. Under text the group is indented as a list's words are; text that is
// only a formula (a choice, an answer) starts at the edge. Put it inside `.reading`
// (styles/index.css), which keeps a formula in a sentence whole.
import { FitLines } from '../features/reference/CardBody';
import { formulaLines } from '../features/reference/fastMathText';
import { normalizeMathDelimiters } from '../utils/mathDelimiters';
import { readingText } from '../utils/readingText';
import { repairMath } from '../utils/repairMath';
import LatexRenderer from './LatexRenderer';

const ALONE = /^[ \t]*\$([^$\n]+)\$[ \t]*[.,;]?[ \t]*$/gm;
// The capture makes split() give text, formula, text…
const DISPLAY = /\$\$([\s\S]+?)\$\$/;

/**
 * `still`: pictures don't open when tapped, for text inside a button. `prepare`: what the words go
 * through before they are drawn (paper has its own).
 */
export default function ReadingMarkdown({ text, still = false, prepare = readingText }) {
  if (text == null || text === '') return null;
  const parts = normalizeMathDelimiters(repairMath(text)).replace(ALONE, (_, tex) => `$$${tex}$$`).split(DISPLAY);
  const blocks = [];
  parts.forEach((part, i) => {
    if (!part.trim()) return;
    if (i % 2 === 0) { blocks.push(part); return; }
    if (!Array.isArray(blocks.at(-1))) blocks.push([]);
    blocks.at(-1).push(...formulaLines(`$${part.trim().replace(/\s*\n\s*/g, ' ')}$`));
  });
  return blocks.map((block, i) => (Array.isArray(block)
    ? <FitLines key={i} className={blocks.length > 1 ? 'my-2 ml-6' : undefined} lines={block} />
    : <LatexRenderer key={i} content={prepare(block)} still={still} />));
}
