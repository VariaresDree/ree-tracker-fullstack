// A set's review-center code, read off its title. Pure.
// A code is <center letters><season><center letter>: CG2024A is Coach G 2024,
// P2026L Powerline 2026, D2026F Dreamforce, M2022V Multivector,
// U2024G Undergrounds, O2026S OpenSource, A2022C ACES, E2020X Excel. The lists show and filter by the code itself; the center's
// name only helps Search. Sets with no code are the admin's own.
import { setLabel } from './setLabel';

// shortcut: centers are listed in code; a new review center is one line here (only Search needs it).
export const CENTERS = [
  { prefix: 'CG', suffix: 'A', name: 'Coach G' },
  { prefix: 'P', suffix: 'L', name: 'Powerline' },
  { prefix: 'D', suffix: 'F', name: 'Dreamforce' },
  { prefix: 'M', suffix: 'V', name: 'Multivector' },
  { prefix: 'U', suffix: 'G', name: 'Undergrounds' },
  { prefix: 'O', suffix: 'S', name: 'OpenSource' },
  { prefix: 'A', suffix: 'C', name: 'ACES' },
  { prefix: 'E', suffix: 'X', name: 'Excel' },
];

export const OWN = 'own';

const CODE_RE = /^([A-Z]{1,3}?)((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]{0,6})?(\d{4})([A-Z])$/;

/** The review-center code in a title ("P2026L"), or null. A refresher's month ("August 2024") isn't one. */
export function codeOf(title) {
  const series = setLabel(title).series;
  return series && CODE_RE.test(series) ? series : null;
}

/** The center a code names ("Powerline"), or null for letters not listed. */
export function centerOf(code) {
  const m = String(code ?? '').match(CODE_RE);
  return m ? CENTERS.find((c) => c.prefix === m[1] && c.suffix === m[4])?.name ?? null : null;
}

/**
 * The codes among `items` for the picker, each with how many sets: listed
 * centers in their order, newest season first, then other codes, then the
 * sets with no code (key OWN).
 */
export function codeChoices(items) {
  const n = new Map();
  for (const e of items || []) {
    const key = codeOf(e.title) || OWN;
    n.set(key, (n.get(key) || 0) + 1);
  }
  const rank = (code) => {
    if (code === OWN) return 1e9;
    const m = code.match(CODE_RE);
    const i = CENTERS.findIndex((c) => c.prefix === m[1] && c.suffix === m[4]);
    return i < 0 ? 1e8 : i;
  };
  const year = (code) => Number(code.match(/\d{4}/)?.[0] || 0);
  return [...n].map(([key, count]) => ({ key, count }))
    .sort((a, b) => rank(a.key) - rank(b.key) || year(b.key) - year(a.key) || a.key.localeCompare(b.key));
}
