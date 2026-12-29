// src/store/battleWait.js
//
// The battle this learner has finished and whose places aren't out yet, so any screen can say
// when they are (components/BattleReadyBar). On the device: the app may reload while they wait.
// Kept apart from useStore, which writes its whole state to IndexedDB on every change.
import { create } from 'zustand';

const KEY = 'ree-battle-wait';
const KEEP_MS = 24 * 60 * 60 * 1000;

const read = () => {
  try {
    const wait = JSON.parse(localStorage.getItem(KEY));
    return wait?.battleId && Date.now() - wait.at < KEEP_MS ? wait : null;
  } catch { return null; }
};
const write = (wait) => {
  try {
    if (wait) localStorage.setItem(KEY, JSON.stringify(wait));
    else localStorage.removeItem(KEY);
  } catch { /* only while the app stays open, then */ }
  return { wait };
};

export const useBattleWait = create((set, get) => ({
  wait: read(), // { battleId, uid, at }
  startWait: (battleId, uid) => { if (get().wait?.battleId !== battleId) set(write({ battleId, uid, at: Date.now() })); },
  /** Its places have been seen, or closed. */
  endWait: (battleId) => { if (get().wait?.battleId === battleId) set(write(null)); },
}));
