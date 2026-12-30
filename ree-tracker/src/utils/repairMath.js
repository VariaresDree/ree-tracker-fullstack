// src/utils/repairMath.js
//
// Stored math the renderer would print as code, put right as it is drawn. About 240
// of the 53,500 live questions (2026-12-30) hold a formula with no $ marks, mostly in
// a choice ("101 \text{k}\Omega"), or a closing $ alone on the next line; some write
// \( … \). The rows stay as they are: this only decides where the math is.
// An inline formula may run on to the next line, unless that line starts a block of its own.
const MATH_OR_CODE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\$|\$(?:[^$\\\n]|\\[^\n]|\n(?!\s*(?:\n|[-*+]\s|\d+\.\s|[#|>])))+?\$|`[^`\n]*`)/;
const TEX = /\\[a-zA-Z]{2,}/;
const TEX_TOKEN = /\\[a-zA-Z]{2,}|\d\\,[A-Za-z]/;
// A word of the line: an escape takes its next character ("\ " too), braces their contents.
const TOKEN = /(?:\\[\s\S]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|[^\s\\{}])+/g;
const INDEXES = /[_^](?:\{[^{}]*\}|[A-Za-z0-9])/g;
const OPERATOR = /(?:[-+=×÷/<>]|\\(?:times|cdot|div|pm|approx))$/;

// Part of a formula if one is beside it: a number, a sign, a letter or two capitals.
const fits = (word) => !word.includes('**') && !/[A-Za-z]{2,}/.test(word.replace(INDEXES, '').replace(/\b[A-Z]{2,4}\b/g, '')) && !/^[.,;:!?–—]+$/.test(word);
// A command left without its braces would be an error in red.
const whole = (tex) => !/\\(?:text|frac|sqrt|math[a-z]+)$/.test(tex);
// TeX drops the space of "60 \Omega".
const UNIT_GAP = /([\d}]) (?=\\(?:Omega|mu|text\{[^ ]))/g;
const count = (s, ch) => s.split(ch).length - 1;

function wrapLine(line) {
  if (!TEX.test(line) || /^\s*\|.*\|\s*$/.test(line)) return line;
  const lead = /^\s*(?:(?:[-*+]|\d+\.)\s+)?/.exec(line)[0];
  const words = [...line.slice(lead.length).matchAll(TOKEN)].map((m) => ({ at: lead.length + m.index, text: m[0] }));
  let out = '';
  let done = 0;
  for (let i = 0; i < words.length; i += 1) {
    let j = i;
    const joined = (k) => /^\s*$/.test(line.slice(words[k - 1].at + words[k - 1].text.length, words[k].at));
    while (j < words.length && (TEX_TOKEN.test(words[j].text) || fits(words[j].text)) && (j === i || joined(j))) j += 1;
    let from = i;
    let to = j - 1;
    if (j > i) i = j - 1;
    // "a \sqrt{3}" starts at the root; "10 \Omega V" ends at the ohm; "x \times CRF" doesn't.
    while (from <= to && !TEX_TOKEN.test(words[from].text) && /^(?:a|A|[-(*"“]+)$/.test(words[from].text) && !(from < to && /^[=<>+]/.test(words[from + 1].text))) from += 1;
    while (to >= from && !TEX_TOKEN.test(words[to].text) && /^[^\d]*$/.test(words[to].text) && !(to > from && OPERATOR.test(words[to - 1].text))) to -= 1;
    if (to < from || !words.slice(from, to + 1).some((w) => TEX_TOKEN.test(w.text))) continue;
    let start = words[from].at;
    let end = words[to].at + words[to].text.length;
    let text = line.slice(start, end);
    const unopened = () => text.endsWith(')') && count(text, ')') > count(text, '(');
    while (/[.,;:!?"”’*]$/.test(text) || unopened()) { text = text.slice(0, -1); end -= 1; }
    while (/^["“*]/.test(text) || (text[0] === '(' && count(text, '(') > count(text, ')'))) { text = text.slice(1); start += 1; }
    if (!text || !whole(text)) continue;
    out += `${line.slice(done, start)}$${text.replace(/\\\\(?=[a-zA-Z])/g, '\\').replace(/(^|[^\\])%/g, '$1\\%').replace(UNIT_GAP, '$1\\ ')}$`;
    done = end;
  }
  return out + line.slice(done);
}

// Markdown ends an inline formula at "\$", so a price in one is written another way that draws the same.
const DOLLAR = String.raw`\char36{}`;
const tidy = (math) => {
  if (!/^\$./s.test(math)) return math;
  const s = math.replaceAll('\\$', () => DOLLAR);
  return s.startsWith('$$') || !s.includes('\n') ? s : `$${s.slice(1, -1).trim().replace(/\s*\n\s*/g, ' ')}$`;
};
/** For LaTeX itself (the print export), which reads "\$" anywhere. */
export const plainDollars = (s) => s.replaceAll(DOLLAR, () => '\\$');

export function repairMath(content) {
  let s = String(content ?? '');
  if (s.includes('\\(')) s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m.trim()}$`);
  // Fifteen solutions: line breaks stored as the two characters \n, and "14.0 \mu\text{V option".
  if (/\*\*\\{1,2}n|\\n(?:\*\*|\\n)/.test(s)) s = s.replace(/\\{1,2}n(?![a-z])/g, '\n');
  if (!TEX.test(s) && !(s.includes('$') && /\n|\\\$/.test(s))) return s;
  // "50.0\ \text{MW}$ of": the first $ of a text can't be a formula's start there, so it closes one never opened.
  for (let at = s.indexOf('$'); /\\text\{[^{}$]*\}$/.test(s.slice(0, at)) && /[\s.,;]/.test(s[at + 1] ?? ' '); at = s.indexOf('$')) s = s.slice(0, at) + s.slice(at + 1);
  s = s.replace(/\\text\{(\s?[^\s{}]{1,3})( option[^{}\\]*)\}?/g, '\\text{$1}$2');
  return s.split(MATH_OR_CODE).map((part, i) => (i % 2 ? tidy(part) : part.split('\n').map(wrapLine).join('\n'))).join('');
}
