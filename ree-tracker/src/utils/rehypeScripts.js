// src/utils/rehypeScripts.js
//
// "e^(−250t)", "m/s^2" and "V_CE" typed as plain text, drawn as a raised power and a
// lowered subscript: about 800 of the 53,500 live questions (2026-12-30) are written so.
// Only where one reading is possible: "x^1/2" and "3^2x" stay as they were typed.
// Runs after KaTeX, on plain text only.
const NESTED = String.raw`(?:[^()]|\([^()]*\))+`;
const SIGN = '[-\u2212\u2013+]';
const NUMBER = String.raw`(?!1\/\d|[2-9]\/[2-9](?![\p{L}\d.]))(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?![\d.,]*[\p{L}\d(^])`;
const LETTERS = String.raw`\p{L}{1,2}(?![\p{L}\d(^])`;
// What a subscript may follow: V, jX, aI, MVA's A, the I of "V_LI_L", and log.
const BASE = String.raw`(?<![A-Za-z_])(?:[jdm]?\p{L}|[A-Za-z]{1,2}\p{Lu}|log)|(?<![A-Za-z]{2})\p{L}_[\p{L}\d]\p{L}`;
let SCRIPT = null;
try {
  SCRIPT = new RegExp([
    String.raw`(?<=[\p{L}\p{N})\]′|])\^(?:\((${NESTED})\)|\{([^{}]+)\}|(${SIGN}?${NUMBER}|${LETTERS}|${SIGN}${LETTERS}(?!\/)|[∞¼½¾⅓⅔]))`,
    String.raw`(?<=${BASE})_(?:\{([^{}]+)\}|(?!TRIG)((?:[A-Z\d]{1,5}|[A-Z]?[a-z\d]{1,9}|\p{Script=Greek})(?![A-Za-z\d_])|[A-Za-z\d](?=\p{L}_)|[a-z](?=[A-Z])))`,
    String.raw`(?<=[\dA-F)])_(\d{1,2})(?![\d_\p{L}])`,
  ].join('|'), 'gu');
} catch { /* iOS before 16.4 can't look behind: the text stays as typed */ }

const SKIP = new Set(['code', 'pre', 'sup', 'sub']);
const isSkipped = ({ tagName, properties }) => SKIP.has(tagName) || [properties?.className].flat().some((c) => String(c ?? '').startsWith('katex'));

function scripts(value) {
  const out = [];
  let done = 0;
  for (const m of value.matchAll(SCRIPT)) {
    if (m.index > done) out.push({ type: 'text', value: value.slice(done, m.index) });
    out.push({ type: 'element', tagName: m[0][0] === '^' ? 'sup' : 'sub', properties: {}, children: scripts(m.slice(1).find(Boolean)) });
    done = m.index + m[0].length;
  }
  if (done < value.length) out.push({ type: 'text', value: value.slice(done) });
  return out;
}

export default function rehypeScripts() {
  const walk = (parent) => {
    parent.children = parent.children.flatMap((child) => {
      if (SCRIPT && child.type === 'text' && /[\^_]/.test(child.value)) return scripts(child.value);
      if (child.children && !isSkipped(child)) walk(child);
      return child;
    });
  };
  return walk;
}
