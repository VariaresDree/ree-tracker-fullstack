import { Badge } from '../../components/ui';
import { ChevronDown } from '../../components/ui/icons';
import { cn } from '../../components/ui/cn';

// A module card's heading, shared by Exams › Assigned and Admin › Assigned
// exams. In a long list (folded cards) the name is a real button that opens
// and closes the card's sets (aria-expanded, aria-controls); otherwise a plain
// heading. `subject` names the subject when a search spans every subject.
// `children` sit at the right: the card's counts and actions.
export default function ModuleHeading({ id, name, subject, foldable, open, onToggle, controls, children }) {
  const label = (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <span className="break-words">{name}</span>
      {subject && <Badge tone="neutral">{subject}</Badge>}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h3 id={id} className="min-w-0 text-base font-semibold text-textMain">
        {foldable ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={controls}
            className="-my-2 flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] py-2 text-left cursor-pointer hover:text-[var(--accent-text)]"
          >
            <ChevronDown
              size={18}
              strokeWidth={1.75}
              aria-hidden="true"
              className={cn('shrink-0 text-muted transition-[rotate] duration-200 motion-reduce:transition-none', !open && '-rotate-90')}
            />
            {label}
          </button>
        ) : label}
      </h3>
      {children}
    </div>
  );
}
