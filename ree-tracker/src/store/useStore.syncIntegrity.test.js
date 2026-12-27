// @vitest-environment jsdom
// Sync integrity: nothing a learner answered may be lost to the sync pipeline
// itself.
//
// Two defects, both data loss:
//
//  1. flushQueueToCloud sent the WHOLE queue in one POST. The queue is capped at
//     5000; the server's schema allows 500. A learner who banked more than 500
//     answers offline got a 400 — correctly classified PERMANENT by the sync
//     policy — and every one of those attempts was dead-lettered at once.
//
//  2. Dead letters kept only attempt IDS. Whatever went to quarantine could
//     never be recovered, even when the cause (like #1) was the client's own.
//
// Same hermetic store setup as useStore.accountIsolation.test.js.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TELEMETRY_BATCH_MAX } from '@ree/shared';

const authState = { currentUser: { uid: 'user-A' } };
vi.mock('../config/firebaseDb', () => ({ auth: authState }));

const apiRequestMock = vi.fn();
const updateCommandParametersMock = vi.fn();
vi.mock('../services/dbQueries', () => ({
  apiRequest: (...args) => apiRequestMock(...args),
  updateCommandParameters: (...args) => updateCommandParametersMock(...args),
}));

const idbMem = new Map();
vi.mock('idb-keyval', () => ({
  get: async (k) => idbMem.get(k),
  set: async (k, v) => { idbMem.set(k, v); },
  del: async (k) => { idbMem.delete(k); },
}));

const { useStore } = await import('./useStore');
const { OFFLINE_MIRROR_KEY, recoverMirror } = await import('./syncSlice');

const attempts = (n, prefix = 'a') =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${String(i).padStart(5, '0')}`, questionId: `q${i}`, isCorrect: i % 2 === 0 }));

const seed = (queue, extra = {}) => {
  useStore.setState({
    ownerUid: 'user-A',
    stats: { globalStreak: 0 },
    syncQueue: queue,
    pendingWrites: [],
    deadLetters: [],
    currentSessionId: 'sess-A',
    currentSessionMode: 'ACTIVE_REVIEW',
    syncStatus: 'synced',
    ...extra,
  });
};

beforeEach(() => {
  apiRequestMock.mockReset();
  authState.currentUser = { uid: 'user-A' };
  idbMem.clear();
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  useStore.getState().resetSyncBackoff();
});

afterEach(() => { vi.restoreAllMocks(); });

describe('flushQueueToCloud chunking', () => {
  it('sends a queue larger than the server cap in batches, losing nothing', async () => {
    seed(attempts(TELEMETRY_BATCH_MAX + 100));
    apiRequestMock.mockResolvedValue({ updatedTheta: 0.2 });

    await useStore.getState().flushQueueToCloud();

    expect(apiRequestMock).toHaveBeenCalledTimes(2);
    const sizes = apiRequestMock.mock.calls.map(([, , body]) => body.attempts.length);
    expect(sizes).toEqual([TELEMETRY_BATCH_MAX, 100]);
    // Every batch carries its own idempotency key, so a retried chunk replays
    // instead of colliding with its sibling.
    const keys = apiRequestMock.mock.calls.map(([, , , opts]) => opts.idempotencyKey);
    expect(new Set(keys).size).toBe(2);

    const s = useStore.getState();
    expect(s.syncQueue).toEqual([]);
    expect(s.deadLetters).toEqual([]);
    expect(s.syncStatus).toBe('synced');
  });

  it('a transient failure on a later chunk keeps exactly the unsent attempts', async () => {
    seed(attempts(TELEMETRY_BATCH_MAX + 20));
    apiRequestMock
      .mockResolvedValueOnce({ updatedTheta: 0.2 })
      .mockRejectedValueOnce(Object.assign(new Error('boom'), { status: 502 }));

    await useStore.getState().flushQueueToCloud();

    const s = useStore.getState();
    expect(s.syncQueue).toHaveLength(20);
    expect(s.deadLetters).toEqual([]);
  });
});

describe('dead letters keep their payload', () => {
  it('a permanently rejected batch is quarantined WITH its attempts', async () => {
    const queue = attempts(3);
    seed(queue);
    apiRequestMock.mockRejectedValue(Object.assign(new Error('Validation failed.'), { status: 400 }));

    await useStore.getState().flushQueueToCloud();

    const [letter] = useStore.getState().deadLetters;
    expect(letter.type).toBe('telemetry');
    expect(letter.attempts.map((a) => a.id)).toEqual(queue.map((a) => a.id));
  });

  it('retryDeadLetter puts the attempts back on the queue and flushes them', async () => {
    seed(attempts(3));
    apiRequestMock.mockRejectedValueOnce(Object.assign(new Error('Validation failed.'), { status: 400 }));
    await useStore.getState().flushQueueToCloud();
    const [letter] = useStore.getState().deadLetters;

    apiRequestMock.mockResolvedValue({ updatedTheta: 0.1 });
    await useStore.getState().retryDeadLetter(letter.id);

    const s = useStore.getState();
    expect(s.deadLetters).toEqual([]);
    expect(s.syncQueue).toEqual([]);
    expect(apiRequestMock).toHaveBeenCalledTimes(2);
  });

  it('a quarantined pending write keeps endpoint, method and body, and can be retried', async () => {
    seed([], { pendingWrites: [{ id: 'w1', endpoint: '/api/exams/grade', method: 'POST', body: { answers: [1] } }] });
    apiRequestMock.mockRejectedValueOnce(Object.assign(new Error('Bad'), { status: 422 }));
    await useStore.getState().flushPendingWrites();

    const [letter] = useStore.getState().deadLetters;
    expect(letter.type).toBe('pendingWrite');
    expect(letter.write).toMatchObject({ endpoint: '/api/exams/grade', method: 'POST', body: { answers: [1] } });

    apiRequestMock.mockResolvedValue({ ok: true });
    await useStore.getState().retryDeadLetter(letter.id);
    expect(useStore.getState().deadLetters).toEqual([]);
    expect(useStore.getState().pendingWrites).toEqual([]);
  });

  it('discardDeadLetter removes it for good', async () => {
    seed(attempts(2));
    apiRequestMock.mockRejectedValue(Object.assign(new Error('Validation failed.'), { status: 400 }));
    await useStore.getState().flushQueueToCloud();
    const [letter] = useStore.getState().deadLetters;

    useStore.getState().discardDeadLetter(letter.id);
    expect(useStore.getState().deadLetters).toEqual([]);
  });

  it('an orphaned batch (another account’s) can be discarded but never retried as this user', async () => {
    seed(attempts(2));
    authState.currentUser = { uid: 'user-B' };
    await useStore.getState().flushQueueToCloud();
    const [letter] = useStore.getState().deadLetters;
    expect(letter.type).toBe('telemetry-orphaned');

    await useStore.getState().retryDeadLetter(letter.id);
    expect(apiRequestMock).not.toHaveBeenCalled();
    expect(useStore.getState().syncQueue).toEqual([]);
    expect(useStore.getState().deadLetters).toHaveLength(1);
  });
});

describe('pending writes are owned by an account', () => {
  it('a queued write records which account made it', () => {
    seed([]);
    useStore.getState().queuePendingWrite('/api/exams/grade', 'POST', { answers: [1] });
    expect(useStore.getState().pendingWrites[0].ownerUid).toBe('user-A');
  });

  it('NEVER replays another account’s write under the current token — it is quarantined', async () => {
    seed([], { pendingWrites: [{ id: 'w1', endpoint: '/api/analytics/telemetry-bulk', method: 'POST', body: { attempts: [] }, ownerUid: 'user-A' }] });
    authState.currentUser = { uid: 'user-B' };

    await useStore.getState().flushPendingWrites();

    expect(apiRequestMock).not.toHaveBeenCalled();
    const s = useStore.getState();
    expect(s.pendingWrites).toEqual([]);
    expect(s.deadLetters[0]).toMatchObject({ type: 'pendingWrite-orphaned', ownerUid: 'user-A' });
    expect(s.deadLetters[0].write.id).toBe('w1');

    // …and can never be retried as user-B.
    await useStore.getState().retryDeadLetter(s.deadLetters[0].id);
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('a legacy write without an owner belongs to the device owner', async () => {
    seed([], { ownerUid: 'user-A', pendingWrites: [{ id: 'w2', endpoint: '/x', method: 'POST', body: {} }] });
    apiRequestMock.mockResolvedValue({ ok: true });
    await useStore.getState().flushPendingWrites();
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(useStore.getState().pendingWrites).toEqual([]);
  });
});

describe('a pending write cannot block the outbox forever', () => {
  it('counts retryable server answers and gives up into Sync issues at the ceiling', async () => {
    seed([], { pendingWrites: [
      { id: 'stuck', endpoint: '/api/exams/sessions/s1/finalize', method: 'POST', body: {}, ownerUid: 'user-A', tries: 19 },
      { id: 'next', endpoint: '/api/x', method: 'POST', body: {}, ownerUid: 'user-A' },
    ] });
    apiRequestMock
      .mockRejectedValueOnce(Object.assign(new Error('No answers are recorded'), { status: 409 }))
      .mockResolvedValueOnce({ ok: true });

    await useStore.getState().flushPendingWrites();

    const s = useStore.getState();
    expect(s.pendingWrites).toEqual([]);           // the write behind it went through
    expect(s.deadLetters[0]).toMatchObject({ type: 'pendingWrite', status: 409 });
  });

  it('an offline failure is not counted against the write', async () => {
    seed([], { pendingWrites: [{ id: 'w', endpoint: '/x', method: 'POST', body: {}, ownerUid: 'user-A' }] });
    apiRequestMock.mockRejectedValueOnce(new Error('[OFFLINE]'));
    await useStore.getState().flushPendingWrites();
    expect(useStore.getState().pendingWrites[0].tries).toBeUndefined();
  });
});

describe('concurrent flushes', () => {
  // Live, after a practice session: the end-of-session flush, the debounced
  // timer and the sync lifecycle all called flushQueueToCloud while one POST
  // was in flight. Each waited on it with a single `if`, so when it finished
  // they ALL woke and POSTed the same batch at once, under the same
  // idempotency key; the server answered the duplicates 409 "Duplicate
  // request already in progress", and the client logged sync errors and
  // backed off.
  it('callers waiting on an in-flight flush send each batch once, one at a time', async () => {
    seed(attempts(3));
    let inFlight = 0;
    let maxInFlight = 0;
    const releases = [];
    apiRequestMock.mockImplementation(() => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      return new Promise((resolve) => releases.push(() => { inFlight -= 1; resolve({ updatedTheta: 0.1 }); }));
    });

    const first = useStore.getState().flushQueueToCloud();
    // Three more callers arrive while the first POST is pending.
    const waiting = [1, 2, 3].map(() => useStore.getState().flushQueueToCloud());
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    // New attempts staged mid-flight are a second batch, sent after the first.
    useStore.setState((st) => ({ syncQueue: [...st.syncQueue, ...attempts(2, 'b')] }));
    releases[0]();
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[1]();
    await Promise.all([first, ...waiting]);

    expect(maxInFlight).toBe(1);
    const batches = apiRequestMock.mock.calls.map(([, , body]) => body.attempts.map((a) => a.id).join(','));
    expect(batches).toEqual(['a00000,a00001,a00002', 'b00000,b00001']);
    expect(useStore.getState().syncQueue).toEqual([]);
  });

  // Live, 2026-12-27: the server restarted while saving, and answered 409 to
  // every retry until its hold on the batch ran out. The answers were safe.
  it('a batch the server says it is already saving waits, and is not an error', async () => {
    seed(attempts(2));
    apiRequestMock.mockRejectedValueOnce(Object.assign(new Error('Duplicate request already in progress.'), { status: 409 }));
    await useStore.getState().flushQueueToCloud();
    expect(useStore.getState().syncStatus).toBe('offline_queued');
    expect(useStore.getState().syncQueue).toHaveLength(2);
    expect(useStore.getState().canAttemptSync()).toBe(false);
    useStore.getState().resetSyncBackoff();
  });

  it('after a failed flush, waiters leave the batch queued for the backoff instead of retrying it', async () => {
    seed(attempts(2));
    let reject;
    apiRequestMock.mockImplementationOnce(() => new Promise((_, r) => { reject = r; }));

    const first = useStore.getState().flushQueueToCloud();
    const waiting = [1, 2, 3].map(() => useStore.getState().flushQueueToCloud());
    await vi.waitFor(() => expect(apiRequestMock).toHaveBeenCalledTimes(1));
    reject(Object.assign(new Error('Server error'), { status: 503 }));
    await Promise.all([first, ...waiting]);

    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(useStore.getState().syncQueue.map((a) => a.id)).toEqual(['a00000', 'a00001']);
    expect(useStore.getState().deadLetters).toEqual([]);
  });
});

describe('deleting analytics', () => {
  it('keeps what isn’t analytics: the exam plan and the picture', async () => {
    seed([]);
    useStore.setState({ stats: { avatar: 'pic:owl', examDate: '2027-04-10', dailyTarget: 60, totalAnswered: 90 } });
    apiRequestMock.mockResolvedValueOnce({ analyticsResetAt: '2026-12-23T00:00:00.000Z' });
    await useStore.getState().purgeAnalytics();
    expect(useStore.getState().stats).toMatchObject({ avatar: 'pic:owl', examDate: '2027-04-10', dailyTarget: 60, totalAnswered: 0 });
  });

  it('a picture the deleted badges had earned goes with them', async () => {
    seed([]);
    useStore.setState({ stats: { avatar: 'art:eagle' } });
    apiRequestMock.mockResolvedValueOnce({ analyticsResetAt: '2026-12-23T00:00:00.000Z', avatar: null });
    await useStore.getState().purgeAnalytics();
    expect(useStore.getState().stats.avatar).toBeNull();
  });
});

describe('saveExamConfig offline', () => {
  it('queues the exam plan (the newest replaces an older one) and shows it at once', async () => {
    seed([]);
    updateCommandParametersMock.mockRejectedValue(new Error('[OFFLINE]'));
    await expect(useStore.getState().saveExamConfig({ examDate: '2027-04-10', dailyTarget: 60 })).resolves.toEqual({ queued: true });
    await useStore.getState().saveExamConfig({ examDate: '2027-04-11', dailyTarget: 70 });
    const queued = useStore.getState().pendingWrites.filter((w) => w.endpoint === '/api/user/settings');
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ method: 'PUT', body: { examDate: '2027-04-11', dailyTarget: 70 }, ownerUid: 'user-A' });
    expect(useStore.getState().stats).toMatchObject({ examDate: '2027-04-11', dailyTarget: 70 });
  });

  it('a refusal is still an error', async () => {
    seed([]);
    updateCommandParametersMock.mockRejectedValue(new Error('Validation failed.'));
    await expect(useStore.getState().saveExamConfig({ dailyTarget: 60 })).rejects.toThrow('Validation failed.');
    expect(useStore.getState().pendingWrites).toEqual([]);
  });
});

// Leftovers used to be filed under whatever session was open when they were
// finally sent, so one sitting's answers counted in another's.
describe('each answer is filed under the session it was given in', () => {
  const answer = (questionId) => useStore.getState().recordAttempt({ questionId, subject: 'EE', isCorrect: true });

  it('answers left from an earlier session are filed under it, not the current one', async () => {
    vi.useFakeTimers();
    seed([], { currentSessionId: null });
    const { startSession, flushQueueToCloud } = useStore.getState();
    const first = startSession({ mode: 'ACTIVE_REVIEW', subject: 'EE' });
    answer('q1'); answer('q2');
    const second = startSession({ mode: 'ACTIVE_REVIEW', subject: 'ESAS' });
    answer('q3');
    apiRequestMock.mockResolvedValue({ updatedTheta: 0.1 });
    await flushQueueToCloud();
    vi.useRealTimers();

    const sent = apiRequestMock.mock.calls.map(([, , body, opts]) => ({ ...body, key: opts.idempotencyKey }));
    expect(sent.map((b) => [b.sessionId, b.targetSubject, b.attempts.map((a) => a.questionId)])).toEqual([
      [first, 'EE', ['q1', 'q2']], [second, 'ESAS', ['q3']],
    ]);
    expect(sent[0].key).not.toBe(sent[1].key);
    for (const a of sent.flatMap((b) => b.attempts)) {
      expect(a.clientAttemptId).toBe(a.id);
      for (const key of ['sessionId', 'mode', 'targetSubject']) expect(a).not.toHaveProperty(key);
    }
    expect(useStore.getState().syncQueue).toEqual([]);
  });

  it('a failed send keeps every answer and retries with the same key, even from another session', async () => {
    vi.useFakeTimers();
    seed([], { currentSessionId: null });
    const { startSession, flushQueueToCloud } = useStore.getState();
    startSession({ mode: 'ACTIVE_REVIEW', subject: 'EE' });
    answer('q1');
    apiRequestMock.mockRejectedValueOnce(Object.assign(new Error('boom'), { status: 502 }));
    await flushQueueToCloud();
    expect(useStore.getState().syncQueue).toHaveLength(1);
    startSession({ mode: 'BOARD_SIM', subject: 'ESAS' });
    apiRequestMock.mockResolvedValue({ updatedTheta: 0.1 });
    await flushQueueToCloud();
    vi.useRealTimers();
    const [a, b] = apiRequestMock.mock.calls;
    expect(b[3].idempotencyKey).toBe(a[3].idempotencyKey);
    expect(b[2]).toEqual(a[2]);
  });

  it('a queue from an older app version goes under the current session, as before', async () => {
    seed(attempts(2));
    apiRequestMock.mockResolvedValue({ updatedTheta: 0.1 });
    await useStore.getState().flushQueueToCloud();
    expect(apiRequestMock.mock.calls[0][2]).toMatchObject({ sessionId: 'sess-A', mode: 'ACTIVE_REVIEW' });
  });
});

describe('dropSent', () => {
  it('takes confirmed answers off the queue and leaves the rest', () => {
    seed(attempts(3), { syncStatus: 'offline_queued' });
    useStore.getState().dropSent(new Set(['a00000', 'a00001']));
    expect(useStore.getState().syncQueue.map((a) => a.id)).toEqual(['a00002']);
    expect(useStore.getState().syncStatus).toBe('offline_queued');
    useStore.getState().dropSent(new Set(['a00002']));
    expect(useStore.getState().syncStatus).toBe('synced');
  });
});

describe('recoverMirror', () => {
  const mirror = (v) => localStorage.setItem(OFFLINE_MIRROR_KEY, v);
  const ids = (q) => q.map((a) => a.id);

  it('adds what only the mirror kept, once each, and clears it', () => {
    mirror(JSON.stringify([{ id: 'a' }, { id: 'b' }, null, {}]));
    expect(ids(recoverMirror([{ id: 'a' }]))).toEqual(['a', 'b']);
    expect(localStorage.getItem(OFFLINE_MIRROR_KEY)).toBeNull();
  });

  it('a corrupt or missing mirror leaves the queue alone', () => {
    mirror('{nope');
    expect(ids(recoverMirror([{ id: 'a' }]))).toEqual(['a']);
    expect(ids(recoverMirror([{ id: 'a' }]))).toEqual(['a']);
  });
});
