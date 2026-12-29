// What changed over time, rendered: each row says its figure and its change in words, a row with no
// history says what it needs, and with nothing at all (a new account, or a server without these
// routes) nothing is drawn.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../../services/dbQueries', () => ({ fetchReadinessHistory: vi.fn() }));
const weekly = { data: null, status: 'loading', retry: vi.fn() };
vi.mock('../analytics/useDeepAnalytics', () => ({ useDeepAnalytics: () => weekly }));

const { fetchReadinessHistory } = await import('../../services/dbQueries');
const { default: OverTime } = await import('./OverTime');

const wk = (week, subject, answered, correct) => ({ week, subject, answered, correct });

beforeEach(() => {
  vi.clearAllMocks();
  weekly.data = null;
});

describe('OverTime', () => {
  it('shows each measure with its change, the balance line, and the weeks as a table', async () => {
    fetchReadinessHistory.mockResolvedValue({ items: [{ createdAt: '2026-11-13T02:00:00Z', score: 62 }, { createdAt: '2026-11-01T02:00:00Z', score: 55 }] });
    weekly.data = { items: [wk('2026-11-02', 'Mathematics', 20, 10), wk('2026-11-09', 'Mathematics', 60, 45), wk('2026-11-09', 'EE', 20, 14)] };

    render(<OverTime today="2026-11-14" />);

    expect(await screen.findByText('Up 7 points since Nov 1.')).toBeInTheDocument();
    const [readiness, math, esas, ee] = screen.getAllByRole('listitem').map((row) => within(row));
    expect(readiness.getByText('62')).toBeInTheDocument();
    expect(readiness.getByText(/It isn’t your chance of passing/)).toBeInTheDocument();
    expect(math.getByText('Up 25 points since Nov 2.')).toBeInTheDocument();
    expect(esas.getByText('Shows after 10 answers in a week.')).toBeInTheDocument();
    expect(ee.getByText('The trend starts with your next week.')).toBeInTheDocument();
    expect(screen.getByText('ESAS is 30% of the board and 0% of your answers since Monday.')).toBeInTheDocument();
    expect(screen.getByText('Accuracy week by week')).toBeInTheDocument();
  });

  it('with no history at all, or when the request fails, it draws nothing', async () => {
    fetchReadinessHistory.mockRejectedValue(new Error('404'));
    const { container } = render(<OverTime today="2026-11-14" />);
    await waitFor(() => expect(fetchReadinessHistory).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
