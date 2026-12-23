// src/features/conversion/drill.js
//
// "Convert this": quick rounds on the conversions reviewers ask for (each quantity's
// `pairs`). The wrong choices are the slips people make: dividing for multiplying, a
// decimal place out, the right number in another unit. Nothing here is saved or scored
// toward progress.
import { UNIT_CATEGORIES, categoryById, convert, unitIn } from '@ree/shared/units';
import { formatNumber } from './calc';
import { explain } from './explain';

export const GROUPS = [
  { id: 'all', label: 'Everything' },
  { id: 'mechanics', label: 'Mechanics' },
  { id: 'thermo', label: 'Thermodynamics' },
  { id: 'fluids', label: 'Fluids' },
  { id: 'electrical', label: 'Electrical' },
];
const ROUND = 10;
const VALUES = [1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 40, 50, 60, 75, 100, 120, 150, 250, 500];
const TEMPERATURES = { '°F': [32, 50, 68, 77, 100, 140, 212, 350], '°C': [0, 20, 25, 37, 60, 100, 150, 200], K: [273.15, 300, 350, 400, 500, 600] };
const LEFT_OUT = ['ratio', 'data']; // a logarithm, and a pair one part in twenty apart

// Four figures, or six where the 273.15 has to show.
const shown = (n, cat) => formatNumber(n, cat === 'temperature' ? 6 : 4).replace('-', '−');
const pick = (list, rand) => list[Math.floor(rand() * list.length)];
const shuffle = (list, rand) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
};

function choicesFor({ cat, from, to, value }, rand) {
  const right = convert(cat, value, from, to);
  const zero = convert(cat, 0, from, to);
  const scale = convert(cat, 1, from, to) - zero;
  const slips = zero !== 0
    ? [value * scale, (value + zero) * scale, value + zero, value / scale + zero, right + 10, right - 10, right + 32, right + 50, right - 50, right + 100]
    : [value / scale, right * 10, right / 10, ...categoryById(cat).units.filter((u) => u.id !== to && u.id !== from).map((u) => convert(cat, value, from, u.id)).filter((n) => n > right / 200 && n < right * 200), right * 100, right / 100, right * 2];
  const wrong = [];
  const far = (n) => Number.isFinite(n) && [right, ...wrong].every((m) => Math.abs(n - m) > 0.03 * Math.max(Math.abs(m), Math.abs(n), 1e-12));
  // The first three slips are the likeliest; the rest fill in where one lands on the answer.
  for (const n of [...shuffle(slips.slice(0, 3), rand), ...slips.slice(3)]) if (wrong.length < 3 && far(n)) wrong.push(n);
  return { answer: shown(right, cat), choices: shuffle([right, ...wrong], rand).map((n) => shown(n, cat)) };
}

/** Ten questions: { cat, from, to, value, answer, choices }. */
export function makeRound(group = 'all', rand = Math.random) {
  const pairs = UNIT_CATEGORIES
    .filter((c) => c.pairs && !LEFT_OUT.includes(c.id) && (group === 'all' ? GROUPS.some((g) => g.id === c.group) : c.group === group))
    .flatMap((c) => c.pairs.flatMap(([a, b]) => [{ cat: c.id, from: a, to: b }, { cat: c.id, from: b, to: a }]));
  const seen = new Set();
  const round = [];
  // A pair once each while they last, in either direction.
  for (const pair of [...shuffle(pairs, rand), ...shuffle(pairs, rand), ...shuffle(pairs, rand)]) {
    if (round.length === ROUND) break;
    const value = pick(pair.cat === 'temperature' ? TEMPERATURES[pair.from] || TEMPERATURES.K : VALUES, rand);
    const key = [pair.cat, ...[pair.from, pair.to].sort()].join('|');
    if (seen.has(key) && seen.size < pairs.length / 2) continue;
    if (round.some((q) => q.cat === pair.cat && q.from === pair.from && q.to === pair.to && q.value === value)) continue;
    seen.add(key);
    round.push({ ...pair, value, ...choicesFor({ ...pair, value }, rand) });
  }
  return round;
}

/** The units by name: ton and t sound the same, and St or kl may be new. */
export function nameUnits({ cat, from, to }) {
  const category = categoryById(cat);
  return `${unitIn(category, from).name} to ${unitIn(category, to).name.toLowerCase()}`;
}

/** The line that settles it: the multiplier, or the formula. */
export function sayConversion({ cat, from, to, value }) {
  const how = explain(cat, value, from, to, convert(cat, value, from, to));
  return how.line || how.formula;
}
