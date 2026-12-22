// The collapsed sidebar's connection badge used to say its state only in a
// hover title; a screen reader got nothing.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

let online = false;
let state;
beforeEach(() => { online = false; state = { syncQueue: [1, 2], pendingWrites: [3], deadLetters: [] }; });
vi.mock('../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => online }));
vi.mock('../hooks/useOfflinePack', () => ({ useOfflinePack: () => ({ meta: { total: 300, fetchedAt: Date.now() }, isRefreshing: false, refresh: vi.fn() }) }));
vi.mock('../store/useStore', () => ({ useStore: (sel) => sel(state) }));
vi.mock('./SyncIssues', () => ({ default: () => null }));

const { default: OfflineStatusBadge } = await import('./OfflineStatusBadge');

describe('OfflineStatusBadge', () => {
  it('collapsed, a screen reader hears the connection and the counts', () => {
    render(<OfflineStatusBadge collapsed />);
    expect(screen.getByRole('status')).toHaveTextContent('Offline');
    expect(screen.getByText(/300 questions saved for offline · 3 waiting to sync/)).toBeInTheDocument();
  });

  it('expanded, says what is waiting in plain words', () => {
    render(<OfflineStatusBadge />);
    expect(screen.getByRole('status')).toHaveTextContent('Offline');
    expect(screen.getByText('3 waiting to sync')).toBeInTheDocument();
  });

  describe('while practice holds its answers', () => {
    const show = (answers, writes, isOnline) => {
      online = isOnline;
      state = { syncQueue: Array(answers).fill(0), pendingWrites: Array(writes).fill(0), deadLetters: [], practiceHold: true };
      render(<OfflineStatusBadge />);
      return screen.queryByText(/waiting to sync/)?.textContent ?? null;
    };

    it('online, they aren’t called waiting: they were held on purpose', () => { expect(show(4, 0, true)).toBeNull(); });
    it('a waiting change still shows', () => { expect(show(4, 1, true)).toBe('1 waiting to sync'); });
    it('offline, all of them show', () => { expect(show(4, 0, false)).toBe('4 waiting to sync'); });
    it('past the point they should have gone, they show', () => { expect(show(12, 0, true)).toBe('12 waiting to sync'); });
  });
});
