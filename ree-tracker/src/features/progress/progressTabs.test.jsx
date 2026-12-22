// Every real Progress tab renders with sample data, and its headings follow
// the page's h1 without skipping a level (the deep-analytics cards used h3
// and emoji straight under the h1). Network and charts are mocked. The other
// two tabs, Syllabus and Study plan, are checked in their own test files
// (SyllabusTab.test.jsx, StrategicPlannerTab.test.jsx), which mock their data.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expectNoSkippedLevels } from '../../test/headings';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
vi.mock('../../store/useStore', async () => {
  const { create } = await import('zustand');
  const store = create(() => ({ dynamicTOS: { EE: ['Protection'] }, stats: {} }));
  return { useStore: store };
});
vi.mock('../../hooks/useForecast', () => ({ useForecast: () => ({ snapshot: null, loading: false, error: true }) }));
// The rating-vs-answers section reads the syllabus (its own tests are SelfVsData.test.jsx).
vi.mock('../syllabus/useSyllabus', () => ({ useSyllabus: () => ({ topics: [] }) }));
vi.mock('../../components/ThetaVelocityChart', () => ({ default: () => <p>theta-chart</p> }));
vi.mock('../analytics/CalibrationCurve', () => ({
  CalibrationCurve: () => <section><h2>How well does your confidence match your accuracy?</h2></section>,
}));
const DEEP = {
  'weak-signals': { blindSpots: [{ topic: 'Protection', subject: 'EE', topicId: 't', confidentMisses: 4, total: 6 }], timeSinks: [], recentConfidentMisses: [] },
  'time-analysis': { items: [{ subtopic: 'Protection', avgTimeMs: 95000 }] },
  'confidence-calibration': { items: [{ confidence: 'HIGH', accuracy: 62, correct: 31, total: 50 }] },
  'subject-radar': { items: [{ subject: 'EE', accuracy: 58 }] },
  'study-time': { daily: [{ date: '2026-10-07', totalSecs: 1800, sessions: 2 }] },
};
vi.mock('../../services/dbQueries', () => ({
  fetchAnalyticsDeep: (type) => Promise.resolve(DEEP[type]),
  fetchReadinessScore: () => Promise.resolve(null),
  // Overview › Your journey (its own tests are JourneyCard.test.jsx).
  fetchReadinessHistory: () => Promise.resolve(null),
  fetchForecastHistory: () => Promise.resolve(null),
}));

const { default: OverviewTab } = await import('./OverviewTab');
const { default: TopicsTab } = await import('./TopicsTab');
const { default: WeakSpotsTab } = await import('./WeakSpotsTab');
const { default: ConfidenceTab } = await import('./ConfidenceTab');
const { default: HabitsTab } = await import('./HabitsTab');

const stats = {
  irt: { theta: 0.42 },
  thetaHistory: [],
  matrix: { hc: 10, hw: 4, lc: 6, lw: 5 },
  microTopics: { Protection: { subject: 'EE', subtopic: 'Protection', attempts: 12, correct: 7, totalTime: 600000, timedAttempts: 12 } },
  activityCalendar: { '2026-10-07': 30 },
  dailyTarget: 50,
};
const kpi = { answered: 120, accuracy: 58, avgSec: 50, streak: 4 };

const renderTab = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Progress tabs', () => {
  it('Overview with no answers yet says where to begin, instead of four zeroes and empty charts', () => {
    renderTab(<OverviewTab stats={{ activityCalendar: {} }} kpi={{ ...kpi, answered: 0, accuracy: 0, avgSec: 0, streak: 0 }} today="2026-10-08" />);
    expect(screen.getByRole('region', { name: 'Your progress starts with your first answer' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start practising' })).toHaveAttribute('href', '/practice');
    expect(screen.getByRole('link', { name: 'Take the placement test' })).toHaveAttribute('href', '/diagnostic');
    expect(screen.queryByText('Accuracy')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ability trend' })).not.toBeInTheDocument();
  });

  it('Overview: KPIs, ability trend, forecast and the AI report', async () => {
    const { container } = renderTab(<OverviewTab stats={stats} kpi={kpi} today="2026-10-08" />);
    // The figures and the report lead the tab in one hero.
    const hero = screen.getByRole('region', { name: 'Your review so far' });
    expect(hero).toHaveTextContent('Questions answered');
    expect(hero).toHaveTextContent('30 this week · 0 last week');
    expect(within(hero).queryByText('days')).not.toBeInTheDocument(); // "Day streak" says it
    expect(hero).toContainElement(screen.getByRole('button', { name: /AI board report/ }));
    const trend = screen.getByRole('heading', { level: 2, name: 'Ability trend' });
    // Beside the forecast, the trend card stretches to the row's height (it
    // stopped ~250px short); stacked, its chart keeps a set height.
    const row = trend.closest('.grid');
    expect(row.className).not.toMatch(/items-start/);
    // A min height (a flex item ignores `height`), the chart filling it.
    expect(row.querySelector('[class*="@xl:min-h-"]').className).toMatch(/flex flex-col min-h-\[260px\] @xl:min-h-\[300px\] \[&>\*\]:flex-1/);
    expect(screen.getByRole('button', { name: /AI board report/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /past mock sittings/ })).toHaveAttribute('href', '/exams?tab=history');
    expect(screen.getByRole('link', { name: /past mock sittings/ }).className).toMatch(/pointer-coarse:min-h-11/);
    expect(await screen.findByText('theta-chart')).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });

  it('Topics: the mastery map and accuracy by subject', async () => {
    const { container } = renderTab(<TopicsTab stats={stats} />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Accuracy by subject' })).toBeInTheDocument();
    expect(await screen.findByText('58%')).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });

  it('Weak spots: the drills, blind spots and recommended fixes', async () => {
    const { container } = renderTab(<WeakSpotsTab />);
    expect(screen.getByRole('region', { name: 'Fix what’s costing you points' })).toContainElement(screen.getByRole('button', { name: /Weak-spot drill/ }));
    expect(screen.getByRole('button', { name: 'Blind-spot drill' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Blind spots' })).toBeInTheDocument();
    expect(screen.getByText('Recommended fixes')).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });

  it('Confidence: the matrix and accuracy per confidence level', async () => {
    const { container } = renderTab(<ConfidenceTab stats={stats} />);
    expect(await screen.findByText('High confidence')).toBeInTheDocument();
    expect(screen.getByText('31 of 50 correct')).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });

  it('Confidence: before any rated answer, says how the matrix fills instead of four zeros', () => {
    renderTab(<ConfidenceTab stats={{ ...stats, matrix: { hc: 0, hw: 0, lc: 0, lw: 0 } }} />);
    expect(screen.getByRole('region', { name: 'See whether your confidence matches your answers' })).toBeInTheDocument();
    expect(screen.queryByText('High confidence · correct')).not.toBeInTheDocument();
    // Nor an empty calibration section under it.
    expect(screen.queryByText('Accuracy at each confidence level')).not.toBeInTheDocument();
  });

  it('Habits with no answers yet says so once, and keeps focus time', async () => {
    renderTab(<HabitsTab stats={{ ...stats, activityCalendar: {} }} />);
    expect(screen.getByRole('region', { name: 'Your study habits show here once you start' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Study calendar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Previous month' })).not.toBeInTheDocument();
  });

  it('Habits: the study calendar, study time and time per topic', async () => {
    const { container } = renderTab(<HabitsTab stats={stats} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Study calendar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Active days (last 14)')).toBeInTheDocument());
    expect(await screen.findByText('95s')).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });
});
