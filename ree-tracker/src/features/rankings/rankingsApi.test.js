import { describe, it, expect, vi, beforeEach } from 'vitest';

const apiRequest = vi.fn();
vi.mock('../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a) }));
vi.mock('@ree/shared', () => ({ todayManila: () => '2026-12-17' }));

const api = await import('./rankingsApi');

beforeEach(() => { apiRequest.mockReset(); apiRequest.mockResolvedValue({ items: [] }); });
const urlOf = () => apiRequest.mock.calls[0][0];

describe('rankingsApi', () => {
  it('every list request names today’s Manila day', async () => {
    await api.fetchOverall(); expect(urlOf()).toBe('/api/rankings/overall?limit=50&day=2026-12-17');
    apiRequest.mockClear(); await api.fetchOverall('abc:5'); expect(urlOf()).toContain('cursor=abc%3A5');
    apiRequest.mockClear(); await api.fetchPeriod('week'); expect(urlOf()).toBe('/api/rankings/week?day=2026-12-17');
    apiRequest.mockClear(); await api.fetchPeriod('today'); expect(urlOf()).toBe('/api/rankings/today?day=2026-12-17');
  });

  it('the heartbeat posts to /api/presence and never throws', async () => {
    apiRequest.mockRejectedValue(new Error('[OFFLINE]'));
    await expect(api.sendHeartbeat()).resolves.toBeNull();
    expect(apiRequest).toHaveBeenCalledWith('/api/presence', 'POST', null);
  });
});
