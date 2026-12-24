// src/features/materials/handoutsSeen.js
//
// What's new in Handouts since this account last opened it on this device. The first
// visit has nothing to compare with, so nothing is new then. A convenience only: with
// storage blocked, nothing is ever marked.
const keyFor = (uid) => `ree.handouts.seen.${uid}`;
let visit = { uid: null, since: null }; // what this page load measures its marks against

const read = (uid) => { try { return localStorage.getItem(keyFor(uid)); } catch { return null; } };

/** The time Handouts was last opened, for a count of what has come since. */
export const lastSeen = (uid) => (uid ? read(uid) : null);

/** Handouts is open: seen now. Its marks stay as they were until the app is opened again. */
export function seeHandouts(uid, now = new Date().toISOString()) {
  if (!uid) return;
  if (visit.uid !== uid) visit = { uid, since: read(uid) };
  try { localStorage.setItem(keyFor(uid), now); } catch { /* storage unavailable */ }
}
/** What the marks in the open list are measured against. */
export const marksSince = (uid) => (visit.uid === uid ? visit.since : lastSeen(uid));

/** Those added after `since`, newest first; none without one. */
export const newSince = (items, since) => (since ? items.filter((m) => m.createdAt > since).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) : []);

/** Test seam: as if the app had just been opened. */
export const __resetHandoutsSeen = () => { visit = { uid: null, since: null }; };
