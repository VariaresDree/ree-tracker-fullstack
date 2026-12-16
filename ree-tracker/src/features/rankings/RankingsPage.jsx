// src/features/rankings/RankingsPage.jsx
//
// /rankings: Exams, Overall and This week, in ?tab= (Overall by default). The
// header's presence line ("5 online · 12 today") comes from whichever list
// reply the open tab has; until one arrives there is no line. Each tab body is
// its own lazy chunk and gets `onPresence` to report the reply's counts. A new
// Manila day starts the open tab over (useManilaDay), so streaks, "active
// today" and This week are never yesterday's on a page left open overnight.
import { Suspense, useCallback, useState } from 'react';
import { lazy } from '../../utils/lazyWithRetry';
import useTabParam from '../../hooks/useTabParam';
import { useManilaDay } from '../../hooks/useManilaDay';
import { Page, PageHeader, Tabs, TabPanel, Skeleton } from '../../components/ui';
import { FileText, Trophy, CalendarCheck } from '../../components/ui/icons';
import ErrorBoundary from '../../components/ErrorBoundary';
import HowRankingsWork from './HowRankingsWork';

const ExamsTab = lazy(() => import('./ExamsTab'));
const OverallTab = lazy(() => import('./OverallTab'));
const WeekTab = lazy(() => import('./WeekTab'));

const TABS = [
  { id: 'exams', label: 'Exams', icon: FileText },
  { id: 'overall', label: 'Overall', icon: Trophy },
  { id: 'week', label: 'This week', icon: CalendarCheck },
];
const BODIES = { exams: ExamsTab, overall: OverallTab, week: WeekTab };

// The dot is decoration: the words carry the meaning.
function PresenceLine({ presence }) {
  if (!presence || !Number.isFinite(presence.online) || !Number.isFinite(presence.today)) return null;
  return (
    <p className="text-sm text-muted2 inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="text-success">●</span>
      <span>{presence.online} online · {presence.today} today</span>
    </p>
  );
}

export default function RankingsPage() {
  const [tab, setTab] = useTabParam(TABS.map((t) => t.id), 'overall');
  const day = useManilaDay();
  const [presence, setPresence] = useState(null);
  const onPresence = useCallback((p) => setPresence(p), []);
  const Body = BODIES[tab];

  return (
    <Page>
      <PageHeader title="Rankings" meta={<PresenceLine presence={presence} />} />
      <Tabs id="rankings" label="Rankings" active={tab} onChange={setTab} tabs={TABS} />
      <HowRankingsWork />
      <TabPanel id="rankings" active={tab}>
        <ErrorBoundary name="Rankings" key={`${tab}:${day}`}>
          <Suspense fallback={<Skeleton className="h-64" />}>
            <Body onPresence={onPresence} />
          </Suspense>
        </ErrorBoundary>
      </TabPanel>
    </Page>
  );
}
