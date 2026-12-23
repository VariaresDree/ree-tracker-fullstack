// src/features/conversion/EquationTool.jsx
//
// The one screen behind every tool that is described as data (equations/): pick a
// formula, leave one value blank, and read the answer with its working. It opens
// on a finished example, and what's typed in each formula is kept while the tool
// is open.
import { useId, useState } from 'react';
import { categoryById } from '@ree/shared/units';
import { Button, Card, FormField, Grid, Input, SegmentedControl, Select } from '../../components/ui';
import { Calculator, Check, Copy } from '../../components/ui/icons';
import { evaluate, formatNumber } from './calc';
import EquationDrawing from './EquationDrawing';
import { EQUATION_TOOLS } from './equations/tools';
import { answer, findable, foundText, solveFor, startOf, switchSystem, unitAfter } from './equations/solve';

const SYSTEMS = [{ value: 'si', label: 'SI' }, { value: 'en', label: 'English' }];

/** A few choices side by side, more in a list. */
function Choice({ label, value, options, onChange, most = 3 }) {
  if (options.length <= most) {
    return (
      <div className="flex flex-col gap-1.5 min-w-0">
        <span aria-hidden="true" className="text-label">{label}</span>
        <SegmentedControl label={label} value={value} onChange={onChange} options={options} />
      </div>
    );
  }
  return (
    <FormField label={label}>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    </FormField>
  );
}

function UnitPicker({ v, unit, onChange }) {
  if (!v.cat) return null;
  return (
    <div className="w-32 shrink-0">
      <Select aria-label={`Unit for ${v.name}`} value={unit} onChange={(e) => onChange(e.target.value)}>
        {categoryById(v.cat).units.map((u) => <option key={u.id} value={u.id}>{u.id}</option>)}
      </Select>
    </div>
  );
}

function Value({ v, text, unit, onText, onUnit, onFocus, onLeave }) {
  const typed = evaluate(text);
  const [here, setHere] = useState(false);
  // Said once the box is left: 1/0 is on the way to 1/0.5.
  const error = !here && text.trim() && !typed.ok && !typed.incomplete ? typed.error : undefined;
  // Moving on to this value's own unit isn't leaving it.
  // Another window taking over blurs the box too, but it isn't done with.
  const leave = (e) => { if (e.currentTarget.contains(e.relatedTarget)) return; setHere(false); onLeave({ done: !!e.relatedTarget || document.hasFocus() }); };
  return (
    <div onBlur={leave} className="min-w-0">
      <FormField label={`${v.name}, ${v.sym}${!v.cat && unit ? ` (${unit})` : ''}`} error={error}>
        {(field) => (
          <div className="flex items-center gap-2 min-w-0">
            <Input {...field} className="min-w-0 flex-1" value={text} autoComplete="off" spellCheck={false} onFocus={() => { setHere(true); onFocus(); }} onChange={(e) => onText(e.target.value)} />
            <UnitPicker v={v} unit={unit} onChange={onUnit} />
          </div>
        )}
      </FormField>
    </div>
  );
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* the number is on screen to copy by hand */ }
  };
  const label = copied ? 'Copied' : 'Copy the answer';
  return (
    <Button size="icon" variant="ghost" className="shrink-0" aria-label={label} title={label} onClick={copy}>
      {copied ? <Check size={15} strokeWidth={1.75} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.75} aria-hidden="true" />}
    </Button>
  );
}

const shown = (o) => `${formatNumber(o.value, 6).replace('-', '−')}${unitAfter(o.unit)}`;

/**
 * `work`, `onWork`: what's been entered, kept by whoever holds the tool so that it's
 * still there after a look at the calculator. Without them it keeps its own.
 */
export default function EquationTool({ id, onCalculator, work, onWork }) {
  const equations = EQUATION_TOOLS[id];
  const [own, setOwn] = useState(null);
  const [lastFound, setLastFound] = useState(null);
  const [typing, setTyping] = useState(false);
  const workedId = useId();
  const kept = (onWork ? work : own) || { openId: equations[0].id, system: 'si', states: {} };
  const keep = (patch) => (onWork || setOwn)({ ...kept, ...patch });

  const eq = equations.find((e) => e.id === kept.openId);
  const system = eq.systems ? kept.system : 'si';
  const entered = kept.states[eq.id];
  // Untouched, it opens on that system's own example, in round numbers.
  const state = entered ? switchSystem(eq, entered, system) : startOf(eq, system);
  const set = (next) => keep({ states: { ...kept.states, [eq.id]: next } });
  const choices = findable(eq);
  const result = answer(eq, state);
  const [first] = result.outs || [];

  const enter = () => {
    setTyping(true);
    const found = foundText(eq, state);
    if (found !== null) setLastFound(found);
  };
  // An emptied box becomes the one to solve for once it's left: not while it's being
  // retyped, and not if another is empty too.
  const leave = (v, done) => {
    setTyping(false);
    if (!done) return;
    const blank = (k) => !state.text[k].trim();
    if (!blank(v.k) || !eq.forms?.[v.k] || lastFound === null) return;
    if (eq.vars.some((o) => o.k !== v.k && o.k !== state.find && blank(o.k))) return;
    set(solveFor(eq, state, v.k, lastFound));
  };

  return (
    <div className="flex flex-col gap-4 min-w-0">
      {equations.length > 1 && <Choice label="Which formula" value={eq.id} onChange={(next) => { keep({ openId: next }); setLastFound(null); }} options={equations.map((e) => ({ value: e.id, label: e.label }))} />}
      {choices.length > 1 && <Choice label="Find" most={5} value={state.find} onChange={(k) => set(solveFor(eq, state, k))} options={choices.map((v) => ({ value: v.k, label: choices.length > 5 ? `${v.name}, ${v.sym}` : v.sym }))} />}
      {eq.systems && <SegmentedControl label="Units" value={system} onChange={(next) => { keep({ system: next }); setLastFound(null); }} options={SYSTEMS} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
        {eq.vars.map((v) => (v.k === state.find ? (
          <div key={v.k} className="flex flex-col gap-1.5 min-w-0">
            <span className="text-label">{v.name}, {v.sym}</span>
            <span className="flex items-center min-h-11 rounded-[var(--radius-default)] border border-dashed border-border2 px-3 text-sm text-muted2">Solved below</span>
          </div>
        ) : (
          <Value
            key={v.k} v={v} text={state.text[v.k]} unit={state.units[v.k]}
            onText={(text) => set({ ...state, text: { ...state.text, [v.k]: text } })}
            onUnit={(unit) => set({ ...state, units: { ...state.units, [v.k]: unit } })}
            onFocus={enter}
            onLeave={({ done }) => leave(v, done)}
          />
        )))}
      </div>
      {choices.length > 1 && <p className="text-xs text-muted2">Empty any box and move on to solve for that one instead.</p>}

      {!result.outs && <p role="status" className="text-sm text-muted2">{result.waiting || (typing ? 'Keep going…' : result.problem)}</p>}
      {result.outs && state.find && (
        <Card variant="inset" padding="sm" className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <p role="status" className="flex-1 min-w-0 flex flex-col">
              <span className="text-eyebrow">{first.name}, {first.sym}</span>{' '}
              <span className="text-2xl font-semibold text-textMain tabular-nums [overflow-wrap:anywhere]">{shown(first)}</span>
            </p>
            {first.cat && <UnitPicker v={first} unit={first.unit} onChange={(unit) => set({ ...state, units: { ...state.units, [first.k]: unit } })} />}
            <CopyButton key={`${first.k}${first.value}`} text={formatNumber(first.value)} />
          </div>
        </Card>
      )}
      {result.outs && !state.find && (
        <Grid kind="tiles" gap="sm" as="dl" aria-live="polite">
          {result.outs.map((o) => (
            <Card key={o.k} variant="inset" padding="sm" className="min-w-0">
              <dt className="text-eyebrow">{o.name}</dt>
              <dd className="text-lg font-semibold text-textMain tabular-nums [overflow-wrap:anywhere]">{shown(o)}</dd>
              {o.cat && <dd className="mt-2"><UnitPicker v={o} unit={o.unit} onChange={(unit) => set({ ...state, units: { ...state.units, [o.k]: unit } })} /></dd>}
            </Card>
          ))}
        </Grid>
      )}
      {result.say && <p className="text-sm text-textMain">{result.say}</p>}
      {result.outs && <EquationDrawing tool={id} equation={eq.id} values={result.values} outs={result.outs} />}

      <section aria-labelledby={workedId} className="flex flex-col gap-2 min-w-0">
        <h3 id={workedId} className="text-sm font-semibold text-muted2">How it’s worked</h3>
        <p className="rounded-[var(--radius-default)] bg-surface2/60 px-3 py-2 text-sm text-textMain [overflow-wrap:anywhere]">{eq.formula}</p>
        {result.same?.length > 0 && (
          <div className="flex flex-col gap-1 px-3 text-sm text-muted2 tabular-nums">
            {result.same.map((line) => <p key={line} className="[overflow-wrap:anywhere]">{line}</p>)}
          </div>
        )}
        {result.outs?.map((o) => (
          <div key={o.k} className="flex items-center gap-2 min-w-0 rounded-[var(--radius-default)] bg-surface2/60 pl-3 pr-1 py-1">
            <div className="flex-1 min-w-0 py-1 text-sm">
              {o.symbols !== eq.formula && <p className="text-muted2 [overflow-wrap:anywhere]">{o.symbols}</p>}
              <p className="text-textMain tabular-nums [overflow-wrap:anywhere]">{o.working}</p>
              {o.change && <p className="text-textMain tabular-nums [overflow-wrap:anywhere]">{o.change}</p>}
            </div>
            {onCalculator && (
              <Button size="icon" variant="ghost" className="shrink-0" aria-label={`Open ${o.sym} in the calculator`} title="Open in the calculator" onClick={() => onCalculator(o.sum)}>
                <Calculator size={15} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        {eq.note && <p className="text-sm text-muted2">{eq.note}</p>}
      </section>
    </div>
  );
}
