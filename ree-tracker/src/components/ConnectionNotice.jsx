// src/components/ConnectionNotice.jsx
//
// The shell's word on the connection (hooks/useConnectionNotice): nothing
// while all is well, otherwise an icon and words that open Account › Offline &
// sync, where the details and the sync issues are. A screen reader hears the
// connection as it changes either way.
//
// Always mounted in the shell, so it also keeps the saved questions fresh.
import { Link } from 'react-router-dom';
import { useOfflinePack } from '../hooks/useOfflinePack';
import { Badge, cn } from './ui';

export default function ConnectionNotice({ status, rail = false, className }) {
  useOfflinePack();
  const { state, notice } = status;
  const Icon = notice?.icon;
  return (
    <>
      <span className="sr-only" role="status">{state}</span>
      {notice && (
        <Link
          to="/account#offline"
          title={rail ? notice.label : undefined}
          className={cn('touch-target inline-flex items-center justify-center min-w-0', className)}
        >
          {rail ? (
            <span className="flex flex-col items-center gap-1 text-micro font-medium text-textMain">
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" className={notice.tone === 'danger' ? 'text-danger' : 'text-reeAmber-text'} />
              <span aria-hidden="true">{notice.short}</span>
              <span className="sr-only">{notice.label}</span>
            </span>
          ) : (
            <Badge tone={notice.tone} className="max-w-full">
              <Icon size={14} strokeWidth={2} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{notice.label}</span>
            </Badge>
          )}
          <span className="sr-only">. Open offline and sync settings</span>
        </Link>
      )}
    </>
  );
}
