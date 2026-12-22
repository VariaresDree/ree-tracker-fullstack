// src/layouts/navCounts.js
//
// The small numbers beside Practice (reviews due) and Exams (new sets) in the
// sidebar. The screens that load them already (Today, Practice, Exams) leave
// them here, so the sidebar never asks the server itself.
import { useSyncExternalStore } from 'react';

let counts = {};
const listeners = new Set();
const set = (next) => { counts = next; listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/** `id`: a destination in navModel. A load without a number keeps the last one. */
export function setNavCount(id, n) {
  if (Number.isFinite(n) && counts[id] !== n) set({ ...counts, [id]: n });
}

/** Sign-out: the next account must not see this one's. */
export const clearNavCounts = () => set({});

export const useNavCount = (id) => useSyncExternalStore(subscribe, () => counts[id] || 0, () => 0);
