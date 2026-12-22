// Offline, a lesson's quick check wasn't offered: the counts come from the
// server. The syllabus keeps the same list on the device.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const apiRequest = vi.fn();
vi.mock('../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a) }));
vi.mock('../../config/firebaseDb', () => ({ auth: { currentUser: { uid: 'u1' } } }));
const readUserCache = vi.fn();
vi.mock('../../services/userCache', () => ({ readUserCache: (...a) => readUserCache(...a) }));
const { forgetSubtopicChoices, loadSubtopicChoices } = await import('./subtopicChoices');

beforeEach(() => { forgetSubtopicChoices(); apiRequest.mockReset(); readUserCache.mockReset(); });

describe('loadSubtopicChoices', () => {
  it('falls back to this device’s copy, and asks again next time', async () => {
    apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]')).mockResolvedValueOnce({ items: [{ id: 'fresh' }] });
    readUserCache.mockResolvedValue([{ id: 'kept', questions: 12 }]);
    expect(await loadSubtopicChoices()).toEqual([{ id: 'kept', questions: 12 }]);
    expect(readUserCache).toHaveBeenCalledWith('u1', 'premadeSubtopics');
    expect(await loadSubtopicChoices()).toEqual([{ id: 'fresh' }]);
  });

  it('with no copy either, offers nothing', async () => {
    apiRequest.mockRejectedValue(new Error('[OFFLINE]'));
    readUserCache.mockResolvedValue(null);
    expect(await loadSubtopicChoices()).toEqual([]);
  });
});
