import { Link } from 'react-router-dom';
import { ArrowRight } from './icons';
import { IconChip } from './IconChip';

// A row that is one thing to do, in a list with `divide-y divide-border`: an icon, what it
// is, and a light text action, so the screen's one filled button stays the one. The whole
// row takes the tap. On a phone the action shows as its arrow: a button beside the text
// left it a strip a few words wide. (Today's Also today, Progress › Weak spots.)
//   to/state or onClick   what it does
//   cta                   the action's word; `label` says which one, for a screen reader
//   children              in place of title and detail
const ACTION = 'shrink-0 inline-flex items-center gap-1 pointer-coarse:min-h-11 text-sm font-medium text-[var(--accent-text)] group-hover:underline underline-offset-2 cursor-pointer after:absolute after:inset-0';

export function ActionRow({ icon, tone = 'muted', title, detail, children, cta, label, to, state, onClick }) {
  const action = <><span className="max-sm:sr-only">{cta}</span> <ArrowRight size={16} strokeWidth={2} aria-hidden="true" /></>;
  return (
    <li className="group relative py-3 first:pt-0 last:pb-0 flex items-center gap-3">
      {icon && <IconChip icon={icon} size="sm" tone={tone} />}
      <div className="min-w-0 flex-1">
        {children ?? (
          <>
            <p className="text-sm font-medium text-textMain [overflow-wrap:anywhere]">{title}</p>
            <p className="text-xs text-muted2 tabular-nums">{detail}</p>
          </>
        )}
      </div>
      {to
        ? <Link to={to} state={state} aria-label={label} className={ACTION}>{action}</Link>
        : <button type="button" onClick={onClick} aria-label={label} className={ACTION}>{action}</button>}
    </li>
  );
}

export default ActionRow;
