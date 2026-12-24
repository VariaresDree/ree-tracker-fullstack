// Admin › Learners › a learner's card: the badges only a reviewer gives, given or taken back.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../../services/dbQueries';
import { Button, Skeleton } from '../../../components/ui';
import BadgeArt from '../../achievements/BadgeArt';

export default function GiveBadges({ uid }) {
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(null);
  const base = `/api/people/${encodeURIComponent(uid)}/badges`;

  useEffect(() => {
    let live = true;
    apiRequest(base).then((r) => { if (live) setItems(r.items); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [base]);

  const change = async ({ id, name, held }) => {
    setBusy(id);
    try {
      if (held) await apiRequest(`${base}/${id}`, 'DELETE');
      else await apiRequest(base, 'POST', { badge: id });
      setItems((list) => list.map((b) => (b.id === id ? { ...b, held: !held } : b)));
      toast.success(held ? `${name} taken back.` : `${name} given.`);
    } catch {
      toast.error('Couldn’t save that. Try again.');
    }
    setBusy(null);
  };

  return (
    <section aria-labelledby="give-badges" className="flex flex-col gap-3 pt-4 border-t border-border">
      <h3 id="give-badges" className="text-sm font-semibold text-textMain">Give a badge</h3>
      {failed && <p className="text-sm text-muted2">Couldn’t load the badges. Open this again to retry.</p>}
      {!items && !failed && <div role="status"><span className="sr-only">Loading the badges…</span><Skeleton className="h-24" /></div>}
      {items && (
        <ul className="flex flex-col gap-3">
          {items.map((b) => (
            <li key={b.id} className="flex items-center gap-3">
              <BadgeArt badge={{ id: b.id, level: b.held ? 1 : 0 }} className="size-12" />
              <p className="flex-1 min-w-0 text-sm text-textMain">{b.name}<span className="block text-xs text-muted2">{b.about.replace('From your reviewer, for', 'For')}</span></p>
              <Button size="sm" variant={b.held ? 'ghost' : 'secondary'} aria-label={`${b.held ? 'Take back' : 'Give'} ${b.name}`} loading={busy === b.id} disabled={busy !== null} onClick={() => change(b)}>{b.held ? 'Take back' : 'Give'}</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
