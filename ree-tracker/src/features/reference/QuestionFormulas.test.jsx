// Under a missed question: the formula closest to it, opening in place, then
// the link to its topic's cards.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const fetchReferenceCards = vi.fn();
vi.mock('../../services/dbQueries', () => ({ fetchReferenceCards: (...a) => fetchReferenceCards(...a) }));
const { default: QuestionFormulas } = await import('./QuestionFormulas');

const topic = { id: 't', name: 'Electric Circuits 1' };
const CARDS = [
  { id: 'temp', kind: 'formula', subject: 'EE', topic, subtopic: { id: 's', name: 'Resistance' }, name: 'Temperature Dependence of Resistance', formulaLatex: String.raw`$R_2 = R_1[1 + \alpha_1(T_2 - T_1)]$`, description: 'Resistance of a conductor at another temperature.', purposeExamTip: 'Use the coefficient at the first temperature.', variables: [{ symbol: String.raw`$\alpha_1$`, meaning: 'temperature coefficient' }] },
  { id: 'par', kind: 'formula', subject: 'EE', topic, subtopic: { id: 's', name: 'Resistance' }, name: 'Resistors in Parallel', formulaLatex: String.raw`$\frac{1}{R} = \sum\frac{1}{R_k}$`, description: 'Combines branches.', variables: [] },
];
const QUESTION = { text: 'A coil has a resistance of 100 Ω at 0 °C. Find its resistance at a temperature of 70 °C from its temperature coefficient.', fixedExplanation: String.raw`$R_2 = R_1(1 + \alpha_1\Delta T) = 129.9$ Ω with that temperature coefficient.` };
const show = (props) => render(<MemoryRouter><QuestionFormulas question={QUESTION} subtopicId="s" topic="Electric Circuits 1" subject="EE" {...props} /></MemoryRouter>);

beforeEach(() => { fetchReferenceCards.mockReset(); fetchReferenceCards.mockResolvedValue(CARDS); });

describe('QuestionFormulas', () => {
  it('shows the formula, opens it in place, and keeps the link to the topic', async () => {
    show();
    expect(await screen.findByText('Related formula')).toBeInTheDocument();
    // By its words: jsdom can't work out the name of a button that holds MathML.
    const row = screen.getByText('Temperature Dependence of Resistance').closest('button');
    expect(screen.queryByText('Resistors in Parallel')).toBeNull();
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Use the coefficient at the first temperature.')).toBeInTheDocument();
    // The link reads the cards for itself, so it can come a moment later.
    expect((await screen.findByText(/Formula cards: Electric Circuits 1 \(2\)/)).closest('a')).toHaveAttribute('href', '/library?tab=formulas');
  });

  it('only the link when no formula is clear, and nothing without cards', async () => {
    const { unmount } = show({ question: { text: 'Who named the ohm?', fixedExplanation: 'It is named after Georg Ohm.' } });
    expect(await screen.findByRole('link', { name: /Formula cards/ })).toBeInTheDocument();
    expect(screen.queryByText(/Related formula/)).toBeNull();
    unmount();
    fetchReferenceCards.mockClear();
    const { container } = show({ topic: 'Optics' });
    await waitFor(() => expect(fetchReferenceCards).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
