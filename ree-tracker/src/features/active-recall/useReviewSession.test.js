// @vitest-environment jsdom
// useReviewSession: the bookmarks source (new: bookmarks could be saved but
// never practised) and the end-of-session summary (new: a session used to end
// on a toast). The store and network are mocked; the hook runs for real.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), dismiss: vi.fn(), loading: vi.fn(() => 'id') });
  return { default: toast };
});
vi.mock('../../services/geminiApi', () => ({ generateQuestionsAI: vi.fn(), generateMasterExplanation: vi.fn() }));
vi.mock('../../services/bookmarks', () => ({
  fetchBookmarks: vi.fn(),
  saveBookmark: vi.fn(),
  removeBookmark: vi.fn(),
}));
vi.mock('../../services/offlinePack', () => ({ getOfflineQuestions: vi.fn() }));
vi.mock('../../services/dbQueries', () => ({
  fetchVaultQuestions: vi.fn(),
  fetchSmartDrillQuestions: vi.fn(),
  fetchSrsDue: vi.fn(),
  fetchTodayLoop: vi.fn(),
  fetchNextItem: vi.fn(),
  apiRequest: vi.fn(() => Promise.resolve({})),
  updateQuestionInBank: vi.fn(),
  saveQuestionToBank: vi.fn(),
  saveBookmark: vi.fn(),
  removeBookmark: vi.fn(),
}));
const loadSrsSummaryOnce = vi.fn(() => Promise.resolve({ due: 0 }));
vi.mock('../../hooks/useSrsSummary', () => ({ loadSrsSummaryOnce: () => loadSrsSummaryOnce() }));
const syncDashboardStats = vi.fn(() => Promise.resolve(null));
vi.mock('../../services/analyticsSync', () => ({ syncDashboardStats: (...a) => syncDashboardStats(...a) }));
const forgetAssignedExams = vi.fn();
vi.mock('../assigned-exams/assignedExamsApi', () => ({ forgetAssignedExams: () => forgetAssignedExams() }));
const engine = {
  dynamicTOS: {},
  setStats: vi.fn(),
  recordAttempt: vi.fn(),
  queuePendingWrite: vi.fn(),
  startSession: vi.fn(),
  endSession: vi.fn(() => Promise.resolve()),
  holdPractice: vi.fn(() => 'hold-1'),
  releasePractice: vi.fn(),
};
let syncQueue = [];
const reportQuestion = vi.fn();
vi.mock('../../services/reportQuestion', () => ({ reportQuestion: (...a) => reportQuestion(...a) }));
vi.mock('../../store/slices', () => ({ useEngineActionsSlice: () => engine }));
vi.mock('../../store/useStore', () => ({ useStore: { getState: () => ({ stats: {}, dynamicTOS: {}, syncQueue }) } }));

const toast = (await import('react-hot-toast')).default;
const { fetchBookmarks } = await import('../../services/bookmarks');
const { getOfflineQuestions } = await import('../../services/offlinePack');
const { apiRequest, fetchSmartDrillQuestions, fetchSrsDue, fetchTodayLoop, fetchNextItem, fetchVaultQuestions } = await import('../../services/dbQueries');
const { generateMasterExplanation } = await import('../../services/geminiApi');
const { useReviewSession } = await import('./useReviewSession');
const { adaptivePreset, bookmarksPreset, drillPreset, itemsPreset, todayLoopPreset, unseenPreset } = await import('./presets');

const q = (id, subject, subtopic) => ({ id, subject, subtopic, text: `Q ${id}`, options: ['A', 'B', 'C', 'D'], answer: 'A' });
const saved = [q('b1', 'EE', 'Protection'), q('b2', 'Mathematics', 'Calculus'), q('b3', 'EE', 'Machines'), q('b4', 'Math', 'Algebra')];

const setup = (online = true) => renderHook(() => useReviewSession({ uid: 'u1' }, online));

beforeEach(() => {
  vi.clearAllMocks();
  syncQueue = [];
  fetchBookmarks.mockResolvedValue(saved);
});

describe('questions never answered', () => {
  it('asks the server for them, with no due reviews among them', async () => {
    fetchVaultQuestions.mockResolvedValue([q('n1', 'EE', 'Machines'), q('n2', 'EE', 'Machines')]);
    const { result } = setup();
    await act(() => result.current.startSession(unseenPreset({ subject: 'EE', topic: 'Machines' })));
    expect(fetchVaultQuestions).toHaveBeenCalledWith('EE', 'Machines', expect.any(Number), 'random', expect.objectContaining({ fresh: true }));
    expect(fetchSrsDue).not.toHaveBeenCalled();
    expect(result.current.session.questions).toHaveLength(2);
  });

  it('none left, or offline, says so and stays on setup', async () => {
    fetchVaultQuestions.mockResolvedValue([]);
    const { result } = setup();
    await act(() => result.current.startSession(unseenPreset({ subject: 'EE' })));
    expect(result.current.session.emptyMessage).toMatch(/answered every question here/);
    const offline = setup(false);
    await act(() => offline.result.current.startSession(unseenPreset()));
    expect(offline.result.current.session.emptyMessage).toMatch(/needs a connection/);
  });
});

describe('bookmarks source', () => {
  it('practises the saved questions, and shows them as bookmarked', async () => {
    const { result } = setup();
    await act(() => result.current.startSession(bookmarksPreset(20)));
    expect(fetchBookmarks).toHaveBeenCalledWith({ limit: 100 });
    expect(result.current.session.isActive).toBe(true);
    expect(result.current.session.questions.map((x) => x.id).sort()).toEqual(['b1', 'b2', 'b3', 'b4']);
    expect([...result.current.bookmarks].sort()).toEqual(['b1', 'b2', 'b3', 'b4']);
  });

  it('one subject keeps only that subject’s bookmarks, whatever spelling they were saved under', async () => {
    const { result } = setup();
    await act(() => result.current.startSession({ ...bookmarksPreset(20), studyMode: 'subject', subject: 'Mathematics' }));
    expect(result.current.session.questions.map((x) => x.id).sort()).toEqual(['b2', 'b4']);
  });

  it('no bookmarks, or offline, says so and stays on setup', async () => {
    fetchBookmarks.mockResolvedValue([]);
    const { result } = setup();
    await act(() => result.current.startSession(bookmarksPreset()));
    expect(result.current.session.isActive).toBe(false);
    // Said on the setup screen, not as a fading error (2026-11-13).
    expect(result.current.session.emptyMessage).toMatch(/No bookmarks yet/);
    expect(toast.error).not.toHaveBeenCalled();

    const offline = setup(false);
    await act(() => offline.result.current.startSession(bookmarksPreset()));
    expect(offline.result.current.session.emptyMessage).toMatch(/aren’t on this device yet/);
  });

  it('offline with a copy on the device, the session runs', async () => {
    fetchBookmarks.mockResolvedValue([{ id: 'b1', text: 'Saved', options: ['A', 'B'], answer: 'A', subject: 'EE', subtopic: 'Machines' }]);
    const { result } = setup(false);
    await act(() => result.current.startSession(bookmarksPreset()));
    expect(result.current.session.isActive).toBe(true);
    expect(result.current.session.questions[0].id).toBe('b1');
  });
});

describe('end-of-session summary', () => {
  const answer = async (result, option) => {
    act(() => result.current.setSession((s) => ({ ...s, confidence: 'HIGH' })));
    act(() => result.current.handleAnswerSelection(option));
  };

  it('remembers a session was Today’s five until its summary, and not in the next one', async () => {
    const { result } = setup(false);
    await act(() => result.current.startSession({ ...itemsPreset([q('d1', 'EE', 'Machines')], { keepOrder: true }), daily: true }));
    expect(result.current.config.daily).toBeUndefined();
    await answer(result, 'A');
    await act(() => result.current.endSession());
    expect(result.current.lastSummary.config).toMatchObject({ daily: true, keepOrder: true });
    await act(() => result.current.startSession(itemsPreset([q('d2', 'EE', 'Machines')])));
    await answer(result, 'A');
    await act(() => result.current.endSession());
    expect(result.current.lastSummary.config.daily).toBeUndefined();
  });

  it('summarizes what was answered, and "again" repeats the same session', async () => {
    fetchSmartDrillQuestions.mockResolvedValue({ items: [q('d1', 'EE', 'Protection'), q('d2', 'EE', 'Protection')] });
    const { result } = setup();
    await act(() => result.current.startSession(drillPreset({ topic: 'Protection', subject: 'EE', count: 2 })));
    await answer(result, 'A');
    act(() => result.current.loadNextQuestion());
    await answer(result, 'B');
    await act(() => result.current.endSession());

    const s = result.current.lastSummary;
    expect(s).toMatchObject({ total: 2, correct: 1, accuracy: 50, confidentMisses: 1, missedCount: 1 });
    // One miss isn't a weak topic (two are: buildSessionSummary).
    expect(s.weakest).toBeNull();
    expect(s.config).toMatchObject({ source: 'smart-drill', drillTopic: 'Protection', drillSubject: 'EE' });
    expect(result.current.session.isActive).toBe(false);

    act(() => result.current.clearSummary());
    expect(result.current.lastSummary).toBeNull();
  });

  it('a drill that leans on a weak subtopic says which, with the record behind it', async () => {
    fetchSmartDrillQuestions.mockResolvedValue({
      items: [q('d1', 'EE', 'Protection')],
      weakAreas: [{ topic: 'Protection', subject: 'EE', subtopic: { id: 's-relay', name: 'Relays', answered: 9, correct: 2 } }],
    });
    const { result } = setup();
    await act(() => result.current.startSession(drillPreset({ topic: 'Protection', subject: 'EE', count: 1 })));
    expect(result.current.session.offlineNote).toBe('More from Relays, where you have 2 of 9 right.');
  });

  it('an untargeted drill after a targeted one replays untargeted', async () => {
    fetchSmartDrillQuestions.mockResolvedValue({ items: [q('d1', 'EE', 'Protection')] });
    const { result } = setup();
    await act(() => result.current.startSession(drillPreset({ topic: 'Protection', subject: 'EE', count: 1 })));
    await act(() => result.current.endSession());
    // A preset without target keys: the form config still holds Protection.
    // eslint-disable-next-line no-unused-vars
    const { drillTopic, drillSubject, drillTopicId, drillMode, ...untargeted } = drillPreset({ count: 1 });
    await act(() => result.current.startSession(untargeted));
    expect(result.current.config.drillTopic).toBe('Protection');
    await answer(result, 'A');
    await act(() => result.current.endSession());
    expect(result.current.lastSummary.config).toMatchObject({ drillTopic: null, drillSubject: null });
  });

  it('nothing answered, no summary', async () => {
    const { result } = setup();
    await act(() => result.current.startSession(bookmarksPreset()));
    await act(() => result.current.endSession());
    expect(result.current.lastSummary).toBeNull();
  });
});

describe('flag, AI explanation and leaving mid-session', () => {

  const startTwo = async (result) => {
    fetchBookmarks.mockResolvedValue([q('b1', 'EE', 'Protection'), q('b2', 'EE', 'Machines')]);
    await act(() => result.current.startSession(bookmarksPreset(2)));
  };

  it('flags the question it was asked about, even after moving on', async () => {
    let resolveFlag;
    reportQuestion.mockImplementation(() => new Promise((r) => { resolveFlag = r; }));
    const { result } = setup();
    await startTwo(result);
    const first = result.current.session.questions[0].id;
    let flagging;
    act(() => { flagging = result.current.handleFlagQuestion(); });
    act(() => result.current.setSession((s) => ({ ...s, currentIndex: 1 })));
    await act(async () => { resolveFlag(); await flagging; });
    const byId = Object.fromEntries(result.current.session.questions.map((x) => [x.id, x]));
    expect(byId[first].isFlagged).toBe(true);
    expect(Object.values(byId).filter((x) => x.isFlagged)).toHaveLength(1);
  });

  it('keeps an explanation with its own question, and never writes the shared solution', async () => {
    let resolveAi;
    generateMasterExplanation.mockImplementation(() => new Promise((r) => { resolveAi = r; }));
    const { result } = setup();
    await startTwo(result);
    const [first, second] = result.current.session.questions;
    let explaining;
    act(() => { explaining = result.current.explainQuestion(first); });
    expect(result.current.aiLoading).toBe(true);
    act(() => result.current.setSession((s) => ({ ...s, currentIndex: 1 })));
    await waitFor(() => expect(resolveAi).toBeDefined());
    await act(async () => { resolveAi('Worked solution for the first'); await explaining; });
    // The current (second) question has none; the first keeps its own.
    expect(result.current.aiText).toBeNull();
    act(() => result.current.setSession((s) => ({ ...s, currentIndex: 0 })));
    expect(result.current.aiText).toBe('Worked solution for the first');
    expect(second.id).not.toBe(first.id);
    // Never written to the shared question.
    expect(apiRequest).not.toHaveBeenCalledWith(expect.stringMatching(/\/cache$/), expect.anything(), expect.anything());
  });

  it('a failed explanation resolves to null instead of saving an apology', async () => {
    generateMasterExplanation.mockRejectedValue(new Error('down'));
    const { result } = setup();
    await startTwo(result);
    let text;
    await act(async () => { text = await result.current.explainQuestion(result.current.session.questions[0]); });
    expect(text).toBeNull();
    expect(result.current.aiText).toBeNull();
  });

  it('leaving mid-session queues the study-session record and closes the session', async () => {
    const { result, unmount } = setup();
    await startTwo(result);
    act(() => result.current.setSession((s) => ({ ...s, confidence: 'MED' })));
    act(() => result.current.handleAnswerSelection('A'));
    unmount();
    expect(engine.queuePendingWrite).toHaveBeenCalledWith(
      '/api/analytics/study-sessions', 'POST',
      expect.objectContaining({ totalQuestions: 1, correctAnswers: 1 }),
    );
    expect(engine.endSession).toHaveBeenCalled();
  });

  it('keeps a running session on the device, and goes back to the next item', async () => {
    const { result, unmount } = setup();
    await startTwo(result);
    const [first, second] = result.current.session.questions;
    act(() => result.current.setSession((s) => ({ ...s, confidence: 'MED' })));
    act(() => result.current.handleAnswerSelection(first.answer));
    unmount();

    const again = setup();
    expect(again.result.current.savedSession.totalAnswered).toBe(1);
    expect(again.result.current.session.isActive).toBe(false);
    act(() => again.result.current.resumeSession());
    const { session } = again.result.current;
    expect(session.isActive).toBe(true);
    expect(session.questions[session.currentIndex].id).toBe(second.id);
    expect(session).toMatchObject({ isAnswered: false, totalAnswered: 1, correctHits: 1 });
    expect(again.result.current.savedSession).toBeNull();
  });

  it('coming back doesn’t record what leaving already recorded', async () => {
    const { result, unmount } = setup();
    await startTwo(result);
    const [first] = result.current.session.questions;
    act(() => result.current.setSession((s) => ({ ...s, confidence: 'MED' })));
    act(() => result.current.handleAnswerSelection(first.answer));
    unmount();
    expect(engine.queuePendingWrite).toHaveBeenCalledTimes(1);

    const again = setup();
    act(() => again.result.current.resumeSession());
    await act(() => again.result.current.endSession());
    expect(apiRequest).not.toHaveBeenCalledWith('/api/analytics/study-sessions', 'POST', expect.anything());
    expect(engine.queuePendingWrite).toHaveBeenCalledTimes(1);
    // The summary still covers the whole session.
    expect(again.result.current.lastSummary.total).toBe(1);
  });

  it('a session that ended leaves nothing to go back to', async () => {
    const { result } = setup();
    await startTwo(result);
    act(() => result.current.setSession((s) => ({ ...s, confidence: 'MED' })));
    act(() => result.current.handleAnswerSelection('A'));
    await act(() => result.current.endSession());
    expect(localStorage.getItem('ree_practice_cache')).toBeNull();
  });

  it('discarding forgets it', async () => {
    const first = setup();
    await startTwo(first.result);
    first.unmount();
    const again = setup();
    expect(again.result.current.savedSession).not.toBeNull();
    act(() => again.result.current.discardSavedSession());
    expect(again.result.current.savedSession).toBeNull();
    expect(localStorage.getItem('ree_practice_cache')).toBeNull();
  });

  it('leaving after the session ended records nothing more', async () => {
    const { result, unmount } = setup();
    await startTwo(result);
    act(() => result.current.setSession((s) => ({ ...s, confidence: 'MED' })));
    act(() => result.current.handleAnswerSelection('A'));
    await act(() => result.current.endSession());
    engine.queuePendingWrite.mockClear();
    unmount();
    expect(engine.queuePendingWrite).not.toHaveBeenCalled();
  });
});

describe('shuffled choices', () => {
  const four = (id) => ({ id, subject: 'EE', subtopic: 'Machines', text: `Q ${id}`, options: [`${id}-key`, `${id}-b`, `${id}-c`, `${id}-d`], answer: `${id}-key` });
  const set = ['s1', 's2', 's3', 's4', 's5', 's6'].map(four);
  const orders = (result) => result.current.session.questions.map((x) => `${x.id}:${x.options.join(',')}`).sort().join(' ');

  it("shows each question's choices in this session's order, the same all session long, and grades by text", async () => {
    const { result, rerender } = setup();
    await act(() => result.current.startSession(itemsPreset(set)));
    const shown = result.current.session.questions;
    for (const x of shown) expect([...x.options].sort()).toEqual([...set.find((y) => y.id === x.id).options].sort());
    // Not every key is still at A: the stored order isn't what's shown.
    expect(shown.some((x) => x.options[0] !== x.answer)).toBe(true);
    rerender();
    expect(result.current.session.questions).toEqual(shown);
    // Picking the key, wherever it now sits, is right.
    act(() => result.current.setSession((st) => ({ ...st, confidence: 'MED' })));
    act(() => result.current.handleAnswerSelection(shown[0].answer));
    expect(result.current.session.wrongSelection).toBeNull();
    expect(result.current.session.correctHits).toBe(1);
  });

  it('draws a new order for a new session (Practise again included)', async () => {
    const seen = new Set();
    for (let i = 0; i < 4; i += 1) {
      const { result } = setup();
      await act(() => result.current.startSession(itemsPreset(set)));
      seen.add(orders(result));
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('items source (a past sitting’s misses)', () => {
  it('practises exactly the items handed over, offline too, without keeping them in the form', async () => {
    const items = [q('m1', 'EE', 'Machines'), q('m2', 'Mathematics', 'Calculus')];
    const { result } = setup(false);
    await act(() => result.current.startSession(itemsPreset(items)));
    expect(result.current.session.isActive).toBe(true);
    expect(result.current.session.questions.map((x) => x.id).sort()).toEqual(['m1', 'm2']);
    expect(result.current.config.items).toBeUndefined();
    expect(result.current.config.source).toBe('items');
  });

  it('keeps an assigned exam’s numbered order when asked, and never keeps the ask in the form', async () => {
    const items = Array.from({ length: 12 }, (_, i) => q(`n${i + 1}`, 'Mathematics', 'Algebra'));
    const { result } = setup(false);
    await act(() => result.current.startSession(itemsPreset(items, { keepOrder: true })));
    expect(result.current.session.questions.map((x) => x.id)).toEqual(items.map((x) => x.id));
    expect(result.current.config.keepOrder).toBeUndefined();
  });

  it('says so when there is nothing to practise', async () => {
    const { result } = setup();
    await act(() => result.current.startSession(itemsPreset([])));
    expect(result.current.session.isActive).toBe(false);
    expect(result.current.session.emptyMessage).toBe("There's nothing to practise from that sitting.");
  });
});

describe('AI source', () => {
  it('"All subjects" asks the model for one real subject and one of its topics', async () => {
    const { generateQuestionsAI } = await import('../../services/geminiApi');
    const { saveQuestionToBank } = await import('../../services/dbQueries');
    generateQuestionsAI.mockResolvedValue([q(null, 'EE', 'Machines')].map((x, i) => ({ ...x, id: undefined, text: `AI ${i}` })));
    saveQuestionToBank.mockResolvedValue('new-id');
    const { result } = setup();
    await act(() => result.current.startSession({ source: 'ai', subject: 'All', subtopic: 'All', studyMode: 'interleaved', count: 1, sessionMode: 'mcq', cognitiveFocus: 'mixed' }));
    const [subject, topic] = generateQuestionsAI.mock.calls[0];
    expect(['Mathematics', 'ESAS', 'EE']).toContain(subject);
    expect(topic).not.toBe('General');
    expect(result.current.safeTOS[subject]).toContain(topic);
  });

  it('with no live syllabus, the subject lists fall back to the built-in one', () => {
    const { result } = setup();
    expect(Object.keys(result.current.safeTOS)).toEqual(expect.arrayContaining(['Mathematics', 'ESAS', 'EE']));
  });
});

describe("today's loop source", () => {
  const ordered = [q('e1', 'EE', 'Machines'), q('s1', 'ESAS', 'Chemistry'), q('e2', 'EE', 'Protection'), q('m1', 'Mathematics', 'Calculus')];

  it('keeps the server’s board-weight order, and the summary carries the cards due', async () => {
    const { result } = setup();
    await act(() => result.current.startSession(todayLoopPreset({ items: ordered, cardsDue: 4 })));
    expect(fetchTodayLoop).not.toHaveBeenCalled();
    expect(result.current.session.questions.map((x) => x.id)).toEqual(['e1', 's1', 'e2', 'm1']);
    act(() => result.current.setSession((st) => ({ ...st, confidence: 'HIGH' })));
    act(() => result.current.handleAnswerSelection('A'));
    await act(() => result.current.endSession());
    expect(result.current.lastSummary.config).toMatchObject({ source: 'today-loop', cardsDue: 4 });
    expect(result.current.lastSummary.config.items.map((x) => x.id)).toEqual(['e1', 's1', 'e2', 'm1']);
  });

  it('loads the loop itself when started without one', async () => {
    fetchTodayLoop.mockResolvedValue({ items: ordered, cardsDue: 0 });
    const { result } = setup();
    await act(() => result.current.startSession(todayLoopPreset()));
    expect(fetchTodayLoop).toHaveBeenCalledTimes(1);
    expect(result.current.session.questions.map((x) => x.id)).toEqual(['e1', 's1', 'e2', 'm1']);
  });

  it('says you are caught up when the loop is empty', async () => {
    fetchTodayLoop.mockResolvedValue({ items: [], cardsDue: 0 });
    const { result } = setup();
    await act(() => result.current.startSession(todayLoopPreset()));
    expect(result.current.session.isActive).toBe(false);
    expect(result.current.session.emptyMessage).toMatch(/caught up/);
  });

  it('offline, it draws from the device and says so, without asking the server', async () => {
    fetchTodayLoop.mockClear();
    getOfflineQuestions.mockResolvedValue(['a', 'b', 'c'].map((id) => ({ id, text: `Q ${id}`, options: ['A', 'B'], answer: 'A', subject: 'EE', subtopic: 'Machines' })));
    const { result } = setup(false);
    await act(() => result.current.startSession(todayLoopPreset()));
    expect(fetchTodayLoop).not.toHaveBeenCalled();
    expect(result.current.session.isActive).toBe(true);
    expect(result.current.session.questions).toHaveLength(3);
    expect(result.current.session.offlineNote).toMatch(/not today’s loop/);
  });

  it('a request that finds no connection falls back too, though the app still thought it was online', async () => {
    fetchTodayLoop.mockRejectedValue(new Error('[OFFLINE]'));
    getOfflineQuestions.mockResolvedValue([{ id: 'a', text: 'Q', options: ['A', 'B'], answer: 'A', subject: 'EE', subtopic: 'Machines' }]);
    const { result } = setup();
    await act(() => result.current.startSession(todayLoopPreset()));
    expect(result.current.session.isActive).toBe(true);
    expect(result.current.session.offlineNote).toMatch(/not today’s loop/);
  });

  it('a refusal from the server is still an error, not a set from the device', async () => {
    fetchTodayLoop.mockRejectedValue(Object.assign(new Error('Nope'), { status: 403 }));
    const { result } = setup();
    await act(() => result.current.startSession(todayLoopPreset()));
    expect(result.current.session.isActive).toBe(false);
    expect(toast.error).toHaveBeenLastCalledWith('Nope');
  });

  it('offline with no pack, it says what to do', async () => {
    getOfflineQuestions.mockResolvedValue([]);
    const { result } = setup(false);
    await act(() => result.current.startSession(todayLoopPreset()));
    expect(result.current.session.isActive).toBe(false);
    expect(toast.error).toHaveBeenLastCalledWith(expect.stringMatching(/Connect once/));
  });
});

describe('adaptive set', () => {
  const pickAnswer = (result, option = 'A') => {
    act(() => result.current.setSession((st) => ({ ...st, confidence: 'MED' })));
    act(() => result.current.handleAnswerSelection(option));
  };

  it('asks the server one question at a time, ahead of Next, and stops at the target', async () => {
    let n = 0;
    fetchNextItem.mockImplementation(async () => ({ item: q(`a${++n}`, 'EE', 'Machines'), ability: { theta: 0.3, se: 0.5 } }));
    const { result } = setup();
    await act(() => result.current.startSession(adaptivePreset({ subject: 'EE', count: 2 })));
    expect(result.current.session.questions.map((x) => x.id)).toEqual(['a1']);
    expect(result.current.session.target).toBe(2);
    expect(fetchNextItem).toHaveBeenLastCalledWith({ subject: 'EE', sessionAttempts: [], recentIds: [] });

    pickAnswer(result, 'A');
    // fetched while the solution shows, with this session's answer
    expect(fetchNextItem).toHaveBeenLastCalledWith({ subject: 'EE', sessionAttempts: [{ questionId: 'a1', isCorrect: true, unsent: false }], recentIds: ['a1'] });
    await act(async () => { result.current.loadNextQuestion(); });
    expect(result.current.session.questions.map((x) => x.id)).toEqual(['a1', 'a2']);
    expect(result.current.session.currentIndex).toBe(1);

    // the target reached: no third fetch, Next finishes
    pickAnswer(result, 'B');
    expect(fetchNextItem).toHaveBeenCalledTimes(2);
    await act(async () => { result.current.loadNextQuestion(); });
    expect(result.current.session.isActive).toBe(false);
    expect(result.current.lastSummary).toMatchObject({ total: 2, correct: 1 });
  });

  it('says which answers the server hasn’t had yet, so none counts twice', async () => {
    let n = 0;
    fetchNextItem.mockImplementation(async () => ({ item: q(`a${++n}`, 'EE', 'Machines'), ability: null }));
    const { result } = setup();
    await act(() => result.current.startSession(adaptivePreset({ subject: 'EE', count: 4 })));
    pickAnswer(result, 'A');
    await act(async () => { result.current.loadNextQuestion(); });
    syncQueue = [{ id: 'x', questionId: 'a2' }]; // a1 has been sent, a2 is held
    pickAnswer(result, 'B');
    expect(fetchNextItem).toHaveBeenLastCalledWith(expect.objectContaining({ sessionAttempts: [
      { questionId: 'a1', isCorrect: true, unsent: false }, { questionId: 'a2', isCorrect: false, unsent: true },
    ] }));
  });

  it('carries on with the device picker when the server is out of reach', async () => {
    fetchNextItem.mockRejectedValue(new Error('[OFFLINE]'));
    fetchVaultQuestions.mockResolvedValue([
      { ...q('easy', 'EE', 'Machines'), irtB: -2 },
      { ...q('mid', 'EE', 'Machines'), irtB: 0 },
      { ...q('hard', 'EE', 'Machines'), irtB: 2 },
    ]);
    const { result } = setup(false);
    await act(() => result.current.startSession(adaptivePreset({ subject: 'EE', count: 3 })));
    expect(result.current.session.isActive).toBe(true);
    expect(fetchVaultQuestions).toHaveBeenCalledWith('EE', 'All', 1000);
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/picked on this device/));
    const first = result.current.session.questions[0].id;

    pickAnswer(result, 'A');
    await act(async () => { result.current.loadNextQuestion(); });
    const ids = result.current.session.questions.map((x) => x.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2); // no repeats
    expect(ids[0]).toBe(first);
    // it stopped asking the server after the first failure
    expect(fetchNextItem).toHaveBeenCalledTimes(1);
  });

  it('never serves a server pick without its key: the device picker takes over', async () => {
    fetchNextItem.mockResolvedValue({ item: { ...q('keyless', 'EE', 'Machines'), answer: '' }, ability: null });
    fetchVaultQuestions.mockResolvedValue([q('local', 'EE', 'Machines')]);
    const { result } = setup();
    await act(() => result.current.startSession(adaptivePreset({ subject: 'EE', count: 2 })));
    expect(result.current.session.questions.map((x) => x.id)).toEqual(['local']);
  });

  it('ends the set early, saying so, when nothing unseen is left', async () => {
    fetchNextItem.mockResolvedValueOnce({ item: q('only', 'EE', 'Machines'), ability: null }).mockResolvedValue({ item: null, ability: null });
    fetchVaultQuestions.mockResolvedValue([q('only', 'EE', 'Machines')]);
    const { result } = setup();
    await act(() => result.current.startSession(adaptivePreset({ subject: 'EE', count: 5 })));
    pickAnswer(result, 'A');
    await act(async () => { result.current.loadNextQuestion(); });
    expect(toast).toHaveBeenCalledWith("That's every question for this set right now.");
    expect(result.current.session.isActive).toBe(false);
  });
});

describe('the reviews due beside Practice', () => {
  // It said "12 reviews due" beside the results of the 12 just done.
  it('are counted again once a finished session is saved', async () => {
    fetchVaultQuestions.mockResolvedValue([q('only', 'EE', 'Machines')]);
    const { result } = setup();
    await act(() => result.current.startSession(adaptivePreset({ subject: 'EE', count: 1 })));
    act(() => result.current.setSession((st) => ({ ...st, confidence: 'HIGH' })));
    act(() => result.current.handleAnswerSelection('A'));
    loadSrsSummaryOnce.mockClear();
    await act(() => result.current.endSession());
    expect(loadSrsSummaryOnce).toHaveBeenCalledTimes(1);
  });
});

describe("formula cards in today's loop", () => {
  const cardItem = (id) => ({ id: `card:${id}`, kind: 'card', subject: 'EE', card: { id, name: `Card ${id}` } });

  it('keeps a card step, rates it without recording an answer, and the summary counts it', async () => {
    const { result } = setup();
    await act(() => result.current.startSession(todayLoopPreset({ items: [q('e1', 'EE', 'Machines'), cardItem('c1')], cardsDue: 3 })));
    expect(result.current.session.questions.map((x) => x.id)).toEqual(['e1', 'card:c1']);
    act(() => result.current.setSession((st) => ({ ...st, confidence: 'HIGH' })));
    act(() => result.current.handleAnswerSelection('A'));
    act(() => result.current.loadNextQuestion());
    engine.recordAttempt.mockClear();
    act(() => result.current.markCardRated());
    expect(result.current.session.isAnswered).toBe(true);
    expect(engine.recordAttempt).not.toHaveBeenCalled();
    await act(() => result.current.endSession());
    expect(result.current.lastSummary).toMatchObject({ total: 1, correct: 1, cardsRated: 1 });
    // Practise again repeats the questions, not the cards just rated
    expect(result.current.lastSummary.config.items.map((x) => x.id)).toEqual(['e1']);
  });

  it('a loop of only cards still ends on a summary', async () => {
    const { result } = setup();
    await act(() => result.current.startSession(todayLoopPreset({ items: [cardItem('c1')], cardsDue: 1 })));
    act(() => result.current.markCardRated());
    await act(() => result.current.endSession());
    expect(result.current.lastSummary).toMatchObject({ total: 0, cardsRated: 1, config: expect.objectContaining({ source: 'today-loop' }) });
  });
});

describe('question bank source', () => {
  const library = { source: 'library', studyMode: 'subject', subject: 'EE', subtopic: 'All', count: 20, sessionMode: 'mcq' };
  const bank = (n, type) => Array.from({ length: n }, (_, i) => ({ ...q(`${type}-${i}`, 'EE', `Topic ${i % 5}`), type }));

  it('asks for a pool sized to the session, not the old 1,000', async () => {
    fetchVaultQuestions.mockResolvedValue(bank(60, 'conceptual'));
    const { result } = setup();
    await act(() => result.current.startSession({ ...library, cognitiveFocus: 'mixed' }));
    expect(fetchVaultQuestions.mock.calls).toEqual([['EE', 'All', 60, 'random', { focus: undefined, subtopicId: undefined }]]);
    expect(result.current.session.questions).toHaveLength(20);
  });

  it('leads with the learner’s due reviews, a quarter at most, and the summary counts them', async () => {
    fetchVaultQuestions.mockResolvedValue(bank(60, 'conceptual'));
    fetchSrsDue.mockResolvedValue([q('due-1', 'EE', 'Topic 1'), q('due-2', 'EE', 'Topic 2')]);
    const { result } = setup();
    await act(() => result.current.startSession({ ...library, cognitiveFocus: 'mixed' }));
    expect(fetchSrsDue.mock.calls).toEqual([[5, 'EE', { subtopic: 'All', subtopicId: undefined }]]);
    const { questions } = result.current.session;
    expect(questions).toHaveLength(20);
    expect(questions.filter((x) => x.dueReview).map((x) => x.id)).toEqual(['due-1', 'due-2']);
    expect(questions[0].id).toBe('due-1');

    act(() => result.current.setSession((s) => ({ ...s, confidence: 'HIGH' })));
    act(() => result.current.handleAnswerSelection(result.current.session.questions[0].answer));
    await act(() => result.current.endSession());
    expect(result.current.lastSummary.dueReviews).toBe(1);
  });

  it('offline, in flashcards, or when the review request fails, the set is the bank’s', async () => {
    fetchVaultQuestions.mockResolvedValue(bank(60, 'conceptual'));
    fetchSrsDue.mockRejectedValue(new Error('down'));
    const failed = setup();
    await act(() => failed.result.current.startSession({ ...library, cognitiveFocus: 'mixed' }));
    expect(failed.result.current.session.questions).toHaveLength(20);

    fetchSrsDue.mockClear();
    const offline = setup(false);
    await act(() => offline.result.current.startSession({ ...library, cognitiveFocus: 'mixed' }));
    const cards = setup();
    await act(() => cards.result.current.startSession({ ...library, sessionMode: 'flashcard', cognitiveFocus: 'mixed' }));
    expect(fetchSrsDue).not.toHaveBeenCalled();
  });

  it('a subtopic is drawn by the server too', async () => {
    fetchVaultQuestions.mockResolvedValue(bank(60, 'conceptual'));
    const { result } = setup();
    await act(() => result.current.startSession({ ...library, studyMode: 'subtopic', subtopic: 'Topic 1', subtopicId: 's1', subtopicName: 'AC', cognitiveFocus: 'mixed' }));
    expect(fetchVaultQuestions.mock.calls[0]).toEqual(['EE', 'Topic 1', 60, 'random', { focus: undefined, subtopicId: 's1' }]);
  });

  it('a stale subtopic on a subject-wide session is not sent', async () => {
    fetchVaultQuestions.mockResolvedValue(bank(60, 'conceptual'));
    const { result } = setup();
    await act(() => result.current.startSession({ ...library, studyMode: 'subject', subtopicId: 's1', cognitiveFocus: 'mixed' }));
    expect(fetchVaultQuestions.mock.calls[0][4]).toEqual({ focus: undefined, subtopicId: undefined });
  });

  it('a focus is drawn by the server, so one pool is enough', async () => {
    fetchVaultQuestions.mockResolvedValue(bank(150, 'calculation'));
    const { result } = setup();
    await act(() => result.current.startSession({ ...library, cognitiveFocus: 'calculation' }));
    expect(fetchVaultQuestions.mock.calls).toEqual([['EE', 'All', 150, 'random', { focus: 'calculation', subtopicId: undefined }]]);
    expect(result.current.session.questions).toHaveLength(20);
  });

  it('a bank with too few of the focus is not drawn again at 1,000', async () => {
    fetchVaultQuestions.mockResolvedValue(bank(8, 'calculation'));
    const { result } = setup();
    await act(() => result.current.startSession({ ...library, cognitiveFocus: 'calculation' }));
    expect(fetchVaultQuestions).toHaveBeenCalledTimes(1);
    expect(result.current.session.questions).toHaveLength(8);
  });

  it('an older server that ignores the focus: the old 1,000, as before', async () => {
    fetchVaultQuestions.mockImplementation(async (_s, _t, limit) => (limit < 1000
      ? [...bank(5, 'calculation'), ...bank(145, 'conceptual')]
      : [...bank(40, 'calculation'), ...bank(500, 'conceptual')]));
    const { result } = setup();
    await act(() => result.current.startSession({ ...library, cognitiveFocus: 'calculation' }));
    expect(fetchVaultQuestions.mock.calls.map((c) => c[2])).toEqual([150, 1000]);
    expect(result.current.session.questions).toHaveLength(20);
    expect(result.current.session.questions.every((x) => x.type === 'calculation')).toBe(true);
  });
});

describe('holding answers while practice is open', () => {
  const start = async (hook) => {
    fetchSmartDrillQuestions.mockResolvedValue({ items: [q('h1', 'EE', 'Protection'), q('h2', 'EE', 'Protection')] });
    await act(() => hook.result.current.startSession(drillPreset({ topic: 'Protection', subject: 'EE', count: 2 })));
  };
  const answerOne = ({ result }) => {
    act(() => result.current.setSession((s) => ({ ...s, confidence: 'MED' })));
    act(() => result.current.handleAnswerSelection('A'));
  };
  const order = (a, b) => expect(a.mock.invocationCallOrder[0]).toBeLessThan(b.mock.invocationCallOrder[0]);

  it('starts with the session, not on the setup screen', async () => {
    const hook = setup();
    expect(engine.holdPractice).not.toHaveBeenCalled();
    await start(hook);
    expect(engine.holdPractice).toHaveBeenCalledTimes(1);
    order(engine.startSession, engine.holdPractice);
  });

  it('ending refreshes the numbers once, from the server’s own counts, then lets go', async () => {
    syncDashboardStats.mockResolvedValueOnce({ profile: { totalAnswered: 41 }, activityCalendar: { '2026-12-22': 1 }, microTopics: { Relays: {} }, matrix: { hc: 1 } });
    const hook = setup();
    await start(hook);
    answerOne(hook);
    await act(() => hook.result.current.endSession());
    expect(syncDashboardStats).toHaveBeenCalledTimes(1);
    expect(syncDashboardStats).toHaveBeenCalledWith('u1');
    // A replacement, not a merge: a count this device had too high comes down.
    expect(engine.setStats).toHaveBeenCalledWith(expect.objectContaining({ totalAnswered: 41, activityCalendar: { '2026-12-22': 1 }, microTopics: { Relays: {} }, matrix: { hc: 1 } }));
    expect(engine.releasePractice).toHaveBeenCalledTimes(1);
    expect(engine.releasePractice).toHaveBeenCalledWith({ refreshed: true, hold: 'hold-1' });
    order(engine.endSession, syncDashboardStats);
  });

  it('a refresh that fails still ends the session and leaves the reload owed', async () => {
    syncDashboardStats.mockRejectedValueOnce(new Error('[OFFLINE]'));
    const hook = setup();
    await start(hook);
    answerOne(hook);
    await act(() => hook.result.current.endSession());
    expect(engine.releasePractice).toHaveBeenCalledWith({ refreshed: false, hold: 'hold-1' });
    // Saved: the summary says so, and no toast covers its title.
    expect(toast.dismiss).toHaveBeenCalledWith('id');
    expect(toast.success).not.toHaveBeenCalled();
    expect(hook.result.current.session.isActive).toBe(false);
  });

  it('ending offline, or with nothing answered, lets go too', async () => {
    const empty = setup();
    await start(empty);
    await act(() => empty.result.current.endSession());
    expect(engine.releasePractice).toHaveBeenCalledTimes(1);
    expect(syncDashboardStats).not.toHaveBeenCalled();
    const offline = setup();
    await start(offline);
    answerOne(offline);
    offline.rerender();
    await act(() => offline.result.current.endSession());
    expect(engine.releasePractice).toHaveBeenCalledTimes(2);
  });

  it('leaving lets go before the session closes, so its last save reloads the numbers once', async () => {
    const hook = setup();
    await start(hook);
    answerOne(hook);
    hook.unmount();
    expect(engine.releasePractice).toHaveBeenCalledTimes(1);
    order(engine.releasePractice, engine.endSession);
  });

  it('leaving without a new answer lets go all the same', async () => {
    const hook = setup();
    await start(hook);
    hook.unmount();
    expect(engine.releasePractice).toHaveBeenCalledTimes(1);
    expect(engine.queuePendingWrite).not.toHaveBeenCalled();
  });

  it('resuming a saved session holds again, and leaving then records only the new answers', async () => {
    const hook = setup();
    await start(hook);
    answerOne(hook);
    hook.unmount();
    vi.clearAllMocks();
    const again = setup();
    expect(engine.holdPractice).not.toHaveBeenCalled();
    act(() => again.result.current.resumeSession());
    expect(engine.holdPractice).toHaveBeenCalledTimes(1);
    answerOne(again);
    again.unmount();
    expect(engine.recordAttempt).toHaveBeenCalledTimes(1);
    expect(engine.queuePendingWrite).toHaveBeenCalledWith('/api/analytics/study-sessions', 'POST', expect.objectContaining({ totalQuestions: 1 }));
  });

  it('a last save that failed keeps this device’s counts, and says where the answers are', async () => {
    syncDashboardStats.mockResolvedValueOnce({ profile: { totalAnswered: 40 }, activityCalendar: {}, microTopics: {}, matrix: {} });
    const hook = setup();
    await start(hook);
    answerOne(hook);
    syncQueue = [{ id: 'x', questionId: 'h1' }];
    await act(() => hook.result.current.endSession());
    expect(engine.setStats).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Saved on this device. It will sync shortly.', expect.anything());
  });

  it('left while still loading, it never starts: nothing would let go again', async () => {
    let give;
    fetchSmartDrillQuestions.mockReturnValue(new Promise((ok) => { give = ok; }));
    const hook = setup();
    let starting;
    act(() => { starting = hook.result.current.startSession(drillPreset({ topic: 'Protection', subject: 'EE', count: 2 })); });
    hook.unmount();
    give({ items: [q('h1', 'EE', 'Protection'), q('h2', 'EE', 'Protection')] });
    await starting;
    expect(engine.startSession).not.toHaveBeenCalled();
    expect(engine.holdPractice).not.toHaveBeenCalled();
  });

  it('leaving or ending has the assigned sets counted again', async () => {
    const hook = setup();
    await start(hook);
    answerOne(hook);
    hook.unmount();
    expect(forgetAssignedExams).toHaveBeenCalledTimes(1);
    const again = setup();
    await start(again);
    answerOne(again);
    await act(() => again.result.current.endSession());
    expect(forgetAssignedExams).toHaveBeenCalledTimes(2);
  });
});
