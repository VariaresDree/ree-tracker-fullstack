// src/utils/readingText.js
//
// Text set for reading: the Library's lessons, a question and its solution, and what a formula card
// says about its formula. Three faults of a formula inside a sentence, put right before it is drawn:
//   - a fraction was set at 70% of the text, under 12px on a phone: \displaystyle sets it full size
//     (one in an exponent stays small);
//   - "6 µF" could end a line at the 6;
//   - KaTeX draws a formula in boxes, and a browser breaks a line at a box's edge even with no space
//     there: on a phone, one unit in five after a formula was on a line of its own, away from its
//     number, and a "(" or "?" from its formula. No character holds the two together, so what touches
//     a formula goes inside it, and then moves or breaks with it.
// `.reading` (styles/index.css) does the rest: a formula that fits one line is never cut over two.
import { breakBeforeSigns } from '../features/reference/fastMathText';
import { repairMath } from './repairMath';

const MATH = /(\$\$[\s\S]+?\$\$|\\\$|\$[^$\n]+?\$)/;
const isInline = (part) => /^\$[^$]/.test(part ?? '');

const UNIT = String.raw`(?:[pnµμmkMGT]?(?:VA[Rr]?|Wh|Wb|Ah|Hz|Pa|eV|var|V|A|Ω|W|F|H|J|N|C|T|S|K|L|m|g|s)|cm|dB[Am]?|°[CF]|rpm|hp|pu|min|h|mol|lx|lm|rad|atm|psi|ppm|ft|lb|Btu|BTU|ohms?)[⁻¹²³⁴]*`;
const UNITS = String.raw`${UNIT}(?:[/·-]${UNIT})*(?![\p{L}\d⁻])`;
const AFTER_NUMBER = new RegExp(String.raw`(\d) (?=${UNITS})`, 'gu');
// Full stops, commas and closing brackets are LatexRenderer's (gluePunctuation).
const AFTER_MATH = new RegExp(String.raw`^(?:( ?)(${UNITS})|((?:st|nd|rd|th)(?!\p{L})|[?!:%/"”’-]))`, 'u');
// "2 × 10⁻⁴" and "20 + j15" are one number: in braces a line can't break at their sign. Not an exponent's
// or a command's own digits (x^2 × 10³, \frac12 × 10³).
const ONE_NUMBER = /(?<!\\[a-zA-Z]+\s*|[\d.,}^_])\d[\d.,]*\s*(?:\\times\s*10\s*\^\s*(?:\{[^{}]*\}|\d)|[+-]\s*j\s*\d[\d.]*)/g;
// Shorter than this, a formula fits any line.
const MAY_WRAP = 30;
const BEFORE_MATH = /[(“₱]$/;
const SPACE = '\u00a0';

const TEX = { µ: '\\mu ', μ: '\\mu ', Ω: '\\Omega ', '°': '{}^{\\circ}', '·': '{\\cdot}', '%': '\\%', '(': '(', '₱': '₱' };
// KaTeX reads ² as a power, outside \text.
const inMath = (text) => text.replace(/[µμΩ°·%(₱]|[⁻¹²³⁴]+|[^µμΩ°·%(₱⁻¹²³⁴]+/g, (run) => TEX[run] ?? (/^[⁻¹²³⁴]/.test(run) ? run : `\\text{${run}}`));

/** Text for paper: only the long formulas in a sentence change, to break before a sign. */
export const breakLongFormulas = (content) => repairMath(content).split(MATH)
  .map((part, i) => (i % 2 && isInline(part) && part.length > MAY_WRAP + 2 ? `$${breakBeforeSigns(part.slice(1, -1))}$` : part)).join('');

export function readingText(content) {
  const parts = repairMath(content).split(MATH);
  for (let i = 1; i < parts.length; i += 2) {
    if (!isInline(parts[i])) continue;
    let body = parts[i].slice(1, -1).replace(ONE_NUMBER, '{$&}');
    if (body.length > MAY_WRAP) body = breakBeforeSigns(body);
    if (body.includes('\\frac')) body = `\\displaystyle ${body}`;
    parts[i - 1] = parts[i - 1].replace(BEFORE_MATH, (mark) => { body = inMath(mark) + body; return ''; });
    // "$3$-$4$-$5$": with the hyphen inside, two formulas touch, and "$$" would mean another kind.
    if (!parts[i - 1] && isInline(parts[i - 2])) { body = `${parts[i - 2].slice(1, -1)} ${body}`; parts[i - 2] = ''; }
    parts[i + 1] = parts[i + 1].replace(AFTER_MATH, (all, space, units, mark) => { body += `${space ? '\\ ' : ''}${inMath(units ?? mark)}`; return ''; });
    parts[i] = `$${body}$`;
  }
  return parts.map((part, i) => (i % 2 ? part : part.replace(AFTER_NUMBER, `$1${SPACE}`))).join('');
}
