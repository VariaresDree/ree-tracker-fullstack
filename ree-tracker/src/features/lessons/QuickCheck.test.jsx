// A subtopic's quick check: three bank questions, marked at once. Its answers
// are never recorded; every question shown goes to the server for a review card.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const fetchVaultQuestions = vi.fn();
vi.mock('../../services/dbQueries', () => ({ fetchVaultQuestions: (...a) => fetchVaultQuestions(...a) }));
const writeOrQueue = vi.fn(() => Promise.resolve({ status: 'sent' }));
vi.mock('../../services/writeOrQueue', () => ({ writeOrQueue: (...a) => writeOrQueue(...a) }));
const recordAttempt = vi.fn();
vi.mock('../../store/useStore', () => ({ useStore: { getState: () => ({ recordAttempt }) } }));
vi.mock('../../components/LatexRenderer', () => ({ default: ({ content }) => <span>{content}</span> }));
const { default: QuickCheck } = await import('./QuickCheck');

const q = (n) => ({ id: `q${n}`, text: `Question ${n}`, options: [`right ${n}`, `wrong ${n}`], answer: `right ${n}`, fixedExplanation: `Because ${n}` });
const row = { id: 's1', subtopicId: 's1', name: 'Nodal Analysis' };
const show = (onPass = vi.fn(), pool = 40) => { render(<QuickCheck subject="EE" topic="Electric Circuits 1" row={row} pool={pool} onPass={onPass} />); return onPass; };
const answer = async (n, right) => {
  await screen.findByText(`Question ${n}`);
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(`${right ? 'right' : 'wrong'} ${n}`) }));
};
const next = (name) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => { fetchVaultQuestions.mockReset().mockResolvedValue([q(1), q(2), q(3)]); writeOrQueue.mockClear(); recordAttempt.mockClear(); });

describe('QuickCheck', () => {
  it('two of three right passes, shows each solution, and sends every question shown', async () => {
    const onPass = show();
    next(/Start/);
    expect(fetchVaultQuestions).toHaveBeenCalledWith('EE', 'Electric Circuits 1', 3, 'random', { subtopicId: 's1' });
    // Focus follows the question, from the first one on.
    await screen.findByText('Question 1');
    expect(document.activeElement).toHaveTextContent('Question 1 of 3');
    await answer(1, true);
    expect(screen.getByText('Because 1')).toBeInTheDocument();
    next('Next question');
    await answer(2, false);
    next('Next question');
    await answer(3, true);
    expect(onPass).not.toHaveBeenCalled();
    next('See how you did');
    expect(await screen.findByText('2 of 3 right')).toBeInTheDocument();
    expect(onPass).toHaveBeenCalledTimes(1);
    expect(writeOrQueue).toHaveBeenCalledWith('/api/srs/lesson-check', 'POST', { items: [{ questionId: 'q1', userAnswer: 'right 1' }, { questionId: 'q2', userAnswer: 'wrong 2' }, { questionId: 'q3', userAnswer: 'right 3' }] }, expect.anything());
    expect(await screen.findByText(/comes back in your reviews/)).toBeInTheDocument();
    // Never an answer in the learner's results.
    expect(recordAttempt).not.toHaveBeenCalled();
  });

  it('fewer than two of three doesn’t pass, and offers three more', async () => {
    const onPass = show();
    next(/Start/);
    for (const n of [1, 2, 3]) { await answer(n, n === 1); next(n < 3 ? 'Next question' : 'See how you did'); }
    expect(await screen.findByText('1 of 3 right')).toBeInTheDocument();
    expect(onPass).not.toHaveBeenCalled();
    fetchVaultQuestions.mockResolvedValue([q(4), q(5), q(6)]);
    next('Try three more');
    expect(await screen.findByText('Question 4')).toBeInTheDocument();
  });

  it('all right is sent too: its solutions were shown', async () => {
    show();
    next(/Start/);
    for (const n of [1, 2, 3]) { await answer(n, true); next(n < 3 ? 'Next question' : 'See how you did'); }
    await screen.findByText('3 of 3 right');
    expect(writeOrQueue.mock.calls[0][2].items).toHaveLength(3);
    // Nothing missed, so nothing is promised back tomorrow.
    expect(screen.queryByText(/from tomorrow/)).toBeNull();
  });

  it('a server that can’t take the misses costs nothing but the promise', async () => {
    writeOrQueue.mockRejectedValueOnce(Object.assign(new Error('Not found'), { status: 404 }));
    show();
    next(/Start/);
    for (const n of [1, 2, 3]) { await answer(n, false); next(n < 3 ? 'Next question' : 'See how you did'); }
    await screen.findByText('0 of 3 right');
    await waitFor(() => expect(writeOrQueue).toHaveBeenCalled());
    expect(screen.queryByText(/in your reviews/)).toBeNull();
  });

  it('needs three questions with their answers, and says so when there aren’t', async () => {
    // One right of one would have ticked the subtopic.
    fetchVaultQuestions.mockResolvedValue([q(1), q(2), { ...q(3), answer: '' }]);
    show();
    next(/Start/);
    expect(await screen.findByText(/Not enough questions for a check right now/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('with only three questions, says Try again, since they are the same three', async () => {
    show(undefined, 3);
    next(/Start/);
    for (const n of [1, 2, 3]) { await answer(n, false); next(n < 3 ? 'Next question' : 'See how you did'); }
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('says why when the questions can’t be loaded', async () => {
    fetchVaultQuestions.mockRejectedValue(new Error('[OFFLINE]'));
    show();
    next(/Start/);
    const box = await screen.findByRole('region', { name: 'Quick check' });
    expect(await within(box).findByText(/need a connection/)).toBeInTheDocument();
  });
});
