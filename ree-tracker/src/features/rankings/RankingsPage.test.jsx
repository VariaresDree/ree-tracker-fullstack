import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';

const fetchOverall = vi.fn();
const fetchWeek = vi.fn();
vi.mock('./rankingsApi', () => ({ fetchOverall: (...a) => fetchOverall(...a), fetchWeek: (...a) => fetchWeek(...a) }));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me' } }) }));
let day = '2026-12-17';
vi.mock('../../hooks/useManilaDay', () => ({ useManilaDay: () => day }));

const { default: RankingsPage } = await import('./RankingsPage');

function UrlProbe() { const l = useLocation(); return <p data-testid="url">{l.pathname + l.search}</p>; }
const page = (entry) => <MemoryRouter initialEntries={[entry]}><RankingsPage /><UrlProbe /></MemoryRouter>;
const at = (entry) => render(page(entry));

beforeEach(() => {
  day = '2026-12-17';
  fetchOverall.mockReset(); fetchWeek.mockReset();
  fetchOverall.mockResolvedValue({ items: [], presence: { online: 5, today: 12 } });
  fetchWeek.mockResolvedValue({ items: [], presence: { online: 1, today: 2 } });
});

describe('RankingsPage', () => {
  it('has an h1, three tabs and opens on Overall', async () => {
    at('/rankings');
    expect(screen.getByRole('heading', { level: 1, name: 'Rankings' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Exams', 'Overall', 'This week']);
    expect(screen.getByRole('tab', { name: 'Overall' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows the presence line from the list response, with text carrying the meaning', async () => {
    at('/rankings');
    expect(await screen.findByText(/5 online · 12 today/)).toBeInTheDocument();
  });

  it('shows no presence line until a response arrives', () => {
    fetchOverall.mockReturnValue(new Promise(() => {}));
    at('/rankings');
    expect(screen.queryByText(/online/)).toBeNull();
  });

  it('the week tab takes its presence from the week reply', async () => {
    at('/rankings?tab=week');
    expect(await screen.findByText(/1 online · 2 today/)).toBeInTheDocument();
  });

  it('has a How rankings work link under the tabs', () => {
    at('/rankings');
    expect(screen.getByRole('button', { name: 'How rankings work' })).toBeInTheDocument();
  });

  it('keeps the tab in ?tab=', async () => {
    at('/rankings');
    await userEvent.click(screen.getByRole('tab', { name: 'This week' }));
    expect(screen.getByTestId('url')).toHaveTextContent('/rankings?tab=week');
  });

  it('a new Manila day loads the open tab again', async () => {
    const { rerender } = at('/rankings');
    await screen.findByText(/5 online · 12 today/);
    expect(fetchOverall).toHaveBeenCalledTimes(1);
    day = '2026-12-18';
    rerender(page('/rankings'));
    await waitFor(() => expect(fetchOverall).toHaveBeenCalledTimes(2));
  });
});
