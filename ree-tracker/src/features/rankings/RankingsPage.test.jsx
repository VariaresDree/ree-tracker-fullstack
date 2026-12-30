import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';

const fetchOverall = vi.fn();
const fetchPeriod = vi.fn();
vi.mock('./rankingsApi', () => ({ fetchOverall: (...a) => fetchOverall(...a), fetchPeriod: (...a) => fetchPeriod(...a) }));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me' } }) }));
let day = '2026-12-17';
vi.mock('../../hooks/useManilaDay', () => ({ useManilaDay: () => day }));

const { default: RankingsPage } = await import('./RankingsPage');
// The page loads these when they show. Loaded here, a slow first load on a busy machine
// can't outlast the first test's wait (it failed twice so, 2026-12-30 and 31).
await Promise.all([import('./PeriodTab'), import('./OverallTab')]);

function UrlProbe() { const l = useLocation(); return <p data-testid="url">{l.pathname + l.search}</p>; }
const page = (entry) => <MemoryRouter initialEntries={[entry]}><RankingsPage /><UrlProbe /></MemoryRouter>;
const at = (entry) => render(page(entry));

beforeEach(() => {
  day = '2026-12-17';
  fetchOverall.mockReset(); fetchPeriod.mockReset();
  fetchOverall.mockResolvedValue({ items: [], presence: { online: 5, today: 12 } });
  fetchPeriod.mockResolvedValue({ items: [], presence: { online: 1, today: 2 } });
});

describe('RankingsPage', () => {
  it('has an h1, three tabs and opens on This week', async () => {
    at('/leaderboard');
    expect(screen.getByRole('heading', { level: 1, name: 'Leaderboard' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Today', 'This week', 'Overall']);
    expect(screen.getByRole('tab', { name: 'This week' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Most questions right since Monday. Each question counts once.')).toBeInTheDocument();
    await waitFor(() => expect(fetchPeriod).toHaveBeenCalledWith('week'));
  });

  it('shows the presence line from the list response, with text carrying the meaning', async () => {
    at('/leaderboard?tab=overall');
    expect(await screen.findByText(/5 online · 12 today/)).toBeInTheDocument();
  });

  it('shows no presence line until a response arrives', () => {
    fetchPeriod.mockReturnValue(new Promise(() => {}));
    at('/leaderboard');
    expect(screen.queryByText(/online/)).toBeNull();
  });

  it('the week tab takes its presence from the week reply', async () => {
    at('/leaderboard?tab=week');
    expect(await screen.findByText(/1 online · 2 today/)).toBeInTheDocument();
  });

  it('an About button beside the title says what the page and each list are for', async () => {
    at('/leaderboard');
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'About the leaderboard' }));
    const sheet = screen.getByRole('dialog', { name: 'About the leaderboard' });
    expect(sheet).toHaveTextContent('EE 45%, ESAS 30%, Math 25%');
    expect(sheet).toHaveTextContent('Each question counts once');
    expect(sheet).toHaveTextContent('You see only your own place');
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the tab in ?tab=, and an old ?tab=exams link opens This week', async () => {
    at('/leaderboard?tab=exams');
    expect(screen.getByRole('tab', { name: 'This week' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'Today' }));
    expect(screen.getByTestId('url')).toHaveTextContent('/leaderboard?tab=today');
    expect(fetchPeriod).toHaveBeenLastCalledWith('today');
  });

  it('a new Manila day loads the open tab again', async () => {
    const { rerender } = at('/leaderboard?tab=overall');
    await screen.findByText(/5 online · 12 today/);
    expect(fetchOverall).toHaveBeenCalledTimes(1);
    day = '2026-12-18';
    rerender(page('/leaderboard?tab=overall'));
    await waitFor(() => expect(fetchOverall).toHaveBeenCalledTimes(2));
  });
});
