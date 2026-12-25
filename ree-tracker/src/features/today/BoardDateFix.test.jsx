import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const saveExamConfig = vi.fn(() => Promise.resolve({ queued: false }));
vi.mock('../../store/useStore', () => ({ useStore: (sel) => sel({ saveExamConfig }) }));
const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('react-hot-toast', () => ({ default: toast }));
const { default: BoardDateFix } = await import('./BoardDateFix');

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T02:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('BoardDateFix', () => {
  it('offers the board date in one tap when the saved one is near it', async () => {
    render(<BoardDateFix uid="u1" examDate="2027-04-01" />);
    expect(screen.getByText(/PRC set the REE board for Apr 26–27, 2027\. Your date is Apr 1\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use Apr 26' }));
    await waitFor(() => expect(saveExamConfig).toHaveBeenCalledWith({ examDate: '2027-04-26' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it('"Keep mine" hides it for that date only', () => {
    const { container, unmount } = render(<BoardDateFix uid="u1" examDate="2027-04-01" />);
    fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(container).toBeEmptyDOMElement();
    unmount();
    expect(render(<BoardDateFix uid="u1" examDate="2027-04-01" />).container).toBeEmptyDOMElement();
    expect(render(<BoardDateFix uid="u1" examDate="2027-04-24" />).container).not.toBeEmptyDOMElement();
  });

  it('says so when it couldn’t save, and stays', async () => {
    saveExamConfig.mockRejectedValueOnce(new Error('x'));
    render(<BoardDateFix uid="u1" examDate="2027-04-24" />);
    fireEvent.click(screen.getByRole('button', { name: 'Use Apr 26' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Keep mine' })).toBeInTheDocument();
  });

  describe('with no date, once past being new', () => {
    const card = () => render(<MemoryRouter><BoardDateFix uid="u1" examDate={null} ask /></MemoryRouter>);

    it('saves a board date in one tap, or opens the field for another', async () => {
      card();
      expect(screen.getByRole('link', { name: 'Another date' })).toHaveAttribute('href', '/account#exam-plan');
      expect(screen.getByRole('button', { name: 'Apr 26–27, 2027' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Sep 3–4, 2027' }));
      await waitFor(() => expect(saveExamConfig).toHaveBeenCalledWith({ examDate: '2027-09-03' }));
    });

    it('"Later" keeps it away on this device', () => {
      const { container, unmount } = card();
      fireEvent.click(screen.getByRole('button', { name: 'Later' }));
      expect(container).toBeEmptyDOMElement();
      unmount();
      expect(card().container).toBeEmptyDOMElement();
    });
  });

  it.each([[null], ['2027-04-26'], ['2027-06-15']])('stays away for %s', (examDate) => {
    expect(render(<BoardDateFix uid="u1" examDate={examDate} />).container).toBeEmptyDOMElement();
  });
});
