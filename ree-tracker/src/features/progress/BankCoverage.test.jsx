import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { todayManila } from '@ree/shared';
import { expectNoSkippedLevels } from '../../test/headings';
import { weekColumns } from './coverageFigures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
const fetchAnalyticsDeep = vi.fn();
vi.mock('../../services/dbQueries', () => ({ fetchAnalyticsDeep: (...a) => fetchAnalyticsDeep(...a) }));
const { __resetDeepAnalyticsCache } = await import('../analytics/useDeepAnalytics');
const { default: BankCoverage } = await import('./BankCoverage');

const DATA = {
  topics: [
    { subject: 'Math', topic: 'Algebra', total: 200, seen: 80, right: 50 },
    { subject: 'Math', topic: 'Vector Analysis', total: 10, seen: 10, right: 9 },
    { subject: 'EE', topic: 'Electromagnetism', total: 700, seen: 8, right: 4 },
    { subject: 'EE', topic: 'Electric Circuits 1', total: 40, seen: 12, right: 6 },
    { subject: 'ESAS', topic: 'Chemistry for Engineers', total: 50, seen: 30, right: 20 },
  ],
  weeks: [{ week: weekColumns([], todayManila()).at(-1).week, answered: 40, fresh: 10 }],
};
const Preset = () => <pre data-testid="preset">{JSON.stringify(useLocation().state?.preset)}</pre>;
const show = (search = '') => render(
  <MemoryRouter initialEntries={[`/progress?tab=topics&view=bank${search}`]}>
    <Routes><Route path="/progress" element={<><h1>Progress</h1><BankCoverage /></>} /><Route path="/practice" element={<Preset />} /></Routes>
  </MemoryRouter>,
);
const preset = () => JSON.parse(screen.getByTestId('preset').textContent);
const topic = (name) => screen.getByRole('button', { name });

beforeEach(() => { __resetDeepAnalyticsCache(); fetchAnalyticsDeep.mockReset().mockResolvedValue(DATA); });

describe('Progress › Topics › Question bank', () => {
  it('leads with how many are answered and the next step, not a share that never moves', async () => {
    const { container } = show();
    expect(await screen.findByText('of 1,000 in the bank, 14%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Questions answered: 110 more to reach 250' })).toBeInTheDocument();
    expect(screen.getByText(/You got 89 of them right/)).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });

  it('says whether the last four weeks were new or a loop, and gives every week in words', async () => {
    show();
    expect(await screen.findByRole('heading', { name: 'Mostly questions you’ve seen before' })).toBeInTheDocument();
    expect(screen.getByText(/25% of your last 40 answers/)).toBeInTheDocument();
    const weeks = within(screen.getByRole('list', { name: 'New and repeated answers by week' })).getAllByRole('listitem');
    expect(weeks).toHaveLength(8);
    expect(weeks.at(-1)).toHaveTextContent('10 new, 30 repeats');
  });

  it('opens on the subject furthest under its share of the board, its neediest topic first', async () => {
    show();
    expect(await screen.findByText('EE is 45% of the board and 14% of the questions you’ve answered.')).toBeInTheDocument();
    expect(topic('EE: 20 of 740 questions answered')).toHaveAttribute('aria-pressed', 'true');
    const rows = within(screen.getByRole('list', { name: 'EE topics' })).getAllByRole('button');
    expect(rows[0]).toHaveAccessibleName('Electromagnetism: 8 of 700 answered, 50% right, 2 more to reach 10. Try this first');
    expect(rows[0]).toHaveTextContent('692 left');
  });

  it('a topic’s sheet starts as many new questions as asked for', async () => {
    show();
    await screen.findByRole('list', { name: 'EE topics' });
    await userEvent.click(topic(/^Electromagnetism/));
    const sheet = screen.getByRole('dialog');
    expect(sheet).toHaveTextContent('Never tried692');
    await userEvent.click(within(sheet).getByRole('radio', { name: '50' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Practise 50 new questions' }));
    expect(preset()).toMatchObject({ source: 'unseen', studyMode: 'subtopic', subject: 'EE', subtopic: 'Electromagnetism', count: 50 });
  });

  it('a finished topic is practised again instead', async () => {
    show('&subject=Mathematics&open=Vector+Analysis');
    const sheet = await screen.findByRole('dialog');
    expect(sheet).toHaveTextContent('You’ve answered every question here.');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Practise it again' }));
    expect(preset()).toMatchObject({ source: 'library', subject: 'Mathematics', subtopic: 'Vector Analysis' });
  });

  it('the main button draws from the whole bank', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Practise 20 new questions' }));
    expect(preset()).toMatchObject({ source: 'unseen', studyMode: 'interleaved', subject: 'All' });
  });

  it('with nothing answered yet, no empty chart: a first step and a start', async () => {
    fetchAnalyticsDeep.mockResolvedValue({ topics: DATA.topics.map((t) => ({ ...t, seen: 0, right: 0 })), weeks: [] });
    show();
    expect(await screen.findByRole('progressbar', { name: 'Questions answered: 10 more to reach 10' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'New and repeated answers by week' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Practise 20 new questions' })).toBeInTheDocument();
  });

  it('asks again each time it opens, so the set just done shows', async () => {
    const first = show();
    await screen.findByText(/1,000 in the bank/);
    first.unmount();
    show();
    await screen.findByText(/1,000 in the bank/);
    expect(fetchAnalyticsDeep).toHaveBeenCalledTimes(2);
  });

  it('says so when it can’t load', async () => {
    fetchAnalyticsDeep.mockResolvedValue(null);
    show();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
