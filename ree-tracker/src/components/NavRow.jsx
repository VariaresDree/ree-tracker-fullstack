// src/components/NavRow.jsx
//
// A row that opens a page: an icon, its name, a line that says something about it, and
// how many things wait there. Settings' list and Admin's front page.
import { Link } from 'react-router-dom';
import { Badge } from './ui';
import { ChevronRight } from './ui/icons';

const ROW = 'group flex items-center gap-3 min-h-14 px-3 py-2 rounded-[var(--radius-default)] border border-transparent text-left transition-colors hover:bg-surface2 aria-[current]:bg-surface2 aria-[current]:border-border';

/** `beside`: the page opens next to the list, so no arrow. `waiting`: { n, what }. */
export default function NavRow({ icon: Icon, label, detail, beside = false, waiting = null, iconTone, ...link }) {
  return (
    <Link className={ROW} {...link}>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted2 group-aria-[current]:text-[var(--accent-text)]" style={iconTone ? { color: iconTone } : undefined} />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-textMain">{label}</span>{' '}
        <span className="block text-xs text-muted2 [overflow-wrap:anywhere]">{detail}</span>
      </span>
      {waiting?.n > 0 && <>{' '}<Badge tone="amber" className="shrink-0">{waiting.n.toLocaleString()}{' '}<span className="sr-only">{waiting.what}</span></Badge></>}
      {!beside && <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted" />}
    </Link>
  );
}
