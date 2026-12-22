// src/hooks/useConnectionNotice.js
//
// What the shell says about the connection, worked out in one place:
//   { state: 'Online' | 'Reconnecting…' | 'Offline', notice }
// `notice` is null while all is well (a green dot used to say so all day), and
// otherwise { label, short, tone, icon }, `short` for the sidebar's rail.
import { useEffect, useState } from 'react';
import { useNetworkStatus } from './useNetworkStatus';
import { useConnection } from './useConnection';
import { useStore } from '../store/useStore';
import { PRACTICE_BATCH_SIZE } from '../store/syncBatch';
import { Cloud, CloudOff, RefreshCw, TriangleAlert } from '../components/ui/icons';

// Every answer waits a moment before it saves. Only a wait past this is news,
// or the notice would blink through a whole practice set.
const STUCK_MS = 15_000;

/**
 * Answers and changes not yet uploaded. Answers practice holds on purpose
 * aren't waiting for anything while online. Offline they are, and so is a
 * group that should have gone or whose save is failing. A count, not the queues, so a write replaced by
 * a newer one doesn't re-render.
 */
export function usePendingCount(isOnline) {
  return useStore((s) => {
    const answers = s.syncQueue?.length || 0;
    const held = isOnline && s.practiceHold && s.syncStatus !== 'error' && answers < PRACTICE_BATCH_SIZE;
    return (held ? 0 : answers) + (s.pendingWrites?.length || 0);
  });
}

/** 'Online', 'Reconnecting…' (the device is online, the server isn't answering) or 'Offline'. */
export function useConnectionState() {
  const isOnline = useNetworkStatus();
  const { backendUp } = useConnection();
  if (isOnline) return 'Online';
  return !backendUp && navigator.onLine ? 'Reconnecting…' : 'Offline';
}

export default function useConnectionNotice() {
  const state = useConnectionState();
  const isOnline = state === 'Online';
  const pending = usePendingCount(isOnline);
  const refused = useStore((s) => s.deadLetters?.length || 0);

  const waiting = isOnline && pending > 0;
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setTimeout(() => setStuck(true), STUCK_MS);
    return () => { clearTimeout(t); setStuck(false); };
  }, [waiting]);

  let notice = null;
  if (state === 'Offline') notice = { label: pending ? `Offline · ${pending} waiting` : 'Offline', short: 'Offline', tone: 'amber', icon: CloudOff };
  else if (!isOnline) notice = { label: state, short: 'Connecting', tone: 'amber', icon: RefreshCw };
  else if (refused) notice = { label: `${refused} didn’t sync`, short: 'Not sent', tone: 'danger', icon: TriangleAlert };
  else if (waiting && stuck) notice = { label: `${pending} waiting to sync`, short: 'Waiting', tone: 'amber', icon: Cloud };
  return { state, notice };
}
