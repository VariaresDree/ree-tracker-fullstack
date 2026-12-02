// src/features/assigned-exams/admin/ProofreadSet.test.jsx
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { apiRequest, fetchQuestionById, updateQuestionInBank } from '../../../services/dbQueries';
import ProofreadSet from './ProofreadSet';

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../../services/dbQueries', () => ({ apiRequest: vi.fn(), fetchQuestionById: vi.fn(), updateQuestionInBank: vi.fn() }));
vi.mock('../../../components/LatexRenderer', () => ({ default: ({ content }) => <span>{content}</span> }));
vi.mock('../../quiz/ExplanationBody', () => ({ default: ({ text }) => <div>{text}</div> }));
vi.mock('../../library/QuestionEditModal', () => ({
  default: ({ question, onSave }) => (question ? <div role="dialog" aria-label="Edit question"><button type="button" onClick={() => onSave(question)}>Save</button></div> : null),
}));

const Q = (id, over = {}) => ({ id, subject: 'EE', subtopic: 'Electric Circuits 1', text: `Stem ${id}`, options: ['1 A', '2 A'], answer: '1 A', fixedExplanation: `Explain ${id}`, ...over });
const proof = {
  exam: { id: 'x1', title: 'Circuits - Test (EE)', itemCount: 3, takers: 2, status: 'published' },
  missing: 0,
  items: [
    { n: 1, question: Q('q1'), problems: [], stats: { answered: 2, correct: 2, pct: 100, topWrong: null } },
    { n: 2, question: Q('q2'), problems: ['the explanation needs **Key idea:**'], stats: null },
    { n: 3, question: Q('q3'), problems: [], stats: { answered: 2, correct: 0, pct: 0, topWrong: { text: '2 A', count: 2 } } },
  ],
};
const shown = () => within(screen.getByRole('list', { name: 'Items' })).getAllByText(/^Item \d+$/).map((el) => el.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  apiRequest.mockResolvedValue(proof);
  fetchQuestionById.mockResolvedValue(Q('q3'));
  updateQuestionInBank.mockResolvedValue({});
});

describe('ProofreadSet', () => {
  it('lists every item in the exam’s order with its key and how it went on first tries', async () => {
    render(<ProofreadSet examId="x1" onBack={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: 'Circuits - Test (EE)' })).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/api/admin/assigned-exams/x1/proof', 'GET', null, expect.anything());
    expect(shown()).toEqual(['Item 1', 'Item 2', 'Item 3']);
    expect(screen.getByText('1 item has a problem.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Problems with this item' })).toHaveTextContent(/^the explanation needs Key idea:$/);
    const third = screen.getByText('Item 3').closest('li');
    expect(third).toHaveTextContent('0 of 2 right on first tries');
    expect(third).toHaveTextContent('most picked wrong: 2 A');
  });

  it('filters to the items with a problem, and to the ones under half right', async () => {
    render(<ProofreadSet examId="x1" onBack={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Circuits - Test (EE)' });
    fireEvent.click(screen.getByRole('radio', { name: 'Has a problem · 1' }));
    expect(shown()).toEqual(['Item 2']);
    fireEvent.click(screen.getByRole('radio', { name: 'Under 50% right · 1' }));
    expect(shown()).toEqual(['Item 3']);
  });

  it('opens an item in the editor and reads the set again after a save', async () => {
    render(<ProofreadSet examId="x1" onBack={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Circuits - Test (EE)' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit item 3' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateQuestionInBank).toHaveBeenCalledWith('q3', expect.objectContaining({ id: 'q3' })));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
  });

  it('says so when every item is in the layout', async () => {
    apiRequest.mockResolvedValue({ ...proof, items: [proof.items[0]] });
    render(<ProofreadSet examId="x1" onBack={vi.fn()} />);
    expect(await screen.findByText('Every item has a key among its choices and an explanation in the app’s layout.')).toBeInTheDocument();
  });
});
