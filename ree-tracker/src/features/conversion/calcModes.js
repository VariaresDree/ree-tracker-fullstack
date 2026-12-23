// src/features/conversion/calcModes.js
//
// The calculator's other modes: complex numbers, as a kind of number calc.js can
// work with, and number bases. Pure.
import { formatNumber } from './calc';

// ---- Complex numbers --------------------------------------------------------

const TO_RAD = Math.PI / 180;
// + 0 turns −0 into 0: −5 with a −0 beside it would be at −180°, and its log on the wrong side.
const c = (re, im = 0) => ({ re: re + 0, im: im + 0 });
// What a float leaves where there should be nothing: (1 + i)⁸ is 16, not 16 − 3e-15i.
// `size`: of what went in, for a sum, where all that's left may be the leftovers.
const clean = ({ re, im }, size = Math.hypot(re, im)) => c(Math.abs(re) < size * 1e-13 ? 0 : re, Math.abs(im) < size * 1e-13 ? 0 : im);
const sizeOf = (a, b) => Math.max(Math.hypot(a.re, a.im), Math.hypot(b.re, b.im));
const times = (a, b) => clean(c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re));
// Both scaled first: squaring 1e200 would overflow.
const over = (a, b) => {
  const by = Math.max(Math.abs(b.re), Math.abs(b.im));
  const [re, im] = [b.re / by, b.im / by];
  const d = (re * re + im * im) * by;
  return clean(c((a.re * re + a.im * im) / d, (a.im * re - a.re * im) / d));
};
const expOf = (z) => clean(c(Math.exp(z.re) * Math.cos(z.im), Math.exp(z.re) * Math.sin(z.im)));
const lnOf = (z) => c(Math.log(Math.hypot(z.re, z.im)), Math.atan2(z.im, z.re));
const rootOf = (z) => {
  const size = Math.hypot(z.re, z.im);
  return clean(c(Math.sqrt((size + z.re) / 2), (z.im < 0 ? -1 : 1) * Math.sqrt((size - z.re) / 2)));
};
function toThe(a, b) {
  if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 1000) {
    let out = c(1);
    for (let i = Math.abs(b.re); i > 0; i -= 1) out = times(out, a);
    return b.re < 0 ? over(c(1), out) : out;
  }
  if (a.re === 0 && a.im === 0) return c(b.re > 0 ? 0 : Infinity);
  return expOf(times(b, lnOf(a)));
}

/** The same steps calc.js takes with ordinary numbers, for complex ones. */
export const COMPLEX = {
  of: (n) => c(n),
  names: { i: c(0, 1), j: c(0, 1) },
  add: (a, b) => clean(c(a.re + b.re, a.im + b.im), sizeOf(a, b)),
  sub: (a, b) => clean(c(a.re - b.re, a.im - b.im), sizeOf(a, b)),
  mul: times,
  div: over,
  neg: (a) => c(-a.re, -a.im),
  pow: toThe,
  polar: (a, by, angle) => times(a, expOf(c(0, angle === 'deg' ? by * TO_RAD : by))),
  finite: (z) => Number.isFinite(z.re) && Number.isFinite(z.im),
  asReal: (z) => (z.im === 0 ? z.re : null),
  functions: {
    sqrt: () => rootOf,
    exp: () => expOf,
    ln: () => lnOf,
    abs: () => (z) => c(Math.hypot(z.re, z.im)),
    conj: () => (z) => c(z.re, -z.im),
    arg: (angle) => (z) => c(Math.atan2(z.im, z.re) / (angle === 'deg' ? TO_RAD : 1)),
  },
};

const signed = (n) => formatNumber(n, 6).replace('-', '−');

/** Both ways a complex answer is read: 3 − j4, and 5 ∠ −53.13°. */
export function formatComplex({ re, im }) {
  const part = `j${formatNumber(Math.abs(im), 6)}`;
  const rect = im === 0 ? signed(re) : re === 0 ? `${im < 0 ? '−' : ''}${part}` : `${signed(re)} ${im < 0 ? '−' : '+'} ${part}`;
  return { rect, polar: `${signed(Math.hypot(re, im))} ∠ ${signed(Math.atan2(im, re) / TO_RAD)}°` };
}

/** A complex answer as it would be typed, whole and in brackets, so ×2 or ^2 takes all of it. */
export const typeComplex = ({ re, im }) => (im === 0 ? formatNumber(re, 15) : `(${formatNumber(re, 15)}${im < 0 ? '-' : '+'}j${formatNumber(Math.abs(im), 15)})`);

// ---- Number bases -----------------------------------------------------------

export const BASES = [{ base: 2, label: 'Binary' }, { base: 8, label: 'Octal' }, { base: 10, label: 'Decimal' }, { base: 16, label: 'Hex' }];
const DIGITS = '0123456789ABCDEF';
const LONGEST = 256;
const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);

/** A whole number in one base, read into all four. Any length: a register can be 64 bits wide. */
export function toBases(text, base) {
  const typed = String(text).replace(/[\s_]/g, '').toUpperCase();
  const digits = typed.replace(/^[-−]/, '');
  if (digits.length > LONGEST) return { ok: false, incomplete: false, error: `That’s over ${LONGEST} digits.` };
  if (/[.,]/.test(digits)) return { ok: false, incomplete: false, error: 'Whole numbers only.' };
  if (!digits) return { ok: false, incomplete: true, error: 'Enter a number.' };
  let value = 0n;
  for (const d of digits) {
    const at = DIGITS.indexOf(d);
    if (at < 0 || at >= base) return { ok: false, incomplete: false, error: `${d} isn’t a base ${base} digit.` };
    value = value * BigInt(base) + BigInt(at);
  }
  if (digits.length < typed.length) value = -value;
  return { ok: true, values: Object.fromEntries(BASES.map((b) => [b.base, value.toString(b.base).toUpperCase()])) };
}

/** How it's done by hand: place values into decimal, remainders out of it. */
export function baseWorking(text, from, to) {
  const read = toBases(text, from);
  if (!read.ok || from === to) return [];
  const minus = read.values[10].startsWith('-') ? '−' : '';
  const digits = read.values[from].replace('-', '');
  const whole = read.values[10].replace('-', '');
  const lines = [];
  if (from !== 10) lines.push(`${minus && '−('}${[...digits].map((d, i) => `${DIGITS.indexOf(d)}×${from}${sup(digits.length - 1 - i)}`).join(' + ')}${minus && ')'} = ${minus}${whole}`);
  if (to !== 10) {
    let left = BigInt(whole);
    if (left === 0n) return [...lines, 'Zero is 0 in every base.'];
    while (left > 0n) {
      const rest = left % BigInt(to);
      lines.push(`${left} ÷ ${to} = ${left / BigInt(to)} remainder ${rest}${rest > 9n ? ` (${DIGITS[Number(rest)]})` : ''}`);
      left /= BigInt(to);
    }
    lines.push(`Read the remainders upward: ${read.values[to].replace('-', '−')}`);
  }
  return lines;
}
