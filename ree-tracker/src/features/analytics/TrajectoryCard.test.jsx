// The forecast card shows the PRC-rule projection: strict pass probability,
// the projected weighted average, each subject against the 50% floor, and the
// subject with the most leverage.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

let forecast;
vi.mock('../../hooks/useForecast', () => ({ useForecast: () => forecast }));

const fetchForecastHistory = vi.fn(async () => null);
vi.mock('../../services/dbQueries', () => ({ fetchForecastHistory: () => fetchForecastHistory() }));

const { TrajectoryCard } = await import('./TrajectoryCard');

const snapshot = (over = {}) => ({
  passProbability: 0.18,
  topnotcherProbability: 0.02,
  modelVersion: 'v3-first-tries',
  weakTopics: [{ topic: 'Calculus' }],
  subjectForecasts: {
    conditionalProbability: 0.41,
    projectedGWA: { mean: 71.4, low: 66, high: 77 },
    bindingSubject: 'Mathematics',
    subjects: {
      Mathematics: { expected: 47.2, low: 40, high: 55, p50: 0.35, p70: 0.01 },
      ESAS: { expected: 78, low: 72, high: 84, p50: 1, p70: 0.9 },
      EE: { expected: 80.5, low: 75, high: 86, p50: 1, p70: 0.95 },
    },
  },
  ...over,
});

describe('TrajectoryCard', () => {
  it('leads with how far the pass mark is, then the average and the chance', () => {
    forecast = { snapshot: snapshot(), loading: false, error: null, recompute: vi.fn() };
    render(<MemoryRouter><TrajectoryCard /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 2, name: 'Math is under the 50% floor' })).toBeInTheDocument();
    expect(screen.getByText('Chance of passing')).toBeInTheDocument();
    expect(screen.getByText('71.4%')).toBeInTheDocument();
    expect(screen.getByText('likely 66–77%')).toBeInTheDocument();
  });

  describe('how the chance has moved', () => {
    afterEach(() => vi.useRealTimers());
    const show = () => { forecast = { snapshot: snapshot(), loading: false, error: null, recompute: vi.fn() }; render(<MemoryRouter><TrajectoryCard /></MemoryRouter>); };

    it('compares the first day kept with the chance shown, not an older reading of today', async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-14T04:00:00Z') });
      fetchForecastHistory.mockResolvedValueOnce({ items: [{ day: '2026-11-01', passProbability: 0.12 }, { day: '2026-11-14', passProbability: 0.02 }] });
      show();
      expect(await screen.findByText('Up 6 points since Nov 1.')).toBeInTheDocument();
    });

    it('says nothing with no earlier day, or when the history won’t load', async () => {
      fetchForecastHistory.mockRejectedValueOnce(new Error('404'));
      show();
      expect(await screen.findByText('Chance of passing')).toBeInTheDocument();
      expect(screen.queryByText(/points? since|Level since/)).toBeNull();
    });
  });

  it('explains a conditional result — the average met, a subject under the floor', () => {
    forecast = { snapshot: snapshot(), loading: false, error: null, recompute: vi.fn() };
    render(<MemoryRouter><TrajectoryCard /></MemoryRouter>);
    expect(screen.getByText(/41% chance of a conditional result/)).toBeInTheDocument();
    expect(screen.getByText(/below the 50% floor/)).toBeInTheDocument();
  });

  it('marks the subject with the most to gain, with one button to it', () => {
    forecast = { snapshot: snapshot(), loading: false, error: null, recompute: vi.fn() };
    render(<MemoryRouter><TrajectoryCard /></MemoryRouter>);
    expect(screen.getByText('Most to gain').parentElement.textContent).toContain('Math');
    // And a way there (2026-11-13).
    expect(screen.getByRole('link', { name: /^Practise Math/ })).toHaveAttribute('href', '/practice');
  });

  // How many first tries stand behind each subject; the server sends it since v3.
  const counted = (counts) => {
    const base = snapshot();
    const { subjects } = base.subjectForecasts;
    Object.entries(counts).forEach(([subject, answered]) => { subjects[subject] = { ...subjects[subject], answered }; });
    forecast = { snapshot: base, loading: false, error: null, recompute: vi.fn() };
    return render(<MemoryRouter><TrajectoryCard /></MemoryRouter>);
  };
  const NO_TRIES = 'No first tries counted yet: average assumed';

  it('says so when a subject has no first tries behind it', () => {
    counted({ Mathematics: 40, ESAS: 0, EE: 12 });
    expect(screen.getAllByText(NO_TRIES)).toHaveLength(1);
  });

  it('a learner with nothing counted sees it on all three', () => {
    counted({ Mathematics: 0, ESAS: 0, EE: 0 });
    expect(screen.getAllByText(NO_TRIES)).toHaveLength(3);
  });

  it('says nothing when the server sends no count (an older one)', () => {
    counted({});
    expect(screen.queryByText(NO_TRIES)).toBeNull();
  });

  it('a subject just under a line isn’t rounded onto it', () => {
    const base = snapshot();
    base.subjectForecasts.subjects.Mathematics = { expected: 49.7, low: 44, high: 55 };
    base.subjectForecasts.subjects.EE = { expected: 69.6, low: 60, high: 78 };
    forecast = { snapshot: base, loading: false, error: null, recompute: vi.fn() };
    render(<MemoryRouter><TrajectoryCard /></MemoryRouter>);
    expect(screen.getByText('49.7%')).toBeInTheDocument();
    expect(screen.getByText('69.6%')).toBeInTheDocument();
  });

  it('explains which answers it counts', () => {
    counted({ Mathematics: 40, ESAS: 30, EE: 12 });
    expect(screen.getByText(/It counts your first try at each question, recent ones most\./)).toBeInTheDocument();
  });

  it('still renders an old v1 snapshot without a projection', () => {
    forecast = { snapshot: { passProbability: 0.5, topnotcherProbability: 0.1, weakTopics: [] }, loading: false, error: null, recompute: vi.fn() };
    render(<MemoryRouter><TrajectoryCard /></MemoryRouter>);
    expect(screen.getByText('Early estimate')).toBeInTheDocument();
    expect(screen.getByText('Topnotcher chance')).toBeInTheDocument();
  });
});

describe('TrajectoryCard and Today agree', () => {
  it('under 100 answers it is an early estimate, as on Today', () => {
    forecast = { snapshot: snapshot(), loading: false, error: null, recompute: vi.fn() };
    const { unmount } = render(<MemoryRouter><TrajectoryCard answered={40} /></MemoryRouter>);
    expect(screen.getByText('Early estimate')).toBeInTheDocument();
    unmount();
    render(<MemoryRouter><TrajectoryCard answered={400} /></MemoryRouter>);
    expect(screen.queryByText('Early estimate')).not.toBeInTheDocument();
  });

  it('names the board’s subject weights beside the rule', () => {
    forecast = { snapshot: snapshot(), loading: false, error: null, recompute: vi.fn() };
    render(<MemoryRouter><TrajectoryCard answered={400} /></MemoryRouter>);
    expect(screen.getByText(/Mathematics 25%, ESAS 30%, EE 45%/)).toBeInTheDocument();
  });
});
