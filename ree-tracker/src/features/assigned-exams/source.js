// Which review center a set comes from, read off the code in its title. Pure.
// A code is <center letters><season><center letter>: CG2026A is Coach G 2026,
// PSept2026L Powerline September 2026, DDec2026F Dreamforce. Sets with no code
// are the admin's own. A center not listed here still groups by its letters.
import { setLabel } from './setLabel';

// shortcut: centers are listed in code; a new review center is one line here.
export const CENTERS = [
  { prefix: 'CG', suffix: 'A', key: 'coach-g', name: 'Coach G' },
  { prefix: 'P', suffix: 'L', key: 'powerline', name: 'Powerline' },
  { prefix: 'D', suffix: 'F', key: 'dreamforce', name: 'Dreamforce' },
];

export const OWN = { key: 'own', name: 'Own sets' };

const CODE_RE = /^([A-Z]{1,3}?)((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]{0,6})?(\d{4})([A-Z])$/;

/** A code's center and season: { key, name, season, code }, or null when `code` isn't one. */
export function parseCode(code) {
  const m = String(code ?? '').match(CODE_RE);
  if (!m) return null;
  const [, prefix, month, year, suffix] = m;
  const known = CENTERS.find((c) => c.prefix === prefix && c.suffix === suffix);
  return {
    key: known ? known.key : `${prefix}-${suffix}`.toLowerCase(),
    name: known ? known.name : `${prefix}…${suffix}`,
    season: month ? `${month} ${year}` : year,
    code,
  };
}

/** A set's review center (OWN when its title has no code). */
export const sourceOf = (title) => parseCode(setLabel(title).series) || OWN;

/** A series chip's words: "Powerline · Sept 2026"; a month series ("August 2024") as it is. */
export function seriesText(series) {
  const c = parseCode(series);
  return c ? `${c.name} · ${c.season}` : series;
}

/** The centers among `items`, known ones first, Own sets last, each with how many sets. */
export function sourceChoices(items) {
  const n = new Map();
  for (const e of items || []) {
    const s = sourceOf(e.title);
    const cur = n.get(s.key) || { key: s.key, name: s.name, count: 0 };
    cur.count += 1;
    n.set(s.key, cur);
  }
  const rank = (k) => (k === OWN.key ? 1e9 : (CENTERS.findIndex((c) => c.key === k) + 1) || 1e8);
  return [...n.values()].sort((a, b) => rank(a.key) - rank(b.key) || a.name.localeCompare(b.name));
}
