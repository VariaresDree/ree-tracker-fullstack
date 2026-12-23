import { describe, it, expect } from 'vitest';
import { convert } from '@ree/shared/units';
import { GROUPS, makeRound, sayConversion } from './drill';

// The same draws every run.
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

describe('the conversion drill', () => {
  it('asks ten different conversions, each with four different choices and one right', () => {
    for (let seed = 1; seed <= 150; seed += 1) {
      for (const g of GROUPS) {
        const round = makeRound(g.id, seeded(seed * 7919));
        expect(round.length, g.id).toBe(10);
        expect(new Set(round.map((q) => `${q.cat}${q.from}${q.to}${q.value}`)).size).toBe(10);
        for (const q of round) {
          expect(new Set(q.choices).size, JSON.stringify(q)).toBe(4);
          expect(q.choices).toContain(q.answer);
          const right = convert(q.cat, q.value, q.from, q.to);
          expect(Math.abs(Number(q.answer.replace('−', '-')) - right)).toBeLessThanOrEqual(Math.abs(right) * (q.cat === 'temperature' ? 1e-5 : 6e-4) + 1e-12);
          // A wrong choice has to be wrong by more than rounding.
          for (const c of q.choices) if (c !== q.answer) expect(Math.abs(Number(c.replace('−', '-')) - right) / Math.max(Math.abs(right), 1e-9), JSON.stringify(q)).toBeGreaterThan(0.02);
        }
      }
    }
  });

  it('keeps to the group picked', () => {
    expect(makeRound('thermo', seeded(5)).every((q) => ['temperature', 'tempdiff', 'specificheat', 'enthalpy', 'specvolume', 'conductivity', 'heattransfer', 'heatflux'].includes(q.cat))).toBe(true);
  });

  it('explains with the multiplier, or the formula where there is none', () => {
    expect(sayConversion({ cat: 'pressure', from: 'psi', to: 'kPa', value: 5 })).toMatch(/^1 psi = 6\.894757 kPa/);
    expect(sayConversion({ cat: 'temperature', from: '°F', to: '°C', value: 212 })).toMatch(/°C = .*32/);
  });
});
