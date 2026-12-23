// How one learner's answers split across the board's subjects: a bar, and the figures.
import { splitOf } from './learnerGroups';

const PARTS = [
  { key: 'Mathematics', label: 'Math', fill: { background: 'var(--accent-signal)' } },
  { key: 'ESAS', label: 'ESAS', fill: { background: 'var(--accent)' } },
  { key: 'EE', label: 'EE', fill: { background: 'var(--color-reeAmber)' } },
];

export default function Balance({ learner }) {
  const split = splitOf(learner);
  if (!split) return <span className="text-xs text-muted2">No answers yet</span>;
  return (
    <span className="flex flex-col gap-1 min-w-0 w-full">
      <span aria-hidden="true" className="flex gap-px h-1.5 rounded-full overflow-hidden bg-surface2">
        {PARTS.map(({ key, fill }) => split[key] > 0 && <span key={key} style={{ ...fill, width: `${split[key]}%` }} />)}
      </span>
      <span className="text-xs text-muted2 tabular-nums whitespace-nowrap">{PARTS.map(({ key, label }) => `${label} ${split[key]}`).join(' · ')}</span>
    </span>
  );
}
