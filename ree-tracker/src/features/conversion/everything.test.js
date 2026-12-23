import { describe, it, expect } from 'vitest';
import { findAnything, SHAPE_NAMES } from './everything';
import { TOOLS } from './toolList';
import { SHAPE_SECTIONS } from './shapes/shapes';

const titles = (q, kind) => findAnything(q).filter((g) => !kind || g.id === kind).flatMap((g) => g.hits.map((h) => h.title));

describe('findAnything', () => {
  it('finds a tool by what it’s for, not only its name', () => {
    expect(titles('power factor', 'tools')).toContain('Power triangle');
    expect(titles('star', 'tools')).toContain('Δ and Y');
    expect(titles('wire size', 'tools')).toContain('Wire gauge');
  });

  it('gives a constant’s value there and then', () => {
    const [hit] = findAnything('gas constant').find((g) => g.id === 'constants').hits;
    expect(hit.title).toBe('Universal gas constant');
    expect(hit.detail).toContain('8.314');
  });

  it('finds shapes, prefixes and units, each under its own heading', () => {
    expect(titles('frustum', 'shapes').length).toBeGreaterThan(0);
    expect(titles('micro', 'prefixes')).toEqual(['micro (µ)']);
    expect(findAnything('psi')[0].id).toBe('units');
    expect(findAnything('mega').map((g) => g.id)).toContain('prefixes');
  });

  it('matches every word, in any order, and nothing for nonsense', () => {
    expect(titles('heat water', 'constants').length).toBeGreaterThan(0);
    expect(findAnything('zzz')).toEqual([]);
    expect(findAnything('  ')).toEqual([]);
  });

  it('knows every shape and every tool there is', () => {
    expect(SHAPE_NAMES.map((s) => s.id)).toEqual(SHAPE_SECTIONS.flatMap((s) => s.shapes.map((x) => x.id)));
    expect(SHAPE_NAMES.map((s) => s.name)).toEqual(SHAPE_SECTIONS.flatMap((s) => s.shapes.map((x) => x.name)));
    for (const t of TOOLS) expect(titles(t.label, 'tools')).toContain(t.label);
  });
});
