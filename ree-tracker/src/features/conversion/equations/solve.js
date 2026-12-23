// src/features/conversion/equations/solve.js
//
// Works a tool that is described as data. A form like '{m}*{R}*{T}/{V}' is both
// what's shown and what's worked out (calc.js reads it), so the answer and the
// working can't disagree.
//
// An equation:
//   vars   [{ k, sym, name, cat, base, show, start, any, note }]
//          `base` is the unit the formula works in, `show` the one offered first;
//          either can be { si, en }. No `cat`: a plain number, and `base` is then
//          only the label after it. `any`: may be zero or below.
//          `across`: how a plain number changes between the systems.
//   forms  { k: form }: the formula turned round for each value it can find; or
//   outs   [{ k, sym, name, cat, base, show, form }]: several answers from all the
//          values, each free to use the ones before it.
//   first  the value it opens by finding, if not the first it can
//   check, say, none, note  words: what can't be, what the answer means, why there
//          is no answer, and what to know
//   systems  true when it can be worked in SI or in English units
// A form may be { si, en } too, where the systems carry different constants.
import { convert } from '@ree/shared/units';
import { evaluate, formatNumber } from '../calc';

const f = (n) => formatNumber(n, 6);
/** A unit as it follows a number: 36.9° and 5%, but 5 V. */
export const unitAfter = (unit) => (!unit ? '' : unit === '°' || unit === '%' ? unit : ` ${unit}`);
const inSystem = (v, system) => (v && typeof v === 'object' ? v[system] : v);
const baseOf = (v, system) => inSystem(v.base, system) ?? '';
const shownIn = (v, system) => inSystem(v.show, system) ?? baseOf(v, system);
const to = (v, value, from, unit) => (v.cat && from !== unit ? convert(v.cat, value, from, unit) : value);
const list = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** The values that can be asked for. */
export const findable = (eq) => (eq.forms ? eq.vars.filter((v) => eq.forms[v.k]) : []);

const fieldsOf = (eq) => [...eq.vars, ...(eq.outs || [])];

/** What a tool opens with: its example, ready worked. */
export function startOf(eq, system = 'si') {
  return {
    system,
    find: eq.first ?? findable(eq)[0]?.k ?? null,
    text: Object.fromEntries(eq.vars.map((v) => [v.k, String(inSystem(v.start, system) ?? '')])),
    units: Object.fromEntries(fieldsOf(eq).map((v) => [v.k, shownIn(v, system)])),
  };
}

const read = (text) => { const r = evaluate(String(text ?? '')); return r.ok ? r.value : null; };

/** The answer as a box would hold it, or null when there's none. */
export function foundText(eq, state) {
  const { outs } = answer(eq, state);
  return outs && state.find ? formatNumber(outs[0].value, 8) : null;
}

/** Find `k` instead. The one it was finding takes its answer as a value, so nothing else changes. */
export function solveFor(eq, state, k, found = foundText(eq, state)) {
  if (k === state.find) return state;
  return { ...state, find: k, text: { ...state.text, [state.find]: found ?? state.text[state.find] } };
}

/** The same quantities in the other system's units. */
export function switchSystem(eq, state, system) {
  if (system === state.system) return state;
  const next = { ...state, system, text: { ...state.text }, units: { ...state.units } };
  for (const v of fieldsOf(eq)) {
    const unit = shownIn(v, system);
    const value = read(state.text[v.k]);
    if (value !== null && v.cat) next.text[v.k] = formatNumber(to(v, value, state.units[v.k], unit), 8);
    // A plain number in the system's own unit (α per °C, w in kN/m) can say how to change.
    else if (value !== null && v.across) next.text[v.k] = formatNumber(v.across[system](value), 8);
    next.units[v.k] = unit;
  }
  return next;
}

// The form as people write it. A minus that follows a value is an operator; one
// in 1.2e-6, or after a bracket, belongs to its number.
const pretty = (s) => s.replace(/\bpi\b/g, 'π').replace(/sqrt\(/g, '√(').replace(/atan\(/g, 'tan⁻¹(').replace(/acos\(/g, 'cos⁻¹(')
  .replace(/\^([234])(?![\d.])/g, (_, n) => '²³⁴'[n - 2])
  .replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/(?<![\s(^+-]|\d[eE])([+-])/g, ' $1 ').replace(/-/g, '−').replace(/√\((\d+)\)/g, '√$1');
const minus = (s) => s.replace('-', '−');
// As the calculator's own keys would type it.
const typed = (s) => s.replace(/\bpi\b/g, 'π').replace(/sqrt\(/g, '√(').replace(/\*/g, '×').replace(/\//g, '÷');
const fill = (form, put) => form.replace(/\{(\w+)\}/g, (_, k) => put(k));

/** A change of unit as a sum: "50 kN × 1000", "25 °C + 273.15", "(70 °F + 459.67) ÷ 1.8". */
function change(cat, value, from, unit) {
  const zero = convert(cat, 0, from, unit);
  const scale = convert(cat, 1, from, unit) - zero;
  const add = zero / scale;
  const start = `${minus(f(value))}${unitAfter(from)}`;
  const shifted = Math.abs(add) < 1e-9 ? start : `${start} ${add > 0 ? '+' : '−'} ${f(Math.abs(add))}`;
  if (Math.abs(scale - 1) < 1e-9) return shifted;
  return `${shifted === start ? start : `(${shifted})`} ${scale > 1 ? `× ${f(scale)}` : `÷ ${f(1 / scale)}`}`;
}

/** One value from its form. Every number goes in whole, in brackets when it's below zero. */
function work(form, values) {
  const r = evaluate(fill(form, (k) => `(${values[k]})`));
  return r.ok && Number.isFinite(r.value) ? r.value : null;
}

/**
 * @returns {{ waiting: string } | { problem: string } | { outs: Array, same: string[], values: object }}
 *   `values`: everything in the units the formula works in, for a drawing
 */
export function answer(eq, state) {
  const { system, find } = state;
  const sym = Object.fromEntries(fieldsOf(eq).map((v) => [v.k, v.sym]));
  const given = eq.vars.filter((v) => v.k !== find);
  const wanted = find ? [{ ...eq.vars.find((v) => v.k === find), form: eq.forms[find] }] : eq.outs;

  const values = {};
  const missing = [];
  for (const v of given) {
    const n = read(state.text[v.k]);
    if (n === null) missing.push(v.sym);
    else values[v.k] = to(v, n, state.units[v.k], baseOf(v, system));
  }
  if (missing.length > 0) return { waiting: `Fill in ${list(missing)}${find ? ` to find ${sym[find]}` : ''}.` };
  const low = given.find((v) => !v.any && !(values[v.k] > 0));
  if (low) return { problem: `${low.sym} has to be above ${low.cat === 'temperature' ? 'absolute zero' : 'zero'}.` };
  const wrong = eq.check?.(values, find);
  if (wrong) return { problem: wrong };

  const same = given.filter((v) => v.cat && state.units[v.k] !== baseOf(v, system))
    .map((v) => `${v.sym} = ${change(v.cat, read(state.text[v.k]), state.units[v.k], baseOf(v, system))} = ${minus(f(values[v.k]))} ${baseOf(v, system)}`);

  const outs = [];
  for (const v of wanted) {
    const form = inSystem(v.form, system);
    const raw = work(form, values);
    // One that may truly be zero shouldn't show a float's leftovers for it.
    const got = v.any && Math.abs(raw) < 1e-7 ? 0 : raw;
    if (raw === null) return { problem: eq.none || `Those values don’t give a ${v.name.toLowerCase()}. Check them against each other.` };
    values[v.k] = got;
    const base = baseOf(v, system);
    const unit = state.units[v.k];
    const value = to(v, got, base, unit);
    const numbers = pretty(fill(form, (k) => (values[k] < 0 ? `(${f(values[k])})` : f(values[k]))));
    const plain = numbers === minus(f(got));
    outs.push({
      k: v.k, sym: v.sym, name: v.name, cat: v.cat, unit, value,
      symbols: `${v.sym} = ${pretty(fill(form, (k) => sym[k]))}`,
      working: `${v.sym} = ${plain ? '' : `${numbers} = `}${minus(f(got))}${unitAfter(base)}`,
      change: unit !== base ? `${change(v.cat, got, base, unit)} = ${minus(f(value))}${unitAfter(unit)}` : null,
      sum: typed(fill(form, (k) => (values[k] < 0 ? `(${formatNumber(values[k])})` : formatNumber(values[k])))),
    });
  }
  return { outs, same, values, say: eq.say?.(values, find) || null };
}
