// src/features/conversion/solvers.js
//
// Equations a CASIO solves: quadratics and cubics (real and complex roots), and two
// or three unknowns by determinants. Pure.

const real = (re) => ({ re: re === 0 ? 0 : re, im: 0 });

function quadratic(a, b, c) {
  const disc = b * b - 4 * a * c;
  if (disc < 0) {
    const re = -b / (2 * a);
    const im = Math.abs(Math.sqrt(-disc) / (2 * a));
    return { disc, roots: [{ re, im }, { re, im: -im }] };
  }
  // Adding numbers of one sign: subtracting two close ones would lose the small root.
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(disc)) / 2;
  const both = q === 0 ? [0, 0] : [q / a, c / q];
  return { disc, roots: both.sort((x, y) => y - x).map(real) };
}

function cubic(a, b, c, d) {
  const [B, C, D] = [b / a, c / a, d / a];
  const f = (x) => ((x + B) * x + C) * x + D;
  const slope = (x) => (3 * x + 2 * B) * x + C;
  // One real root always: start outside them all and walk in, then divide it out.
  const p = C - (B * B) / 3;
  const q = (2 * B ** 3) / 27 - (B * C) / 3 + D;
  const h = (q * q) / 4 + (p ** 3) / 27;
  let x = h >= 0
    ? Math.cbrt(-q / 2 + Math.sqrt(h)) + Math.cbrt(-q / 2 - Math.sqrt(h)) - B / 3
    : 2 * Math.sqrt(-p / 3) * Math.cos(Math.acos(Math.max(-1, Math.min(1, ((3 * q) / (2 * p)) * Math.sqrt(-3 / p)))) / 3) - B / 3;
  for (let i = 0; i < 4 && slope(x) !== 0; i += 1) x -= f(x) / slope(x);
  const near = Math.round(x);
  if (Math.abs(f(near)) < 1e-9 && Math.abs(near - x) < 1e-6) x = near;
  const rest = quadratic(1, B + x, C + x * (B + x));
  const roots = [real(x), ...rest.roots];
  if (rest.disc >= 0) roots.sort((r, s) => s.re - r.re);
  return { roots };
}

/** Roots of ax³ + bx² + cx + d, or of a shorter one, from its numbers, highest power first. */
export function solvePolynomial(numbers) {
  const from = numbers.findIndex((n) => n !== 0);
  const [a, b, c, d] = from < 0 ? [] : numbers.slice(from);
  const degree = from < 0 ? 0 : numbers.length - 1 - from;
  if (degree === 0) return { degree, problem: 'There’s no x in that. Give x² or x a number.' };
  if (degree === 1) return { degree, roots: [real(-b / a)] };
  return { degree, ...(degree === 2 ? quadratic(a, b, c) : cubic(a, b, c, d)) };
}

const det = (m) => (m.length === 2
  ? m[0][0] * m[1][1] - m[0][1] * m[1][0]
  : m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]));

/** Two or three unknowns by Cramer's rule. Each row is its numbers, then what they add up to. */
export function solveLinear(rows) {
  const left = rows.map((r) => r.slice(0, -1));
  const right = rows.map((r) => r.at(-1));
  const D = det(left);
  const each = left.map((_, col) => det(left.map((r, i) => r.map((n, j) => (j === col ? right[i] : n)))));
  const size = rows.flat().reduce((m, n) => Math.max(m, Math.abs(n)), 1) ** rows.length;
  const zero = (n) => Math.abs(n) < 1e-12 * size;
  if (zero(D)) {
    return { D: 0, each, problem: each.every(zero) ? 'These say the same thing twice, so the answers go on without end.' : 'These never meet, so there’s no answer.' };
  }
  return { D, each, x: each.map((n) => n / D) };
}
