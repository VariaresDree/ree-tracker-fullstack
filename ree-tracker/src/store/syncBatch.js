// src/store/syncBatch.js
//
// Pure rules for sending answers: which go together, what goes on the wire, and
// when a batch practice is holding is due. Used by the store's flush
// (syncSlice) and the last send on page hide (hooks/useSyncLifecycle).
import { TELEMETRY_BATCH_MAX } from '@ree/shared';

// Practice sends after this many answers, or once the oldest has waited this
// long, whichever comes first.
export const PRACTICE_BATCH_SIZE = 10;
export const PRACTICE_BATCH_AGE_MS = 5 * 60 * 1000;

/**
 * The next request's answers: the oldest one's session, and every queued answer
 * given in it, in order. One session per request, because the server files the
 * whole request under one. Answers queued by an app version from before each
 * answer carried its session use the `current` one, as they always did.
 * @param {Array<object>} queue
 * @param {{ sessionId?: string|null, mode?: string|null, targetSubject?: string|null }} current
 * @returns {{ sessionId: string|null, mode: string, targetSubject: string, items: Array<object> } | null}
 *   `sessionId` is null when there is none; the store's flush then makes one.
 */
export function nextBatch(queue, current, max = TELEMETRY_BATCH_MAX) {
  const first = queue?.[0];
  if (!first) return null;
  const from = first.sessionId ? first : (current || {});
  return {
    sessionId: from.sessionId || null,
    mode: from.mode || 'ACTIVE_REVIEW',
    targetSubject: from.targetSubject || 'BLENDED',
    items: queue.filter((a) => (a.sessionId || null) === (first.sessionId || null)).slice(0, max),
  };
}

/**
 * An answer as the server takes it: its session goes on the request, not on
 * each answer, and its id becomes the server's dedupe handle.
 */
export function toWire(answer) {
  const wire = { ...answer, clientAttemptId: answer.id };
  delete wire.sessionId;
  delete wire.mode;
  delete wire.targetSubject;
  return wire;
}

/**
 * Whether a batch practice is holding should go now. A time that can't be read,
 * or is ahead of the clock, counts as due: nothing may wait for good.
 */
export function practiceBatchDue(queue, now = Date.now()) {
  if (!queue?.length) return false;
  if (queue.length >= PRACTICE_BATCH_SIZE) return true;
  const age = now - Date.parse(queue[0].createdAt);
  return !(age >= 0 && age < PRACTICE_BATCH_AGE_MS);
}
