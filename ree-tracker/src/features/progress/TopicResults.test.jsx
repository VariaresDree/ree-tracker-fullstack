// Progress › Topics › Results: one line a topic against the pass mark, the most
// to gain on the board first, and a sheet with where to go from there.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';

vi.mock('../../store/useStore', () => ({
  useStore: (selector) => selector({ dynamicTOS: { Mathematics: ['Algebra', 'Calculus 1', 'Trigonometry'], ESAS: ['Physics for Engineers'], EE: [] } }),
}));
const { default: TopicResults } = await import('./TopicResults');

const topic = (over) => ({ attempts: 20, correct: 12, totalTime: 1_700_000, timedAttempts: 10, masteryN: 10, mastery: 0.54, daysSincePractice: 0, ...over });
const micro = { Algebra: topic({ mastery: 0.2, correct: 6 }), 'Calculus 1': topic() };
function Where() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return <><p data-testid="where">{pathname}{search}</p><button type="button" onClick={() => navigate(-1)}>Back</button></>;
}
const where = () => screen.getByTestId('where').textContent;
const show = (microTopics = micro, onPractise = vi.fn()) => {
  render(<MemoryRouter initialEntries={['/today', '/progress?tab=topics']} initialIndex={1}><TopicResults stats={{ microTopics }} onPractise={onPractise} /><Where /></MemoryRouter>);
  return onPractise;
};
const rows = (name = 'Math topics') => within(screen.getByRole('list', { name })).getAllByRole('button');

describe('TopicResults', () => {
  it('lists the most to gain on the board first, each named with its figure and the gap', () => {
    show();
    expect(rows().map((b) => b.getAttribute('aria-label'))).toEqual([
      'Calculus 1: about 60% right lately, 10 points short of 70%',
      'Algebra: about 38% right lately, 32 points short of 70%',
    ]);
    expect(screen.getByText(/Most to gain on the board first/)).toBeInTheDocument();
    expect(screen.getByText(/The line marks the 70% pass mark/)).toBeInTheDocument();
    // It is an estimate, and says so.
    expect(screen.getByText(/An estimate from your recent answers: it starts low with few, and drops with time away/)).toBeInTheDocument();
    expect(rows()[0].className).toMatch(/\bmin-h-11\b/);
  });

  it('a topic opens its figures and three ways on', () => {
    const onPractise = show();
    fireEvent.click(rows()[0]);
    const sheet = within(screen.getByRole('dialog', { name: 'Calculus 1' }));
    expect(sheet.getByText('60%')).toBeInTheDocument();
    expect(sheet.getByText('12 of 20')).toBeInTheDocument();
    expect(sheet.getByText('Right lately, estimated')).toBeInTheDocument();
    expect(sheet.getByText(/about 15 of the 100 Math items in PRC’s table/)).toBeInTheDocument();
    expect(sheet.getByRole('link', { name: /Read the lesson/ })).toHaveAttribute('href', '/library?tab=lessons&subject=Mathematics&topic=Calculus+1');
    expect(sheet.getByRole('link', { name: /Formula cards/ })).toHaveAttribute('href', '/library?tab=formulas');
    fireEvent.click(sheet.getByRole('button', { name: /Practise this topic/ }));
    expect(onPractise).toHaveBeenCalledWith('Calculus 1', 'Mathematics');
  });

  it('topics with no answers are chips, all of them, and open the same sheet', () => {
    show();
    const chips = rows('Math topics with no answers');
    expect(chips.map((c) => c.textContent)).toEqual(['Trigonometry']);
    expect(chips[0].className).toMatch(/pointer-coarse:min-h-11/);
    fireEvent.click(chips[0]);
    expect(within(screen.getByRole('dialog', { name: 'Trigonometry' })).getByText(/No answers yet/)).toBeInTheDocument();
  });

  it('says how long ago a fading topic was practised', () => {
    show({ Algebra: topic({ mastery: 0.9, masteryEffective: 0.6, daysSincePractice: 40 }) });
    expect(rows()[0]).toHaveTextContent('last practised 40 days ago');
    // The label replaces the row's words for a screen reader, so it says it too.
    expect(rows()[0]).toHaveAccessibleName(/last practised 40 days ago$/);
  });

  it('All time shows how many answers are behind a percentage', () => {
    show({ Algebra: topic({ attempts: 1, correct: 0 }) });
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));
    expect(rows()[0]).toHaveTextContent('0 of 1 right');
    expect(rows()[0]).toHaveAccessibleName('Algebra: 0% right in all, 70 points short of 70%, 0 of 1 right');
  });

  // Reading the lesson and coming Back reopened Math, whatever was picked, and
  // the phone's Back button left the page with the sheet still open.
  it('keeps the subject and the open topic in the address, and Back closes the sheet', () => {
    show({ 'Physics for Engineers': topic() });
    fireEvent.click(screen.getByRole('radio', { name: 'ESAS' }));
    expect(where()).toBe('/progress?tab=topics&subject=ESAS');
    fireEvent.click(rows('ESAS topics')[0]);
    expect(where()).toBe('/progress?tab=topics&subject=ESAS&open=Physics+for+Engineers');
    fireEvent.click(screen.getByText('Back'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(where()).toBe('/progress?tab=topics&subject=ESAS');
    fireEvent.click(rows('ESAS topics')[0]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Close/ }));
    expect(where()).toBe('/progress?tab=topics&subject=ESAS');
  });

  it('Speed holds a subject to its own board pace', () => {
    show({ Algebra: topic(), 'Calculus 1': topic({ totalTime: 2_500_000 }) }); // 170 s and 250 s, Math's pace is 180 s
    fireEvent.click(screen.getByRole('radio', { name: 'Speed' }));
    expect(rows().map((b) => b.getAttribute('aria-label'))).toEqual([
      'Calculus 1: 250 seconds a question, 70 over the board’s pace',
      'Algebra: 170 seconds a question, inside the board’s pace',
    ]);
    expect(screen.getByText(/The line marks the board’s pace, 180 seconds/)).toBeInTheDocument();
  });

  it('follows the subject picked, with the arrow keys too', () => {
    show({ 'Physics for Engineers': topic() });
    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Subject' }), { key: 'ArrowRight' });
    expect(rows('ESAS topics')).toHaveLength(1);
  });

  it('a subject with no topics yet says so', () => {
    show();
    fireEvent.click(screen.getByRole('radio', { name: 'EE' }));
    expect(screen.getByText('No topics for this subject yet')).toBeInTheDocument();
  });
});
