import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expectNoSkippedLevels } from '../../test/headings';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
const fetchAnalyticsDeep = vi.fn();
vi.mock('../../services/dbQueries', () => ({ fetchAnalyticsDeep: (...a) => fetchAnalyticsDeep(...a) }));
const { __resetDeepAnalyticsCache } = await import('../analytics/useDeepAnalytics');
const { default: BankCoverage } = await import('./BankCoverage');

const DATA = {
  topics: [
    { subject: 'Math', topic: 'Algebra', total: 200, seen: 50, right: 40 },
    { subject: 'Math', topic: 'Vectors', total: 10, seen: 10, right: 9 },
    { subject: 'EE', topic: 'Machines', total: 790, seen: 40, right: 20 },
  ],
  weeks: [],
};
const Preset = () => <pre data-testid="preset">{JSON.stringify(useLocation().state?.preset)}</pre>;
const show = () => render(
  <MemoryRouter initialEntries={['/progress?tab=topics&view=bank']}>
    <Routes><Route path="/progress" element={<><h1>Progress</h1><BankCoverage /></>} /><Route path="/practice" element={<Preset />} /></Routes>
  </MemoryRouter>,
);
const preset = () => JSON.parse(screen.getByTestId('preset').textContent);

beforeEach(() => { __resetDeepAnalyticsCache(); fetchAnalyticsDeep.mockReset().mockResolvedValue(DATA); });

describe('Progress › Topics › Question bank', () => {
  it('shows how much is answered and how much is left, in all and by topic', async () => {
    const { container } = show();
    expect(await screen.findByText('100 of 1,000 questions answered at least once')).toBeInTheDocument();
    expect(screen.getByText(/900 to go\. You got 69 right/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'EE: 40 of 790 questions answered' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Practise new Algebra questions: 50 of 200 answered, 150 left' })).toBeInTheDocument();
    // A finished topic has nothing new to start.
    expect(screen.getByText('All answered')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vectors/ })).not.toBeInTheDocument();
    expectNoSkippedLevels(container);
  });

  it('a tap on a topic starts its questions never answered', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: /EE: 40/ }));
    await userEvent.click(screen.getByRole('button', { name: /new Machines questions/ }));
    expect(preset()).toMatchObject({ source: 'unseen', studyMode: 'subtopic', subject: 'EE', subtopic: 'Machines', count: 20 });
  });

  it('the main button draws from the whole bank', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Practise 20 new questions' }));
    expect(preset()).toMatchObject({ source: 'unseen', studyMode: 'interleaved', subject: 'All' });
  });

  it('says so when it can’t load', async () => {
    fetchAnalyticsDeep.mockResolvedValue(null);
    show();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
