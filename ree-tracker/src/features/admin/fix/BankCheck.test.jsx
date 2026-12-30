import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// Admin › Question bank › Fix › Checking the bank (2026-12-29).

const apiRequest = vi.fn();
vi.mock('../../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a) }));
const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));
const { default: BankCheck } = await import('./BankCheck');

const STATUS = {
  enabled: false, running: false,
  subjects: [{ subject: 'EE', total: 200, checked: 150 }, { subject: 'ESAS', total: 100, checked: 100 }],
  lastRun: { startedAt: '2026-12-29T03:15:00Z', ok: true, summary: { asked: 66, checked: 61, listed: 2 } },
};
let runs;
beforeEach(() => {
  vi.clearAllMocks();
  runs = [];
  apiRequest.mockImplementation(async (url) => {
    if (url === '/api/questions/answer-check') return STATUS;
    if (url === '/api/questions/answer-check/run') { const r = runs.shift(); if (r instanceof Error) throw r; return r; }
    return {};
  });
});

describe('Checking the bank', () => {
  it('says how much is checked, by subject, and what the last run did', async () => {
    render(<BankCheck />);
    expect(await screen.findByText('83%')).toBeInTheDocument();
    expect(screen.getByText('50 of 300 questions left')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'EE: 150 of 200 checked' })).toBeInTheDocument();
    expect(screen.getByText(/all checked/)).toBeInTheDocument();
    expect(screen.getByText(/66 answered, 61 agreed, 2 to settle/)).toBeInTheDocument();
  });

  it('switches the hourly check on', async () => {
    render(<BankCheck />);
    fireEvent.click(await screen.findByRole('radio', { name: 'On' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/config/flags/answer-check', 'PUT', expect.objectContaining({ enabled: true })));
    expect(await screen.findByRole('radio', { name: 'On' })).toBeChecked();
  });

  it('offers a second round for the ones another AI checked with the key in view, off until switched on', async () => {
    apiRequest.mockImplementation(async (url) => (url === '/api/questions/answer-check' ? { ...STATUS, enabled: true, again: { enabled: false, left: 15776, seen: 2706 } } : {}));
    render(<BankCheck />);
    expect(await screen.findByText(/older questions written by an AI/)).toHaveTextContent(/^15,776 older questions .* The 2,706 learners have answered go first\.$/);
    const [, off] = screen.getAllByRole('radio', { name: 'Off' });
    expect(off).toBeChecked();
    fireEvent.click(screen.getAllByRole('radio', { name: 'On' })[1]);
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/config/flags/answer-recheck', 'PUT', expect.objectContaining({ enabled: true })));
  });

  it('checks some now, batch by batch, until nothing is left, and has the list read again', async () => {
    runs = [{ asked: 25, checked: 24, listed: 1 }, { asked: 8, checked: 8, listed: 0 }, { asked: 0, checked: 0, listed: 0, done: true }];
    const onListed = vi.fn();
    render(<BankCheck onListed={onListed} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Check some now' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('33 answered: 32 agreed, 1 to settle.'));
    expect(onListed).toHaveBeenCalledTimes(1);
  });

  it('keeps what it had when the AI gives out', async () => {
    runs = [{ asked: 25, checked: 25, listed: 0 }, new Error('The AI is busy.')];
    render(<BankCheck />);
    fireEvent.click(await screen.findByRole('button', { name: 'Check some now' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('The AI is busy.'));
    expect(await screen.findByRole('button', { name: 'Check some now' })).toBeInTheDocument();
    expect(apiRequest.mock.calls.filter(([u]) => u === '/api/questions/answer-check')).toHaveLength(2);
  });

  it('says when it can’t load, and tries again', async () => {
    apiRequest.mockRejectedValueOnce(new Error('x'));
    render(<BankCheck />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('83%')).toBeInTheDocument();
  });
});
