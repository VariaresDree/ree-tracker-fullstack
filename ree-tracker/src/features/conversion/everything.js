// src/features/conversion/everything.js
//
// One search over units, tools, shapes, prefixes and constants. Pure.
import { SI_PREFIXES, searchUnits } from '@ree/shared/units';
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

const plain = (s) => s.toLowerCase().replace(/[’']/g, '');
const matches = (words, ...texts) => { const all = plain(texts.join(' ')); return words.every((w) => all.includes(w)); };
const MOST = 12; // of each kind

/**
 * What matches every word of `query`, by kind; empty kinds left out.
 * @returns {Array<{ id: string, label: string, hits: Array<{ key: string, title: string, detail: string, to: object }> }>}
 *   `to`: what to put in the address to open it
 */
export function findAnything(query) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const units = searchUnits(query).map((h) => ({ key: `${h.category.id}:${h.unit.id}`, title: `${h.unit.name} (${h.unit.id})`, detail: h.category.label, to: { view: null, cat: h.category.id, from: h.unit.id, to: null, v: '1' } }));
  const tools = TOOLS.filter((t) => matches(words, t.label, t.about, t.words)).map((t) => ({ key: t.id, title: t.label, detail: t.about, to: { view: 'tools', tool: t.id } }));
  const constants = CONSTANTS.filter((c) => matches(words, c.name)).map((c) => ({ key: c.name, title: c.name, detail: c.values.join(' = '), to: { view: 'tools', tool: 'equivalents' } }));
  const shapes = SHAPE_NAMES.filter((s) => matches(words, s.name, s.section)).map((s) => ({ key: s.id, title: s.name, detail: s.section, to: { view: 'shapes', shape: s.id } }));
  const prefixes = SI_PREFIXES.filter((p) => matches(words, p.name)).map((p) => ({ key: p.name, title: `${p.name} (${p.symbol})`, detail: `× 10^${p.exp}`, to: { view: 'prefixes' } }));
  return [
    { id: 'units', label: 'Units', hits: units },
    { id: 'tools', label: 'Tools', hits: tools },
    { id: 'constants', label: 'Constants', hits: constants },
    { id: 'shapes', label: 'Shapes', hits: shapes },
    { id: 'prefixes', label: 'Prefixes', hits: prefixes },
  ].filter((g) => g.hits.length > 0).map((g) => ({ ...g, hits: g.hits.slice(0, MOST) }));
}
