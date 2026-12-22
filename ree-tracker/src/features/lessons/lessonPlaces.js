// src/features/lessons/lessonPlaces.js
//
// Where a learner is in the lessons, on this device: the page each topic was
// left on, the topic to carry on with, and the "Check yourself" questions they
// missed and haven't got since. The ticks (what's read) are on the account;
// this is only a bookmark, so it stays here and goes at sign-out with the
// other caches (services/userCache).
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { readUserCache, writeUserCache } from '../../services/userCache';

/** The last page of a topic, where missed checks wait. */
export const END = 'end';

// ---- Pure -----------------------------------------------------------------
// { topics: { 'EE|Electric Circuits 1': { at?, missed: [{ section, index }] } }, last: { subject, topic, id, name } | null }
export const NO_PLACES = { topics: {}, last: null };
const NO_MISSES = [];
const keyOf = ({ subject, topic }) => `${subject}|${topic}`;
const withTopic = (places, where, patch) => ({ ...places, topics: { ...places.topics, [keyOf(where)]: { ...places.topics[keyOf(where)], ...patch } } });

/** Now on this subtopic's page (`row`), or past the last one (null). */
export function leftAt(places, where, row) {
  const next = withTopic(places, where, { at: row?.id });
  if (row) return { ...next, last: { subject: where.subject, topic: where.topic, id: row.id, name: row.name } };
  const wasHere = next.last?.subject === where.subject && next.last?.topic === where.topic;
  return { ...next, last: wasHere ? null : next.last };
}

export const missedIn = (places, where) => places.topics[keyOf(where)]?.missed || NO_MISSES;

/** A check question missed, or got at last. */
export function markCheck(places, where, section, index, missed) {
  const others = missedIn(places, where).filter((m) => m.section !== section || m.index !== index);
  return withTopic(places, where, { missed: missed ? [...others, { section, index }] : others });
}

/** What Today offers: the subtopic left part way, or else a topic with missed checks. */
export function carryOn(places) {
  if (places.last) return { ...places.last, missed: missedIn(places, places.last).length };
  const hit = Object.entries(places.topics).find(([, t]) => t.missed?.length > 0);
  if (!hit) return null;
  const [subject, topic] = hit[0].split('|');
  return { subject, topic, id: END, name: topic, missed: hit[1].missed.length };
}

// ---- This device's copy ----------------------------------------------------
const CACHE = 'lessonPlaces';
let mem = { uid: null, value: NO_PLACES, loaded: false, waiting: [] };
const listeners = new Set();
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const setMem = (next) => { mem = next; listeners.forEach((l) => l()); };

function load(uid) {
  if (mem.uid === uid) return;
  setMem({ uid, value: NO_PLACES, loaded: false, waiting: [] });
  readUserCache(uid, CACHE).then((saved) => {
    if (mem.uid !== uid) return;
    // Changes made while it was being read go on top of it.
    const { waiting } = mem;
    const value = waiting.reduce((v, change) => change(v), saved?.topics ? saved : NO_PLACES);
    setMem({ uid, value, loaded: true, waiting: [] });
    if (waiting.length > 0) writeUserCache(uid, CACHE, value);
  });
}

function update(change) {
  const value = change(mem.value);
  setMem({ ...mem, value, waiting: mem.loaded ? [] : [...mem.waiting, change] });
  if (mem.loaded) writeUserCache(mem.uid, CACHE, value);
}

/** { places, update(change) }: `change` is a pure (places) => places from above. */
export function useLessonPlaces() {
  const uid = useAuth().currentUser?.uid ?? null;
  useEffect(() => { if (uid) load(uid); }, [uid]);
  const places = useSyncExternalStore(subscribe, () => (mem.uid === uid ? mem.value : NO_PLACES));
  return { places, update: useCallback((change) => { if (mem.uid) update(change); }, []) };
}

/** Test seam. */
export function __resetLessonPlaces() {
  mem = { uid: null, value: NO_PLACES, loaded: false, waiting: [] };
}
