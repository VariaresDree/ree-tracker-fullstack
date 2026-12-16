import { describe, it, expect, vi, beforeEach } from 'vitest';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('../../services/dbQueries', () => ({ apiRequest }));

const api = await import('./assignedExamsApi');

describe('resetAssignedExamsCache', () => {
  beforeEach(() => {
    apiRequest.mockReset();
    api.resetAssignedExamsCache();
  });

  it('drops the seen stamp, so the next account counts from its own seenAt', async () => {
    apiRequest.mockResolvedValue({ seenAt: '2026-12-20T00:00:00Z' });
    await api.markAssignedSeen();
    const board = { seenAt: '2026-12-01T00:00:00Z' };
    expect(api.badgeSeenAt(board)).toBe('2026-12-20T00:00:00Z');

    api.resetAssignedExamsCache();

    expect(api.badgeSeenAt(board)).toBe(board.seenAt);
  });

  it('drops the cached list, so the next read asks the server again', async () => {
    apiRequest.mockResolvedValue({ items: [], sections: [], syllabus: [], seenAt: null });
    await api.listAssignedBoard();
    await api.listAssignedBoard();
    expect(apiRequest).toHaveBeenCalledTimes(1);

    api.resetAssignedExamsCache();
    await api.listAssignedBoard();

    expect(apiRequest).toHaveBeenCalledTimes(2);
  });
});
