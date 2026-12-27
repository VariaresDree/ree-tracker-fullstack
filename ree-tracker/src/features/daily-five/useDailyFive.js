// How today's five stands: read when shown, on coming back to the app, and on a new day.
import { useCallback, useEffect, useState } from 'react';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useReconnectKey } from '../../hooks/useConnection';
import { todayManila } from '../../utils/manilaDate';
import { getFive } from './dailyFive';

/** { five (undefined while loading, null when there is none), loading, error, reload } */
export function useDailyFive() {
  const isOnline = useNetworkStatus();
  const reconnect = useReconnectKey();
  const day = todayManila();
  const [five, setFive] = useState(undefined);
  const [error, setError] = useState(null);
  const reload = useCallback(() => getFive().then((r) => { setFive(r?.five ?? null); setError(null); }, setError), []);

  useEffect(() => { if (isOnline) reload(); }, [isOnline, reconnect, day, reload]);
  useEffect(() => {
    const look = () => { if (isOnline && document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [isOnline, reload]);

  return { five, loading: isOnline && five === undefined && !error, error, reload };
}
