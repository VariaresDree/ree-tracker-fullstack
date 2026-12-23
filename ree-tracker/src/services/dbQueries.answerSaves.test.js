// @vitest-environment jsdom
// The questions a learner is offered next are asked for only once the answers
// they just gave are saved (services/answerSaves), through the real requests.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../config/firebaseDb', () => ({ auth: { currentUser: { uid: 'u1', getIdToken: async () => 't' } } }));
const { fetchFeatureFlags, fetchSmartDrillQuestions, fetchSrsDue, fetchTodayLoop } = await import('./dbQueries');
const { listAssignedExams } = await import('../features/assigned-exams/assignedExamsApi');
const { trackSave } = await import('./answerSaves');

const asked = [];
beforeEach(() => {
  asked.length = 0;
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  vi.stubGlobal('fetch', vi.fn(async (url) => { asked.push(new URL(url).pathname); return new Response('{"items":[]}', { status: 200, headers: { 'Content-Type': 'application/json' } }); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const settle = () => new Promise((r) => { setTimeout(r, 20); });

describe('requests that follow a save', () => {
  it.each([
    ['today’s loop', fetchTodayLoop], ['a drill', fetchSmartDrillQuestions], ['due reviews', fetchSrsDue], ['the assigned sets', () => listAssignedExams({ fresh: true })],
  ])('%s waits for it', async (_, ask) => {
    let land;
    trackSave(new Promise((r) => { land = r; }));
    const reply = ask();
    await settle();
    expect(asked).toEqual([]);
    land();
    await reply;
    expect(asked).toHaveLength(1);
  });

  it('the rest don’t', async () => {
    let land;
    trackSave(new Promise((r) => { land = r; }));
    await fetchFeatureFlags();
    expect(asked).toEqual(['/api/config/flags']);
    land();
    await settle();
  });
});
