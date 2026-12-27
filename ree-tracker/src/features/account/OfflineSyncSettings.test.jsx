// Account › Offline & sync: the one home of the sync panel (it was in the
// sidebar too), and the switch for downloading questions automatically.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const setAuto = vi.fn();
let pack;
let store;
vi.mock('../../hooks/useOfflinePack', () => ({ useOfflinePack: () => pack }));
vi.mock('../../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => true }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u' } }) }));
vi.mock('../../store/useStore', () => ({ useStore: (sel) => sel(store) }));
vi.mock('../../services/analyticsSync', () => ({ syncDashboardStats: vi.fn() }));
vi.mock('./StorageSettings', () => ({ default: () => null }));
const { default: OfflineSyncSettings } = await import('./OfflineSyncSettings');

beforeEach(() => {
  setAuto.mockClear();
  store = { syncStatus: 'synced', syncQueue: [], pendingWrites: [], deadLetters: [] };
  pack = { meta: { exists: true, total: 1200, perSubject: 2000, fetchedAt: Date.now() }, isRefreshing: false, auto: true, setAuto, refresh: vi.fn(), choosePackSize: vi.fn() };
});

describe('OfflineSyncSettings', () => {
  it('turns automatic downloads off, and says answers still save', () => {
    render(<OfflineSyncSettings />);
    const s = screen.getByRole('switch', { name: 'Download questions automatically' });
    expect(s).toHaveAttribute('aria-checked', 'true');
    expect(s).toHaveAccessibleDescription(/Your answers always save/);
    fireEvent.click(s);
    expect(setAuto).toHaveBeenCalledWith(false);
  });

  it('with them off, a new size waits for Refresh rather than the next visit', () => {
    pack = { ...pack, auto: false };
    render(<OfflineSyncSettings />);
    const waits = screen.getByText(/Not downloaded yet/);
    expect(waits).toHaveTextContent('Tap Refresh');
    expect(waits).not.toHaveTextContent('next time you open');
  });

  it('a failed save says the answers are safe and that it keeps trying, not just "Sync error"', () => {
    store = { ...store, syncStatus: 'error', syncQueue: [{ id: 'a' }] };
    render(<OfflineSyncSettings />);
    expect(screen.queryByText('Sync error')).toBeNull();
    expect(screen.getByText('Not backed up yet')).toBeInTheDocument();
    expect(screen.getByText(/safe on this device.*trying again by itself/i)).toBeInTheDocument();
  });

  it('waiting to sync while online does not ask the learner to reconnect', () => {
    store = { ...store, syncStatus: 'offline_queued', syncQueue: [{ id: 'a' }] };
    render(<OfflineSyncSettings />);
    expect(screen.getByText(/safe on this device/i)).not.toHaveTextContent('reconnect');
  });
});
