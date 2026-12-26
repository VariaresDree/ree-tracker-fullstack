// src/features/lessons/figures/MovingFigure.jsx
//
// A lesson drawing you can move (2026-12-26). Any kit figure takes a `move`:
//
//   move: {
//     controls: [{ id, label, min, max, step, start, unit?, show?: (value) => text }],
//     at: (values, figure) => what changes in the drawing, laid over the figure as written,
//     read: (values) => [[label, text], …],        // worked out as you move, at most four
//     tasks: [{ ask, done: (values) => boolean, why }],
//   }
//
// It opens on `start`, the lesson's own numbers, so the text around it holds. A drawing
// that moves by itself (a circuit's `flow`) can be paused, and stays still for anyone who
// asks for less motion. movingFigures.test.js sweeps every slider of every lesson.
import { useId, useState } from 'react';
import { Button } from '../../../components/ui';
import { CheckCircle2, Pause, Play, RotateCcw } from '../../../components/ui/icons';
import { prefersReducedMotion } from '../../../motion/presets';
import { settle, startOf, withUnit } from './moving';
import '../../conversion/prefixSlider.css';

function Slider({ control, value, onChange }) {
  const id = useId();
  const { label, min, max, step } = control;
  const text = withUnit(control, value);
  return (
    <div className="flex flex-col min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-textMain">{label}</label>
        <span aria-hidden="true" className="shrink-0 text-sm font-semibold tabular-nums text-[var(--accent-text)]">{text}</span>
      </div>
      <input
        id={id}
        type="range"
        className="prefix-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        style={{ '--prefix-fill': `${((value - min) / (max - min)) * 100}%` }}
        onChange={(e) => onChange(settle(control, Number(e.target.value)))}
      />
    </div>
  );
}

function TryThis({ tasks, values }) {
  const [at, setAt] = useState(0);
  const [solved, setSolved] = useState(-1); // the last one reached; it stays reached as the sliders move on
  const task = tasks[at];
  if (solved < at && task?.done(values)) setSolved(at);
  if (!task) {
    return (
      <p className="flex items-center gap-2 text-sm text-textMain">
        <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 text-[var(--accent-success)]" />
        {tasks.length === 1 ? 'You found it.' : `You found all ${tasks.length}.`} Keep moving it if you like.
      </p>
    );
  }
  const found = solved >= at;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-eyebrow">Try this{tasks.length > 1 && <span className="normal-case tracking-normal"> · {at + 1} of {tasks.length}</span>}</p>
      <p className="text-sm font-medium text-textMain">{task.ask}</p>
      <div role="status" className="empty:hidden flex flex-wrap items-center gap-x-3 gap-y-2">
        {found && (
          <>
            <p className="flex-1 basis-56 flex items-start gap-2 text-sm text-textMain">
              <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 mt-0.5 text-[var(--accent-success)]" />
              <span><span className="font-semibold">Found it.</span> {task.why}</span>
            </p>
            <Button size="sm" variant="secondary" onClick={() => setAt(at + 1)}>{at + 1 < tasks.length ? 'Next' : 'Done'}</Button>
          </>
        )}
      </div>
    </div>
  );
}

/** @param {{ Drawing: React.ComponentType, spec: object, move: object }} props */
export default function MovingFigure({ Drawing, spec, move }) {
  const start = startOf(move);
  const [values, setValues] = useState(start);
  const [still, setStill] = useState(prefersReducedMotion);
  const moved = move.controls.some((c) => values[c.id] !== start[c.id]);
  const now = { ...spec, ...move.at(values, spec) };
  const read = move.read?.(values) || [];
  const flows = now.flow?.some(([, amps]) => amps !== 0) || false;
  // The words written for the lesson's numbers stop being true once it's moved.
  const alt = moved
    ? `${move.controls.map((c) => `${c.label} ${withUnit(c, values[c.id])}`).join(', ')}. ${read.map(([l, t]) => `${l}: ${t}`).join('. ')}`
    : spec.alt;
  return (
    <div data-moved={moved || undefined} className="flex flex-col gap-3 w-full">
      <div className="flex justify-center"><Drawing {...now} alt={alt} still={still} room={7} /></div>
      {read.length > 0 && (
        <dl className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-center">
          {read.map(([label, text]) => (
            <div key={label} className="flex flex-col">
              <dt className="text-xs text-muted2">{label}</dt>
              <dd className="text-sm font-semibold text-textMain tabular-nums">{text}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="@container">
        <div className={`grid gap-x-6 ${move.controls.length > 1 ? '@md:grid-cols-2' : ''}`}>
          {move.controls.map((c) => <Slider key={c.id} control={c} value={values[c.id]} onChange={(v) => setValues((was) => ({ ...was, [c.id]: v }))} />)}
        </div>
      </div>
      {(moved || flows) && (
        <div className="flex flex-wrap gap-2">
          {moved && <Button size="sm" variant="ghost" onClick={() => setValues(start)}><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> Reset</Button>}
          {flows && (
            <Button size="sm" variant="ghost" onClick={() => setStill((s) => !s)}>
              {still ? <Play size={14} strokeWidth={1.75} aria-hidden="true" /> : <Pause size={14} strokeWidth={1.75} aria-hidden="true" />}
              {still ? 'Play the current' : 'Pause the current'}
            </Button>
          )}
        </div>
      )}
      {move.tasks?.length > 0 && (
        <div className="rounded-[var(--radius-default)] border px-3 py-2.5 text-left" style={{ background: 'color-mix(in srgb, var(--accent) 6%, transparent)', borderColor: 'color-mix(in srgb, var(--accent) 30%, transparent)' }}>
          <TryThis tasks={move.tasks} values={values} />
        </div>
      )}
    </div>
  );
}
