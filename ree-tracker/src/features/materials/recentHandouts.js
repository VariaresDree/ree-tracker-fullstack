// src/features/materials/recentHandouts.js
// The handouts this account last opened on this device, newest first. A
// convenience only: if storage is blocked, there's simply no list.
const MAX = 5;
const keyFor = (uid) => `ree.handouts.recent.${uid}`;
const lastKey = (uid) => `ree.handouts.last.${uid}`;

export function readRecentHandouts(uid) {
  try {
    const ids = JSON.parse(localStorage.getItem(keyFor(uid)));
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** The one opened last, { id, name }, for Library's front page; null for none. */
export function lastHandout(uid) {
  try {
    const kept = JSON.parse(localStorage.getItem(lastKey(uid)));
    return kept?.id && kept.name ? kept : null;
  } catch {
    return null;
  }
}

/** The last handout is no longer in the list (deleted, or hidden): nothing to carry on with. */
export function forgetMissingHandout(uid, ids) {
  const last = lastHandout(uid);
  if (!last || ids.has(last.id)) return;
  try { localStorage.removeItem(lastKey(uid)); } catch { /* storage unavailable */ }
}

/** Puts `id` first, and returns the new list. A website opens elsewhere, so it isn't one to carry on with (no `name`). */
export function rememberHandout(uid, id, name = null) {
  const ids = [id, ...readRecentHandouts(uid).filter((x) => x !== id)].slice(0, MAX);
  try {
    localStorage.setItem(keyFor(uid), JSON.stringify(ids));
    if (name) localStorage.setItem(lastKey(uid), JSON.stringify({ id, name }));
  } catch { /* storage unavailable */ }
  return ids;
}
