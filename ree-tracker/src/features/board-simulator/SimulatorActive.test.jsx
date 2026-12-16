// In-exam realism: Submit is reachable from any item and says what's still
// open (unanswered, marked) with links back; "Mark for review" is a sitting
// flag, separate from saving to bookmarks; the navigator has the PRC answer
// sheet as a second view; and the page has one h1.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

vi.mock('../../components/LatexRenderer', () => ({ default: ({ content }) => <span>{content}</span> }));
vi.mock('../../components/Scratchpad', () => ({ default: () => null }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
vi.mock('../../services/geminiApi', () => ({ generateMasterExplanation: vi.fn() }));

const { default: SimulatorActive } = await import('./SimulatorActive');

const QS = [1, 2, 3].map((n) => ({ id: `q${n}`, subject: 'EE', subtopic: 'Machines', text: `Question ${n}`, options: ['A1', 'B1', 'C1', 'D1'], answer: 'B1' }));

const engine = (over = {}) => ({
  session: { questions: QS, answers: { 0: 'C1' }, confidences: {}, isActive: true, isFinished: false },
  currentIndex: 0,
  handleIndexChange: vi.fn(),
  examEndTime: Date.now() + 3600_000,
  examTotalSecs: 7200,
  showTime: true,
  setShowTime: vi.fn(),
  handleSelectConfidence: vi.fn(),
  handleSelectOption: vi.fn(),
  bookmarks: new Set(),
  toggleBookmark: vi.fn(),
  marked: new Set([2]),
  toggleMarked: vi.fn(),
  handleFlagQuestion: vi.fn(),
  submitExam: vi.fn(),
  isSubmitting: false,
  resetToSetup: vi.fn(),
  ...over,
});

describe('SimulatorActive', () => {
  it('holds a battle’s review back until the key arrives: nothing reads as wrong', () => {
    const noKey = QS.map((q) => ({ ...q, answer: undefined }));
    render(<SimulatorActive isOnline engine={engine({
      session: { questions: noKey, answers: { 0: 'C1' }, confidences: {}, isActive: true, isFinished: true, diagnostics: { pending: true } },
    })} />);
    expect(screen.queryByRole('radiogroup', { name: 'Answer choices' })).toBeNull();
    expect(screen.queryByText(/incorrect/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Go to item 1|Item 1/ })).toBeNull();
  });

  it('opens the review once the key has arrived', () => {
    render(<SimulatorActive isOnline engine={engine({
      session: { questions: QS, answers: { 0: 'C1' }, confidences: {}, isActive: true, isFinished: true, diagnostics: { pending: false } },
    })} />);
    expect(screen.getByRole('radiogroup', { name: 'Answer choices' })).toBeInTheDocument();
  });

  it('left and right on a focused choice change the question once, and leave the choices alone', () => {
    const e = engine();
    render(<SimulatorActive engine={e} isOnline />);
    const group = screen.getByRole('radiogroup', { name: 'Answer choices' });
    const options = within(group).getAllByRole('radio');
    options[0].focus();
    fireEvent.keyDown(options[0], { key: 'ArrowRight' });
    expect(e.handleIndexChange).toHaveBeenCalledTimes(1);
    expect(e.handleIndexChange).toHaveBeenCalledWith(1);
    expect(document.activeElement).toBe(options[0]);
  });

  it('up and down still move between the choices', () => {
    const e = engine();
    render(<SimulatorActive engine={e} isOnline />);
    const options = within(screen.getByRole('radiogroup', { name: 'Answer choices' })).getAllByRole('radio');
    options[0].focus();
    fireEvent.keyDown(options[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(options[1]);
    expect(e.handleIndexChange).not.toHaveBeenCalled();
  });

  it('the submit dialog links to every open item, however many', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...QS[0], id: `q${i}`, text: `Question ${i}` }));
    render(<SimulatorActive isOnline engine={engine({
      session: { questions: many, answers: {}, confidences: {}, isActive: true, isFinished: false },
    })} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit exam' })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Submit this exam?' });
    expect(within(dialog).getAllByRole('button', { name: 'Go to item 30' }).length).toBeGreaterThan(0);
    expect(within(dialog).queryByText(/more$/)).toBeNull();
  });

  it('offers Submit from the first item and lists what is still open', () => {
    const e = engine();
    render(<SimulatorActive engine={e} isOnline />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit exam' })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Submit this exam?' });
    expect(within(dialog).getByText(/items are left blank/)).toBeInTheDocument();
    expect(within(dialog).getByText(/item is marked for review/)).toBeInTheDocument();
    // Jump back to unanswered item 2.
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Go to item 2' })[0]);
    expect(e.handleIndexChange).toHaveBeenCalledWith(1);
    expect(e.submitExam).not.toHaveBeenCalled();
  });

  it('submits from the dialog', () => {
    const e = engine();
    render(<SimulatorActive engine={e} isOnline />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit exam' })[0]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Submit exam' }));
    expect(e.submitExam).toHaveBeenCalledTimes(1);
  });

  it('has Review and submit on the last item, and only the dialog submits', () => {
    const e = engine({ currentIndex: 2 });
    render(<SimulatorActive engine={e} isOnline />);
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Review and submit' }));
    expect(within(screen.getByRole('dialog', { name: 'Submit this exam?' })).getByText('1 of 3 answered')).toBeInTheDocument();
    expect(e.submitExam).not.toHaveBeenCalled();
  });

  it('reading back a finished exam offers no way to submit', () => {
    render(<SimulatorActive isOnline engine={engine({
      currentIndex: 2,
      session: { questions: QS, answers: { 0: 'C1' }, confidences: {}, isActive: true, isFinished: true, diagnostics: { pending: false } },
    })} />);
    expect(screen.queryByRole('button', { name: /submit/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('marking for review is not saving to bookmarks', () => {
    const e = engine();
    render(<SimulatorActive engine={e} isOnline />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark for review (M)' }));
    expect(e.toggleMarked).toHaveBeenCalledWith(0);
    expect(e.toggleBookmark).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'm' });
    expect(e.toggleMarked).toHaveBeenCalledTimes(2);
  });

  it('shows the answer sheet, shaded where answered', () => {
    render(<SimulatorActive engine={engine()} isOnline />);
    fireEvent.click(screen.getByRole('radio', { name: 'Answer sheet' }));
    expect(screen.getByRole('button', { name: 'Item 1, answered C' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Item 2, not answered' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Item 3, not answered, marked for review' })).toBeInTheDocument();
  });

  it('has exactly one h1 while answering', () => {
    render(<SimulatorActive engine={engine()} isOnline />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('names an assigned set while it is taken, and can leave it with the clock running', () => {
    const onLeave = vi.fn();
    render(<SimulatorActive isOnline onLeave={onLeave} engine={engine({ config: { retake: { kind: 'assigned', title: 'Algebra - Test (MATH) CG2026A' } } })} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Algebra · Test in progress' })).toBeInTheDocument();
    expect(screen.getByText('Algebra · Test')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Leave for now. The clock keeps running; resume from Exams › Assigned.' }));
    expect(onLeave).toHaveBeenCalled();
  });

  it('the assigned header reads the section and the set\'s name', () => {
    render(<SimulatorActive isOnline onLeave={vi.fn()} engine={engine({ config: { retake: { kind: 'assigned', title: 'EE - Preboard 1 (EE) CG2026A', section: 'Preboard' } } })} />);
    const header = screen.getByText('EE · Preboard 1', { selector: 'p' });
    expect(header).toHaveTextContent('Preboard · EE · Preboard 1');
  });

  it('a mock board has no Leave', () => {
    render(<SimulatorActive isOnline onLeave={vi.fn()} engine={engine()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Mock board in progress' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Leave for now/ })).toBeNull();
  });
});
