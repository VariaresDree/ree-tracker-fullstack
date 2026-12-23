import { describe, it, expect } from 'vitest';
import { evaluate, preview } from './calc';
import { COMPLEX, formatComplex, toBases, baseWorking } from './calcModes';
import { solveLinear, solvePolynomial } from './solvers';

const real = (s, o) => evaluate(s, o);
const cx = (s, o) => { const r = evaluate(s, { numbers: COMPLEX, ...o }); return r.ok ? [r.value.re, r.value.im] : r; };
const near = ([a, b], [x, y]) => { expect(a).toBeCloseTo(x, 6); expect(b).toBeCloseTo(y, 6); };

describe('counting', () => {
  it('nCr, nPr and factorials, as a calculator writes them', () => {
    expect(real('10C3').value).toBe(120);
    expect(real('10P3').value).toBe(720);
    expect(real('5!').value).toBe(120);
    expect(real('0!').value).toBe(1);
    expect(real('52C5').value).toBe(2598960);
    // Before multiplying: 2 × 4C2 is 12.
    expect(real('2*4C2').value).toBe(12);
    expect(real('4C2/6').value).toBe(1);
    expect(real('3!^2').value).toBe(36);
    expect(real('-3!').value).toBe(-6);
  });
  it('says what it needs, and waits for the rest', () => {
    expect(real('3C5')).toMatchObject({ ok: false, incomplete: false, error: expect.stringMatching(/whole numbers/) });
    expect(real('2.5!')).toMatchObject({ ok: false, error: expect.stringMatching(/whole number/) });
    expect(real('10C').incomplete).toBe(true);
    expect(preview('10C')).toBe(10);
  });
});

describe('complex numbers', () => {
  it('adds, multiplies and divides, with i or j on either side', () => {
    near(cx('(3+4i)+(1-2i)'), [4, 2]);
    near(cx('(3+j4)*(1-j2)'), [11, -2]);
    near(cx('(3+4i)/(1-2i)'), [-1, 2]);
    near(cx('i^2'), [-1, 0]);
    near(cx('(1+i)^8'), [16, 0]);
  });
  it('takes polar form, in the angle it’s set to', () => {
    near(cx('10∠30'), [8.660254, 5]);
    near(cx('5∠-90'), [0, -5]);
    near(cx('2∠(pi/2)', { angle: 'rad' }), [0, 2]);
    // An impedance sum the board asks: 100∠0 over 3 + j4 is 20∠−53.13°.
    near(cx('100∠0/(3+j4)'), [12, -16]);
  });
  it('roots, conjugate, size and angle', () => {
    near(cx('sqrt(-4)'), [0, 2]);
    near(cx('conj(3+4i)'), [3, -4]);
    near(cx('abs(3+4i)'), [5, 0]);
    near(cx('arg(1+i)'), [45, 0]);
    near(cx('exp(i*pi)'), [-1, 0]);
    near(cx('sin(30)'), [0.5, 0]);
    expect(cx('sin(2+i)')).toMatchObject({ ok: false, error: expect.stringMatching(/real number/) });
  });
  it('doesn’t take i in an ordinary sum, and doesn’t divide by zero', () => {
    expect(real('3+4i').ok).toBe(false);
    expect(cx('1/(1-1)').ok).toBe(false);
  });
  it('reads out both ways', () => {
    expect(formatComplex({ re: 3, im: -4 })).toEqual({ rect: '3 − j4', polar: '5 ∠ −53.1301°' });
    expect(formatComplex({ re: 5, im: 0 })).toEqual({ rect: '5', polar: '5 ∠ 0°' });
    expect(formatComplex({ re: 0, im: 2 }).rect).toBe('j2');
  });
});

describe('equations', () => {
  const roots = (...c) => solvePolynomial(c).roots.map((r) => [r.re, r.im]);
  it('quadratics: two roots, one twice, and a complex pair', () => {
    expect(roots(1, -5, 6)).toEqual([[3, 0], [2, 0]]);
    expect(roots(1, -4, 4)).toEqual([[2, 0], [2, 0]]);
    expect(roots(1, 2, 5)).toEqual([[-1, 2], [-1, -2]]);
    // No loss of the small root: x² − 1e8x + 1.
    expect(roots(1, -1e8, 1)[1][0]).toBeCloseTo(1e-8, 14);
  });
  it('cubics, real and complex', () => {
    roots(1, -6, 11, -6).forEach(([re, im], i) => { expect(re).toBeCloseTo([3, 2, 1][i], 9); expect(im).toBe(0); });
    const [a, b, c] = roots(1, 0, 0, -1);
    near(a, [1, 0]); near(b, [-0.5, Math.sqrt(3) / 2]); near(c, [-0.5, -Math.sqrt(3) / 2]);
    roots(1, -3, 3, -1).forEach(([re]) => expect(re).toBeCloseTo(1, 5));
  });
  it('a zero first number makes it the smaller equation, or none', () => {
    expect(roots(0, 2, -8)).toEqual([[4, 0]]);
    expect(solvePolynomial([0, 0, 3]).problem).toMatch(/no x/);
  });
  it('two and three unknowns, by determinants', () => {
    expect(solveLinear([[2, 1, 5], [1, -1, 1]])).toMatchObject({ D: -3, x: [2, 1] });
    const { x } = solveLinear([[1, 1, 1, 6], [0, 2, 5, -4], [2, 5, -1, 27]]);
    [5, 3, -2].forEach((v, i) => expect(x[i]).toBeCloseTo(v, 9));
  });
  it('says when there’s no single answer', () => {
    expect(solveLinear([[1, 1, 2], [2, 2, 4]]).problem).toMatch(/without end/);
    expect(solveLinear([[1, 1, 2], [2, 2, 5]]).problem).toMatch(/never meet/);
  });
});

describe('number bases', () => {
  it('reads one base into all four', () => {
    expect(toBases('1010', 2)).toEqual({ ok: true, values: { 2: '1010', 8: '12', 10: '10', 16: 'A' } });
    expect(toBases('ff', 16).values).toEqual({ 2: '11111111', 8: '377', 10: '255', 16: 'FF' });
    expect(toBases('-25', 10).values[2]).toBe('-11001');
    expect(toBases('123456789012345678901234567890', 10).values[16]).toBe('18EE90FF6C373E0EE4E3F0AD2');
  });
  it('says which digit doesn’t belong, and waits for the first', () => {
    expect(toBases('102', 2)).toMatchObject({ ok: false, error: '2 isn’t a base 2 digit.' });
    expect(toBases('', 2)).toMatchObject({ ok: false, incomplete: true });
    expect(toBases('-', 10)).toMatchObject({ ok: false, incomplete: true });
  });
  it('shows the method: place values in, and remainders out', () => {
    expect(baseWorking('1011', 2, 10)).toEqual(['1×2³ + 0×2² + 1×2¹ + 1×2⁰ = 11']);
    expect(baseWorking('2F', 16, 10)).toEqual(['2×16¹ + 15×16⁰ = 47']);
    expect(baseWorking('13', 10, 2)).toEqual(['13 ÷ 2 = 6 remainder 1', '6 ÷ 2 = 3 remainder 0', '3 ÷ 2 = 1 remainder 1', '1 ÷ 2 = 0 remainder 1', 'Read the remainders upward: 1101']);
  });
});
