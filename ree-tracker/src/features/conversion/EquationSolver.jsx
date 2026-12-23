// src/features/conversion/EquationSolver.jsx
//
// The calculator's Equations mode: quadratics, cubics, and two or three unknowns,
// with the numbers a hand solution would pass through.
import { useState } from 'react';
import { FormField, Input, Select } from '../../components/ui';
import { evaluate, formatNumber } from './calc';
import { formatComplex } from './calcModes';
import { solveLinear, solvePolynomial } from './solvers';

const UNKNOWNS = ['x', 'y', 'z'];
const system = (n, rows) => ({ rows, label: `${n} unknowns`, names: UNKNOWNS.slice(0, n) });
const KINDS = {
  quadratic: { label: 'Quadratic, ax² + bx + c = 0', powers: ['x²', 'x', 'Number'], start: ['1', '-5', '6'] },
  cubic: { label: 'Cubic, ax³ + bx² + cx + d = 0', powers: ['x³', 'x²', 'x', 'Number'], start: ['1', '-6', '11', '-6'] },
  two: system(2, [['2', '1', '5'], ['1', '-1', '1']]),
  three: system(3, [['1', '1', '1', '6'], ['0', '2', '5', '-4'], ['2', '5', '-1', '27']]),
};
const f = (n) => formatNumber(n, 8).replace('-', '−');
const sub = (i) => '₀₁₂₃'[i];
const read = (text) => { const r = evaluate(text); return r.ok ? r.value : null; };

const Line = ({ children }) => <p className="rounded-[var(--radius-default)] bg-surface2/60 px-3 py-2 text-sm text-textMain tabular-nums [overflow-wrap:anywhere]">{children}</p>;

function Box({ label, value, onChange }) {
  const typed = evaluate(value);
  const [here, setHere] = useState(false);
  // Said once the box is left: 1/0 is on the way to 1/0.5.
  return (
    <FormField label={label} error={!here && value.trim() && !typed.ok && !typed.incomplete ? typed.error : undefined}>
      <Input value={value} autoComplete="off" spellCheck={false} onFocus={() => setHere(true)} onBlur={() => setHere(false)} onChange={(e) => onChange(e.target.value)} />
    </FormField>
  );
}

function Answers({ lines, problem }) {
  return (
    <div role="status" className="flex flex-col gap-1 rounded-[var(--radius-lg)] border border-border2 bg-surface2/40 p-3 min-w-0">
      {problem ? <p className="text-sm text-muted2">{problem}</p> : lines.map((l, i) => <p key={`${i}${l}`} className="text-xl font-semibold text-textMain tabular-nums [overflow-wrap:anywhere]">{l}</p>)}
    </div>
  );
}

const NATURE = (disc) => (disc > 0 ? 'above zero: two different real roots' : disc === 0 ? 'zero: one root, twice' : 'below zero: a pair of complex roots');

function Polynomial({ kind, values, onChange }) {
  const numbers = values.map(read);
  const ready = numbers.every((n) => n !== null);
  const solved = ready ? solvePolynomial(numbers) : null;
  const [, b, c] = numbers;
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 min-w-0">
        {kind.powers.map((p, i) => <Box key={p} label={p} value={values[i]} onChange={(v) => onChange(values.map((old, j) => (j === i ? v : old)))} />)}
      </div>
      <Answers
        problem={ready ? solved.problem : 'Fill in every box. Use 0 for a term that isn’t there.'}
        lines={(solved?.roots || []).map((r, i, all) => `x${all.length > 1 ? sub(i + 1) : ''} = ${r.im === 0 ? f(r.re) : formatComplex(r).rect}`)}
      />
      {solved?.degree === 2 && numbers.length === 3 && (
        <>
          <Line>x = (−b ± √(b² − 4ac)) ÷ 2a</Line>
          <Line>b² − 4ac = {f(solved.disc)}, {NATURE(solved.disc)}</Line>
          <Line>The roots add up to −b ÷ a = {f(-b / numbers[0] || 0)}, and multiply to c ÷ a = {f(c / numbers[0])}</Line>
        </>
      )}
    </>
  );
}

function Linear({ kind, values, onChange }) {
  const numbers = values.map((row) => row.map(read));
  const ready = numbers.flat().every((n) => n !== null);
  const solved = ready ? solveLinear(numbers) : null;
  const columns = [...kind.names, '='];
  const nameOf = (r, i) => `Equation ${r + 1}, ${i === kind.names.length ? 'adds up to' : kind.names[i]}`;
  const [here, setHere] = useState(null);
  // The first box that can't be read, once it's left.
  const wrong = values.flatMap((row, r) => row.map((text, i) => ({ name: nameOf(r, i), text, ...evaluate(text) }))).find((v) => v.text.trim() && !v.ok && !v.incomplete && v.name !== here);
  return (
    <>
      {values.map((row, r) => (
        <fieldset key={r} className="flex flex-col gap-1.5 min-w-0">
          <legend className="text-sm text-muted2 mb-1.5">Equation {r + 1}</legend>
          <div className="grid gap-2 min-w-0" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
            {columns.map((name, i) => (
              <label key={name} className="flex flex-col gap-1 min-w-0">
                <span className="text-xs text-muted2" aria-hidden="true">{name}</span>
                <Input aria-label={nameOf(r, i)} aria-invalid={wrong?.name === nameOf(r, i) || undefined} onFocus={() => setHere(nameOf(r, i))} onBlur={() => setHere(null)} className="px-2" value={row[i]} autoComplete="off" spellCheck={false} onChange={(e) => onChange(values.map((old, j) => (j === r ? old.map((v, k) => (k === i ? e.target.value : v)) : old)))} />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Answers problem={wrong ? `${wrong.name}: ${wrong.error}` : ready ? solved.problem : 'Fill in every box. Use 0 for an unknown that isn’t there.'} lines={(solved?.x || []).map((v, i) => `${kind.names[i]} = ${f(v)}`)} />
      {solved?.x && (
        <>
          <Line>By determinants (Cramer’s rule): D = {f(solved.D)}</Line>
          {solved.each.map((d, i) => <Line key={kind.names[i]}>{kind.names[i]} = D<sub>{kind.names[i]}</sub> ÷ D = {f(d)} ÷ {solved.D < 0 ? `(${f(solved.D)})` : f(solved.D)} = {f(solved.x[i])}</Line>)}
        </>
      )}
    </>
  );
}

export default function EquationSolver() {
  const [id, setId] = useState('quadratic');
  const [typed, setTyped] = useState({});
  const kind = KINDS[id];
  const values = typed[id] || kind.rows || kind.start;
  const View = kind.rows ? Linear : Polynomial;
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <FormField label="Solve">
        <Select value={id} onChange={(e) => setId(e.target.value)}>
          {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
      </FormField>
      <View kind={kind} values={values} onChange={(next) => setTyped((all) => ({ ...all, [id]: next }))} />
    </div>
  );
}
