// src/utils/readingText.js
//
// Text set for reading: the Library's lessons, and what a formula card says about its formula.
// Three faults of a formula inside a sentence, put right before it is drawn:
//   - a fraction was set at 70% of the text, under 12px on a phone: \displaystyle sets it full size
//     (one in an exponent stays small);
//   - "6 µF" could end a line at the 6;
//   - KaTeX draws a formula in boxes, and a browser breaks a line at a box's edge even with no space
//     there, so "$n$th" or "$x$?" could part.
// `.reading` (styles/index.css) does the rest: a formula that fits one line is never cut over two.
import { repairMath } from './repairMath';

const MATH = /(\$\$[\s\S]+?\$\$|\\\$|\$[^$\n]+?\$)/;
const isInline = (part) => /^\$[^$]/.test(part ?? '');

const UNIT = String.raw`(?:[pnµμmkMGT]?(?:VA|Wh|Wb|Ah|Hz|Pa|eV|var|V|A|Ω|W|F|H|J|N|C|T|S|K|L|m|g|s)|cm|dB[Am]?|°[CF]|rpm|hp|pu|min|h|mol|lx|lm|rad|atm|psi|ppm|ohms?)(?![\p{L}\d])`;
const AFTER_NUMBER = new RegExp(String.raw`(\d) (?=${UNIT})`, 'gu');
const AFTER_MATH = new RegExp(String.raw`^ (?=${UNIT})`, 'u');
const NO_BREAK = '\u2060'; // a no-break space alone doesn't hold beside a box
const SPACE = '\u00a0';

export function readingText(content) {
  const parts = repairMath(content).split(MATH);
  return parts.map((part, i) => {
    if (i % 2) return isInline(part) && part.includes('\\frac') ? `$\\displaystyle ${part.slice(1)}` : part;
    let text = part.replace(AFTER_NUMBER, `$1${SPACE}`);
    // Closing punctuation is LatexRenderer's (gluePunctuation).
    if (isInline(parts[i - 1])) text = text.replace(AFTER_MATH, NO_BREAK + SPACE).replace(/^(?=[\p{L}?!:°/’'-])/u, NO_BREAK);
    if (isInline(parts[i + 1])) text = text.replace(/[\p{L}(“/-]$/u, `$&${NO_BREAK}`);
    return text;
  }).join('');
}
