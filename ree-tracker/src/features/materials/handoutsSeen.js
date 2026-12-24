// src/features/materials/handoutsSeen.js
//
// What's new in Handouts since this account last opened it on this device. It goes by
// the handouts' own dates (the newest one seen), so the phone's clock doesn't matter.
// The first visit has nothing to compare with, so nothing is new then. A convenience
// only: with storage blocked, nothing is ever marked.
const keyFor = (uid) => `ree.handouts.seen.${uid}`;
let visit = { uid: null, since: null }; // what this page load measures its marks against

const read = (uid) => { try { return localStorage.getItem(keyFor(uid)); } catch { return null; } };

/** The date of the newest handout seen, for a count of what has come since. */
export const lastSeen = (uid) => (uid ? read(uid) : null);

/** The list is on screen: all of it is seen. Its marks stay as they were until the app is opened again. */
export function seeHandouts(uid, items) {
  if (!uid || items.length === 0) return;
  const before = read(uid);
  if (visit.uid !== uid) visit = { uid, since: before };
  // Never back: the newest being deleted doesn't make the one before it new again.
  const newest = items.reduce((max, m) => (m.createdAt > max ? m.createdAt : max), before || '');
  try { localStorage.setItem(keyFor(uid), newest); } catch { /* storage unavailable */ }
}
/** What the marks in the open list are measured against. */
export const marksSince = (uid) => (visit.uid === uid ? visit.since : lastSeen(uid));

/** Those added after `since`, newest first; none without one. */
export const newSince = (items, since) => (since ? items.filter((m) => m.createdAt > since).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) : []);

/** Test seam: as if the app had just been opened. */
export const __resetHandoutsSeen = () => { visit = { uid: null, since: null }; };
