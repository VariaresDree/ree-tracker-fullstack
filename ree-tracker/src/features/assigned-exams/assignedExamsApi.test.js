import { describe, it, expect, vi, beforeEach } from 'vitest';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('../../services/dbQueries', () => ({ apiRequest }));

const setNavCount = vi.hoisted(() => vi.fn());
vi.mock('../../layouts/navCounts', () => ({ setNavCount }));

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

describe('the sidebar\u2019s count', () => {
  beforeEach(() => { apiRequest.mockReset(); setNavCount.mockReset(); api.resetAssignedExamsCache(); });

  it('is the new sets in the list, and 0 once Assigned is opened', async () => {
    const at = (publishedAt) => ({ publishedAt, availability: 'open' });
    apiRequest.mockResolvedValue({ items: [at('2026-12-10T00:00:00Z'), at('2026-11-10T00:00:00Z')], seenAt: '2026-12-01T00:00:00Z' });
    await api.listAssignedBoard();
    expect(setNavCount).toHaveBeenLastCalledWith('exams', 1);
    await api.markAssignedSeen();
    expect(setNavCount).toHaveBeenLastCalledWith('exams', 0);
  });
});

describe('publishing many sets', () => {
  it('goes in batches the server takes, and only the last one tells learners', async () => {
    apiRequest.mockReset().mockImplementation(async (_url, _method, { ids }) => ({ items: ids.map((id) => ({ id })) }));
    const ids = Array.from({ length: 64 }, (_, i) => `e${i}`);
    const seen = [];
    expect((await api.setAdminExamsStatus(ids, 'published', (n) => seen.push(n))).map((e) => e.id)).toEqual(ids);
    expect(apiRequest.mock.calls.map(([, , body]) => [body.ids.length, !!body.quiet])).toEqual([[25, true], [25, true], [14, false]]);
    expect(seen).toEqual([25, 50, 64]);
  });
});
