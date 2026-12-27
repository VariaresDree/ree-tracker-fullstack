// src/store/syncSlice.js
//
// The answer queue and everything that sends it: per-answer telemetry
// (syncQueue), whole writes deferred offline (pendingWrites) and what the server
// refused (deadLetters). Part of useStore, which spreads createSyncSlice; the
// store owns the account, the session, and what is saved to the device.
import { auth } from '../config/firebaseDb';
import { apiRequest } from '../services/dbQueries';
import { calculateUpdatedStats } from '../utils/irtMath';
import { stableBatchKey } from '../utils/contentHash';
import { classifySyncError, createBackoff, SYNC_OUTCOME } from '../services/syncPolicy';
import { confidenceField } from '../utils/confidence';
import { trackSave } from '../services/answerSaves';
import { nextBatch, practiceBatchDue, toWire } from './syncBatch';

// Module-scope debounce handle for the per-answer event-driven sync.
// Lives outside the store so multiple resets just call clearTimeout on the
// same handle without leaking timers.
let debouncedFlushHandle = null;
const DEBOUNCE_FLUSH_MS = 1500;

// Tracks the in-flight flush so concurrent callers (debounced timer + endSession)
// serialize onto a single POST instead of racing — the race used to let a
// later flush clobber attempts queued during an earlier one's round-trip.
let inFlightFlush = null;

// Serializes reconnect replays of the durable pendingWrites queue. `online` is
// handled in two hooks and useNetworkStatus is mounted by many components, so
// one reconnect used to fire flushPendingWrites 3+ times concurrently, each
// re-POSTing the same writes off an identical snapshot.
let inFlightPending = null;

// Safety-valve caps so a poison pill or a long offline stretch can't grow the
// IDB-persisted queues without bound. Sized far above any real session so
// normal use never evicts a genuine un-synced attempt.
const MAX_SYNC_QUEUE = 5000;
const MAX_PENDING_WRITES = 500;
const MAX_DEAD_LETTERS = 50;
// A pending write the server keeps answering with a RETRYABLE status (5xx, 409,
// 429) is given up into Sync issues after this many answers. The outbox stops
// at the first retryable failure, so without a ceiling one such write — e.g. an
// exam finalise whose attempts were quarantined, answering 409 forever — would
// block every write queued behind it. Offline failures never count.
const MAX_PENDING_TRIES = 20;

// Sync mirror of syncQueue written on pagehide/hide (see useSyncLifecycle) so a
// fast offline tab-close can't lose the last attempt(s) in the async IDB write
// window. Recovered + merged back in recoverMirror below.
export const OFFLINE_MIRROR_KEY = 'ree_pending_sync';

// Capped exponential backoff for the safety-net sync retry. A persistently
// failing backend used to be re-hit every 15s forever; failed flushes now back
// off 2s → 4s → 8s … capped at 60s. The interval in useSyncLifecycle consults
// syncBackoff.canAttempt() before flushing; a fresh `online` event bypasses it.
//
// The machine itself lives in services/syncPolicy as a factory — it used to keep
// its counters in module scope here, which no test could reset.
const syncBackoff = createBackoff();

export const newId = () => (crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

/** Drop the pending debounced send. Safe when there is none. */
export function cancelDebouncedFlush() {
  if (debouncedFlushHandle) {
    clearTimeout(debouncedFlushHandle);
    debouncedFlushHandle = null;
  }
}

/** Sign-out: no timer, no send in flight and no back-off carries over to the next account. */
export function resetSyncRuntime() {
  cancelDebouncedFlush();
  inFlightFlush = null;
  inFlightPending = null;
  syncBackoff.reset();
}

/**
 * The restored queue plus any answers only the synchronous mirror kept (see
 * OFFLINE_MIRROR_KEY), deduped by id. Clears the mirror.
 */
export function recoverMirror(restored) {
  let syncQueue = restored;
  try {
    const raw = localStorage.getItem(OFFLINE_MIRROR_KEY);
    if (raw) {
      const recovered = JSON.parse(raw);
      if (Array.isArray(recovered) && recovered.length) {
        const seen = new Set((syncQueue || []).map((a) => a?.id));
        const merged = [...(syncQueue || [])];
        for (const a of recovered) if (a && a.id && !seen.has(a.id)) merged.push(a);
        syncQueue = merged.slice(-MAX_SYNC_QUEUE);
      }
    }
  } catch { /* corrupt mirror — ignore */ }
  try { localStorage.removeItem(OFFLINE_MIRROR_KEY); } catch { /* best effort */ }
  return syncQueue;
}

export const createSyncSlice = (set, getStore) => ({
  syncStatus: 'synced',
  syncQueue: [],
  // Durable queue for whole-request writes that must survive going offline —
  // e.g. the Active Review study-session summary and an offline mock-exam's
  // telemetry batch (which carries its own sessionId + mode). Distinct from
  // syncQueue (per-attempt telemetry); replayed by flushPendingWrites on
  // reconnect. Persisted (useStore's partialize).
  pendingWrites: [],
  // Writes the server permanently rejected (non-retryable 4xx). Quarantined
  // here so a single poison-pill payload can't wedge the replay queues
  // forever; capped to the most recent MAX_DEAD_LETTERS.
  //
  // Each letter keeps its PAYLOAD (`attempts` for telemetry, `write` for a
  // pending write), not just ids. It used to keep ids only, so anything
  // quarantined was unrecoverable — including batches quarantined by the
  // client's own oversized-batch bug. The Sync issues panel offers Retry
  // (retryDeadLetter) and Discard (discardDeadLetter). Letters written
  // before payloads were kept can only be discarded.
  deadLetters: [],

  // Practice is open with a session running, so answers wait to be sent in
  // groups (syncBatch.practiceBatchDue). Each is still saved on the device as
  // it is given; only the network send waits. Never persisted: after a restart
  // nothing is holding, and the queue goes at the next check. Holds the id of
  // the session that asked, so an earlier one can't let go for it.
  practiceHold: false,
  // A save landed that the dashboard numbers don't show yet. The app-wide sync
  // hook reloads them once, when nothing is held (hooks/useSyncLifecycle).
  // Not persisted: opening the app loads them anyway.
  refreshOwed: false,
  holdPractice: () => {
    const hold = getStore().currentSessionId || true;
    set({ practiceHold: hold });
    return hold;
  },
  // Practice ended or was left. `hold`: what holdPractice returned to it; when
  // another session has started holding since, that one carries on.
  // `refreshed`: it already reloaded the numbers.
  releasePractice: ({ refreshed = false, hold } = {}) => {
    const { practiceHold, syncQueue, flushQueueToCloud } = getStore();
    if (hold && practiceHold && practiceHold !== hold) return;
    set({ practiceHold: false, ...(refreshed ? { refreshOwed: false } : {}) });
    if (syncQueue.length > 0) trackSave(flushQueueToCloud());
  },

  // High-level per-answer event handler — the single entry point every
  // quiz surface should call right after the user locks in a choice. It:
  //
  //   1. Stages the attempt into the IDB-persisted syncQueue.
  //   2. Optimistically updates local `stats` so the dashboard counters,
  //      theta history, matrix buckets, streak, etc. tick INSTANTLY —
  //      before the network request resolves.
  //   3. Schedules a debounced flush so 100 simulator answers in 90s
  //      coalesce into ONE HTTP request, not 100.
  //
  // Reuses `calculateUpdatedStats` (utils/irtMath.js) for the optimistic
  // update — same function the existing post-sync rehydrate already uses,
  // so the optimistic state is consistent with the eventual server state.
  // PR #18's vitest suite locks down its invariants.
  recordAttempt: (event) => {
    const {
      questionId, subject = 'General', subtopic = 'General',
      isCorrect, confidenceLevel = 'UNRATED', timeSpentMs = 0, userAnswer = null,
    } = event || {};
    if (!questionId) return;

    // Atomic update so two answers in the same JS tick can't both read
    // the same `stats` snapshot and the second overwrite the first's
    // optimistic update. Without this, fast users (10 items in 5s) saw
    // their tally come up 1-2 short of what they actually answered.
    set((state) => {
      const payload = {
        id: newId(),
        questionId,
        subject,
        subtopic,
        isCorrect: !!isCorrect,
        ...confidenceField(String(confidenceLevel || 'UNRATED').toUpperCase()),
        timeSpentMs: Number(timeSpentMs) || 0,
        // Selected option (MCQ) so the server re-grades authoritatively on
        // sync. OMITTED (not null) for flashcards — the bulk schema's
        // userAnswer is an optional string (null would 400 the batch); the
        // server falls back to the client isCorrect when it's absent.
        ...(typeof userAnswer === 'string' ? { userAnswer } : {}),
        createdAt: new Date().toISOString(),
        // The sitting it was given in, so it is filed there however late it
        // goes. On the device only: sent once per request (see syncBatch).
        ...(state.currentSessionId ? {
          sessionId: state.currentSessionId,
          mode: state.currentSessionMode,
          targetSubject: state.currentSubject,
        } : {}),
      };
      const updatedStats = calculateUpdatedStats(
        state.stats || {},
        !!isCorrect,
        String(confidenceLevel || 'UNRATED').toLowerCase(),
        subtopic,
        subject,
        questionId,
        // Milliseconds, matching the server payload's microTopics.totalTime —
        // the old ÷1000 made local topic times 1000× smaller than the
        // server's, so the dashboard merge produced garbage speed data.
        Number(timeSpentMs) || 0,
      );
      return {
        stats: updatedStats,
        syncQueue: [...state.syncQueue, payload].slice(-MAX_SYNC_QUEUE),
        syncStatus: state.syncStatus === 'syncing' ? 'syncing' : 'offline_queued',
        ownerUid: state.ownerUid || auth.currentUser?.uid || null,
      };
    });

    // Debounced flush — see scheduleDebouncedFlush below. In practice, only
    // once a group is due.
    const { practiceHold, syncQueue, scheduleDebouncedFlush } = getStore();
    if (!practiceHold || practiceBatchDue(syncQueue)) scheduleDebouncedFlush();
  },

  // Resets the debounce timer; once the user pauses for DEBOUNCE_FLUSH_MS
  // milliseconds (default 1500), flushQueueToCloud fires. Each new answer
  // pushes the timer forward, so a contiguous burst flushes once.
  scheduleDebouncedFlush: (delay = DEBOUNCE_FLUSH_MS) => {
    if (debouncedFlushHandle) clearTimeout(debouncedFlushHandle);
    debouncedFlushHandle = setTimeout(() => {
      debouncedFlushHandle = null;
      getStore().flushQueueToCloud();
    }, delay);
  },

  // Sends the staged attempts to the backend. Hardened so a 10-item burst
  // never under-counts:
  //   • Serializes on `inFlightFlush` so the debounced timer and endSession
  //     can't POST concurrently.
  //   • Snapshots the exact batch and removes ONLY those ids on success, so
  //     attempts staged DURING the round-trip are preserved (the old code
  //     blindly cleared the whole queue and lost them).
  //   • Sends an Idempotency-Key so a network-retried batch is replayed by
  //     the backend, not double-inserted.
  //   • Drains trailing items via a guarded re-flush (only on success +
  //     online, so an error can't spin a tight retry loop).
  flushQueueToCloud: async () => {
    // If a flush is already running, wait for it (its success path will have
    // cleared its own ids) before we evaluate what's left to send. A LOOP,
    // not an `if`: several callers (end of session, the debounced timer,
    // the sync lifecycle, the drain below) can be waiting on the same
    // flush, and with an `if` they all woke when it settled and POSTed the
    // same batch at once under the same idempotency key, so the server
    // answered the duplicates 409 "Duplicate request already in progress".
    // Re-checking after every wake, and claiming the slot below with no
    // await in between, lets exactly one waiter run at a time.
    while (inFlightFlush) {
      const ok = await inFlightFlush.catch(() => false);
      // The flush we waited on failed (offline, 5xx, timeout): its batch is
      // still queued, and the backoff decides when to try again. Retrying
      // here, once per waiter, sent back-to-back requests to a failing
      // backend and kept "Saving your session…" up for one timeout each.
      if (!ok) return;
    }

    const run = async () => {
      const { syncQueue } = getStore();
      if (syncQueue.length === 0) return true;

      if (!navigator.onLine) {
        set({ syncStatus: 'offline_queued' });
        return false;
      }

      // One session's answers, at most TELEMETRY_BATCH_MAX per POST — the
      // server's schema cap (syncBatch.nextBatch). Sending the whole queue (capped at 5000) drew a 400 for any queue
      // over the cap, which is correctly classified permanent, so every
      // queued attempt was dead-lettered. The rest drains through the
      // "drain anything left" recursion at the bottom of this action.
      const { currentSessionId, currentSessionMode, currentSubject } = getStore();
      const next = nextBatch(syncQueue, { sessionId: currentSessionId, mode: currentSessionMode, targetSubject: currentSubject });
      const batch = next.items;
      const sentIds = new Set(batch.map((a) => a.id));

      set({ syncStatus: 'syncing' });

      try {
        const currentUser = auth.currentUser;
        if (!currentUser) throw new Error("No authenticated session located.");

        // Cross-account guard. The persisted queue is one IndexedDB record
        // with no user scoping, so when account A signed out holding
        // un-synced attempts and account B signed in on the same device,
        // this flush POSTed A's answers under B's token and they landed in
        // B's analytics. Those attempts belong to a user we can no longer
        // authenticate as, so they cannot be sent at all — quarantine them
        // visibly rather than mis-attributing them or dropping them silently.
        const owner = getStore().ownerUid;
        if (owner && owner !== currentUser.uid) {
          console.error('[SYNC] Queue belongs to a different account; quarantining.');
          // The WHOLE queue, not just this flush's chunk — none of it can be
          // sent as the signed-in user. Kept with its owner so it can never
          // be retried under another account (see retryDeadLetter).
          const orphaned = getStore().syncQueue.slice();
          set((state) => ({
            syncQueue: [],
            deadLetters: [
              ...state.deadLetters,
              {
                id: newId(), type: 'telemetry-orphaned', ownerUid: owner,
                ids: orphaned.map((a) => a.id), attempts: orphaned,
                error: 'queue owner mismatch', at: Date.now(),
              },
            ].slice(-MAX_DEAD_LETTERS),
            ownerUid: currentUser.uid,
            syncStatus: 'error',
          }));
          return false;
        }

        // An answer carries the session it was given in. One without (a stray
        // attempt, or a queue from an older app version) uses the current
        // session, which is PERSISTED so a restart mid-queue keeps the same
        // id. When there genuinely is none we mint one ONCE and store it —
        // minting per flush gave every retry a different id,
        // which both created phantom ExamSession rows and changed the
        // idempotency key, defeating the exactly-once replay it exists for.
        let { sessionId } = next;
        if (!sessionId) {
          sessionId = newId();
          set({ currentSessionId: sessionId });
        }
        const { mode, targetSubject } = next;

        // Content-derived key: a RETRY of this exact batch (network flake,
        // timeout abort, app reopen) reuses the identical key, so the
        // server replays the cached response instead of double-writing.
        const batchKey = stableBatchKey(sessionId, batch.map((a) => a.id));

        // Routed through apiRequest instead of a bare fetch. The bare fetch
        // had no AbortController, so a stalled backend left this promise —
        // and therefore `inFlightFlush`, which every subsequent flush awaits
        // — pending for the OS-level TCP timeout: the queue stopped
        // draining entirely and "End session" spun forever. It also
        // bypassed the circuit breaker and never produced the '[OFFLINE]'
        // sentinel, so the triage below could not recognise a plain
        // connectivity drop and showed a red "Sync error" instead of the
        // calm "Offline — changes queued".
        const serverResult = await apiRequest('/api/analytics/telemetry-bulk', 'POST', {
          sessionId,
          mode,
          targetSubject,
          // clientAttemptId gives the server a durable per-attempt dedupe
          // handle that outlives the idempotency record's TTL.
          attempts: batch.map(toWire),
        }, { idempotencyKey: batchKey });

        // Surface silent drops (questions the server couldn't match, or in a
        // battle still being played)
        // instead of letting sessions quietly undercount.
        if (serverResult.skipped > 0) {
          console.warn(`[SYNC] Server skipped ${serverResult.skipped} attempt(s).`);
        }

        set((state) => {
          const remaining = state.syncQueue.filter((a) => !sentIds.has(a.id));
          return {
            syncQueue: remaining,
            syncStatus: remaining.length > 0 ? 'offline_queued' : 'synced',
            refreshOwed: true,
            stats: {
              ...state.stats,
              // Guard: a fully-deduped replay returns the CURRENT theta;
              // never let a null response wipe the local value.
              thetaRating: serverResult.updatedTheta ?? state.stats?.thetaRating,
              cloudTimestamp: Date.now()
            }
          };
        });
        syncBackoff.reset(); // healthy round-trip — clear any accrued backoff
        return true;
      } catch (error) {
        const status = error?.status;
        // One classifier, shared with flushPendingWrites below. The rule used
        // to be written out separately in both places, ninety lines apart.
        const outcome = classifySyncError(error);
        if (outcome === SYNC_OUTCOME.OFFLINE) {
          // Transient — preserve the whole batch for the next flush/reconnect,
          // and back off so we don't hammer a flaky/offline backend.
          console.warn("[SYNC] Backend offline — queue preserved for retry.");
          syncBackoff.recordFailure();
          set({ syncStatus: 'offline_queued' });
        } else if (outcome === SYNC_OUTCOME.PERMANENT) {
          // Non-retryable rejection (e.g. a malformed batch). Quarantine it so
          // it can't wedge the queue forever AND keep the optimistic stats
          // inflated indefinitely — the next session-end reconcile full-
          // replaces stats from the server, correcting the local counters.
          console.error(`[SYNC] Batch permanently rejected (${status}); quarantining ${sentIds.size} attempt(s).`, error);
          set((state) => ({
            syncQueue: state.syncQueue.filter((a) => !sentIds.has(a.id)),
            deadLetters: [
              ...state.deadLetters,
              { id: newId(), type: 'telemetry', ids: [...sentIds], attempts: batch, status, error: error.message, at: Date.now() },
            ].slice(-MAX_DEAD_LETTERS),
            syncStatus: 'error',
          }));
        } else {
          // Unknown/5xx — treat as transient, keep the batch and back off.
          // A 409 is this same batch already being saved (syncPolicy), which
          // is waiting, not failing.
          const saving = status === 409;
          if (!saving) console.error("[SYNC FATAL ERROR] Processing batch data failed:", error);
          syncBackoff.recordFailure();
          set({ syncStatus: saving ? 'offline_queued' : 'error' });
        }
        // The send on page hide got the same answers through meanwhile, so
        // nothing is waiting after all (dropSent).
        if (outcome !== SYNC_OUTCOME.PERMANENT && getStore().syncQueue.length === 0) set({ syncStatus: 'synced' });
        return false;
      }
    };

    inFlightFlush = run();
    let succeeded;
    try {
      succeeded = await inFlightFlush;
    } finally {
      inFlightFlush = null;
    }

    // Drain anything that landed mid-flush. Bounded: each successful pass
    // removes its batch, so the queue strictly shrinks until empty.
    if (succeeded && navigator.onLine && getStore().syncQueue.length > 0) {
      await getStore().flushQueueToCloud();
    }
  },

  // Answers the last send on page hide got through (useSyncLifecycle), so
  // coming back doesn't send them again or count them as waiting.
  dropSent: (ids) => set((state) => {
    const syncQueue = state.syncQueue.filter((a) => !ids.has(a.id));
    const done = syncQueue.length === 0 && state.syncStatus !== 'syncing';
    return { syncQueue, refreshOwed: true, ...(done ? { syncStatus: 'synced' } : {}) };
  }),

  // Backoff gate for the safety-net interval (useSyncLifecycle). Returns
  // false while we're inside a post-failure backoff window; a fresh `online`
  // event flushes directly and bypasses this. resetSyncBackoff lets the
  // reconnect handler clear the window on a fresh connectivity signal.
  canAttemptSync: () => syncBackoff.canAttempt(),
  resetSyncBackoff: () => syncBackoff.reset(),

  // Defer a full write (endpoint + body) until we're back online. Used for
  // session summaries and offline mock-exam telemetry so nothing is dropped
  // when the user finishes a session with no connection.
  //
  // `supersede`: the write carries the resource's FULL state (a PUT that
  // replaces it), so any older queued write with the same endpoint and
  // method is obsolete and is dropped. Editing one entry ten times offline
  // then costs one queued write, not ten, and can't crowd older work out of
  // the capped queue.
  queuePendingWrite: (endpoint, method, body, { supersede = false } = {}) => {
    // Stamped with the account that made it — the same guard the telemetry
    // queue has. A queued mock exam replayed after a different account
    // signed in would otherwise land in THAT account's history.
    const ownerUid = auth.currentUser?.uid || getStore().ownerUid || null;
    const verb = method || 'POST';
    set((state) => ({
      pendingWrites: [
        ...(supersede
          ? state.pendingWrites.filter((w) => !(w.endpoint === endpoint && w.method === verb && (w.ownerUid ?? null) === ownerUid))
          : state.pendingWrites),
        { id: newId(), endpoint, method: verb, body, ownerUid, createdAt: new Date().toISOString() },
      ].slice(-MAX_PENDING_WRITES),
    }));
  },

  // A write the server refused outright, kept in Sync issues (where it
  // can be retried) instead of lost: a focus block longer than an older
  // server accepts, sent before the server that does was deployed.
  quarantineWrite: (endpoint, method, body, err) => {
    const ownerUid = auth.currentUser?.uid || getStore().ownerUid || null;
    const write = { id: newId(), endpoint, method: method || 'POST', body, ownerUid, createdAt: new Date().toISOString() };
    set((state) => ({
      deadLetters: [
        ...state.deadLetters,
        { id: newId(), type: 'pendingWrite', endpoint, write, status: err?.status, error: err?.message || String(err), at: Date.now() },
      ].slice(-MAX_DEAD_LETTERS),
    }));
  },

  // Replays queued writes one at a time on reconnect. apiRequest attaches a
  // stable Idempotency-Key, and each write is removed only on success, so a
  // replay lands at-least-once (practically exactly-once for our writes).
  //
  // Error handling distinguishes TRANSIENT from PERMANENT failures:
  //   • transient ([OFFLINE]/[TIMEOUT]/5xx) → stop and keep the whole queue
  //     so the next reconnect retries it (no tight loop).
  //   • permanent 4xx (a payload the server will always reject) → quarantine
  //     that one write and CONTINUE, so a single poison pill can't block
  //     every later session summary / offline exam batch forever.
  // Guarded by inFlightPending so the many-mounted reconnect handlers can't
  // replay the same writes concurrently.
  flushPendingWrites: async () => {
    if (inFlightPending) { await inFlightPending.catch(() => {}); return; }
    if (!navigator.onLine) return;
    const { pendingWrites } = getStore();
    if (!pendingWrites || pendingWrites.length === 0) return;

    const run = async () => {
      const signedIn = auth.currentUser?.uid;
      if (!signedIn) return;
      // The queue is re-read after every write, not walked as a snapshot:
      // a write queued while this pass runs (an edit to an entry whose
      // offline create is being sent right now) goes out in the same pass,
      // in order. As a snapshot it waited for the next reconnect, because a
      // caller that finds a flush running only waits for it. Each write is
      // tried at most once per pass.
      const tried = new Set();
      for (;;) {
        const w = getStore().pendingWrites.find((p) => !tried.has(p.id));
        if (!w) break;
        tried.add(w.id);
        // Owner guard. A write without an owner predates the stamp and
        // belongs to the device's persisted owner.
        const owner = w.ownerUid ?? getStore().ownerUid;
        if (owner && owner !== signedIn) {
          console.error('[SYNC] Pending write belongs to a different account; quarantining.', w.endpoint);
          set((state) => ({
            pendingWrites: state.pendingWrites.filter((p) => p.id !== w.id),
            deadLetters: [
              ...state.deadLetters,
              { id: newId(), type: 'pendingWrite-orphaned', ownerUid: owner, endpoint: w.endpoint, write: w, error: 'owner mismatch', at: Date.now() },
            ].slice(-MAX_DEAD_LETTERS),
          }));
          continue;
        }
        try {
          await apiRequest(w.endpoint, w.method, w.body);
          set((state) => ({ pendingWrites: state.pendingWrites.filter((p) => p.id !== w.id) }));
        } catch (err) {
          const status = err?.status;
          if (classifySyncError(err) === SYNC_OUTCOME.PERMANENT) {
            console.error(`[SYNC] Pending write permanently rejected (${status}); quarantining.`, w.endpoint, err);
            set((state) => ({
              pendingWrites: state.pendingWrites.filter((p) => p.id !== w.id),
              deadLetters: [
                ...state.deadLetters,
                { id: newId(), type: 'pendingWrite', endpoint: w.endpoint, write: w, status, error: err.message, at: Date.now() },
              ].slice(-MAX_DEAD_LETTERS),
            }));
            continue; // advance past the poison pill
          }
          if (typeof status === 'number') {
            const tries = (w.tries || 0) + 1;
            if (tries >= MAX_PENDING_TRIES) {
              set((state) => ({
                pendingWrites: state.pendingWrites.filter((p) => p.id !== w.id),
                deadLetters: [
                  ...state.deadLetters,
                  { id: newId(), type: 'pendingWrite', endpoint: w.endpoint, write: { ...w, tries: 0 }, status, error: `gave up after ${tries} tries: ${err.message}`, at: Date.now() },
                ].slice(-MAX_DEAD_LETTERS),
              }));
              continue;
            }
            set((state) => ({
              pendingWrites: state.pendingWrites.map((p) => (p.id === w.id ? { ...p, tries } : p)),
            }));
          }
          break; // transient — retry the rest on the next reconnect
        }
      }
    };

    inFlightPending = run();
    try { await inFlightPending; } finally { inFlightPending = null; }
  },

  // Put a quarantined payload back in line and try it again. Telemetry
  // attempts rejoin the FRONT of the sync queue (they are older than
  // anything queued since); a pending write rejoins pendingWrites. A batch
  // that belonged to another account is never retried as the current user
  // — that is the mis-attribution the owner guard exists to prevent.
  retryDeadLetter: async (letterId) => {
    const letter = getStore().deadLetters.find((d) => d.id === letterId);
    if (!letter) return;
    if (letter.type.endsWith('-orphaned') && letter.ownerUid !== auth.currentUser?.uid) return;

    if (Array.isArray(letter.attempts) && letter.attempts.length > 0) {
      set((state) => {
        const queued = new Set(state.syncQueue.map((a) => a.id));
        const back = letter.attempts.filter((a) => !queued.has(a.id));
        return {
          syncQueue: [...back, ...state.syncQueue].slice(-MAX_SYNC_QUEUE),
          deadLetters: state.deadLetters.filter((d) => d.id !== letterId),
        };
      });
      await getStore().flushQueueToCloud();
    } else if (letter.write) {
      set((state) => ({
        pendingWrites: [letter.write, ...state.pendingWrites.filter((p) => p.id !== letter.write.id)].slice(-MAX_PENDING_WRITES),
        deadLetters: state.deadLetters.filter((d) => d.id !== letterId),
      }));
      await getStore().flushPendingWrites();
    }
  },

  // By id, or by the letter object itself — letters written before ids
  // were assigned have none, and must still be removable.
  discardDeadLetter: (target) => set((state) => ({
    deadLetters: state.deadLetters.filter((d) => (typeof target === 'string' ? d.id !== target : d !== target)),
  })),
});
