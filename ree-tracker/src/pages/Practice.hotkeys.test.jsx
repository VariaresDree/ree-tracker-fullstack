// One keypress, one recorded attempt.
//
// Active Review used to bind the option hotkeys TWICE: the page registered a
// window keydown for 1-4 (and Q/W/E), and MCQMode renders QuestionCard with
// `hotkeys={true}`, which registers its own. Both listeners ran on the same
// event, inside the same render, so both saw `isAnswered === false` and both
// called handleAnswerSelection — and every call stages an attempt under a fresh
// uuid. The server could not dedupe them (distinct clientAttemptIds), so every
// keyboard answer was stored twice: inflated totals, a double BKT update, and a
// doubled θ step.
//
// The page is rendered for real here — only its data hook and the providers
// around it are stubbed — so the test exercises both listeners exactly as they
// coexist in the app.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { act } from 'react';
import { expectNoSkippedLevels } from '../test/headings';
import { useOverlays } from '../store/overlays';

vi.mock('../components/LatexRenderer', () => ({
  default: ({ content }) => <span>{content}</span>,
}));
vi.mock('../components/Scratchpad', () => ({ default: () => null }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
vi.mock('../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => true }));

const handleAnswerSelection = vi.fn();
const setSession = vi.fn();
const endSession = vi.fn();
const loadNextQuestion = vi.fn();
const startSession = vi.fn();
let sessionState;

vi.mock('../features/active-recall/useReviewSession', () => ({
  useReviewSession: () => ({
    config: { sessionMode: 'mcq' },
    setConfig: vi.fn(),
    session: sessionState,
    setSession,
    elapsedTime: 0,
    bookmarks: new Set(),
    startSession,
    endSession,
    loadNextQuestion,
    handleAnswerSelection,
    handleFlashcardReveal: vi.fn(),
    handleFlashcardRating: vi.fn(),
    toggleBookmark: vi.fn(),
    handleFlagQuestion: vi.fn(),
    explainQuestion: vi.fn(),
    aiText: null,
    aiLoading: false,
    safeTOS: {},
    isSubmitting: false,
  }),
}));

const { default: Practice } = await import('./Practice');
// Loaded here, not on the first test's clock: it's slow to load on a busy machine.
await import('../features/active-recall/sessionScreens');

const QUESTION = {
  id: 'q1',
  text: 'Unit of inductance?',
  options: ['Henry', 'Farad', 'Ohm', 'Tesla'],
  answer: 'Henry',
  subject: 'EE',
  subtopic: 'Circuits',
};

beforeEach(() => {
  handleAnswerSelection.mockReset();
  setSession.mockReset();
  endSession.mockReset();
  loadNextQuestion.mockReset();
  sessionState = {
    isActive: true,
    loading: false,
    isFinished: false,
    questions: [QUESTION],
    currentIndex: 0,
    isAnswered: false,
    isFlipped: false,
    confidence: 'HIGH',
    selectedOption: null,
    totalAnswered: 0,
    correctHits: 0,
  };
});

// The session's code is a file of its own, so the question arrives a moment after the page.
const renderPage = async () => {
  const page = render(<MemoryRouter><Practice /></MemoryRouter>);
  await screen.findByRole('heading', { level: 1, name: 'Practice' });
  return page;
};

// The heading can come before the question: a key pressed between the two reaches nothing.
const renderQuestion = async () => {
  await renderPage();
  await screen.findAllByText('Henry');
  await act(async () => {});
};

describe('Practice hotkeys', () => {
  it('records exactly one answer per option keypress', async () => {
    await renderQuestion();
    fireEvent.keyDown(window, { key: '1' });
    expect(handleAnswerSelection).toHaveBeenCalledTimes(1);
    expect(handleAnswerSelection).toHaveBeenCalledWith('Henry');
  });

  it('sets confidence from one listener only', async () => {
    sessionState.confidence = null;
    await renderQuestion();
    fireEvent.keyDown(window, { key: 'q' });
    // QuestionCard routes Q/W/E through onConfidenceChange → setSession once.
    expect(setSession).toHaveBeenCalledTimes(1);
  });
});

describe('Practice session controls', () => {
  it('asks before ending a session with answers in it', async () => {
    sessionState.totalAnswered = 3;
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    expect(endSession).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'End this session?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'End and see summary' }));
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  it('ends an empty session without asking', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  it('Enter on a focused button leaves it to the button', async () => {
    sessionState.isAnswered = true;
    await renderPage();
    const next = screen.getByRole('button', { name: /Finish session|^Next$/ });
    next.focus();
    fireEvent.keyDown(next, { key: 'Enter' });
    expect(loadNextQuestion).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(loadNextQuestion).toHaveBeenCalledTimes(1);
  });
});

describe('Practice session headings', () => {
  it('a running session has an h1, and the solution steps down from it', async () => {
    sessionState = { ...sessionState, isAnswered: true, questions: [{ ...QUESTION, fixedExplanation: 'One henry is one weber per ampere.' }] };
    const { container } = await renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Practice' })).toBeInTheDocument();
    // Open by default: it's what comes next after answering.
    expect(screen.getByRole('heading', { level: 2, name: 'Solution' })).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });
});

describe('A session that starts from low on the page', () => {
  it('opens at its question, with the keyboard there', async () => {
    // Practise again and Resume are pressed far down the summary or the setup.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: -400, bottom: 0, left: 0, right: 0, width: 0, height: 0 });
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    await renderPage();
    expect(scrolled).toHaveBeenCalledWith({ block: 'start' });
    expect(document.activeElement).toHaveTextContent('Unit of inductance?');
    vi.restoreAllMocks();
  });
});

describe('A session on a phone', () => {
  it('asks for the bars’ room while it runs, and gives it back', async () => {
    const { unmount } = await renderPage();
    expect(useOverlays.getState().sessionOpen).toBe(true);
    unmount();
    expect(useOverlays.getState().sessionOpen).toBe(false);
  });

  it('brings the choices clear of the Next bar once answered', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    sessionState = { ...sessionState, isAnswered: true, selectedOption: 'Henry' };
    await renderPage();
    const choices = screen.getByRole('radiogroup', { name: 'Answer choices' });
    expect(scrolled.mock.calls.map(([o]) => o.block)).toContain('nearest');
    expect(scrolled.mock.instances).toContain(choices);
  });
});

describe('Practice launched from another page', () => {
  it('shows "Starting your session…" until it opens, not the setup form', async () => {
    let finish;
    startSession.mockImplementationOnce(() => new Promise((r) => { finish = r; }));
    sessionState = { ...sessionState, isActive: false, questions: [] };
    render(
      <MemoryRouter initialEntries={[{ pathname: '/practice', state: { preset: { count: 20 } } }]}>
        <Practice />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Starting your session');
    // Once its screen is here, so the question's clock doesn't run while it downloads.
    await waitFor(() => expect(startSession).toHaveBeenCalledWith({ count: 20 }));
    await act(async () => { finish(); });
    expect(screen.queryByText('Starting your session…')).not.toBeInTheDocument();
  });
});

describe('Practice tools', () => {
  it('opens the calculator and units in a sheet, and a key typed there doesn’t answer', async () => {
    await renderPage();
    // In Practice it lives in the question's More sheet (2026-11-13).
    fireEvent.click(screen.getByRole('button', { name: 'More for this question' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open calculator and units' }));
    const dialog = await screen.findByRole('dialog', { name: 'Calculator and units' });
    expect(dialog).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '1' });
    expect(handleAnswerSelection).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(screen.queryByRole('dialog', { name: 'Calculator and units' })).not.toBeInTheDocument();
  });
});
