// src/features/conversion/ConvertDrill.jsx
//
// Ten quick conversions, answered in place. For speed and feel only: it isn't
// practice on the bank, so nothing counts toward progress or the target.
import { useEffect, useRef, useState } from 'react';
import { Button, FormField, Select } from '../../components/ui';
import { Check, X } from '../../components/ui/icons';
import { GROUPS, makeRound, nameUnits, sayConversion } from './drill';

const ask = (q) => `${q.value} ${q.from} is how many ${q.to}?`;

export default function ConvertDrill() {
  const [group, setGroup] = useState('all');
  const [round, setRound] = useState(null);
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState([]);
  const nextRef = useRef(null);
  const headRef = useRef(null);
  const start = () => { setRound(makeRound(group)); setAt(0); setPicks([]); };
  const picked = picks[at];

  // The keyboard goes to Next once answered, and to each new question.
  useEffect(() => { if (picked !== undefined) nextRef.current?.focus({ preventScroll: true }); }, [picked]);
  useEffect(() => { if (round) headRef.current?.focus({ preventScroll: true }); }, [round, at]);

  if (!round) {
    return (
      <div className="flex flex-col gap-4 max-w-md min-w-0">
        <p className="text-sm text-muted2">Ten quick conversions, with the multiplier after each. It’s for speed: it doesn’t count toward your progress or your daily target.</p>
        <FormField label="Quiz me on">
          <Select value={group} onChange={(e) => setGroup(e.target.value)}>{GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</Select>
        </FormField>
        <Button className="self-start" onClick={start}>Start</Button>
      </div>
    );
  }

  if (at >= round.length) {
    const missed = round.filter((q, i) => picks[i] !== q.answer);
    return (
      <div className="flex flex-col gap-4 max-w-md min-w-0">
        <h3 ref={headRef} tabIndex={-1} className="text-h3 text-textMain outline-hidden">{round.length - missed.length} of {round.length} right</h3>
        {missed.length > 0 && (
          <div className="flex flex-col gap-2 min-w-0">
            <p className="text-sm text-muted2">Worth another look</p>
            <ul className="flex flex-col gap-2 min-w-0">
              {missed.map((q) => (
                <li key={ask(q)} className="rounded-[var(--radius-default)] bg-surface2/60 px-3 py-2 text-sm tabular-nums [overflow-wrap:anywhere]">
                  <span className="block text-textMain">{q.value} {q.from} = {q.answer} {q.to}</span>
                  <span className="block text-muted2">{sayConversion(q)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={start}>Go again</Button>
          <Button variant="secondary" onClick={() => setRound(null)}>Change what’s asked</Button>
        </div>
      </div>
    );
  }

  const q = round[at];
  const done = picked !== undefined;
  const toneOf = (c) => (!done ? undefined : c === q.answer ? 'success' : c === picked ? 'danger' : undefined);
  return (
    <div className="flex flex-col gap-4 max-w-md min-w-0">
      <p className="text-sm text-muted2 tabular-nums">{at + 1} of {round.length}</p>
      <h3 ref={headRef} tabIndex={-1} className="text-xl font-semibold text-textMain outline-hidden [overflow-wrap:anywhere]">{ask(q)}</h3>
      <p className="text-sm text-muted2 -mt-3">{nameUnits(q)}</p>
      <div role="group" aria-label="Choices" className="grid grid-cols-2 gap-2 min-w-0">
        {q.choices.map((c) => (
          <Button key={c} variant="secondary" tone={toneOf(c)} disabled={done} className="min-h-14 min-w-0 tabular-nums disabled:opacity-100" onClick={() => setPicks((all) => [...all, c])}>
            {done && c === q.answer && <Check size={16} strokeWidth={2} aria-hidden="true" />}
            {done && c === picked && c !== q.answer && <X size={16} strokeWidth={2} aria-hidden="true" />}
            <span className="min-w-0 [overflow-wrap:anywhere]">{c} {q.to}</span>
          </Button>
        ))}
      </div>
      <div role="status" className="min-h-12 text-sm">
        {done && (
          <>
            <p className="font-semibold text-textMain">{picked === q.answer ? 'Right.' : `It’s ${q.answer} ${q.to}.`}</p>
            <p className="text-muted2 tabular-nums [overflow-wrap:anywhere]">{sayConversion(q)}</p>
          </>
        )}
      </div>
      {done && <Button ref={nextRef} className="self-start" onClick={() => setAt((n) => n + 1)}>{at + 1 === round.length ? 'See the score' : 'Next'}</Button>}
    </div>
  );
}
