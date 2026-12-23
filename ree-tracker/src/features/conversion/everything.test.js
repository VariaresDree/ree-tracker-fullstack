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

  it('finds a quantity by its name, and opens its conversions', () => {
    for (const q of ['temperature', 'area', 'viscosity', 'flux density', 'torque', 'speed']) expect(titles(q, 'quantities').length, q).toBeGreaterThan(0);
    const [hit] = findAnything('temperature')[0].hits;
    expect(hit).toMatchObject({ title: 'Temperature', to: { view: null, cat: 'temperature' } });
  });

  it('finds a unit whichever way it’s spelled or ordered', () => {
    for (const q of ['inch square', 'pound foot', 'kilometer', 'liter', 'watts', 'inches']) expect(titles(q, 'units').length, q).toBeGreaterThan(0);
  });

  it('opens “psi to kPa” as that conversion, with its number', () => {
    expect(findAnything('psi to kpa')[0].hits[0]).toMatchObject({ title: 'psi to kPa', to: { cat: 'pressure', from: 'psi', to: 'kPa', v: '1' } });
    expect(findAnything('5 feet in meters')[0].hits[0]).toMatchObject({ title: '5 ft to m', to: { cat: 'length', from: 'ft', to: 'm', v: '5' } });
    expect(findAnything('100 MW to hp')[0].hits[0].to).toMatchObject({ from: 'MW', to: 'hp', v: '100' });
    expect(findAnything('psi to ampere').some((g) => g.id === 'convert')).toBe(false);
  });

  it('finds each table factor', () => {
    for (const q of ['f/p', 'p/f', 'f/a', 'a/f', 'p/a', 'a/p']) expect(titles(q, 'tools'), q).toContain('Annuity');
  });

  it('says how many more there are', () => {
    const units = findAnything('kilo').find((g) => g.id === 'units');
    expect(units.hits).toHaveLength(12);
    expect(units.more).toBeGreaterThan(0);
  });

  it('knows every shape and every tool there is', () => {
    expect(SHAPE_NAMES.map((s) => s.id)).toEqual(SHAPE_SECTIONS.flatMap((s) => s.shapes.map((x) => x.id)));
    expect(SHAPE_NAMES.map((s) => s.name)).toEqual(SHAPE_SECTIONS.flatMap((s) => s.shapes.map((x) => x.name)));
    for (const t of TOOLS) expect(titles(t.label, 'tools')).toContain(t.label);
  });
});
