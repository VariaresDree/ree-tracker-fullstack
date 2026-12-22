// What the shell says about the connection: nothing while all is well.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

let online = true;
let backendUp = true;
let state;
vi.mock('./useNetworkStatus', () => ({ useNetworkStatus: () => online && backendUp }));
vi.mock('./useConnection', () => ({ useConnection: () => ({ backendUp }) }));
vi.mock('../store/useStore', () => ({ useStore: (sel) => sel(state) }));

const { default: useConnectionNotice } = await import('./useConnectionNotice');
const label = () => renderHook(() => useConnectionNotice()).result.current.notice?.label ?? null;
const items = (n) => Array(n).fill(0);

beforeEach(() => {
  vi.useFakeTimers();
  online = true;
  backendUp = true;
  state = { syncQueue: [], pendingWrites: [], deadLetters: [] };
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
});
afterEach(() => { vi.useRealTimers(); });

describe('useConnectionNotice', () => {
  it('says nothing while online with everything saved', () => { expect(label()).toBeNull(); });

  it('offline, with what is waiting', () => {
    online = false;
    expect(label()).toBe('Offline');
    state.syncQueue = items(2);
    state.pendingWrites = items(1);
    expect(label()).toBe('Offline · 3 waiting');
  });

  it('the device is online but the server isn’t answering', () => {
    backendUp = false;
    expect(label()).toBe('Reconnecting…');
  });

  it('something the server refused', () => {
    state.deadLetters = items(2);
    expect(label()).toBe('2 didn’t sync');
  });

  it('a save on its way never blinks up; one stuck for 15 seconds shows', () => {
    state.syncQueue = items(3);
    const { result, rerender } = renderHook(() => useConnectionNotice());
    expect(result.current.notice).toBeNull();
    act(() => { vi.advanceTimersByTime(14_000); });
    expect(result.current.notice).toBeNull();
    act(() => { vi.advanceTimersByTime(1_500); });
    expect(result.current.notice.label).toBe('3 waiting to sync');
    state = { ...state, syncQueue: [] };
    rerender();
    expect(result.current.notice).toBeNull();
    // The next save starts its own 15 seconds.
    state = { ...state, syncQueue: items(1) };
    rerender();
    expect(result.current.notice).toBeNull();
  });

  it('answers practice holds on purpose aren’t waiting', () => {
    state = { ...state, syncQueue: items(4), practiceHold: true };
    const { result } = renderHook(() => useConnectionNotice());
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current.notice).toBeNull();
  });

  it('held answers whose save is failing are waiting', () => {
    state = { ...state, syncQueue: items(4), practiceHold: true, syncStatus: 'error' };
    const { result } = renderHook(() => useConnectionNotice());
    act(() => { vi.advanceTimersByTime(15_500); });
    expect(result.current.notice.label).toBe('4 waiting to sync');
  });

  it('always has the state in a word, for a screen reader', () => {
    expect(renderHook(() => useConnectionNotice()).result.current.state).toBe('Online');
    online = false;
    expect(renderHook(() => useConnectionNotice()).result.current.state).toBe('Offline');
  });
});
