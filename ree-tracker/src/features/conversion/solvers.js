// src/features/conversion/solvers.js
//
// Equations a CASIO solves: quadratics and cubics (real and complex roots), and two
// or three unknowns by determinants. Pure.

const real = (re) => ({ re: re === 0 ? 0 : re, im: 0 });
// Real ones largest first; a complex pair stays last.
const inOrder = (roots) => (roots.some((r) => r.im !== 0) ? roots : roots.sort((r, s) => s.re - r.re));

// Decimals like 0.49 aren't exact in a float, so what should be zero comes out a hair off.
const HAIR = 1e-14;

/** `sort`: known from elsewhere to have real roots (1), a pair (-1), or not known (0). */
function quadratic(a, b, c, sort = 0) {
  let disc = b * b - 4 * a * c;
  if (Math.abs(disc) <= HAIR * Math.max(b * b, Math.abs(4 * a * c))) disc = 0;
  if (sort > 0) disc = Math.max(disc, 0);
  if (disc < 0) {
    const re = -b / (2 * a);
    const im = Math.abs(Math.sqrt(-disc) / (2 * a));
    return { disc, roots: [{ re: re || 0, im }, { re: re || 0, im: -im }] };
  }
  if (disc === 0) return { disc, roots: [real(-b / (2 * a)), real(-b / (2 * a))] };
  // Adding numbers of one sign: subtracting two close ones would lose the small root.
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(disc)) / 2;
  return { disc, roots: [q / a, c / q].sort((x, y) => y - x).map(real) };
}

function cubic(a, b, c, d) {
  const [B, C, D] = [b / a, c / a, d / a];
  if (D === 0) return { roots: inOrder([real(0), ...quadratic(1, B, C).roots]) };
  // x = t − B/3 leaves t³ + pt + q. How far off p and q can be, from what they're added up from:
  const p = C - (B * B) / 3;
  const q = (2 * B ** 3) / 27 - (B * C) / 3 + D;
  const dp = HAIR * Math.max(Math.abs(C), (B * B) / 3);
  const dq = HAIR * Math.max(Math.abs(2 * B ** 3) / 27, Math.abs(B * C) / 3, Math.abs(D));
  const shift = B / 3;
  if (Math.abs(p) <= dp && Math.abs(q) <= dq) return { roots: [real(-shift), real(-shift), real(-shift)] };
  const h = (q * q) / 4 + (p ** 3) / 27;
  if (Math.abs(h) <= (Math.abs(q) * dq) / 2 + (p * p * dp) / 9) {
    return { roots: inOrder([real((3 * q) / p - shift), real((-3 * q) / (2 * p) - shift), real((-3 * q) / (2 * p) - shift)]) };
  }
  const f = (x) => ((x + B) * x + C) * x + D;
  let x;
  if (h > 0) {
    // One real root. The two cube roots multiply to −p/3; the second from the first, so nothing cancels.
    const u = Math.cbrt(-q / 2 - (q < 0 ? -1 : 1) * Math.sqrt(h));
    x = u - p / (3 * u) - shift;
  } else {
    // Three. The largest is the one its rounding hurts least.
    const size = 2 * Math.sqrt(-p / 3);
    const turn = Math.acos(Math.max(-1, Math.min(1, ((3 * q) / (2 * p)) * Math.sqrt(-3 / p)))) / 3;
    x = [0, 1, 2].map((k) => size * Math.cos(turn - (2 * Math.PI * k) / 3) - shift).reduce((m, r) => (Math.abs(r) > Math.abs(m) ? r : m));
  }
  // Closer still, for as long as it is closer.
  for (let i = 0; i < 6; i += 1) {
    const next = x - f(x) / ((3 * x + 2 * B) * x + C);
    if (!(Math.abs(f(next)) < Math.abs(f(x)))) break;
    x = next;
  }
  // Divided out from whichever end keeps its figures.
  const large = Math.abs(x) ** 3 >= Math.abs(D);
  const g = large ? -D / x : C + x * (B + x);
  const e = large ? (g - C) / x : B + x;
  const { roots } = quadratic(1, e, g, h > 0 ? -1 : 1);
  return { roots: h > 0 ? [real(x), ...roots] : inOrder([real(x), ...roots]) };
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

/**
 * Elimination on the equations, each put on the same footing first: what counts as
 * nothing left depends on an equation's own numbers, not on a million elsewhere.
 * @returns {{ x: number[] } | { problem: string }}
 */
function eliminate(rows) {
  const n = rows.length;
  const largest = (list) => list.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  const m = rows.map((r) => { const by = largest(r.slice(0, n)); return r.map((v) => v / by); });
  const across = Array.from({ length: n }, (_, col) => largest(m.map((r) => r[col])));
  m.forEach((r) => across.forEach((by, col) => { r[col] /= by; }));
  const most = largest(m.map((r) => r[n]));
  let done = 0;
  for (let col = 0; col < n; col += 1) {
    let best = done;
    for (let i = done; i < n; i += 1) if (Math.abs(m[i][col]) > Math.abs(m[best]?.[col] ?? 0)) best = i;
    if (done === n || Math.abs(m[best][col]) < 1e-12) continue;
    [m[done], m[best]] = [m[best], m[done]];
    for (let i = 0; i < n; i += 1) {
      if (i === done) continue;
      const by = m[i][col] / m[done][col];
      for (let j = col; j <= n; j += 1) m[i][j] -= by * m[done][j];
    }
    done += 1;
  }
  if (done < n) {
    // An equation with nothing on the left: true whatever the unknowns are, or never.
    const never = m.slice(done).some((r) => Math.abs(r[n]) > 1e-11 * most);
    return { problem: never ? 'These never meet, so there’s no answer.' : 'These don’t settle on one answer: the answers go on without end.' };
  }
  return { x: m.map((r, i) => r[n] / r[i] / across[i]) };
}

/** Two or three unknowns, with the determinants of Cramer's rule. Each row is its numbers, then what they add up to. */
export function solveLinear(rows) {
  const left = rows.map((r) => r.slice(0, -1));
  const right = rows.map((r) => r.at(-1));
  const each = left.map((_, col) => det(left.map((r, i) => r.map((v, j) => (j === col ? right[i] : v)))));
  return { D: det(left), each, ...eliminate(rows) };
}
