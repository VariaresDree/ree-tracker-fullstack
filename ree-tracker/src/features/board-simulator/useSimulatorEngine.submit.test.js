// @vitest-environment jsdom
// What handing in a mock does (sent, or kept until it can be), what its results say, and
// how a paper is drawn: pinned before the engine was split into parts (2026-12-25).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 't') });
vi.mock('react-hot-toast', () => ({ default: toast }));
const generateQuestionsAI = vi.fn();
vi.mock('../../services/geminiApi', () => ({ generateQuestionsAI }));
const api = {
  fetchVaultQuestions: vi.fn(), finalizeExamSession: vi.fn(), syncTelemetryBatch: vi.fn(), getAnalyticsProfile: vi.fn(),
  fetchMultiplayerBattle: vi.fn(), fetchSyllabusWeights: vi.fn(), fetchBoardGroups: vi.fn(), saveBookmark: vi.fn(), removeBookmark: vi.fn(),
};
vi.mock('../../services/dbQueries', () => api);
vi.mock('../../services/bookmarks', () => api);
const queued = [];
const storeState = { stats: { streakKept: 1 }, currentSessionId: 'sess-r', dynamicTOS: { EE: ['Machines'] }, queuePendingWrite: (...a) => queued.push(a) };
vi.mock('../../store/useStore', () => ({ useStore: { getState: () => storeState } }));
const setStats = vi.fn(); const endStoreSession = vi.fn(() => Promise.resolve()); const startStoreSession = vi.fn();
const TOS = { EE: ['Machines', 'Circuits'], Mathematics: ['Algebra'], ESAS: ['Physics'] };
vi.mock('../../store/slices', () => ({ useEngineActionsSlice: () => ({ dynamicTOS: TOS, setStats, startSession: startStoreSession, endSession: endStoreSession }) }));
vi.mock('../../services/analyticsSync', () => ({ normalizeMicroTopics: (m) => ({ normalized: m }) }));

const { useSimulatorEngine } = await import('./useSimulatorEngine');
const { startFullBoard, loadFullBoard, recordSection } = await import('./fullBoard');

const Q = [
  { id: 'q1', subject: 'EE', subtopic: 'Machines', text: 'Q1', options: ['A', 'B'], answer: 'A' },
  { id: 'q2', subject: 'EE', subtopic: 'Machines', text: 'Q2', options: ['A', 'B'], answer: 'A' },
  { id: 'q3', subject: 'Mathematics', subtopic: 'Algebra', text: 'Q3', options: ['A', 'B'], answer: 'A' },
  { id: 'q4', subject: 'ESAS', subtopic: 'Physics', text: 'Q4', options: ['A', 'B'], answer: 'A' },
];
const bank = (subject, topic, n) => Array.from({ length: n }, (_, i) => ({ id: `${subject}-${topic}-${i}`, subject, subtopic: topic, text: `${topic} ${i}`, options: ['A', 'B'], answer: 'A' }));
const RETAKE = { mode: 'subject', subject: 'Mixed', isPrcStandard: false, count: 4, source: 'retake', cognitiveFocus: 'mixed', retake: { sourceSessionId: 's1', kind: 'assigned', assignedExamId: 'x1' }, retakeQuestions: Q };

beforeEach(() => {
  localStorage.clear(); queued.length = 0;
  [toast, toast.error, toast.success, setStats, endStoreSession, startStoreSession, generateQuestionsAI, ...Object.values(api)].forEach((f) => f.mockReset());
  toast.loading.mockReturnValue('t'); endStoreSession.mockResolvedValue();
  api.syncTelemetryBatch.mockResolvedValue({}); api.finalizeExamSession.mockResolvedValue({}); api.getAnalyticsProfile.mockResolvedValue(null); api.fetchBoardGroups.mockResolvedValue(null);
});

// Q1 right and sure, Q2 wrong and sure, Q3 wrong and unsure, Q4 left blank (Q2 marked).
async function sat({ online = true, config = RETAKE } = {}) {
  const view = renderHook(() => useSimulatorEngine({ uid: 'u1' }, online));
  const r = view.result;
  await act(() => r.current.startSimulation(config));
  const at = (id) => r.current.session.questions.findIndex((q) => q.id === id);
  for (const [id, answer, sure] of [['q1', 'A', 'HIGH'], ['q2', 'B', 'HIGH'], ['q3', 'B', 'LOW']]) {
    act(() => r.current.handleIndexChange(at(id)));
    act(() => r.current.handleSelectOption(answer));
    act(() => r.current.handleSelectConfidence(sure));
  }
  act(() => r.current.toggleMarked(at('q2')));
  await act(() => r.current.submitExam());
  return r;
}
const sessionId = () => startStoreSession.mock.calls.at(-1)[0].sessionId;
const META = { kind: 'assigned', isPrcStandard: false, targetSubject: 'Mixed', markedQuestionIds: ['q2'], assignedExamId: 'x1', optionOrder: expect.anything() };

describe('handing in a mock', () => {
  it('sends the answers, then closes the sitting, and takes the server’s numbers', async () => {
    api.getAnalyticsProfile.mockResolvedValue({ data: { profile: { globalStreak: 4 }, activityCalendar: { d: 1 }, microTopics: { m: 1 }, matrix: { hc: 1 } } });
    let draftThen;
    api.syncTelemetryBatch.mockImplementation(async () => { draftThen = localStorage.getItem('ree_sim_cache'); return {}; });
    await sat();
    expect(draftThen).not.toBeNull(); // on this device until the answers are safe
    expect(api.syncTelemetryBatch.mock.invocationCallOrder[0]).toBeLessThan(api.finalizeExamSession.mock.invocationCallOrder[0]);
    const [uid, sid, subject, mode, attempts] = api.syncTelemetryBatch.mock.calls[0];
    expect([uid, sid, subject, mode]).toEqual(['u1', sessionId(), 'Mixed', 'BOARD_SIM']);
    expect(Object.fromEntries(attempts.map((a) => [a.questionId, [a.isCorrect, a.userAnswer, a.confidenceLevel, a.blank]]))).toEqual({
      q1: [true, 'A', 'HIGH', undefined], q2: [false, 'B', 'HIGH', undefined], q3: [false, 'B', 'LOW', undefined], q4: [false, undefined, undefined, true],
    });
    expect(attempts.map((a) => a.itemIndex)).toEqual([0, 1, 2, 3]);
    expect(attempts[0].clientAttemptId).toBe(`${sid}:${attempts[0].questionId}`);
    expect(api.finalizeExamSession).toHaveBeenCalledWith(sid, META);
    expect(setStats).toHaveBeenCalledWith({ streakKept: 1, globalStreak: 4, activityCalendar: { d: 1 }, microTopics: { normalized: { m: 1 } }, matrix: { hc: 1 } });
    expect(queued).toEqual([]);
    expect(localStorage.getItem('ree_sim_cache')).toBeNull();
    expect(endStoreSession).toHaveBeenCalled();
  });

  it.each([
    ['the server refused', true, new Error('500'), /Not synced yet/],
    ['the connection dropped', true, new Error('[OFFLINE]'), /queued; your results will sync/],
    ['the device was offline', false, null, /saved on this device/],
  ])('keeps the answers, then the closing, in that order: %s', async (_, online, error, says) => {
    if (error) api.syncTelemetryBatch.mockRejectedValue(error);
    const r = await sat({ online });
    expect(api.syncTelemetryBatch).toHaveBeenCalledTimes(online ? 1 : 0);
    expect(api.finalizeExamSession).not.toHaveBeenCalled();
    expect(queued.map(([path, method]) => [path, method])).toEqual([['/api/analytics/telemetry-bulk', 'POST'], [`/api/exams/sessions/${encodeURIComponent(sessionId())}/finalize`, 'POST']]);
    expect(queued[0][2]).toMatchObject({ sessionId: sessionId(), targetSubject: 'Mixed', mode: 'BOARD_SIM' });
    expect(queued[0][2].attempts.every((a) => a.offline === true)).toBe(true);
    expect(queued[1][2]).toEqual(META);
    expect(toast.mock.calls.some(([m]) => says.test(m))).toBe(true);
    expect(r.current.session.isFinished).toBe(true);
    expect(localStorage.getItem('ree_sim_cache')).toBeNull();
  });

  it('when only the closing fails, only the closing is kept', async () => {
    api.finalizeExamSession.mockRejectedValue(new Error('409'));
    await sat();
    expect(queued.map(([path]) => path)).toEqual([`/api/exams/sessions/${encodeURIComponent(sessionId())}/finalize`]);
  });

  it('says what went wrong and why', async () => {
    const { diagnostics: d, score, questions } = (await sat({ config: { ...RETAKE, retake: { sourceSessionId: 's1' } } })).current.session;
    expect(score).toBe(25);
    expect(d).toMatchObject({ score: 25, totalItems: 4, correctItems: 1, unansweredItems: 1, subjectScores: { EE: 50, Math: 0, ESAS: 0 }, sessionId: sessionId(), timedOut: false });
    expect(d.verdict).toBe('FAILED');
    expect(d.blindSpots.map((q) => q.id)).toEqual(['q2']);
    expect([...d.weakTopicDetails].sort((a, b) => (a.topic < b.topic ? -1 : 1))).toEqual([{ topic: 'Algebra', subject: 'Mathematics' }, { topic: 'Machines', subject: 'EE' }, { topic: 'Physics', subject: 'ESAS' }]);
    expect(d.pacingItems.map((p) => p.order)).toEqual([1, 2, 3, 4]);
    expect(questions.find((q) => q.id === 'q4')).toMatchObject({ userAnswer: null, userConf: null });
  });

  it('an assigned exam is scored under its one subject', async () => {
    expect((await sat()).current.session.diagnostics.subjectScores).toEqual({ Math: null, ESAS: null, EE: 25 });
  });

  it('a full board banks each section, and closes once, with every section’s marks', async () => {
    const board = startFullBoard('board-1', Date.now());
    const section = (i) => ({ ...RETAKE, retake: undefined, fullBoard: { sessionId: 'board-1', sectionIndex: i } });
    const first = await sat({ config: section(0) });
    expect(api.finalizeExamSession).not.toHaveBeenCalled();
    expect(first.current.session.diagnostics.sessionId).toBeNull();
    expect(loadFullBoard().sections[0]).toMatchObject({ correct: 1, total: 4, answered: 3, markedQuestionIds: ['q2'] });
    expect(loadFullBoard().sectionIndex).toBe(board.sectionIndex + 1);
    recordSection(loadFullBoard(), 1, { correct: 1, total: 4, timeTakenSecs: 1, answered: 4, markedQuestionIds: ['other'] });
    await sat({ config: section(2) });
    expect(api.finalizeExamSession).toHaveBeenCalledTimes(1);
    expect(api.finalizeExamSession).toHaveBeenCalledWith('board-1', expect.objectContaining({ kind: 'full-board', targetSubject: 'Full board', markedQuestionIds: ['q2', 'other'] }));
  });
});

describe('drawing a paper', () => {
  const start = async (config, online = true) => {
    const { result } = renderHook(() => useSimulatorEngine({ uid: 'u1' }, online));
    await act(() => result.current.startSimulation({ cognitiveFocus: 'mixed', timeLimitMins: 30, ...config }));
    return result.current;
  };

  it('one subject on the PRC clock: its items and its time', async () => {
    api.fetchVaultQuestions.mockResolvedValue([...bank('EE', 'Machines', 80), ...bank('EE', 'Circuits', 80)]);
    const e = await start({ mode: 'subject', subject: 'EE', isPrcStandard: true, source: 'library', subtopic: 'Machines' });
    expect(e.session.questions).toHaveLength(100);
    expect(e.examTotalSecs).toBe(6 * 3600);
    expect(api.fetchVaultQuestions.mock.calls[0].slice(0, 2)).toEqual(['EE', 'All']);
  });

  it('a mixed paper splits by the board’s weights', async () => {
    api.fetchSyllabusWeights.mockResolvedValue({ Mathematics: 0.25, ESAS: 0.3, EE: 0.45 });
    api.fetchVaultQuestions.mockImplementation(async (subject) => bank(subject, TOS[subject][0], 60));
    const e = await start({ mode: 'blended', subject: 'Mixed', isPrcStandard: true, source: 'library' });
    const count = (s) => e.session.questions.filter((q) => q.subject === s).length;
    expect([count('Mathematics'), count('ESAS'), count('EE')]).toEqual([25, 30, 45]);
  });

  it('a custom mock: two minutes an item, and says so when the bank is short', async () => {
    api.fetchVaultQuestions.mockResolvedValue(bank('EE', 'Machines', 7));
    const e = await start({ mode: 'custom', subject: 'EE', count: 20, source: 'library', subtopic: 'Machines', subtopicId: 'st1' });
    expect(e.examTotalSecs).toBe(2400);
    expect(e.session.questions).toHaveLength(7);
    expect(toast).toHaveBeenCalledWith('Only 7 questions were available for this mock.');
    // Asked again for more once the first ask came back short.
    expect(api.fetchVaultQuestions.mock.calls.map((c) => c[2]).at(-1)).toBe(2000);
    expect(api.fetchVaultQuestions.mock.calls[0]).toEqual(['EE', 'Machines', expect.any(Number), 'random', { subtopicId: 'st1', topics: undefined }]);
  });

  it('AI questions need a connection, and come three to a call', async () => {
    expect((await start({ mode: 'custom', subject: 'EE', count: 6, source: 'ai' }, false)).session.error).toMatch(/offline/);
    generateQuestionsAI.mockImplementation(async (s, t) => bank(s, `${t}-${generateQuestionsAI.mock.calls.length}`, 3));
    const e = await start({ mode: 'custom', subject: 'EE', count: 6, source: 'ai' });
    expect(generateQuestionsAI).toHaveBeenCalledTimes(2);
    expect(e.session.questions).toHaveLength(6);
  });

  it('nothing to draw is said, and nothing starts', async () => {
    api.fetchVaultQuestions.mockResolvedValue([]);
    const e = await start({ mode: 'custom', subject: 'EE', count: 5, source: 'library' });
    expect(e.session).toMatchObject({ isActive: false, loading: false, error: 'No questions match these settings yet.' });
    expect((await start({ mode: 'custom', subject: 'EE', count: 5, source: 'retake', retakeQuestions: [] })).session.error).toMatch(/nothing to retake/);
  });
});
