// src/features/rankings/usePresenceHeartbeat.js
//
// Tells the server this learner is here: once now, then every 60 s, only while
// signed in, the tab is visible and the device is online. It stops on hide or
// offline and starts again on show. Mounted once, in the authed shell
// (layouts/MainLayout.jsx), so it runs on every page, not only Rankings.
import { useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { sendHeartbeat } from './rankingsApi';

export const HEARTBEAT_MS = 60_000;

export default function usePresenceHeartbeat() {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || null;

  useEffect(() => {
    if (!uid) return undefined;
    let timer = null;
    const canBeat = () => document.visibilityState === 'visible' && navigator.onLine !== false;
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
    const start = () => {
      if (timer || !canBeat()) return;
      sendHeartbeat();
      timer = setInterval(() => { if (canBeat()) sendHeartbeat(); }, HEARTBEAT_MS);
    };
    const sync = () => (canBeat() ? start() : stop());

    start();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, [uid]);
}
