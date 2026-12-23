// src/features/conversion/NumberBases.jsx
//
// The calculator's Base-N mode: one whole number in binary, octal, decimal and hex
// at once, and how it's changed by hand.
import { useState } from 'react';
import { Card, FormField, Grid, Input, SegmentedControl } from '../../components/ui';
import { BASES, baseWorking, toBases } from './calcModes';

const options = BASES.map((b) => ({ value: String(b.base), label: b.label }));
const nameOf = (base) => BASES.find((b) => b.base === base).label.toLowerCase();
const LONG = 16; // digits by hand past this teach nothing

export default function NumberBases() {
  const [from, setFrom] = useState(2);
  const [to, setTo] = useState(10);
  const [text, setText] = useState('');
  const read = toBases(text, from);
  const working = read.ok && read.values[2].length <= LONG ? baseWorking(text, from, to) : [];
  const change = (next) => {
    const base = Number(next);
    // The same number, in the base now being typed in.
    if (read.ok) setText(read.values[base]);
    setFrom(base);
    if (base === to) setTo(base === 10 ? 2 : 10);
  };
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <SegmentedControl label="It’s written in" value={String(from)} onChange={change} options={options} />
      <FormField label="Number" error={!read.ok && !read.incomplete ? read.error : undefined}>
        <Input value={text} autoComplete="off" autoCapitalize="characters" spellCheck={false} inputMode={from === 16 ? 'text' : 'numeric'} placeholder={from === 16 ? '2F' : '1011'} onChange={(e) => setText(e.target.value)} />
      </FormField>
      <Grid kind="tiles" gap="sm" as="dl" aria-live="polite">
        {BASES.map((b) => (
          <Card key={b.base} variant="inset" padding="sm" className="min-w-0">
            <dt className="text-eyebrow">{b.label}</dt>
            <dd className="text-lg font-semibold text-textMain tabular-nums [overflow-wrap:anywhere]">{read.ok ? read.values[b.base].replace('-', '−') : '—'}</dd>
          </Card>
        ))}
      </Grid>
      {read.ok && working.length === 0 && <p className="text-sm text-muted2">The method by hand is shown for numbers up to {LONG} binary digits.</p>}
      {working.length > 0 && (
        <section aria-labelledby="base-working" className="flex flex-col gap-2 min-w-0">
          <h3 id="base-working" className="text-sm font-semibold text-muted2">By hand, {nameOf(from)} to {nameOf(to)}</h3>
          <SegmentedControl label="Work it into" size="sm" value={String(to)} onChange={(v) => setTo(Number(v))} options={options.filter((o) => Number(o.value) !== from)} />
          {working.map((l, i) => <p key={`${i}${l}`} className="rounded-[var(--radius-default)] bg-surface2/60 px-3 py-2 text-sm text-textMain tabular-nums [overflow-wrap:anywhere]">{l}</p>)}
        </section>
      )}
    </div>
  );
}
