import { describe, it, expect, vi } from 'vitest';

const fetchSrsSummary = vi.fn();
vi.mock('../services/dbQueries', () => ({ fetchSrsSummary: () => fetchSrsSummary() }));
const setNavCount = vi.fn();
vi.mock('../layouts/navCounts', () => ({ setNavCount: (...a) => setNavCount(...a) }));
const { loadSrsSummaryOnce } = await import('./useSrsSummary');

describe('loadSrsSummaryOnce', () => {
  it('leaves the number due for the sidebar', async () => {
    fetchSrsSummary.mockResolvedValue({ due: 12 });
    expect(await loadSrsSummaryOnce()).toEqual({ due: 12 });
    expect(setNavCount).toHaveBeenCalledWith('practice', 12);
  });
});
