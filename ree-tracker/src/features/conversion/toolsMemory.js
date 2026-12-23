// src/features/conversion/toolsMemory.js
//
// Pinned tools and the last ones used, on this device. A convenience: it reads as
// empty if the browser won't store anything.
import { useCallback, useState } from 'react';

const KEY = 'ree:tools';
const MAX_RECENT = 4;
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

const read = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { pinned: ids(stored.pinned), recent: ids(stored.recent) };
  } catch {
    return { pinned: [], recent: [] };
  }
};

export function useToolsMemory() {
  const [memory, setMemory] = useState(read);
  const update = useCallback((change) => setMemory((current) => {
    const next = change(current);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* a convenience */ }
    return next;
  }), []);
  const used = useCallback((id) => update((m) => (m.recent[0] === id ? m : { ...m, recent: [id, ...m.recent.filter((r) => r !== id)].slice(0, MAX_RECENT) })), [update]);
  const togglePin = useCallback((id) => update((m) => ({ ...m, pinned: m.pinned.includes(id) ? m.pinned.filter((p) => p !== id) : [...m.pinned, id] })), [update]);
  return { ...memory, used, togglePin };
}
