// Going back over a finished set: a missed item shows its related formula and the
// link to its topic's cards; one answered right shows neither.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const topic = { id: 't', name: 'Electric Circuits 1' };
const CARDS = [{ id: 'temp', kind: 'formula', subject: 'EE', topic, subtopic: { id: 's', name: 'Resistance' }, name: 'Temperature Dependence of Resistance', formulaLatex: '$R_2 = R_1$', description: 'Resistance of a conductor at another temperature.', variables: [{ symbol: '$R_1$', meaning: 'resistance at the first temperature, with its temperature coefficient' }] }];
vi.mock('../../services/dbQueries', () => ({ fetchReferenceCards: async () => CARDS }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
vi.mock('./useAiExplanation', () => ({ useAiExplanation: () => ({ textFor: () => null, isLoading: () => false, explain: async () => null }) }));
vi.mock('./useItemTools', () => ({ useItemTools: () => ({ reported: new Set(), saved: new Set(), report: () => {}, toggleSave: () => {} }) }));
vi.mock('../notebook/NoteButton', () => ({ default: () => null, NoteView: () => null }));
const { default: ItemReview } = await import('./ItemReview');

const question = (id) => ({
  id, subject: 'EE', subtopic: 'Electric Circuits 1', topicId: 't', subtopicId: 's', options: ['130', '100'], answer: '130',
  text: 'A coil has a resistance of 100 at 0 °C. Find its resistance at a temperature of 70 °C from its temperature coefficient.',
  fixedExplanation: '$R_2 = R_1(1.2989) = 129.9$ with that temperature coefficient.',
});
const show = (items) => render(<MemoryRouter><ItemReview items={items} /></MemoryRouter>);

describe('ItemReview', () => {
  it('shows a missed item’s related formula and its topic’s cards', async () => {
    show([{ question: question('a'), selected: '100', isCorrect: false }]);
    expect(await screen.findByText('Related formula')).toBeInTheDocument();
    expect(screen.getByText('Temperature Dependence of Resistance')).toBeInTheDocument();
    expect((await screen.findByText(/Formula cards:/)).closest('a')).toHaveAttribute('href', '/library?tab=formulas');
  });

  it('shows neither for one answered right', async () => {
    show([{ question: question('a'), selected: '100', isCorrect: false }, { question: question('b'), selected: '130', isCorrect: true }]);
    expect(await screen.findByText('Related formula')).toBeInTheDocument();
    fireEvent.click(screen.getByText('All 2'));
    fireEvent.click(screen.getByText('Next'));
    expect(screen.getByText(/2 of 2/)).toBeInTheDocument();
    expect(screen.queryByText('Related formula')).toBeNull();
    expect(screen.queryByText(/Formula cards:/)).toBeNull();
  });
});
