// src/features/account/PrivacySettings.jsx
//
// Account › Privacy: whether others see you as online: the dot and the "Active
// today" label in Rankings, and its Today list (being on it says you studied
// today). You still appear in This week and Overall.
// The saved value comes from the profile (GET /api/user/profile replies
// { success, user: { showPresence, ... } }; on unless it is false) and is
// written with PUT /api/user/settings. Online only: offline it says so and the
// switch stays where it was. If the profile can't be read, the switch stays
// disabled and a line says why.
import { useEffect, useId, useState } from 'react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/dbQueries';
import { cn } from '../../components/ui/cn';

export default function PrivacySettings() {
  const id = useId();
  const hintId = `${id}-hint`;
  // null until the profile arrives, so the switch never flashes the wrong way.
  const [on, setOn] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    apiRequest('/api/user/profile')
      .then((p) => { if (live) setOn(p?.user?.showPresence !== false); })
      .catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
  }, []);

  const toggle = async () => {
    if (on === null || busy) return;
    const next = !on;
    setOn(next);
    setBusy(true);
    try {
      await apiRequest('/api/user/settings', 'PUT', { showPresence: next });
    } catch (err) {
      setOn(!next);
      toast.error(err?.message === '[OFFLINE]' ? 'Reconnect to change this.' : 'Couldn’t save that. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-start gap-3">
      <div className="flex-1 min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-textMain">Show when I’m online</label>
        <p id={hintId} className="text-sm text-muted2 mt-1">Others see a green dot when you’re online, and ‘Active today’ after you study. When it’s off, you’re also left out of the Today ranking others see; you still appear in This week and Overall.</p>
        {loadFailed && <p role="status" className="text-sm text-danger mt-1">Couldn’t load this setting. Try again later.</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={on === true}
        aria-describedby={hintId}
        disabled={on === null}
        onClick={toggle}
        className="touch-target shrink-0 inline-flex items-center justify-center min-h-11 min-w-11 disabled:opacity-50"
      >
        <span className={cn('relative inline-block h-6 w-11 rounded-full border border-border transition-colors', on ? 'bg-[var(--accent)]' : 'bg-surface3')}>
          <span className={cn('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
        </span>
      </button>
    </div>
  );
}
