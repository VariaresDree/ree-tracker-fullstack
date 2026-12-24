import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';

const refreshOfflinePack = vi.fn();
vi.mock('../services/dbQueries', () => ({ refreshOfflinePack: (...a) => refreshOfflinePack(...a) }));
let auto = true;
vi.mock('../services/offlinePack', () => ({
  getOfflinePackMeta: vi.fn(() => Promise.resolve({ exists: false, stale: true, total: 0 })),
  getPackAuto: () => auto,
  savePackAuto: (on) => { auto = on; },
}));

const { useOfflinePack, __resetOfflinePack } = await import('./useOfflinePack');

function Badge({ label }) {
  const { isRefreshing, meta } = useOfflinePack();
  return <p>{label}:{isRefreshing ? 'syncing' : 'idle'}:{meta?.total ?? '-'}</p>;
}

beforeEach(() => {
  __resetOfflinePack();
  auto = true;
  refreshOfflinePack.mockReset();
  Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
});

describe('useOfflinePack', () => {
  it('two badges share one state and start one download', async () => {
    let finish;
    refreshOfflinePack.mockImplementation(() => new Promise((r) => { finish = r; }));
    vi.useFakeTimers();
    render(<><Badge label="shell" /><Badge label="account" /></>);
    await act(async () => {});
    // After the first screen's own requests, not among them.
    expect(refreshOfflinePack).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(10_000); });
    vi.useRealTimers();
    expect(refreshOfflinePack).toHaveBeenCalledTimes(1);
    expect(screen.getByText('shell:syncing:0')).toBeInTheDocument();
    expect(screen.getByText('account:syncing:0')).toBeInTheDocument();
    await act(async () => { finish({ exists: true, stale: false, total: 300 }); });
    expect(screen.getByText('shell:idle:300')).toBeInTheDocument();
    expect(screen.getByText('account:idle:300')).toBeInTheDocument();
  });

  it('downloaded by hand in the meantime, it isn’t downloaded again', async () => {
    refreshOfflinePack.mockResolvedValue({ exists: true, stale: false, total: 300 });
    vi.useFakeTimers();
    let refresh;
    const Tap = () => { ({ refresh } = useOfflinePack()); return null; };
    render(<Tap />);
    await act(async () => {});
    await act(async () => { await refresh(); });
    await act(async () => { vi.advanceTimersByTime(10_000); });
    vi.useRealTimers();
    expect(refreshOfflinePack).toHaveBeenCalledTimes(1);
  });

  it('offline when its turn comes, the next screen that looks tries again', async () => {
    vi.useFakeTimers();
    const first = render(<Badge label="shell" />);
    await act(async () => {});
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true });
    await act(async () => { vi.advanceTimersByTime(10_000); });
    expect(refreshOfflinePack).not.toHaveBeenCalled();
    first.unmount();
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
    refreshOfflinePack.mockResolvedValue({ exists: true, stale: false, total: 300 });
    render(<Badge label="shell" />);
    await act(async () => {});
    await act(async () => { vi.advanceTimersByTime(10_000); });
    vi.useRealTimers();
    expect(refreshOfflinePack).toHaveBeenCalledTimes(1);
  });

  it('turned off before it starts, nothing downloads', async () => {
    vi.useFakeTimers();
    let setAuto;
    const Switch = () => { ({ setAuto } = useOfflinePack()); return null; };
    render(<Switch />);
    await act(async () => {});
    await act(async () => { setAuto(false); vi.advanceTimersByTime(10_000); });
    vi.useRealTimers();
    expect(refreshOfflinePack).not.toHaveBeenCalled();
  });

  it('with automatic downloads off, opening the app downloads nothing; turning them on does', async () => {
    auto = false;
    __resetOfflinePack(); // the app starts with the saved choice
    refreshOfflinePack.mockResolvedValue({ exists: true, stale: false, total: 300 });
    let setAuto;
    const Switch = () => { ({ setAuto } = useOfflinePack()); return null; };
    render(<Switch />);
    await act(async () => {});
    expect(refreshOfflinePack).not.toHaveBeenCalled();
    await act(async () => { setAuto(true); });
    expect(auto).toBe(true);
    expect(refreshOfflinePack).toHaveBeenCalledTimes(1);
    // Off and on again in one visit: what's saved is still old, so it asks again.
    await act(async () => { setAuto(false); });
    await act(async () => { setAuto(true); });
    expect(refreshOfflinePack).toHaveBeenCalledTimes(2);
  });
});
