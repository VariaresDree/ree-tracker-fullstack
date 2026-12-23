// src/features/rankings/usePresenceHeartbeat.js
//
// Tells the server this learner is here: every 60 s, only while signed in, the
// tab is visible and the device is online. It stops on hide or offline.
//
// No beat on mount. apiRequest drops the boot dashboard seed on every
// non-GET (services/dbQueries.js), and AuthProvider relies on that seed for
// the first Today paint; the boot GETs already stamp presence on the server
// (the auth middleware's noteSeen). It beats at once only when the learner
// comes back: the tab shown again, or the device back online, after a spell
// hidden or offline. Mounted once, in the authed shell (layouts/MainLayout.jsx),
// so it runs on every page, not only the Leaderboard.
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
    // Hidden or offline since the last beat (or since mount): the next show or
    // reconnect beats at once.
    let away = !canBeat();
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
    const start = () => {
      if (timer) return;
      timer = setInterval(() => { if (canBeat()) sendHeartbeat(); }, HEARTBEAT_MS);
    };
    const sync = () => {
      if (!canBeat()) { stop(); away = true; return; }
      if (away) { away = false; sendHeartbeat(); }
      start();
    };

    if (canBeat()) start();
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
