import { describe, it, expect } from 'vitest';
import { evaluate } from '../calc';
import { answer, findable, solveFor, startOf, switchSystem } from './solve';

const OHM = {
  id: 'ohm', label: 'Ohm', formula: 'V = I R',
  vars: [
    { k: 'V', sym: 'V', name: 'Voltage', cat: 'voltage', base: 'V', start: '12' },
    { k: 'I', sym: 'I', name: 'Current', cat: 'current', base: 'A', show: 'mA', start: '2000' },
    { k: 'R', sym: 'R', name: 'Resistance', cat: 'resistance', base: 'Ω', start: '6' },
  ],
  forms: { V: '{I}*{R}', I: '{V}/{R}', R: '{V}/{I}' },
};
const run = (eq, find, over = {}, units = {}) => { const s = startOf(eq); return answer(eq, { ...s, find, text: { ...s.text, ...over }, units: { ...s.units, ...units } }); };

describe('answer', () => {
  it('solves for whichever is asked, in the unit asked', () => {
    expect(run(OHM, 'V').outs[0]).toMatchObject({ value: 12, unit: 'V' });
    expect(run(OHM, 'I').outs[0]).toMatchObject({ value: 2000, unit: 'mA' });
    expect(run(OHM, 'R', { V: '1.2' }, { V: 'kV' }).outs[0].value).toBeCloseTo(600);
  });

  it('shows the formula turned round, then the same line with the numbers in it', () => {
    const { outs, same } = run(OHM, 'R', { V: '1.2' }, { V: 'kV' });
    expect(outs[0].symbols).toBe('R = V ÷ I');
    expect(outs[0].working).toBe('R = 1200 ÷ 2 = 600 Ω');
    // The units first: that is the step the board trips people on.
    expect(same).toEqual(['V = 1.2 kV × 1000 = 1200 V', 'I = 2000 mA ÷ 1000 = 2 A']);
  });

  it('changes the answer’s unit as a step of its own, with its multiplier', () => {
    expect(run(OHM, 'I').outs[0].working).toBe('I = 12 ÷ 6 = 2 A');
    expect(run(OHM, 'I').outs[0].change).toBe('2 A × 1000 = 2000 mA');
    expect(run(OHM, 'V').outs[0].change).toBe(null);
  });

  it('waits for a number that isn’t finished, without calling it wrong', () => {
    expect(run(OHM, 'V', { R: '' })).toEqual({ waiting: 'Fill in R to find V.' });
    expect(run(OHM, 'V', { R: '2+' })).toEqual({ waiting: 'Fill in R to find V.' });
    expect(run(OHM, 'V', { R: '', I: '-' })).toEqual({ waiting: 'Fill in I and R to find V.' });
  });

  it('says plainly when a value can’t be', () => {
    expect(run(OHM, 'I', { R: '0' }).problem).toBe('R has to be above zero.');
    expect(run(OHM, 'I', { R: '-4' }).problem).toBe('R has to be above zero.');
  });

  it('takes a sum as a value', () => {
    expect(run(OHM, 'V', { R: '2*3' }).outs[0].value).toBe(12);
  });
});

describe('reading like a page of working', () => {
  const eq = {
    id: 'x', label: 'X', formula: 'x', vars: [{ k: 'a', sym: 'a', name: 'A', any: true, start: '-4' }],
    outs: [{ k: 'b', sym: 'b', name: 'B', base: '°', form: 'sqrt(3)*{a}' }, { k: 'c', sym: 'c', name: 'C', base: '%', form: '{a}^2' }],
  };
  it('writes √3 without brackets, a real minus, and no gap before ° or %', () => {
    const [b, c] = answer(eq, startOf(eq)).outs;
    expect(b.working).toBe('b = √3 × (−4) = −6.9282°');
    expect(c.working).toBe('c = (−4)² = 16%');
  });
  it('gives the calculator a sum it can work to the same answer', () => {
    for (const o of answer(eq, startOf(eq)).outs) expect(evaluate(o.sum).value).toBeCloseTo(o.value, 6);
  });
});

describe('solving for another value', () => {
  it('fills in the one it was finding, so nothing else changes', () => {
    const next = solveFor(OHM, startOf(OHM), 'R');
    expect(next.find).toBe('R');
    expect(next.text.V).toBe('12');
    expect(answer(OHM, next).outs[0].value).toBeCloseTo(6);
  });
  it('keeps the last answer it’s given when there is none now', () => {
    const blank = { ...startOf(OHM), text: { V: '', I: '2000', R: '' } };
    expect(solveFor(OHM, blank, 'R', '12').text.V).toBe('12');
  });
});

describe('several answers from the same values', () => {
  const EQ = {
    id: 'two', label: 'Two', formula: 'd = 2r, A = πr²',
    vars: [{ k: 'r', sym: 'r', name: 'Radius', cat: 'length', base: 'm', start: '3' }],
    outs: [
      { k: 'd', sym: 'd', name: 'Diameter', cat: 'length', base: 'm', form: '2*{r}' },
      { k: 'A', sym: 'A', name: 'Area', cat: 'area', base: 'm²', form: 'pi*{d}^2/4' },
    ],
  };
  it('each can use the ones before it', () => {
    const { outs } = answer(EQ, startOf(EQ));
    expect(outs.map((o) => o.k)).toEqual(['d', 'A']);
    expect(outs[1].value).toBeCloseTo(Math.PI * 9);
    expect(outs[1].working).toMatch(/^A = π × 6² ÷ 4 = 28\.2743 m²$/);
    expect(findable(EQ)).toEqual([]);
  });
});

describe('temperatures', () => {
  const EQ = { id: 't', label: 'T', formula: 'x', vars: [{ k: 'T', sym: 'T', name: 'Temperature', cat: 'temperature', base: 'K', show: '°C', start: '25' }], outs: [{ k: 'b', sym: 'b', name: 'B', form: '2*{T}' }] };
  const at = (text, unit) => { const s = startOf(EQ); return answer(EQ, { ...s, text: { T: text }, units: { ...s.units, T: unit } }); };
  it('show what’s added, and the scale where that changes too', () => {
    expect(at('25', '°C').same).toEqual(['T = 25 °C + 273.15 = 298.15 K']);
    expect(at('70', '°F').same).toEqual(['T = (70 °F + 459.67) ÷ 1.8 = 294.261 K']);
  });
  it('may be below zero, but not below absolute zero', () => {
    expect(at('-40', '°C').outs[0].value).toBeCloseTo(466.3);
    expect(at('-300', '°C').problem).toBe('T has to be above absolute zero.');
  });
});

describe('SI and English', () => {
  const EQ = {
    id: 'p', label: 'P', formula: 'σ = P ÷ A', systems: true,
    vars: [
      { k: 's', sym: 'σ', name: 'Stress', cat: 'pressure', base: { si: 'MPa', en: 'psi' }, start: '10' },
      { k: 'P', sym: 'P', name: 'Load', cat: 'force', base: { si: 'N', en: 'lbf' }, start: '1000' },
      { k: 'A', sym: 'A', name: 'Area', cat: 'area', base: { si: 'mm²', en: 'in²' }, start: '100' },
    ],
    forms: { s: '{P}/{A}' },
  };
  it('choosing the system it’s already in changes nothing', () => {
    const si = startOf(EQ);
    expect(switchSystem(EQ, si, 'si')).toBe(si);
  });
  it('switching keeps the same quantities, in the other units, and the same answer', () => {
    const si = { ...startOf(EQ), find: 's' };
    const en = switchSystem(EQ, si, 'en');
    expect(en.units).toMatchObject({ P: 'lbf', A: 'in²', s: 'psi' });
    expect(Number(en.text.P)).toBeCloseTo(224.809, 2);
    expect(answer(EQ, en).outs[0].value).toBeCloseTo(answer(EQ, si).outs[0].value * 145.0377, 1);
  });
});
