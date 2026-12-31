// src/features/paper-sets/print/PaperText.jsx
//
// A question's words, choice or solution as it prints. Formulas on lines of their own are lined
// up as on the screens (ReadingMarkdown, FitLines); the words keep the paper's own type, with
// small fractions in a sentence, so a paper takes no more pages.
import LatexRenderer from '../../../components/LatexRenderer';
import ReadingMarkdown from '../../../components/ReadingMarkdown';
import { breakLongFormulas } from '../../../utils/readingText';
import { FitLines } from '../../reference/CardBody';
import { formulaLines } from '../../reference/fastMathText';

export function PaperText({ text, className }) {
  return <div className={className}><ReadingMarkdown text={text} prepare={breakLongFormulas} /></div>;
}

// A formula this long may not fit a column, and nothing scrolls on paper.
const LONG_FORMULA = /^\s*\$[^$]{70,}\$\s*$/;

/** A choice: on its letter's line, unless it holds several results or is one long formula. */
export function PaperChoice({ text }) {
  const lines = formulaLines(text);
  return lines.length > 1 || LONG_FORMULA.test(text) ? <FitLines lines={lines} /> : <LatexRenderer inline content={breakLongFormulas(text)} />;
}
