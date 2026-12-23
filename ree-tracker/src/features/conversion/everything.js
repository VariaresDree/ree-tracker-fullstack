// src/features/conversion/everything.js
//
// One search over units, tools, shapes, prefixes and constants. Pure.
import { SI_PREFIXES, UNIT_CATEGORIES, searchText, searchUnits, searchWords } from '@ree/shared/units';
import { CONSTANTS } from './equivalents';
import { TOOLS } from './toolList';

// The shapes by name: shapes.js holds the drawings and maths too, and loads with
// its own view. everything.test.js holds this to that.
export const SHAPE_NAMES = [
  { id: 'triangle', name: 'Any triangle', section: 'Triangles' },
  { id: 'triangle-kinds', name: 'Kinds of triangle', section: 'Triangles' },
  { id: 'triangle-centres', name: 'Centres of a triangle', section: 'Triangles' },
  { id: 'square', name: 'Square', section: 'Quadrilaterals' },
  { id: 'rectangle', name: 'Rectangle', section: 'Quadrilaterals' },
  { id: 'parallelogram', name: 'Parallelogram', section: 'Quadrilaterals' },
  { id: 'rhombus', name: 'Rhombus', section: 'Quadrilaterals' },
  { id: 'trapezoid', name: 'Trapezoid', section: 'Quadrilaterals' },
  { id: 'kite', name: 'Kite', section: 'Quadrilaterals' },
  { id: 'cyclic', name: 'Cyclic quadrilateral', section: 'Quadrilaterals' },
  { id: 'polygon-names', name: 'Names, 3 to 20 sides', section: 'Regular polygons' },
  { id: 'ngon', name: 'Any regular polygon', section: 'Regular polygons' },
  { id: 'circle', name: 'Circle', section: 'Circles' },
  { id: 'sector', name: 'Sector', section: 'Circles' },
  { id: 'segment', name: 'Segment', section: 'Circles' },
  { id: 'annulus', name: 'Annulus (ring)', section: 'Circles' },
  { id: 'chords', name: 'Chords, arcs and tangents', section: 'Circles' },
  { id: 'prism', name: 'Prism', section: 'Solids' },
  { id: 'pyramid', name: 'Pyramid', section: 'Solids' },
  { id: 'pyramid-frustum', name: 'Frustum of a pyramid', section: 'Solids' },
  { id: 'prismatoid', name: 'Prismatoid', section: 'Solids' },
  { id: 'cylinder', name: 'Cylinder', section: 'Solids' },
  { id: 'cone', name: 'Cone', section: 'Solids' },
  { id: 'cone-frustum', name: 'Frustum of a cone', section: 'Solids' },
  { id: 'sphere', name: 'Sphere', section: 'Solids' },
  { id: 'spherical-segment', name: 'Spherical segment', section: 'Solids' },
  { id: 'spherical-sector', name: 'Spherical sector', section: 'Solids' },
  { id: 'zone', name: 'Zone', section: 'Solids' },
  { id: 'lune', name: 'Lune and wedge', section: 'Solids' },
  { id: 'torus', name: 'Torus', section: 'Solids' },
  { id: 'ellipsoid', name: 'Ellipsoid', section: 'Solids' },
  { id: 'platonic', name: 'Platonic solids', section: 'Solids' },
];

const matches = (words, ...texts) => { const all = searchText(texts.join(' ')); return words.every((w) => all.includes(w)); };
const MOST = 12; // of each kind
const unitHit = (category, from, to = null, v = '1') => ({ view: null, cat: category.id, from: from.id, to: to && to.id, v });

/** "5 psi to kPa" as that conversion: the two units closest to what was typed, of one quantity. */
function conversionIn(query) {
  const [, number, from, to] = query.trim().match(/^([\d.,]+)?\s*(.+?)\s+(?:to|in|into|→|=)\s+(.+)$/i) || [];
  if (!to) return [];
  const targets = searchUnits(to);
  for (const a of searchUnits(from)) {
    const b = targets.find((t) => t.category === a.category && t.unit !== a.unit);
    if (b) {
      const v = number ? number.replace(/,/g, '') : '1';
      return [{ key: 'convert', title: `${number ? `${number} ` : ''}${a.unit.id} to ${b.unit.id}`, detail: a.category.label, to: unitHit(a.category, a.unit, b.unit, v) }];
    }
  }
  return [];
}

/**
 * What matches every word of `query`, by kind; empty kinds left out.
 * @returns {Array<{ id: string, label: string, more: number, hits: Array<{ key: string, title: string, detail: string, to: object }> }>}
 *   `to`: what to put in the address to open it; `more`: how many aren't listed
 */
export function findAnything(query) {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const quantities = UNIT_CATEGORIES.filter((c) => matches(words, c.label)).map((c) => ({ key: c.id, title: c.label, detail: `${c.defaults[0]}, ${c.defaults[1]} and more`, to: { view: null, cat: c.id } }));
  // A quantity's own name lists it above, not each of its units here.
  const units = searchUnits(query).filter(({ category, unit }) => !matches(words, category.label) || matches(words, unit.id, unit.name))
    .map(({ category, unit }) => ({ key: `${category.id}:${unit.id}`, title: `${unit.name} (${unit.id})`, detail: category.label, to: unitHit(category, unit) }));
  const tools = TOOLS.filter((t) => matches(words, t.label, t.about, t.words)).map((t) => ({ key: t.id, title: t.label, detail: t.about, to: { view: 'tools', tool: t.id } }));
  const constants = CONSTANTS.filter((c) => matches(words, c.name)).map((c) => ({ key: c.name, title: c.name, detail: c.values.join(' = '), to: { view: 'tools', tool: 'equivalents' } }));
  const shapes = SHAPE_NAMES.filter((s) => matches(words, s.name, s.section)).map((s) => ({ key: s.id, title: s.name, detail: s.section, to: { view: 'shapes', shape: s.id } }));
  const prefixes = SI_PREFIXES.filter((p) => matches(words, p.name)).map((p) => ({ key: p.name, title: `${p.name} (${p.symbol})`, detail: `× 10^${p.exp}`, to: { view: 'prefixes' } }));
  return [
    { id: 'convert', label: 'Convert', hits: conversionIn(query) },
    { id: 'quantities', label: 'Quantities', hits: quantities },
    { id: 'units', label: 'Units', hits: units },
    { id: 'tools', label: 'Tools', hits: tools },
    { id: 'constants', label: 'Constants', hits: constants },
    { id: 'shapes', label: 'Shapes', hits: shapes },
    { id: 'prefixes', label: 'Prefixes', hits: prefixes },
  ].filter((g) => g.hits.length > 0).map((g) => ({ ...g, hits: g.hits.slice(0, MOST), more: Math.max(0, g.hits.length - MOST) }));
}
