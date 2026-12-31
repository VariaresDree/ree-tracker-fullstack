// src/features/reference/fastMathText.js
//
// Formula cards render thousands of small math strings: a formula, a unit, each
// variable's symbol and meaning. LatexRenderer runs a whole Markdown pipeline
// (remark, rehype, KaTeX) for each one, which made a topic of 60 cards cost
// about a thousand pipelines and lagged phones (2026-11-18). Card text is
// simple: plain words with $…$ math in between. MathText renders that straight
// with KaTeX, keeps each result in a cache shared by every card, and hands
// anything that really is Markdown (lists, tables, bold, $$ blocks) to
// LatexRenderer as before. KaTeX escapes its input and runs with trust off, so
// its HTML is safe to insert.
import katex from 'katex';
import { pesoInMath, PESO_MACRO } from '../../utils/mathDelimiters';

const strict = (code) => (code === 'unknownSymbol' ? 'ignore' : 'warn');
const cache = new Map();
const CACHE_MAX = 6000;

/** KaTeX HTML for one expression, from the cache when it has been drawn before. */
export function katexHtml(tex, display = false) {
  const key = `${display ? 'D' : 'I'}${tex}`;
  let html = cache.get(key);
  if (html === undefined) {
    // Fractions in a matrix's rows touched one another.
    const roomy = /\\begin\{[^}]*\}[\s\S]*\\[td]?frac/.test(tex) ? `\\def\\arraystretch{1.5}${tex}` : tex;
    html = katex.renderToString(roomy, {
      displayMode: display,
      throwOnError: false,
      errorColor: 'var(--accent-danger)',
      strict,
      macros: { '\\peso': PESO_MACRO }, // a fresh object: KaTeX may add to it
    });
    if (cache.size >= CACHE_MAX) cache.clear();
    cache.set(key, html);
  }
  return html;
}

// Markdown that plain splitting can't reproduce: send it to LatexRenderer. Marks
// count only outside the math: |a| or P[A] in a formula is part of the formula.
const BLOCK_OR_ESCAPED = /\$\$|\\\$|\n/;
const NEEDS_MARKDOWN = /\\\(|\\\[|[*`|#[\]]|^\s*[-+>]\s|^\s*\d+\.\s/;

/**
 * Text with $…$ math split into [{ math: boolean, value }] segments, or null
 * when the string needs the full Markdown renderer.
 */
export function mathSegments(content) {
  // Some cards write "motor\\'s": in LaTeX that is an accent, "motorś".
  const s = pesoInMath(String(content)).replace(/\\'/g, "'");
  if (BLOCK_OR_ESCAPED.test(s) || NEEDS_MARKDOWN.test(s.replace(/\$[^$]+\$/g, 'x'))) return null;
  const out = [];
  let last = 0;
  for (const m of s.matchAll(/\$([^$]+)\$/g)) {
    if (m.index > last) out.push({ math: false, value: s.slice(last, m.index) });
    out.push({ math: true, value: m[1] });
    last = m.index + m[0].length;
  }
  const rest = s.slice(last);
  // A stray $ or a backslash outside math is something Markdown would treat specially.
  if (rest.includes('$') || out.some((p) => !p.math && p.value.includes('\\')) || rest.includes('\\')) return null;
  if (rest) out.push({ math: false, value: rest });
  return out;
}

// Space at either end, written any way. Plain trim() left the backslash of a last "\ ".
const EDGE_SPACE = /^(?:\s|\\[ ,;:]|\\q?quad)+|(?:\s|\\[ ,;:]|\\q?quad)+$/g;
// A LaTeX command, or a backslash and the character it escapes (\; \{ \|).
const COMMAND = /^\\(?:[a-zA-Z]+|[\s\S])/;
const OPENS = /^(?:\{|\\\{|\\left(?![a-zA-Z])|\\begin(?![a-zA-Z]))/;
const CLOSES = /^(?:\}|\\\}|\\right(?![a-zA-Z])|\\end(?![a-zA-Z]))/;

/**
 * `body` cut where `at` says, only at its top level: never inside braces, a
 * \left…\right pair or a \begin…\end block (a cut there leaves two halves KaTeX
 * can't read, and a phone showed the code in red), nor inside plain brackets.
 * `at(rest, made)` sees the text from here on and how many cuts came before, and
 * gives [keep, drop]: characters left with the piece before, then dropped.
 */
function cutTop(body, at) {
  const pieces = [];
  let depth = 0;
  let round = 0;
  let start = 0;
  let i = 0;
  while (i < body.length) {
    const rest = body.slice(i);
    const cut = depth === 0 && round === 0 && i > start ? at(rest, pieces.length) : null;
    if (cut) {
      pieces.push(body.slice(start, i + cut[0]));
      start = i + cut[0] + cut[1];
      if (cut[0] + cut[1] > 0) { i = start; continue; }
    }
    if (OPENS.test(rest)) depth += 1;
    else if (CLOSES.test(rest)) depth = Math.max(0, depth - 1);
    else if (rest[0] === '(' || rest[0] === '[') round += 1;
    else if (rest[0] === ')' || rest[0] === ']') round = Math.max(0, round - 1);
    const command = COMMAND.exec(rest)?.[0];
    // The bracket after \left or \right goes with it: \left( … \right] is one pair.
    i += command ? command.length + (/^\\(?:left|right)$/.test(command) ? 1 : 0) : 1;
  }
  pieces.push(body.slice(start));
  return pieces.map((p) => p.replace(EDGE_SPACE, '')).filter(Boolean);
}

const bodyOf = (value) => (typeof value === 'string' ? /^\$([^$]+)\$$/.exec(value.trim())?.[1] ?? null : null);
const SPACING = /^\\(?:quad(?![a-zA-Z])|[ ,;:])/;
const TEXT_ONLY = /^(\()?\\text\{([^{}]*)\}(\))?([,;.]?)$/;

// At a top-level \quad, and after a comma followed by a space ("a,\ b,\ c").
const atList = (rest) => {
  if (/^\\quad(?![a-zA-Z])/.test(rest)) return [0, 5];
  const space = rest[0] === ',' && SPACING.exec(rest.slice(1));
  return space ? [1, space[0].length] : null;
};
// "x = a = b" breaks before its second =. An arrow, or an "and", starts another
// statement, so the = after it stays with it: "⇒ x = …", never "⇒ x" alone.
const EQUALS = /^(?:=|\\(?:approx|equiv)(?![a-zA-Z]))/;
const ARROW = /^\\(?:Rightarrow|implies|iff|Leftrightarrow|Longrightarrow)(?![a-zA-Z])/;
const JOINS = /^\\text\{[^{}]*\b(?:and|or|when|if|for|with|where)\b[^{}]*\}/;
const COMPARES = /^(?:[=<>]|\\(?:approx|equiv|le|ge|leq|geq|ne|neq|ll|gg|sim|simeq|cong|propto|to|rightarrow|longrightarrow|mapsto)(?![a-zA-Z]))/;
/** A line that starts with one of them, or with splitSum's sign: it carries on from the line above. */
export const CARRIES_ON = /^\$(?:=|\{\}[-+]|\\(?:approx|equiv|Rightarrow|implies|iff|Leftrightarrow|Longrightarrow)(?![a-zA-Z]))/;
// Worth a line of its own in a list: a statement or a note, not the 2 of "n = 1,\ 2,\ 3".
const STATEMENT = /[=<>]|\\(?:le|ge|leq|geq|neq|approx|to|in|sim|propto|implies|text|Rightarrow)(?![a-zA-Z])/;

/**
 * A formula line too wide for its box, as the lines a textbook would set. One kind
 * of break at a time, since each line is measured again: a statement a line, then a
 * line for each "⇒ …", then one for each "= …" after the first. Null when there is nowhere
 * to break it.
 */
export function stackLines(value) {
  const body = bodyOf(value);
  if (!body) return null;
  const list = cutTop(body, atList);
  if (list.length > 1 && list.every((p) => STATEMENT.test(p))) return list.map((p) => `$${p.replace(TRAIL, '')}$`);
  const steps = cutTop(body, (rest) => (ARROW.test(rest) ? [0, 0] : null));
  if (steps.length > 1) return steps.map((p) => `$${p}$`);
  let seen = EQUALS.test(body) || body.startsWith('{}') ? 1 : 0; // a line that carries on has had its first
  const chain = cutTop(body, (rest) => {
    if (JOINS.test(rest)) seen = 0;
    if (!EQUALS.test(rest)) return null;
    seen += 1;
    return seen > 1 ? [0, 0] : null;
  });
  return chain.length > 1 ? chain.map((p) => `$${p}$`) : null;
}

/**
 * A long sum as two lines, the second starting with its "+" or "−", cut where the halves come
 * out most even. Null when it has no such sign: not one inside a bracket, nor the minus of "= −x",
 * nor one on the left of its "=".
 */
export function splitSum(value) {
  const body = bodyOf(value);
  if (!body) return null;
  const terms = cutTop(body, (rest) => (/^[-+]/.test(rest) ? [0, 0] : null));
  const cuts = terms.slice(1).flatMap((_, k) => {
    const [first, second] = [terms.slice(0, k + 1).join(' '), terms.slice(k + 1).join(' ')];
    // An empty start ("{}", of a line that carries on) is no line: cut off, it left the rest as wide, for ever.
    const unary = /(?:^(?:\{\})?|[-+=<>(,;:{_^]|\\(?:times|cdot|approx|equiv|le|ge|leq|geq|ne|neq|to|iff|implies|Rightarrow|pm|quad|[ ,;:]))\s*$/.test(first);
    return unary || cutTop(second, (rest) => (RELATION(rest) ? [0, 0] : null)).length > 1 ? [] : [{ first, second, uneven: Math.abs(first.length - second.length) }];
  });
  if (cuts.length === 0) return null;
  const { first, second } = cuts.reduce((a, b) => (b.uneven < a.uneven ? b : a));
  return [`$${first}$`, `$${/^\{\}/.test(second) ? '' : '{}'}${second}$`];
}

// "Y-Δ:" and "\text{end load: }" name what follows them.
const LABEL = /^\\text\{[^{}]*:\s*\}/;
const COLON = /^:(?=\s|\\(?:quad|[ ,;:]))/;
const RELATION = (rest) => ARROW.test(rest) || COMPARES.test(rest);
// What a group of lines can line up on, the best first: "⟺", "=", a label's colon, or whichever a line has.
const COLUMNS = [
  { mark: (rest) => ARROW.test(rest) },
  { mark: (rest) => EQUALS.test(rest) },
  { mark: (rest) => COLON.test(rest), label: true },
  { mark: (rest) => RELATION(rest) || COLON.test(rest), label: true },
];

function twoParts(body, { mark, label }) {
  if (/^\{\}[-+]/.test(body)) return ['', `\\quad ${body}`]; // splitSum's second line, under the right side
  if (RELATION(body)) return ['', `{}${body}`];
  const named = label && LABEL.exec(body);
  if (named) return [named[0], body.slice(named[0].length).trim()];
  const parts = cutTop(body, (rest, made) => (made === 0 && mark(rest) ? [COLON.test(rest) ? 1 : 0, 0] : null));
  // The empty braces keep the space KaTeX sets before a sign.
  return parts.length === 2 ? [parts[0], RELATION(parts[1]) ? `{}${parts[1]}` : `\\;${parts[1]}`] : null;
}

/**
 * Lines as two columns, so that their "=" signs (or arrows, or labels) stand one under
 * another: [[left, right], …], a line that carries on having no left. Null when some
 * line has nothing to line up on.
 */
export function inColumns(lines) {
  const bodies = lines.map(bodyOf);
  if (lines.length < 2 || !bodies.every(Boolean)) return null;
  for (const column of COLUMNS) {
    const rows = bodies.map((body) => twoParts(body, column));
    if (rows.every(Boolean) && rows.some(([left]) => left)) return rows.map((row) => row.map((tex) => tex && `$${tex}$`));
  }
  return null;
}

/** A formula in a sentence that takes two lines starts the second with its sign ("= Tω"), and never leaves "=" at the end of the first. */
export function breakBeforeSigns(tex) {
  const parts = cutTop(tex, (rest) => (RELATION(rest) ? [0, 0] : null));
  // A long piece with nowhere else to break may still break after its sign: else it runs off a narrow column.
  const stuck = (part) => part.length > 45 && cutTop(part, (rest) => (/^(?:[-+]|\\(?:times|cdot|pm)(?![a-zA-Z]))/.test(rest) ? [0, 0] : null)).length === 1;
  return parts.map((part, i) => (i === 0 ? part : `\\allowbreak ${stuck(part) ? part : part.replace(/^(?:\\[a-zA-Z]+|.)/, '$&\\nobreak ')}`)).join(' ');
}

/** A line can't break between \left( and \right), so a bracket too long for the screen gets big ones of one size. */
export const looseBrackets = (tex) => tex.replace(/\\(left|right)\s*(\\?[^\sA-Za-z]|\\[a-zA-Z]+)/g, (_, side, mark) => (mark === '.' ? '' : `\\Big${side[0]}${mark}`));

/**
 * The last resort for a line with nowhere left to break: pieces that wrap like
 * words, at the same places. A piece that is only a \text{…} note becomes plain
 * text, which wraps; KaTeX can't break inside \text. Returns text with $…$ pieces.
 */
export function wrapPieces(value) {
  const body = bodyOf(value);
  if (!body) return value;
  return cutTop(body, atList)
    .map((p) => {
      const t = TEXT_ONLY.exec(p);
      return t ? `${t[1] || ''}${t[2].trim()}${t[3] || ''}${t[4]}` : textAsWords(p);
    })
    .join(' ');
}

const BREAKS = /[-+=<>]|\\(?:cdot|times|cap|cup|pm|mp|le|ge|approx)(?![a-zA-Z])/;
// KaTeX lets a line break after a + even inside brackets: "(V −" then "V_d)²". Braces round
// a short bracket hold it together; a long one may still have to break.
const keepBrackets = (tex) => tex.replace(/(\\[a-zA-Z]+)?(\((?:[^(){}\\]|\\[a-zA-Z]+|_\{[^{}]*\}|\^\{[^{}]*\}){1,40}\))/g, (all, command, group) => (
  /^\\(?:left|right|[bB]igg?[lr]?)$/.test(command || '') || !BREAKS.test(group) ? all : `${command || ''}{${group}}`
));

// Words inside a piece ("\text{first digit } 0\text{–}6") come out as plain text,
// which wraps; the math between stays math. A \text{} holding braces or
// commands is left as math.
function textAsWords(piece) {
  let out = '';
  let math = '';
  const flush = () => {
    const core = keepBrackets(math.replace(EDGE_SPACE, ''));
    if (core) out += `${/^\s|^\\[ ,;:q]/.test(math) && out && !out.endsWith(' ') ? ' ' : ''}$${core}$${/\s$|\\[ ,;:]$|quad$/.test(math) ? ' ' : ''}`;
    else if (math && out && !out.endsWith(' ')) out += ' ';
    math = '';
  };
  let i = 0;
  let depth = 0;
  while (i < piece.length) {
    const rest = piece.slice(i);
    if (depth === 0 && rest.startsWith('\\text{')) {
      const close = piece.indexOf('}', i + 6);
      const inner = close === -1 ? null : piece.slice(i + 6, close).replace(/\\([%'])/g, '$1');
      if (inner !== null && !/[{\\$]/.test(inner)) {
        // "(\text{running motors})": the brackets go with the words.
        const opens = /\($/.test(math) && piece[close + 1] === ')';
        if (opens) math = math.slice(0, -1);
        flush();
        out += opens ? `${out && !/\s$/.test(out) ? ' ' : ''}(${inner})` : inner;
        i = close + (opens ? 2 : 1);
        continue;
      }
    }
    if (OPENS.test(rest)) depth += 1;
    else if (CLOSES.test(rest)) depth = Math.max(0, depth - 1);
    const step = COMMAND.exec(rest)?.[0].length ?? 1;
    math += rest.slice(0, step);
    i += step;
  }
  flush();
  return out.trim();
}

const LEAD = /^(?:\s|\\q?quad|\\[ ,;:!])+/;
const TRAIL = /(?:\s|\\q?quad|\\[ ,;:!]|[,;])+$/;

const ONE_FORMULA = /\$\$[^$]+\$\$|^[ \t]*\$[^$\n]+\$[ \t]*$/gm;

/**
 * A long formula split into its lines: a card often packs two or three
 * results into one line ("x = …;\qquad y = …"), which ran off a phone's screen.
 * Splits a single $…$ (or $$…$$, on its own line) at top-level `;` and `\qquad`,
 * and returns each part as its own $…$. Anything else comes back as one line.
 */
export function formulaLines(value) {
  if (typeof value !== 'string') return [value];
  // Some cards hold several formulas, each a block or a line of its own.
  const several = value.trim().match(ONE_FORMULA);
  if (several?.length > 1 && value.replace(ONE_FORMULA, '').trim() === '') return several.flatMap(formulaLines);
  const own = /^\$\$([^$]+)\$\$$/.exec(value.trim());
  const whole = own ? `$${own[1].trim().replace(/\s*\n\s*/g, ' ')}$` : value;
  const body = bodyOf(whole);
  if (!body) return [value];
  const lines = cutTop(body, (rest) => {
    if (rest[0] === ';') return [0, 1];
    return /^\\qquad(?![a-zA-Z])/.test(rest) ? [0, 6] : null;
  }).map((p) => p.replace(LEAD, '').replace(TRAIL, '')).filter(Boolean);
  return lines.length > 1 ? lines.map((p) => `$${p}$`) : [whole];
}

/** Split a list into chunks of `size` (each mounted by LazyMount as it nears the screen). */
export function chunked(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
