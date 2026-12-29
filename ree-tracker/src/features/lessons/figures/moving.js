// src/features/lessons/figures/moving.js
//
// A moving drawing's arithmetic, apart from its component (MovingFigure.jsx), and the
// few helpers the lesson files share to write one. Pure.

/** A number to read: rounded, no trailing zeros, a real minus sign. */
export function num(v, places = 2) {
  if (!Number.isFinite(v)) return '∞';
  const s = String(+v.toFixed(places)).replace('-', '−');
  return s === '−0' ? '0' : s;
}

/** "₱12,500" and "12,500" */
export const count = (v) => Math.round(v).toLocaleString('en-US');
export const peso = (v) => `₱${count(v)}`;

/** n + 1 even steps from a to b, both ends in. */
export const spread = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** On the control's own steps, inside its range, with no float noise (0.30000000000000004). */
export function settle({ min, max, step }, v) {
  const places = (String(step).split('.')[1] || '').length + (String(min).split('.')[1] || '').length;
  return Math.min(max, Math.max(min, +(min + Math.round((v - min) / step) * step).toFixed(places)));
}

export const startOf = (move) => Object.fromEntries(move.controls.map((c) => [c.id, c.start]));

/** "8 Ω", "₱200", "9:00": the unit after it, or the control's own words. */
export const withUnit = ({ unit, show }, v) => (show ? show(v) : `${num(v, 3)}${unit ? ` ${unit}` : ''}`);

/** Every value a control can hold. */
export const stopsOf = (c) => Array.from({ length: Math.round((c.max - c.min) / c.step) + 1 }, (_, i) => settle(c, c.min + i * c.step));

/** A circuit's parts with new labels, by position: relabel(parts, { 0: '9 V' }). */
export const relabel = (parts, labels) => parts.map((p, i) => (i in labels ? [p[0], p[1], p[2], labels[i], ...p.slice(4)] : p));

/** Currents as strengths for `flow`: the strongest moves at full speed. A trickle still shows. */
export function flowOf(paths, full) {
  return paths.map(([path, amps]) => {
    const s = Math.max(-1, Math.min(1, amps / full));
    return [path, Math.abs(s) < 0.002 ? 0 : s];
  });
}

/** The hands, clockwise from 12, and the angle between them (0 to 180), in degrees. */
export function handsAt(hour, minute) {
  const h = (30 * (hour % 12) + 0.5 * minute) % 360;
  const m = (6 * minute) % 360;
  const gap = Math.abs(h - m);
  return { h, m, angle: Math.min(gap, 360 - gap) };
}

/** Degrees the beam leans, right side down positive: level when the moments match. */
export function leanOf({ length, pivot, left, right }) {
  const [a, b] = [left * pivot, right * (length - pivot)];
  return a + b > 0 ? Math.max(-11, Math.min(11, ((b - a) / (a + b)) * 26)) : 0;
}

/** C(n, r), whole. */
export function choose(n, r) {
  let c = 1;
  for (let i = 1; i <= r; i++) c = (c * (n - r + i)) / i;
  return Math.round(c);
}
