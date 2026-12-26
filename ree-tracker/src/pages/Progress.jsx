// src/pages/Progress.jsx
//
// How you're doing, in one place, one question per tab:
//   Overview    — am I on track? The forecast, the totals, the trend, the journey
//   Topics      — which topics? Results, the syllabus checklist, how much of the question bank
//   Weak spots  — what to fix first, and whether confidence matches accuracy
//   Habits      — how regularly, how long and how fast you study
//   Study plan  — the planner
// Five tabs, not seven (2026-12-22): a phone showed three of the seven. Syllabus
// went into Topics and Confidence into Weak spots, each one switch away in
// ?view=, and their old links still land (MOVED). Each view is its own chunk, so
// recharts loads only where a chart is drawn.
import { Suspense } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { lazy } from '../utils/lazyWithRetry';
import { useAuth } from '../contexts/AuthContext';
import useTabParam from '../hooks/useTabParam';
import { useDashboardStats } from '../hooks/useDashboardStats';
import StatsUnavailable from '../components/StatsUnavailable';
import { Page, PageHeader, SegmentedControl, Tabs, TabPanel, Skeleton } from '../components/ui';
import { Award, CalendarDays, ClipboardList, Crosshair, Gauge, LayoutGrid } from '../components/ui/icons';
import ErrorBoundary from '../components/ErrorBoundary';

const OverviewTab = lazy(() => import('../features/progress/OverviewTab'));
const TopicsTab = lazy(() => import('../features/progress/TopicsTab'));
const WeakSpotFixes = lazy(() => import('../features/progress/WeakSpotFixes'));
const ConfidenceTab = lazy(() => import('../features/progress/ConfidenceTab'));
const HabitsTab = lazy(() => import('../features/progress/HabitsTab'));
const AchievementsTab = lazy(() => import('../features/achievements/AchievementsTab'));
const StrategicPlannerTab = lazy(() => import('../features/profile/StrategicPlannerTab'));

const TABS = [
  { id: 'overview', label: 'Overview', icon: Gauge },
  { id: 'topics', label: 'Topics', icon: LayoutGrid },
  { id: 'weak-spots', label: 'Weak spots', icon: Crosshair },
  { id: 'habits', label: 'Habits', icon: CalendarDays },
  { id: 'plan', label: 'Study plan', icon: ClipboardList },
  { id: 'achievements', label: 'Achievements', icon: Award },
];

// A tab's views, the first by default. `waits`: drawn from the dashboard
// aggregate, so it waits for it; the rest fetch their own and start at once.
const VIEWS = {
  topics: {
    label: 'Topics view',
    options: [{ value: 'results', label: 'Results' }, { value: 'syllabus', label: 'Syllabus' }, { value: 'bank', label: 'Question bank' }],
    waits: ['results'],
  },
  'weak-spots': {
    label: 'Weak spots view',
    options: [{ value: 'fix', label: 'What to fix' }, { value: 'confidence', label: 'Confidence' }],
    waits: ['confidence'],
  },
};
const WAITS = new Set(['overview', 'habits']);

// Tabs that became views: the tab each is in now.
const MOVED = { syllabus: 'topics', confidence: 'weak-spots' };

const TabSkeleton = () => (
  <div role="status" aria-live="polite" className="flex flex-col gap-4">
    <span className="sr-only">Loading…</span>
    <Skeleton className="h-28" />
    <Skeleton className="h-64" />
  </div>
);

function TabBody({ tab, view, stats, kpi, today, currentUser }) {
  switch (tab) {
    case 'topics': return <TopicsTab view={view} stats={stats} />;
    case 'weak-spots': return view === 'confidence' ? <ConfidenceTab stats={stats} /> : <WeakSpotFixes />;
    case 'habits': return <HabitsTab stats={stats} streak={kpi.streak} today={today} />;
    case 'plan': return <StrategicPlannerTab currentUser={currentUser} />;
    case 'achievements': return <AchievementsTab />;
    default: return <OverviewTab stats={stats} kpi={kpi} today={today} />;
  }
}

export default function Progress() {
  const { currentUser } = useAuth();
  const { activeStats, loading, unavailable, retry, kpi, today } = useDashboardStats();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [tab] = useTabParam(TABS.map((t) => t.id), 'overview');
  const views = VIEWS[tab];
  const ids = views ? views.options.map((v) => v.value) : [];
  const [view, setView] = useTabParam(ids, ids[0], 'view');

  // Where achievements were, at the foot of Overview.
  if (location.hash === '#achievements') return <Navigate to="/progress?tab=achievements" replace />;
  const old = params.get('tab');
  if (MOVED[old]) {
    const to = new URLSearchParams(params);
    to.set('tab', MOVED[old]);
    to.set('view', old);
    return <Navigate to={{ search: `?${to}` }} state={location.state} replace />;
  }

  // Only the tab: its views, an open topic and the like belong to the one left.
  const openTab = (id) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true });
  const waits = WAITS.has(tab) || !!views?.waits.includes(view);
  const label = TABS.find((t) => t.id === tab)?.label;

  return (
    <Page>
      <PageHeader title="Progress" />
      <Tabs id="progress" label="Progress sections" active={tab} onChange={openTab} tabs={TABS} />

      <TabPanel id="progress" active={tab}>
      {currentUser && (
        <div className="flex flex-col gap-4">
          {views && <SegmentedControl label={views.label} options={views.options} value={view} onChange={setView} tight className="sm:self-start" />}
          <ErrorBoundary name={`Progress: ${label}`} key={`${tab}:${view}`}>
            {loading && waits ? (
              <TabSkeleton />
            ) : unavailable && waits ? (
              <StatsUnavailable onRetry={retry} />
            ) : (
              <Suspense fallback={<TabSkeleton />}>
                <TabBody tab={tab} view={view} stats={activeStats} kpi={kpi} today={today} currentUser={currentUser} />
              </Suspense>
            )}
          </ErrorBoundary>
        </div>
      )}
      </TabPanel>
    </Page>
  );
}
