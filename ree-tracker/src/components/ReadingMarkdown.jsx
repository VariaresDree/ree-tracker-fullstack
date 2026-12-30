// src/components/ReadingMarkdown.jsx
//
// Markdown and math set for reading: a lesson's text, a question's solution. What
// sits in a sentence goes through readingText (full-size fractions, a number kept
// with its unit), and a formula on a line of its own is fitted to the width as on a
// formula card (FitLines): one result a line, then a line for each "= …", then
// smaller. Put it inside `.reading` (styles/index.css), which keeps a formula whole.
import { FitLines } from '../features/reference/CardBody';
import { formulaLines } from '../features/reference/fastMathText';
import { normalizeMathDelimiters } from '../utils/mathDelimiters';
import { readingText } from '../utils/readingText';
import { repairMath } from '../utils/repairMath';
import LatexRenderer from './LatexRenderer';

// The capture makes split() give text, formula, text…
const DISPLAY = /\$\$([\s\S]+?)\$\$/;

export default function ReadingMarkdown({ text }) {
  const parts = normalizeMathDelimiters(repairMath(text)).split(DISPLAY);
  return parts.map((part, i) => (i % 2
    ? <FitLines key={i} className="my-2 text-center" lines={formulaLines(`$${part.trim().replace(/\s*\n\s*/g, ' ')}$`)} />
    : part.trim() && <LatexRenderer key={i} content={readingText(part)} />));
}
