// Practice holds its answers on the device and sends them in groups: at 10, or
// once the oldest has waited 5 minutes, and whenever practice ends, is left,
// the app hides or the connection returns. Sending one by one ran the whole
// save, and a dashboard reload nobody saw, on every answer.
//
// The real store and the real app-wide sync hook together, with the network,
// the sign-in and the device's storage stubbed.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';

const authState = { currentUser: { uid: 'user-A', accessToken: 't' } };
vi.mock('../config/firebaseDb', () => ({ auth: authState }));
const api = vi.fn();
vi.mock('../services/dbQueries', () => ({ apiRequest: (...a) => api(...a), updateCommandParameters: vi.fn() }));
const idb = new Map();
vi.mock('idb-keyval', () => ({ get: async (k) => idb.get(k), set: async (k, v) => { idb.set(k, v); }, del: async (k) => { idb.delete(k); } }));
const reload = vi.fn(() => Promise.resolve({}));
vi.mock('../services/analyticsSync', () => ({ syncDashboardStats: (...a) => reload(...a) }));

const { useStore } = await import('./useStore');
const { useSyncLifecycle } = await import('../hooks/useSyncLifecycle');

const store = () => useStore.getState();
const App = () => { useSyncLifecycle(); return null; };
const SECOND = 1000;
const MINUTE = 60 * SECOND;
let n = 0;
const answer = (count = 1) => act(() => { for (let i = 0; i < count; i += 1) { n += 1; store().recordAttempt({ questionId: `q${n}`, subject: 'EE', isCorrect: true }); } });
const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const saves = () => api.mock.calls.filter(([url]) => url === '/api/analytics/telemetry-bulk');
const sentIds = () => saves().flatMap(([, , body]) => body.attempts.map((a) => a.questionId));

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-12-22T04:00:00Z') });
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  authState.currentUser = { uid: 'user-A', accessToken: 't' };
  api.mockReset().mockResolvedValue({ updatedTheta: 0.1 });
  reload.mockClear();
  await store().resetStore();
  store().startSession({ mode: 'ACTIVE_REVIEW', subject: 'EE' });
});
afterEach(async () => {
  await store().resetStore();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('when held answers go', () => {
  it('9 answers wait and the 10th sends', async () => {
    store().holdPractice();
    answer(9);
    await wait(10 * SECOND);
    expect(saves()).toHaveLength(0);
    answer();
    await wait(2 * SECOND);
    expect(saves()).toHaveLength(1);
    expect(sentIds()).toHaveLength(10);
  });

  it('outside practice an answer still sends after 1.5 seconds', async () => {
    answer();
    await wait(1499);
    expect(saves()).toHaveLength(0);
    await wait(1);
    expect(saves()).toHaveLength(1);
  });

  it('the 15-second check leaves held answers alone but sends waiting writes', async () => {
    render(<App />);
    store().holdPractice();
    answer(3);
    store().queuePendingWrite('/api/user/tasks', 'POST', { a: 1 });
    await wait(16 * SECOND);
    expect(api.mock.calls.map(([url]) => url)).toEqual(['/api/user/tasks']);
  });

  it('after 5 minutes the check sends them', async () => {
    render(<App />);
    store().holdPractice();
    answer(3);
    await wait(5 * MINUTE - SECOND);
    expect(saves()).toHaveLength(0);
    await wait(16 * SECOND);
    expect(sentIds()).toHaveLength(3);
  });

  it('coming back online sends them at once', async () => {
    render(<App />);
    store().holdPractice();
    answer(2);
    await act(async () => { window.dispatchEvent(new Event('online')); await vi.advanceTimersByTimeAsync(0); });
    expect(sentIds()).toHaveLength(2);
  });

  it('letting go sends what is waiting', async () => {
    store().holdPractice();
    answer(2);
    await act(async () => { store().releasePractice(); await vi.advanceTimersByTimeAsync(0); });
    expect(sentIds()).toHaveLength(2);
    expect(store().practiceHold).toBe(false);
  });

  it('a failed send keeps them all, and the next one carries them', async () => {
    store().holdPractice();
    api.mockRejectedValueOnce(Object.assign(new Error('boom'), { status: 502 }));
    answer(10);
    await wait(2 * SECOND);
    expect(store().syncQueue).toHaveLength(10);
    answer();
    await wait(2 * SECOND);
    expect(saves()).toHaveLength(2);
    expect(new Set(saves()[1][2].attempts.map((a) => a.questionId)).size).toBe(11);
    expect(store().syncQueue).toHaveLength(0);
  });
});

describe('nothing is lost or misfiled', () => {
  it('a restored queue with no running practice sends at the next check', async () => {
    store().holdPractice();
    answer(4);
    await wait(SECOND);
    // Saved on the device as each answer is given; holding is not.
    const saved = JSON.parse(idb.get('ree-tracker-secure-storage')).state;
    expect(saved.syncQueue).toHaveLength(4);
    expect(saved).not.toHaveProperty('practiceHold');
    expect(saved).not.toHaveProperty('refreshOwed');
    // The app was killed and opened again.
    act(() => { useStore.setState({ ...saved, practiceHold: false }); });
    render(<App />);
    await wait(16 * SECOND);
    expect(sentIds()).toHaveLength(4);
    await wait(MINUTE);
    expect(saves()).toHaveLength(1);
  });

  it('signing out while holding: nothing is sent for the next account, whose own answers send normally', async () => {
    render(<App />);
    store().holdPractice();
    answer(4);
    await act(() => store().resetStore());
    expect(store()).toMatchObject({ syncQueue: [], practiceHold: false, refreshOwed: false });
    authState.currentUser = { uid: 'user-B', accessToken: 'u' };
    await wait(6 * MINUTE);
    expect(saves()).toHaveLength(0);
    answer();
    await wait(2 * SECOND);
    expect(sentIds()).toHaveLength(1);
  });
});

describe('the dashboard reload', () => {
  it('waits while practice holds, then happens once', async () => {
    render(<App />);
    store().holdPractice();
    answer(10);
    await wait(2 * SECOND);
    expect(saves()).toHaveLength(1);
    expect(reload).not.toHaveBeenCalled();
    answer(2);
    await act(async () => { store().releasePractice(); await vi.advanceTimersByTimeAsync(SECOND); });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('is still owed when practice is left with nothing waiting', async () => {
    render(<App />);
    store().holdPractice();
    answer(10);
    await wait(2 * SECOND);
    await act(async () => { store().releasePractice(); await vi.advanceTimersByTimeAsync(SECOND); });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('is not repeated when practice already refreshed', async () => {
    render(<App />);
    store().holdPractice();
    answer(10);
    await wait(2 * SECOND);
    await act(async () => { store().releasePractice({ refreshed: true }); await vi.advanceTimersByTimeAsync(MINUTE); });
    expect(reload).not.toHaveBeenCalled();
  });

  it('20 answers 36 seconds apart: at most 3 saves and 1 reload', async () => {
    render(<App />);
    store().holdPractice();
    for (let i = 0; i < 20; i += 1) { answer(); await wait(36 * SECOND); }
    await act(async () => { await store().endSession(); store().releasePractice(); await vi.advanceTimersByTimeAsync(MINUTE); });
    expect(new Set(sentIds()).size).toBe(20);
    expect(sentIds()).toHaveLength(20);
    expect(saves().length).toBeLessThanOrEqual(3);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

// Leaving with answers waiting puts a save in flight, and the next practice (or
// a mock board) can start before it lands.
describe('a session that starts while the last one is still being saved', () => {
  const slowly = () => { let land; api.mockImplementationOnce(() => new Promise((ok) => { land = () => ok({ updatedTheta: 0.1 }); })); return () => act(async () => { land(); await vi.advanceTimersByTimeAsync(0); }); };
  const leave = (hold) => act(async () => { store().releasePractice({ hold }); store().endSession(); });

  it('keeps its own session, its own answers and its own hold', async () => {
    const first = store().currentSessionId;
    const hold = store().holdPractice();
    answer(6);
    const land = slowly();
    await leave(hold);
    const second = store().startSession({ mode: 'ACTIVE_REVIEW', subject: 'ESAS' });
    store().holdPractice();
    await land();
    expect(store()).toMatchObject({ currentSessionId: second, currentSubject: 'ESAS' });
    expect(store().practiceHold).toBeTruthy();
    answer(3);
    await act(async () => { store().releasePractice(); await vi.advanceTimersByTimeAsync(0); });
    expect(saves().map(([, , b]) => [b.sessionId, b.targetSubject, b.attempts.length])).toEqual([[first, 'EE', 6], [second, 'ESAS', 3]]);
  });

  it('is not let go by the one before it', async () => {
    const old = store().holdPractice();
    store().startSession({ mode: 'ACTIVE_REVIEW', subject: 'ESAS' });
    store().holdPractice();
    store().releasePractice({ hold: old, refreshed: true });
    expect(store().practiceHold).toBeTruthy();
  });

  it('left behind by a failing server, its answers never join the mock board that follows', async () => {
    render(<App />);
    const hold = store().holdPractice();
    const practice = store().currentSessionId;
    answer(3);
    api.mockRejectedValue(Object.assign(new Error('busy'), { status: 503 }));
    await leave(hold);
    store().startSession({ mode: 'BOARD_SIM', subject: 'EE', sessionId: 'MOCK' });
    api.mockResolvedValue({ updatedTheta: 0.1 });
    await wait(2 * MINUTE);
    expect(saves().at(-1)[2]).toMatchObject({ sessionId: practice, mode: 'ACTIVE_REVIEW' });
    expect(store().currentSessionId).toBe('MOCK');
  });

  it('ending with no session still clears the one the save made up', async () => {
    useStore.setState({ currentSessionId: null, currentSessionMode: null, currentSubject: null });
    answer();
    await act(() => store().endSession());
    expect(store().currentSessionId).toBeNull();
  });
});

describe('answers the page-hide send got through', () => {
  it('leave a reload owed', async () => {
    render(<App />);
    answer();
    await act(async () => { store().dropSent(new Set(store().syncQueue.map((a) => a.id))); });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('settle the status even when a second send of them fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    answer();
    let fail;
    api.mockImplementationOnce(() => new Promise((_, no) => { fail = () => no(Object.assign(new Error('busy'), { status: 503 })); }));
    await wait(2 * SECOND);
    store().dropSent(new Set(store().syncQueue.map((a) => a.id)));
    await act(async () => { fail(); await vi.advanceTimersByTimeAsync(0); });
    expect(store()).toMatchObject({ syncQueue: [], syncStatus: 'synced' });
  });
});

it('letting go tells the next screen a save is out', async () => {
  const { answersSaved } = await import('../services/answerSaves');
  store().holdPractice();
  answer(2);
  let land;
  api.mockImplementationOnce(() => new Promise((ok) => { land = () => ok({ updatedTheta: 0.1 }); }));
  act(() => { store().releasePractice(); });
  expect(answersSaved()).not.toBeNull();
  await act(async () => { land(); await vi.advanceTimersByTimeAsync(0); });
  expect(answersSaved()).toBeNull();
});
