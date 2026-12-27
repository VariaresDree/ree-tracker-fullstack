// Battle nights on screen: read once, then carried on by the server's clock,
// and read again when something can have changed (back online, back to the app,
// and every 20 seconds from a night's start until it is over).
import { useCallback, useEffect, useState } from 'react';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useReconnectKey } from '../../hooks/useConnection';
import { getNight, listNights } from './nightsApi';

const HOUR = 3_600_000;
const POLL_MS = 20_000;

/** `id`: one night, or null for all. { nights (null while loading), loading, now, error, reload, put } */
function useNightData(id) {
  const isOnline = useNetworkStatus();
  const reconnect = useReconnectKey();
  const [nights, setNights] = useState(null);
  const [error, setError] = useState(null);
  const [skew, setSkew] = useState(0); // this device's clock against the server's
  const [clock, setClock] = useState(() => Date.now());
  const now = clock - skew;

  const take = useCallback(({ items, night, serverNow }) => {
    setSkew(Date.now() - serverNow);
    setClock(Date.now());
    setNights(items || [night]);
    setError(null);
  }, []);
  const reload = useCallback(() => (id ? getNight(id) : listNights()).then(take, setError), [id, take]);
  /** An answer about one night (a sign-up, a change) in place of the one shown. */
  const put = useCallback(({ night, serverNow }) => {
    setSkew(Date.now() - serverNow);
    setNights((all) => (all || []).map((n) => (n.id === night.id ? night : n)));
  }, []);

  useEffect(() => { if (isOnline) reload(); }, [isOnline, reconnect, reload]);

  const started = (nights || []).some((n) => n.phase !== 'over' && now >= Date.parse(n.startsAt));
  useEffect(() => {
    if (!isOnline) return undefined;
    const look = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', look);
    if (started) look();
    const poll = started ? setInterval(look, POLL_MS) : null;
    return () => { document.removeEventListener('visibilitychange', look); clearInterval(poll); };
  }, [isOnline, started, reload]);

  // By the second in the last hour, else by the half minute.
  const near = (nights || []).some((n) => n.phase !== 'over' && Date.parse(n.startsAt) - now < HOUR);
  useEffect(() => {
    if (!nights?.length) return undefined;
    const t = setInterval(() => setClock(Date.now()), near ? 1000 : 30_000);
    return () => clearInterval(t);
  }, [nights?.length, near]);

  return { nights, loading: isOnline && nights === null && !error, now, error, reload, put };
}

export const useNights = () => useNightData(null);
export function useNight(id) {
  const { nights, ...rest } = useNightData(id);
  return { night: nights?.[0] || null, ...rest };
}
