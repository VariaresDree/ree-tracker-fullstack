// src/features/account/PrivacySettings.jsx
//
// Settings › Alerts and privacy: whether others see you as "Online" and "Active
// today" on the Leaderboard, and its Today list (being on it says you studied
// today). You still appear in This week and Overall.
// The saved value comes from the profile (GET /api/user/profile replies
// { success, user: { showPresence, ... } }; on unless it is false) and is
// written with PUT /api/user/settings. Online only: offline it says so and the
// switch stays where it was. If the profile can't be read, the switch stays
// disabled and a line says why.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/dbQueries';
import { useReconnectKey } from '../../hooks/useConnection';
import { Switch } from '../../components/ui';

export default function PrivacySettings() {
  // null until the profile arrives, so the switch never flashes the wrong way.
  const [on, setOn] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  // Asked again on reconnecting, until it has come.
  const reconnect = useReconnectKey();
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return undefined;
    let live = true;
    apiRequest('/api/user/profile')
      .then((p) => { if (live) { loaded.current = true; setLoadFailed(false); setOn(p?.user?.showPresence !== false); } })
      .catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
  }, [reconnect]);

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
    <Switch
      label="Show when I’m online"
      hint="Others see ‘Online’ beside your name when you are, and ‘Active today’ after you study. When it’s off, you’re also left out of the Today leaderboard others see; you still appear in This week and Overall."
      on={on}
      onChange={toggle}
    >
      {loadFailed && <p role="status" className="text-sm text-danger mt-1">Couldn’t load this setting. Try again later.</p>}
    </Switch>
  );
}
