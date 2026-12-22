// An on/off setting: a label, a line saying what it does, and the switch.
import { useId } from 'react';
import { cn } from './cn';

/** @param {{ label: string, hint?: React.ReactNode, on: boolean|null, onChange: (on: boolean) => void, children?: React.ReactNode }} props `on` is null until the saved value is known: the switch waits. */
export function Switch({ label, hint, on, onChange, children }) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex items-start gap-3">
      <div className="flex-1 min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-textMain">{label}</label>
        {hint && <p id={hintId} className="text-sm text-muted2 mt-1">{hint}</p>}
        {children}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={on === true}
        aria-describedby={hint ? hintId : undefined}
        disabled={on === null}
        onClick={() => onChange(!on)}
        className="touch-target shrink-0 inline-flex items-center justify-center min-h-11 min-w-11 cursor-pointer disabled:opacity-50"
      >
        <span className={cn('relative inline-block h-6 w-11 rounded-full border border-border transition-colors', on ? 'bg-[var(--accent)]' : 'bg-surface3')}>
          <span className={cn('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
        </span>
      </button>
    </div>
  );
}
