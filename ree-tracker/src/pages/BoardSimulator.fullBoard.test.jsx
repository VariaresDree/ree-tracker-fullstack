// Full PRC board orchestration on the Board Simulator page: sections run one
// at a time on one session, results are withheld between sections, and the
// board result appears after the last.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../components/PomodoroOwner', () => ({ default: () => null }));
vi.mock('../layouts/MainLayout', () => ({ default: ({ children }) => <div data-testid="main">{children}</div> }));
vi.mock('../layouts/ExamLayout', () => ({ default: ({ children }) => <div data-testid="exam">{children}</div> }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
vi.mock('../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => true }));
let socket;
vi.mock('../hooks/useBattleSocket', () => ({ useBattleSocket: () => socket }));
vi.mock('../services/dbQueries', () => ({ getAnalyticsProfile: vi.fn(), hideExamSession: vi.fn().mockResolvedValue({}) }));
vi.mock('../features/board-simulator/SimulatorConfig', () => ({ default: () => <div>config-screen</div> }));
vi.mock('../features/board-simulator/SimulatorActive', () => ({ default: () => <div>exam-review</div> }));
vi.mock('../features/board-simulator/SimulatorDiagnostics', () => ({
  default: ({ headingLevel = 1, place }) => { const H = `h${headingLevel}`; return <><H>section-diagnostics</H>{place && <p>{JSON.stringify(place)}</p>}</>; },
}));

let engine;
vi.mock('../features/board-simulator/useSimulatorEngine', () => ({ useSimulatorEngine: () => engine }));

const { default: BoardSimulator } = await import('./BoardSimulator');
const { startFullBoard, recordSection } = await import('../features/board-simulator/fullBoard');

const baseEngine = (over = {}) => ({
  config: {},
  session: { isActive: false, isFinished: false, answers: {}, questions: [], diagnostics: null, loading: false },
  hasSavedSession: false,
  startSimulation: vi.fn(),
  resumeSimulation: vi.fn(),
  setSession: vi.fn(),
  resetToSetup: vi.fn(),
  savedDraftMeta: vi.fn(() => null),
  ...over,
});

const renderPage = (entries = ['/simulator']) => render(<MemoryRouter initialEntries={entries}><BoardSimulator /></MemoryRouter>);

beforeEach(() => { localStorage.clear(); socket = { connected: false, opponentProgress: [], participants: [] }; });

describe('Board Simulator — a battle’s connection', () => {
  it('says so when it drops mid-exam, and that the answers are safe', () => {
    engine = baseEngine({
      config: { battleId: 'ABC123' },
      session: { isActive: true, isFinished: false, answers: {}, questions: [], diagnostics: null, loading: false },
    });
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Reconnecting… your answers are safe');
  });

  // The rating comes after the pick, which was already sent: it never left the phone.
  it('sends an answer as it is picked, and again with its rating', () => {
    socket = { ...socket, connected: true, sendAnswer: vi.fn() };
    const questions = [{ id: 'q1' }, { id: 'q2' }];
    const at = (answers, confidences) => {
      engine = baseEngine({ config: { battleId: 'ABC123' }, getElapsedMs: () => 1200, session: { isActive: true, isFinished: false, answers, confidences, questions, diagnostics: null, loading: false } });
      return <MemoryRouter initialEntries={['/simulator']}><BoardSimulator /></MemoryRouter>;
    };
    const { rerender } = render(at({ 0: 'A' }, {}));
    rerender(at({ 0: 'A' }, { 0: 'LOW' }));
    rerender(at({ 0: 'A' }, { 0: 'LOW', 1: 'HIGH' })); // rated before it is answered: nothing to send yet
    rerender(at({ 0: 'A', 1: 'B' }, { 0: 'LOW', 1: 'HIGH' }));
    expect(socket.sendAnswer.mock.calls).toEqual([
      ['q1', 'A', 'UNRATED', 1200], ['q1', 'A', 'LOW', 1200], ['q2', 'B', 'HIGH', 1200],
    ]);
  });

  it('lists everyone else from the start, with the counts that arrive as they answer', () => {
    socket = {
      ...socket, connected: true, sendAnswer: vi.fn(),
      participants: [{ id: 'u1', displayName: 'Me' }, { id: 'ana', displayName: 'Ana', itemsAnswered: 0 }, { id: 'ben', displayName: 'Ben', itemsAnswered: 2 }],
      opponentProgress: [{ id: 'ana', displayName: 'Ana', itemsAnswered: 4 }],
    };
    engine = baseEngine({ config: { battleId: 'ABC123' }, getElapsedMs: () => 0, session: { isActive: true, isFinished: false, answers: { 0: 'A', 1: 'B', 2: 'C' }, confidences: {}, questions: [], diagnostics: null, loading: false } });
    renderPage();
    expect(screen.getByRole('region', { name: 'Other players' })).toHaveTextContent('1 of 2 ahead');
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Ana4', 'Ben2']);
  });

  it('hands the results the place this player finished in', async () => {
    socket = { ...socket, connected: true, results: [{ id: 'ana', elo: { delta: 9 } }, { id: 'u1', elo: { delta: -9 } }] };
    engine = baseEngine({ config: { battleId: 'ABC123' }, session: { isActive: true, isFinished: true, answers: {}, questions: [], diagnostics: { score: 60 }, loading: false } });
    renderPage();
    expect(await screen.findByText('{"at":2,"of":2,"late":false,"rating":-9}')).toBeInTheDocument();
  });

  it('an ordinary mock has no connection to lose', () => {
    engine = baseEngine({ session: { isActive: true, isFinished: false, answers: {}, questions: [], diagnostics: null, loading: false } });
    renderPage();
    expect(screen.queryByText(/Reconnecting/)).toBeNull();
  });
});

describe('Board Simulator — full PRC board', () => {
  it('an unfinished board leaves setup usable, and continues on the same session when asked', () => {
    let board = startFullBoard('board-1');
    recordSection(board, 0, { correct: 60, total: 100, answered: 98, timeTakenSecs: 15000 });
    engine = baseEngine();
    renderPage();

    // It used to replace setup for up to a week, ignoring a format picked on
    // the Exams hub. Setup shows, with a banner.
    expect(screen.getByText('config-screen')).toBeInTheDocument();
    expect(screen.getByText('You have a full PRC board in progress')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue the board' }));
    expect(screen.getByText('Section 1 of 3 complete')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start ESAS (4h)' }));
    expect(engine.startSimulation).toHaveBeenCalledWith(expect.objectContaining({
      subject: 'ESAS', count: 100, fullBoard: { sessionId: 'board-1', sectionIndex: 1 },
    }));
  });

  it('withholds a mid-board section result: no diagnostics, no answer review', () => {
    let board = startFullBoard('board-1');
    recordSection(board, 0, { correct: 60, total: 100, timeTakenSecs: 15000 });
    engine = baseEngine({
      config: { fullBoard: { sessionId: 'board-1', sectionIndex: 0 } },
      session: { isActive: true, isFinished: true, answers: {}, questions: [], diagnostics: { score: 60 } },
    });
    renderPage();
    expect(screen.getByText('Section 1 of 3 complete')).toBeInTheDocument();
    expect(screen.queryByText('section-diagnostics')).not.toBeInTheDocument();
    expect(screen.queryByText('exam-review')).not.toBeInTheDocument();
  });

  it('after the last section, shows the board result on the PRC rule', async () => {
    let board = startFullBoard('board-1');
    board = recordSection(board, 0, { correct: 40, total: 100, timeTakenSecs: 15000 });
    board = recordSection(board, 1, { correct: 80, total: 100, timeTakenSecs: 12000 });
    recordSection(board, 2, { correct: 80, total: 100, timeTakenSecs: 18000 });
    engine = baseEngine({
      config: { fullBoard: { sessionId: 'board-1', sectionIndex: 2 } },
      session: { isActive: true, isFinished: true, answers: {}, questions: [], diagnostics: { score: 80 } },
    });
    renderPage();
    expect(screen.getByText('Full PRC board result')).toBeInTheDocument();
    // One h1: the board result. The last section's diagnostics step down.
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Full PRC board result']);
    expect(await screen.findByRole('heading', { level: 2, name: 'section-diagnostics' })).toBeInTheDocument();
    expect(screen.getByText('70.0%')).toBeInTheDocument();
    expect(screen.getByText('CONDITIONAL PASS')).toBeInTheDocument();
    expect(screen.getByText(/under the 50% floor/)).toBeInTheDocument();
  });

  it('abandoning keeps finished sections in analytics but drops the board', () => {
    startFullBoard('board-1');
    engine = baseEngine();
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Continue the board' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abandon this sitting' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abandon' }));
    expect(localStorage.getItem('ree_full_board')).toBeNull();
    expect(engine.resetToSetup).toHaveBeenCalled();
    expect(screen.getByText('config-screen')).toBeInTheDocument();
    expect(screen.queryByText('You have a full PRC board in progress')).not.toBeInTheDocument();
  });

  it('offers to resume only the board’s own section, not any mock left on the device', () => {
    startFullBoard('board-1');
    engine = baseEngine({ hasSavedSession: true, savedDraftMeta: vi.fn(() => ({ fullBoard: null, source: 'library' })) });
    const { unmount } = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Continue the board' }));
    expect(screen.queryByRole('button', { name: 'Resume the section in progress' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Start Math/ })).toBeInTheDocument();
    unmount();

    engine = baseEngine({ hasSavedSession: true, savedDraftMeta: vi.fn(() => ({ fullBoard: { sessionId: 'board-1', sectionIndex: 0 } })) });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Continue the board' }));
    expect(screen.getByRole('button', { name: 'Resume the section in progress' })).toBeInTheDocument();
  });
});

describe('Board Simulator — layout', () => {
  it('a running exam is in the exam layout; its results are not', async () => {
    engine = baseEngine({ session: { isActive: true, isFinished: false, answers: {}, questions: [], diagnostics: null } });
    const { unmount } = renderPage();
    expect(screen.getByTestId('exam')).toBeInTheDocument();
    expect(screen.queryByTestId('main')).not.toBeInTheDocument();
    unmount();

    // Finished: the red "exam in progress" banner used to stay up over the results.
    engine = baseEngine({ session: { isActive: true, isFinished: true, answers: {}, questions: [], diagnostics: { score: 70 } } });
    renderPage();
    expect(screen.getByTestId('main')).toBeInTheDocument();
    expect(screen.queryByTestId('exam')).not.toBeInTheDocument();
    expect(await screen.findByText('section-diagnostics')).toBeInTheDocument();
  });

  it('resuming from Exams goes straight to the exam, not by way of setup', async () => {
    engine = baseEngine({ hasSavedSession: true });
    renderPage([{ pathname: '/simulator', state: { resumeDraft: true } }]);
    expect(screen.queryByText('config-screen')).toBeNull();
    await waitFor(() => expect(engine.resumeSimulation).toHaveBeenCalledTimes(1));
  });

  it('setup has the app chrome', () => {
    engine = baseEngine();
    renderPage();
    expect(screen.getByTestId('main')).toBeInTheDocument();
  });
});

describe('Board Simulator — retake of a past sitting', () => {
  const questions = [{ id: 'q1', subject: 'EE', text: 'Q1', options: ['A', 'B'], answer: 'A' }, { id: 'q2', subject: 'EE', text: 'Q2', options: ['A', 'B'], answer: 'B' }];

  it('starts a timed retake of exactly those questions', () => {
    engine = baseEngine();
    renderPage([{ pathname: '/simulator', state: { retake: { ownerUid: 'u1', sourceSessionId: 's1', questions } } }]);
    expect(engine.startSimulation).toHaveBeenCalledWith(expect.objectContaining({
      source: 'retake', subject: 'EE', count: 2, retakeQuestions: questions, retake: { sourceSessionId: 's1', kind: 'retake' },
    }));
  });

  // A setup choice made while it loads would drop which exam this is.
  it('never shows the setup form while it starts, and shows it if it can’t', async () => {
    let settle;
    engine = baseEngine({ startSimulation: vi.fn(() => new Promise((r) => { settle = r; })) });
    renderPage([{ pathname: '/simulator', state: { retake: { ownerUid: 'u1', sourceSessionId: 's1', questions } } }]);
    expect(screen.queryByText('config-screen')).toBeNull();
    settle();
    expect(await screen.findByText('config-screen')).toBeInTheDocument();
  });

  it('ignores a retake handed over for another account', () => {
    engine = baseEngine();
    renderPage([{ pathname: '/simulator', state: { retake: { ownerUid: 'someone-else', questions } } }]);
    expect(engine.startSimulation).not.toHaveBeenCalled();
    expect(screen.getByText('config-screen')).toBeInTheDocument();
  });
});
