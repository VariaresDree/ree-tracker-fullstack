// src/hooks/useOfflinePack.js
// Keeps the on-device question pack fresh and exposes its state to the UI. On
// first use (when online) it silently builds/refreshes the pack if it's missing
// or stale, so a user who later goes offline already has questions cached,
// unless they turned automatic downloads off. Also exposes a manual refresh for
// Settings › Offline and storage.
//
// One state for the whole app. The shell and Settings › Offline and storage used to
// keep their own: both could start a download of the same pack
// at once, and one said "Syncing…" while the other didn't.
import { useEffect, useSyncExternalStore } from 'react';
import { refreshOfflinePack } from '../services/dbQueries';
import { getOfflinePackMeta, getPackAuto, savePackAuto, savePackSizeName } from '../services/offlinePack';

let state = { meta: null, isRefreshing: false, auto: getPackAuto() };
let inFlight = null;
let autoBuildChecked = false;
let waiting = null;
// The server is small: the first screen's own requests go first.
const AFTER_OPENING_MS = 10_000;
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const getState = () => state;

async function reloadMeta() {
  set({ meta: await getOfflinePackMeta() });
}

/** Downloads the pack again; joins a download already running. */
function refresh() {
  if (!navigator.onLine) return Promise.resolve();
  clearTimeout(waiting);
  if (inFlight) return inFlight;
  set({ isRefreshing: true });
  inFlight = (async () => {
    try {
      set({ meta: await refreshOfflinePack() });
    } catch {
      await reloadMeta();
    } finally {
      set({ isRefreshing: false });
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Choose Standard or Large, and download it (after any download running). */
function choosePackSize(name) {
  savePackSizeName(name);
  return Promise.resolve(inFlight).then(refresh);
}

/** Turn automatic downloads on or off; on fetches now if what's saved is old. */
function setAuto(auto) {
  savePackAuto(auto);
  set({ auto });
  clearTimeout(waiting);
  if (auto) { autoBuildChecked = false; checkOnce().catch(() => {}); }
}

async function checkOnce(wait = 0) {
  const m = await getOfflinePackMeta();
  set({ meta: m });
  // Build once per app session when online and the pack is empty or stale.
  if (state.auto && !autoBuildChecked && navigator.onLine && (!m.exists || m.stale)) {
    autoBuildChecked = true;
    if (!wait) refresh();
    // Offline by then: the next screen that looks tries again.
    else waiting = setTimeout(() => { if (navigator.onLine) refresh(); else autoBuildChecked = false; }, wait);
  }
}

export function useOfflinePack() {
  const s = useSyncExternalStore(subscribe, getState, getState);
  useEffect(() => { checkOnce(AFTER_OPENING_MS).catch(() => {}); }, []);
  return { meta: s.meta, isRefreshing: s.isRefreshing, auto: s.auto, setAuto, refresh, reloadMeta, choosePackSize };
}

/** Test seam. */
export function __resetOfflinePack() {
  state = { meta: null, isRefreshing: false, auto: getPackAuto() };
  inFlight = null;
  autoBuildChecked = false;
  clearTimeout(waiting);
}
