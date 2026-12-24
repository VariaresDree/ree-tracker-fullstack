// Admin › Explanation review: the queue loads as skeleton cards (it was a
// spinner), and an empty queue is an empty state with Refresh.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Toaster } from 'react-hot-toast';

const fetchPendingExplanations = vi.fn();
const updateExplanationStatus = vi.fn(() => Promise.resolve({}));
const restoreExplanation = vi.fn(() => Promise.resolve({}));
vi.mock('../../services/dbQueries', () => ({
  fetchPendingExplanations: (...a) => fetchPendingExplanations(...a),
  updateExplanationStatus: (...a) => updateExplanationStatus(...a),
  restoreExplanation: (...a) => restoreExplanation(...a),
  bulkApproveExplanations: vi.fn(),
}));
vi.mock('../../components/LatexRenderer', () => ({ default: ({ content }) => <span>{content}</span> }));

const { default: ExplanationReview } = await import('./ExplanationReview');

describe('ExplanationReview', () => {
  it('shows skeleton cards while the queue loads, then an empty state with Refresh', async () => {
    let resolve;
    fetchPendingExplanations.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    render(<ExplanationReview />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading review queue…');

    resolve([]);
    expect(await screen.findByText('Nothing waiting for review')).toBeInTheDocument();
    fetchPendingExplanations.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(fetchPendingExplanations).toHaveBeenCalledTimes(2);
  });

  // Offline, the request answers null: the skeleton cards stayed for good.
  it.each([
    ['offline', () => Promise.resolve(null)],
    ['a failed request', () => Promise.reject(new Error('500'))],
  ])('says it couldn’t load, never that nothing is waiting: %s', async (_, answer) => {
    fetchPendingExplanations.mockImplementationOnce(answer);
    render(<ExplanationReview />);
    expect(await screen.findByText('Couldn’t load the explanations')).toBeInTheDocument();
    expect(screen.queryByText('Nothing waiting for review')).toBeNull();
    fetchPendingExplanations.mockResolvedValueOnce({ items: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Nothing waiting for review')).toBeInTheDocument();
  });

  it('a rejected explanation can be put back, in the list and for learners', async () => {
    const q = { id: 'q1', subject: 'EE', subtopic: 'DC Circuits', text: 'Find V.', fixedExplanation: 'V = IR', explanationStatus: 'PENDING' };
    fetchPendingExplanations.mockResolvedValueOnce({ items: [q] });
    render(<><ExplanationReview /><Toaster /></>);
    fireEvent.click(await screen.findByText('Find V.'));
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(await screen.findByText('Nothing waiting for review')).toBeInTheDocument();
    expect(updateExplanationStatus).toHaveBeenCalledWith('q1', 'REJECTED');

    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(restoreExplanation).toHaveBeenCalledWith('q1', 'V = IR'));
    expect(await screen.findByRole('button', { name: 'Reject' })).toBeInTheDocument();
  });
});
