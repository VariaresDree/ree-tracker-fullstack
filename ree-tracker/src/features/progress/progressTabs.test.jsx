// Every real Progress tab renders with sample data, and its headings follow
// the page's h1 without skipping a level (the deep-analytics cards used h3
// and emoji straight under the h1). Network and charts are mocked. The
// syllabus and the study plan are checked in their own test files
// (SyllabusTab.test.jsx, StrategicPlannerTab.test.jsx), which mock their data.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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
  // Overview › Achievements.
  fetchMockHistory: () => Promise.resolve([{ id: 'm1' }]),
}));

const { default: OverviewTab } = await import('./OverviewTab');
const { default: TopicResults } = await import('./TopicResults');
const { default: SubjectAccuracy } = await import('../analytics/sections/SubjectAccuracy');
const { default: WeakSpotFixes } = await import('./WeakSpotFixes');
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
    // The question comes first, then the totals behind it, then the trend.
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 3)).toEqual(['Forecast unavailable', 'Your review so far', 'Ability trend']);
    expect(screen.getByText('Questions answered')).toBeInTheDocument();
    expect(screen.getByText('30 this week · 0 last week')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /AI board report/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /past mock sittings/ })).toHaveAttribute('href', '/exams?tab=history');
    expect(screen.getByRole('link', { name: /past mock sittings/ }).className).toMatch(/pointer-coarse:min-h-11/);
    expect(await screen.findByText('theta-chart')).toBeInTheDocument();
    // Where Settings' old link to achievements lands.
    expect(within(container.querySelector('#achievements')).getByRole('heading', { name: 'Achievements' })).toBeInTheDocument();
    expect(await screen.findByText('1 of 5 reached')).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });

  it('Overview before any answer still has the achievements to reach for', () => {
    const { container } = renderTab(<OverviewTab stats={{ ...stats, activityCalendar: {} }} kpi={{ ...kpi, answered: 0 }} today="2026-10-08" />);
    expect(screen.getByText('Your progress starts with your first answer')).toBeInTheDocument();
    expect(container.querySelector('#achievements')).toHaveTextContent('Achievements');
  });

  it('Topics: the results and accuracy by subject', async () => {
    const { container } = renderTab(<><TopicResults stats={stats} onPractise={() => {}} /><SubjectAccuracy /></>);
    expect(await screen.findByRole('heading', { level: 2, name: 'Accuracy by subject, in all' })).toBeInTheDocument();
    expect(await screen.findByText('58%')).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });

  it('Weak spots: the drills, blind spots and recommended fixes', async () => {
    const { container } = renderTab(<WeakSpotFixes />);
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
    expect(screen.queryByText('When you were sure')).not.toBeInTheDocument();
    // Nor an empty calibration section under it.
    expect(screen.queryByText('Accuracy at each confidence level')).not.toBeInTheDocument();
  });

  it('Habits with no answers yet says so once, and keeps focus time', async () => {
    renderTab(<HabitsTab stats={{ ...stats, activityCalendar: {} }} />);
    expect(screen.getByRole('region', { name: 'Your study habits show here once you start' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Study calendar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Previous month' })).not.toBeInTheDocument();
  });

  it('Habits: the week, the calendar, study time, pace against the board and the best hours', async () => {
    const { container } = renderTab(<HabitsTab stats={stats} streak={0} today="2026-10-20" />);
    // One headline, first.
    expect(container.querySelector('h2')).toHaveTextContent('No study in the last 7 days');
    expect(screen.getByRole('heading', { level: 2, name: 'Study calendar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeInTheDocument();
    expect(await screen.findByText(/No study time in the last 14 days/)).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: 'EE: 50 seconds a question, the board allows 216' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Accuracy by time of day' })).toBeInTheDocument();
    expectNoSkippedLevels(container);
  });
});
