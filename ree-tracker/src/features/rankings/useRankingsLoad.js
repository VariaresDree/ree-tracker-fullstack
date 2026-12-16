// src/features/rankings/useRankingsLoad.js
//
// Runs `fetcher` (keep it stable with useCallback) on mount, whenever it
// changes and on reload(). Returns { status: 'loading' | 'ready' | 'error',
// data, error, reload, tick }. State is only set from the request's callbacks,
// and a reply for an older run is dropped.
import { useCallback, useEffect, useState } from 'react';

export default function useRankingsLoad(fetcher) {
  const [tick, setTick] = useState(0);
  const [res, setRes] = useState({ run: null, status: 'loading', data: null, error: null });
  const run = { tick, fetcher };
  useEffect(() => {
    let live = true;
    const mine = { tick, fetcher };
    Promise.resolve()
      .then(fetcher)
      .then(
        (data) => { if (live) setRes({ run: mine, status: 'ready', data, error: null }); },
        (error) => { if (live) setRes({ run: mine, status: 'error', data: null, error }); },
      );
    return () => { live = false; };
  }, [fetcher, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = res.run && res.run.tick === run.tick && res.run.fetcher === run.fetcher ? res : null;
  return { status: current ? current.status : 'loading', data: current?.data ?? null, error: current?.error ?? null, reload, tick };
}
