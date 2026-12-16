import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const sendHeartbeat = vi.fn(() => Promise.resolve());
vi.mock('./rankingsApi', () => ({ sendHeartbeat: (...a) => sendHeartbeat(...a) }));
let user = { uid: 'u1' };
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: user }) }));

const { default: usePresenceHeartbeat } = await import('./usePresenceHeartbeat');

let visibility = 'visible';
const setVisibility = (v) => { visibility = v; document.dispatchEvent(new Event('visibilitychange')); };

beforeEach(() => {
  vi.useFakeTimers();
  sendHeartbeat.mockClear();
  user = { uid: 'u1' };
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});
afterEach(() => { vi.useRealTimers(); });

describe('usePresenceHeartbeat', () => {
  // A POST on mount would drop the boot dashboard seed (apiRequest invalidates
  // it on every non-GET); the boot GETs already stamp presence.
  it('does not post on mount, then sends every 60 seconds', () => {
    renderHook(() => usePresenceHeartbeat());
    expect(sendHeartbeat).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(sendHeartbeat).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(sendHeartbeat).toHaveBeenCalledTimes(2);
  });

  it('sends nothing while the tab is hidden', () => {
    visibility = 'hidden';
    renderHook(() => usePresenceHeartbeat());
    act(() => { vi.advanceTimersByTime(180_000); });
    expect(sendHeartbeat).not.toHaveBeenCalled();
  });

  it('stops on hide, and beats at once on coming back', () => {
    renderHook(() => usePresenceHeartbeat());
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(sendHeartbeat).toHaveBeenCalledTimes(1);
    act(() => setVisibility('hidden'));
    act(() => { vi.advanceTimersByTime(180_000); });
    expect(sendHeartbeat).toHaveBeenCalledTimes(1);
    act(() => setVisibility('visible'));
    expect(sendHeartbeat).toHaveBeenCalledTimes(2);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(sendHeartbeat).toHaveBeenCalledTimes(3);
  });

  it('a visibility event while already visible does not beat early', () => {
    renderHook(() => usePresenceHeartbeat());
    act(() => setVisibility('visible'));
    expect(sendHeartbeat).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(sendHeartbeat).toHaveBeenCalledTimes(1);
  });

  it('stops when offline and beats at once when back online', () => {
    renderHook(() => usePresenceHeartbeat());
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    act(() => { window.dispatchEvent(new Event('offline')); });
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(sendHeartbeat).not.toHaveBeenCalled();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(sendHeartbeat).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(sendHeartbeat).toHaveBeenCalledTimes(2);
  });

  it('mounted while hidden, it beats when the tab is first shown', () => {
    visibility = 'hidden';
    renderHook(() => usePresenceHeartbeat());
    act(() => setVisibility('visible'));
    expect(sendHeartbeat).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when signed out, and stops on unmount', () => {
    user = null;
    const out = renderHook(() => usePresenceHeartbeat());
    expect(sendHeartbeat).not.toHaveBeenCalled();
    out.unmount();
    user = { uid: 'u1' };
    const view = renderHook(() => usePresenceHeartbeat());
    view.unmount();
    sendHeartbeat.mockClear();
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(sendHeartbeat).not.toHaveBeenCalled();
  });
});
