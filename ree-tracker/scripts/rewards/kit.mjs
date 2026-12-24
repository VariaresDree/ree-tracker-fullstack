// The drawing kit for the rewards: tapered strokes, crystals, stars, gems and gradients.
// Flat shapes with two or three tones, a coloured outline and one rim of light.
export const f = (n) => +n.toFixed(1);
const rad = (d) => (d * Math.PI) / 180;
export const at = (cx, cy, r, d) => [cx + r * Math.sin(rad(d)), cy - r * Math.cos(rad(d))]; // 0 is up, clockwise
export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const mix = (a, b, t) => a + (b - a) * t;
/** The same "random" numbers every time, so a drawing doesn't change between runs. */
export const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/** One picture: collects its gradients, numbered so their ids stay short. */
export function sheet(w, h, title) {
  const defs = [];
  const add = (make) => { const id = `g${defs.length}`; defs.push(make(id)); return `url(#${id})`; };
  const stopsOf = (stops) => stops.map((s, i) => { const [c, o, a] = Array.isArray(s) ? s : [s]; return `<stop offset="${o ?? f(i / (stops.length - 1))}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`; }).join('');
  return {
    /** A straight gradient across the shape, `angle` clockwise from pointing down. */
    lin(stops, angle = 0) { const [x, y] = [Math.sin(rad(-angle)) / 2, Math.cos(rad(angle)) / 2]; return add((id) => `<linearGradient id="${id}" x1="${f(0.5 - x)}" y1="${f(0.5 - y)}" x2="${f(0.5 + x)}" y2="${f(0.5 + y)}">${stopsOf(stops)}</linearGradient>`); },
    /** Fixed on the picture, for pieces that must share one light. */
    span(stops, x1, y1, x2, y2) { return add((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stopsOf(stops)}</linearGradient>`); },
    rad(stops, cx = 0.5, cy = 0.5, r = 0.5) { return add((id) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stopsOf(stops)}</radialGradient>`); },
    clip(shape) { const id = `g${defs.length}`; defs.push(`<clipPath id="${id}">${shape}</clipPath>`); return (inner) => `<g clip-path="url(#${id})">${inner}</g>`; },
    done: (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><title>${title}</title><defs>${defs.join('')}</defs>${body.flat(9).join('')}</svg>\n`,
  };
}

export const path = (d, fill, stroke, w = 2, more = '') => `<path d="${d}" fill="${fill || 'none'}"${stroke ? ` stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"` : ''}${more}/>`;
export const dot = (x, y, r, fill, stroke, w = 1.5, more = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${more}/>`;
export const oval = (x, y, rx, ry, fill, stroke, w = 1.5, turn = 0, more = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill || 'none'}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${turn ? ` transform="rotate(${turn} ${f(x)} ${f(y)})"` : ''}${more}/>`;
export const group = (body, more = '') => `<g ${more}>${[body].flat(9).join('')}</g>`;
export const move = (x, y, turn, size, body) => group(body, `transform="translate(${f(x)} ${f(y)}) rotate(${f(turn)}) scale(${size})"`);
export const poly = (pts) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;

/** A smooth line through the points. */
export function curve(pts, closed = false) {
  const n = pts.length; const p = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/** A brush stroke: points [x, y, width], tapering between them. `bias` pushes the width to one side. */
export function brush(pts, bias = 0) {
  const side = (s) => pts.map(([x, y, w], i) => {
    const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = (w / 2) * (1 + s * bias) * s; return [x - ((b[1] - a[1]) / l) * k, y + ((b[0] - a[0]) / l) * k];
  });
  const back = curve(side(-1).toReversed()).replace(/^M/, 'L');
  return `${curve(side(1))}${back}Z`;
}

/** Part of a ring whose width changes along it: `width(t)` for t from 0 to 1, `lift(t)` moves its middle. */
export const band = (cx, cy, r, a, b, width, lift = () => 0, n = 22) => brush(range(n + 1).map((i) => { const t = i / n; return [...at(cx, cy, r + lift(t), mix(a, b, t)), width(t)]; }));
/** A lick of flame, water or hair that leaves the ring at `a` and curls away. */
export const lick = (cx, cy, r, a, sweep, rise, w, curl = 0) => brush(range(7).map((i) => { const t = i / 6; return [...at(cx, cy, r + rise * t ** 1.7 + curl * Math.sin(t * Math.PI), a + sweep * t), Math.max(0.2, w * Math.sin(Math.PI * Math.min(1, 0.32 + t * 0.68)) ** 0.9)]; }));

/** The four-pointed star. `thin` near 0 is a needle, near 1 a diamond. */
export const star4 = (x, y, r, thin = 0.16, tall = 1) => { const k = r * thin; return `M${f(x)} ${f(y - r * tall)}Q${f(x + k * 0.55)} ${f(y - k * 0.9)} ${f(x + r)} ${f(y)}Q${f(x + k * 0.55)} ${f(y + k * 0.9)} ${f(x)} ${f(y + r * tall)}Q${f(x - k * 0.55)} ${f(y + k * 0.9)} ${f(x - r)} ${f(y)}Q${f(x - k * 0.55)} ${f(y - k * 0.9)} ${f(x)} ${f(y - r * tall)}Z`; };
export const spark = (x, y, r, fill = '#fff', more = '') => path(star4(x, y, r, 0.2), fill, null, 0, more);

/** A crystal seen from the side: lit face, shaded face, one bright edge. */
export function shard(x, y, long, wide, turn, [dark, mid, light, line]) {
  const h = long; const w = wide / 2; const s = h * 0.3;
  return move(x, y, turn, 1, [
    path(poly([[0, 0], [-w, -s], [-w * 0.72, -h * 0.72], [0, -h], [w * 0.8, -h * 0.66], [w, -s]]), mid, line, 2),
    path(poly([[0, 0], [-w, -s], [-w * 0.72, -h * 0.72], [0, -h], [-w * 0.1, -h * 0.6], [-w * 0.2, -s]]), light), path(poly([[0, 0], [w, -s], [w * 0.8, -h * 0.66], [w * 0.3, -h * 0.5], [w * 0.36, -s]]), dark),
    path(`M${f(-w * 0.1)} ${f(-h * 0.6)}L0 ${f(-h)}M${f(-w * 0.2)} ${f(-s)}L${f(-w * 0.1)} ${f(-h * 0.6)}`, null, '#fff', 1.1, ' opacity=".85"'),
  ]);
}
/** A cut gem in a setting. */
export const gem = (x, y, r, [dark, mid, light, line], gold) => [
  gold ? path(star4(x, y, r * 1.75, 0.95), gold[1], gold[0], 2) + path(star4(x, y, r * 1.5, 0.95), gold[2]) : '',
  path(poly([[x, y - r], [x + r * 0.86, y], [x, y + r], [x - r * 0.86, y]]), mid, line, 1.8), path(poly([[x, y - r], [x - r * 0.86, y], [x, y]]), light), path(poly([[x + r * 0.86, y], [x, y + r], [x, y]]), dark), dot(x - r * 0.28, y - r * 0.38, r * 0.16, '#fff'),
];
export const leaf = (x, y, long, wide, turn, [dark, mid, light, line]) => move(x, y, turn, 1, [path(`M0 0Q${f(-wide)} ${f(-long * 0.5)} 0 ${f(-long)}Q${f(wide)} ${f(-long * 0.5)} 0 0Z`, mid, line, 1.8), path(`M0 0Q${f(-wide)} ${f(-long * 0.5)} 0 ${f(-long)}Q${f(-wide * 0.1)} ${f(-long * 0.5)} 0 0Z`, light), path(`M0 0Q${f(wide * 0.2)} ${f(-long * 0.5)} 0 ${f(-long)}`, null, dark, 1)]);
/** A five-petalled flower. */
export const flower = (x, y, r, [dark, mid, light, line], heart = '#ffd76a', turn = 0) => [
  ...range(5).map((i) => { const a = turn + i * 72; const [tx, ty] = at(x, y, r, a); const [l1, l2] = [at(x, y, r * 0.98, a - 30), at(x, y, r * 0.98, a + 30)]; const [m1, m2] = at(x, y, r * 0.84, a); return path(`M${f(x)} ${f(y)}Q${f(at(x, y, r * 0.7, a - 44)[0])} ${f(at(x, y, r * 0.7, a - 44)[1])} ${f(l1[0] * 0.75 + tx * 0.25)} ${f(l1[1] * 0.75 + ty * 0.25)}L${f(m1)} ${f(m2)}L${f(l2[0] * 0.75 + tx * 0.25)} ${f(l2[1] * 0.75 + ty * 0.25)}Q${f(at(x, y, r * 0.7, a + 44)[0])} ${f(at(x, y, r * 0.7, a + 44)[1])} ${f(x)} ${f(y)}Z`, i % 2 ? mid : light, line, 1.4); }),
  dot(x, y, r * 0.3, dark), ...range(5).map((i) => dot(...at(x, y, r * 0.34, turn + 36 + i * 72), r * 0.09, heart)), dot(x, y, r * 0.15, heart),
];
/** A soft light, for behind an ornament. */
export const glow = (s, x, y, r, color, strength = 0.8) => dot(x, y, r, s.rad([[color, 0, strength], [color, 0.45, strength * 0.35], [color, 1, 0]]));
