// Accuracy by time of day (Progress › Habits, CELE round): the bands with
// board hours marked, the headline either way, and the empty state.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

let deep = { data: null, status: 'ready', retry: vi.fn() };
vi.mock('../useDeepAnalytics', () => ({ useDeepAnalytics: () => deep }));
const { default: TimeOfDay } = await import('./TimeOfDay');

const band = (id, label, from, to, board, answers, accuracy, avgSeconds = null) => ({ id, label, from, to, board, answers, accuracy, avgSeconds });
const BANDS = [
  band('early', 'Early morning', 5, 8, false, 0, null),
  band('morning', 'Morning', 8, 12, true, 40, 60, 95),
  band('afternoon', 'Afternoon', 12, 17, true, 0, null),
  band('evening', 'Evening', 17, 22, false, 50, 80),
  band('late', 'Late night', 22, 5, false, 3, 100),
];

describe('TimeOfDay', () => {
  it('lists each band with its hours, board hours marked, and says where you do better', () => {
    deep = { data: { bands: BANDS, total: 93, boardHours: { answers: 40, accuracy: 60 }, headline: { band: 'evening', label: 'Evening', gap: 20, bandAccuracy: 80, boardAccuracy: 60 } }, status: 'ready', retry: vi.fn() };
    render(<TimeOfDay />);
    expect(screen.getByText(/You’re 20 points more accurate in the evening \(80%\) than in board hours \(60%\)/)).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Accuracy by time of day, last 90 days' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('8 AM–12 PM · board hours');
    expect(rows[0]).toHaveTextContent('40 answers · 95s each');
    expect(rows[1]).toHaveTextContent('5 PM–10 PM');
  });

  it('a time of day answered in seconds is called guessing, not a finding', () => {
    const bands = BANDS.map((b) => (b.id === 'morning' ? { ...b, answers: 81, accuracy: 7.4, avgSeconds: 5 } : b));
    deep = { data: { bands, total: 134, headline: { band: 'evening', label: 'Evening', gap: 45.5, bandAccuracy: 70.9, boardAccuracy: 25.4 } }, status: 'ready', retry: vi.fn() };
    render(<TimeOfDay />);
    expect(screen.getByText('Your morning answers took about 5 seconds each, which looks like guessing. Don’t read much into the hours yet.')).toBeInTheDocument();
    expect(screen.queryByText(/more accurate/)).toBeNull();
  });

  it('puts the times with only a few answers in one line, with no figure', () => {
    deep = { data: { bands: BANDS, total: 93, headline: null }, status: 'ready', retry: vi.fn() };
    render(<TimeOfDay />);
    expect(screen.getByText('Too few answers to say: early morning (5 AM–8 AM), afternoon (12 PM–5 PM) and late night (10 PM–5 AM).')).toBeInTheDocument();
    expect(screen.queryByText('100%')).toBeNull();
  });

  it('draws no empty list while every time has only a few', () => {
    deep = { data: { bands: BANDS.map((b) => ({ ...b, answers: 2 })), total: 10, headline: null }, status: 'ready', retry: vi.fn() };
    render(<TimeOfDay />);
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getByText(/^Too few answers to say: early morning/)).toBeInTheDocument();
  });

  it('says so when board hours are the better time', () => {
    deep = { data: { bands: BANDS, total: 93, headline: { band: 'late', label: 'Late night', gap: -12, bandAccuracy: 50, boardAccuracy: 62 } }, status: 'ready', retry: vi.fn() };
    render(<TimeOfDay />);
    expect(screen.getByText(/12 points more accurate in board hours/)).toBeInTheDocument();
  });

  it('with no answers yet, says what it will show', () => {
    deep = { data: { bands: BANDS.map((b) => ({ ...b, answers: 0, accuracy: null })), total: 0, headline: null }, status: 'ready', retry: vi.fn() };
    render(<TimeOfDay />);
    expect(screen.getByText(/Answer some questions to see which hours suit you/)).toBeInTheDocument();
  });
});
