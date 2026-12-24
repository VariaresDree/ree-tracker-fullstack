// @vitest-environment jsdom
// The simulator end of coming back to a battle. A player who closed the app
// mid-battle used to reopen it with blank answers and the full time limit
// (or not at all); now:
//   - their saved picks come back onto the reshuffled questions, by id;
//   - the clock counts down to the server's deadline, not the phone's;
//   - with no time left, what was saved is submitted at once;
//   - a battle that isn't running for them says why, for the page to route;
//   - the results screen knows when the results are due at the latest.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 't') }) }));
vi.mock('../../services/geminiApi', () => ({ generateQuestionsAI: vi.fn() }));
const api = {
  updateQuestionInBank: vi.fn(), fetchVaultQuestions: vi.fn(), finalizeExamSession: vi.fn(() => Promise.resolve({})),
  syncTelemetryBatch: vi.fn(() => Promise.resolve({})), getAnalyticsProfile: vi.fn(() => Promise.resolve(null)),
  fetchMultiplayerBattle: vi.fn(), fetchSyllabusWeights: vi.fn(), saveBookmark: vi.fn(), removeBookmark: vi.fn(),
};
vi.mock('../../services/dbQueries', () => api);
vi.mock('../../services/bookmarks', () => api);
const reportQuestion = vi.fn();
vi.mock('../../services/reportQuestion', () => ({ reportQuestion: (...a) => reportQuestion(...a) }));
const storeState = { stats: {}, currentSessionId: null, dynamicTOS: {}, queuePendingWrite: vi.fn(), setStats: vi.fn() };
vi.mock('../../store/useStore', () => ({ useStore: { getState: () => storeState } }));
vi.mock('../../store/slices', () => ({
  useEngineActionsSlice: () => ({ dynamicTOS: {}, setStats: vi.fn(), startSession: vi.fn(), endSession: vi.fn(() => Promise.resolve()) }),
}));
vi.mock('../../services/analyticsSync', () => ({ normalizeMicroTopics: (m) => m }));

const { useSimulatorEngine } = await import('./useSimulatorEngine');

const QUESTIONS = [
  { id: 'q1', subject: 'EE', text: 'Q1', options: ['A', 'B', 'C'] },
  { id: 'q2', subject: 'EE', text: 'Q2', options: ['D', 'E', 'F'] },
  { id: 'q3', subject: 'EE', text: 'Q3', options: ['G', 'H', 'I'] },
];

function battle(over = {}) {
  return {
    battle: {
      id: 'ABC123', status: 'IN_PROGRESS', config: { mode: 'custom', subject: 'EE' }, timeLimitSecs: 1800, questions: QUESTIONS,
      timing: { serverNow: Date.now(), endsAt: Date.now() + 20 * 60000, closesAt: Date.now() + 20.5 * 60000, remainingMs: 20 * 60000 },
      me: { answers: { q1: { userAnswer: 'B', confidenceLevel: 'HIGH' }, q3: { userAnswer: 'I', confidenceLevel: 'LOW' } }, finished: false, itemsAnswered: 2 },
      ...over,
    },
  };
}

beforeEach(() => { localStorage.clear(); Object.values(api).forEach((f) => f.mockReset()); });

describe('useSimulatorEngine — coming back to a battle', () => {
  it('restores the saved picks by question and counts down to the server deadline', async () => {
    api.fetchMultiplayerBattle.mockResolvedValue(battle());
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true));
    let status;
    await act(async () => { status = await result.current.startMultiplayerBattle('ABC123'); });

    expect(status).toBe('started');
    const { questions, answers, confidences } = result.current.session;
    const at = (id) => questions.findIndex((q) => q.id === id);
    expect(answers[at('q1')]).toBe('B');
    expect(answers[at('q3')]).toBe('I');
    expect(answers[at('q2')]).toBeUndefined();
    expect(confidences[at('q1')]).toBe('HIGH');
    // 20 minutes left, not the 30-minute limit.
    const left = result.current.examEndTime - Date.now();
    expect(left).toBeGreaterThan(19.9 * 60000);
    expect(left).toBeLessThanOrEqual(20 * 60000);
  });

  // The server says how long is left as it answers: nothing slow may come between that and the clock.
  it('asks the server for the battle after its screens are here', async () => {
    const order = [];
    const screens = async () => { await new Promise((r) => setTimeout(r, 10)); order.push('screens'); };
    api.fetchMultiplayerBattle.mockImplementation(async () => { order.push('battle'); return battle(); });
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true, { screens }));
    await act(() => result.current.startMultiplayerBattle('ABC123'));
    expect(order).toEqual(['screens', 'battle']);
  });

  it("keeps a player's order of questions and choices on every open, and gives each player their own", async () => {
    // Four choices on each, so the orders can differ visibly.
    const four = QUESTIONS.map((q, i) => ({ ...q, options: [`${i}a`, `${i}b`, `${i}c`, `${i}d`] }));
    const open = async (uid) => {
      api.fetchMultiplayerBattle.mockResolvedValue(battle({ questions: four, me: { answers: {}, finished: false } }));
      const { result } = renderHook(() => useSimulatorEngine({ uid }, true));
      await act(() => result.current.startMultiplayerBattle('ABC123'));
      return result.current.session.questions.map((q) => `${q.id}:${q.options.join('')}`).join(' ');
    };
    const first = await open('u1');
    expect(await open('u1')).toBe(first);
    const others = [];
    for (const uid of ['u2', 'u3', 'u4', 'u5']) others.push(await open(uid));
    expect(others.some((o) => o !== first)).toBe(true);
  });

  it('a battle set to one order for everyone gives every player the same questions and choices, in the same order', async () => {
    const four = QUESTIONS.map((q, i) => ({ ...q, options: [`${i}a`, `${i}b`, `${i}c`, `${i}d`] }));
    const open = async (uid) => {
      api.fetchMultiplayerBattle.mockResolvedValue(battle({ questions: four, config: { mode: 'custom', subject: 'EE', sameOrder: true }, me: { answers: {}, finished: false } }));
      const { result } = renderHook(() => useSimulatorEngine({ uid }, true));
      await act(() => result.current.startMultiplayerBattle('ABC123'));
      return result.current.session.questions.map((q) => `${q.id}:${q.options.join('')}`).join(' ');
    };
    const first = await open('u1');
    for (const uid of ['u2', 'u3', 'u4', 'u5']) expect(await open(uid)).toBe(first);
  });

  it('corrects for a phone clock that is off from the server', async () => {
    const data = battle();
    // The server is 5 minutes ahead of this device.
    data.battle.timing = { serverNow: Date.now() + 5 * 60000, endsAt: Date.now() + 15 * 60000, closesAt: Date.now() + 15.5 * 60000, remainingMs: 10 * 60000 };
    api.fetchMultiplayerBattle.mockResolvedValue(data);
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true));
    await act(() => result.current.startMultiplayerBattle('ABC123'));
    expect(result.current.examEndTime - Date.now()).toBeLessThanOrEqual(10 * 60000);
    expect(result.current.examEndTime - Date.now()).toBeGreaterThan(9.9 * 60000);

    // Submitting records when the results are due, on this device's clock.
    await act(() => result.current.submitExam());
    const { resultsBy, pending, pendingAttempts } = result.current.session.diagnostics;
    expect(pending).toBe(true);
    expect(Math.abs(resultsBy - (Date.now() + 10.5 * 60000))).toBeLessThan(2000);
    expect(pendingAttempts.find((a) => a.questionId === 'q1')).toMatchObject({ userAnswer: 'B', confidenceLevel: 'HIGH' });
  });

  it('finishing a battle keeps the sitting’s id, so its review stays one tap away', async () => {
    api.fetchMultiplayerBattle.mockResolvedValue(battle());
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true));
    await act(() => result.current.startMultiplayerBattle('ABC123'));
    await act(() => result.current.submitExam());
    expect(result.current.session.diagnostics.unansweredItems).toBe(1);
    act(() => result.current.applyBattleGrades({ q1: 'B', q2: 'D', q3: 'G' }, {}));
    const d = result.current.session.diagnostics;
    expect(d.pending).toBe(false);
    expect(d.sessionId).toBe('ABC123:u1');
    expect(d.unansweredItems).toBe(1);
    expect(d.pacingItems).toHaveLength(3);
    expect(d.correctItems).toBe(1);
    expect(d.pendingAttempts).toBeUndefined();
  });

  it('reporting a question marks it, so its button says so', async () => {
    api.fetchMultiplayerBattle.mockResolvedValue(battle());
    reportQuestion.mockReset();
    reportQuestion.mockResolvedValue({ status: 'sent' });
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true));
    await act(() => result.current.startMultiplayerBattle('ABC123'));
    await act(() => result.current.handleFlagQuestion('The answer key looks wrong'));
    expect(reportQuestion).toHaveBeenCalledWith(result.current.session.questions[0].id, 'The answer key looks wrong');
    expect(result.current.session.questions[0].isFlagged).toBe(true);
    expect(result.current.session.questions[1].isFlagged).toBeFalsy();
  });

  it('a report that fails leaves the button as it was', async () => {
    api.fetchMultiplayerBattle.mockResolvedValue(battle());
    reportQuestion.mockReset();
    reportQuestion.mockRejectedValue(new Error('nope'));
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true));
    await act(() => result.current.startMultiplayerBattle('ABC123'));
    await act(() => result.current.handleFlagQuestion());
    expect(result.current.session.questions[0].isFlagged).toBeFalsy();
  });

  it('a sitting submitted by the clock says so; one submitted by hand does not', async () => {
    api.fetchMultiplayerBattle.mockResolvedValue(battle());
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true));
    await act(() => result.current.startMultiplayerBattle('ABC123'));
    await act(() => result.current.submitExam());
    expect(result.current.session.diagnostics.timedOut).toBeFalsy();
  });

  it('submits what was saved at once when the time ran out while away', async () => {
    const data = battle();
    data.battle.timing = { serverNow: Date.now(), endsAt: Date.now() - 5000, closesAt: Date.now() + 25000, remainingMs: 0 };
    api.fetchMultiplayerBattle.mockResolvedValue(data);
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true));
    await act(() => result.current.startMultiplayerBattle('ABC123'));
    await waitFor(() => expect(result.current.session.isFinished).toBe(true));
    expect(result.current.session.diagnostics.pendingAttempts.filter((a) => a.userAnswer != null)).toHaveLength(2);
    expect(result.current.session.diagnostics.timedOut).toBe(true);
  });

  it.each([
    ['completed', { status: 'COMPLETED' }],
    ['waiting', { status: 'WAITING' }],
    ['finished', { me: { answers: {}, finished: true, itemsAnswered: 3 } }],
    ['not-a-player', { me: null }],
  ])('does not open the exam room when the battle is %s', async (expected, over) => {
    api.fetchMultiplayerBattle.mockResolvedValue(battle(over));
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, true));
    let status;
    await act(async () => { status = await result.current.startMultiplayerBattle('ABC123'); });
    expect(status).toBe(expected);
    expect(result.current.session.isActive).toBe(false);
    expect(result.current.session.loading).toBe(false);
  });
});
