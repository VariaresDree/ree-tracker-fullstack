// /rankings: Today, This week and Overall, in ?tab= (This week by default: it
// starts over every Monday, so anyone can lead it). The header's presence line
// ("5 online · 12 today") comes from whichever list reply the open tab has;
// until one arrives there is no line. The info button says what the page is for
// (AboutRankings), and one line under the tabs says what the open list counts.
// Each tab body gets `onPresence` to report the reply's counts. A new Manila
// day starts the open tab over (useManilaDay), so Today and the streaks are
// never yesterday's on a page left open overnight.
import { Suspense, useCallback, useState } from 'react';
import { lazy } from '../../utils/lazyWithRetry';
import useTabParam from '../../hooks/useTabParam';
import { useManilaDay } from '../../hooks/useManilaDay';
import { Page, PageHeader, Tabs, TabPanel } from '../../components/ui';
import { Trophy, CalendarCheck, Zap } from '../../components/ui/icons';
import ErrorBoundary from '../../components/ErrorBoundary';
import AboutRankings from './AboutRankings';
import { ListSkeleton } from './ListState';

const PeriodTab = lazy(() => import('./PeriodTab'));
const OverallTab = lazy(() => import('./OverallTab'));

const TABS = [
  { id: 'today', label: 'Today', icon: Zap },
  { id: 'week', label: 'This week', icon: CalendarCheck },
  { id: 'overall', label: 'Overall', icon: Trophy },
];
const COUNTS = {
  today: 'Most questions right since midnight. Each question counts once.',
  week: 'Most questions right since Monday. Each question counts once.',
  overall: 'How ready each learner is for the board, out of 100, from first answers in the last 6 months.',
};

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
  const [tab, setTab] = useTabParam(TABS.map((t) => t.id), 'week');
  const day = useManilaDay();
  const [presence, setPresence] = useState(null);
  const onPresence = useCallback((p) => setPresence(p), []);

  return (
    <Page width="narrow">
      <PageHeader title="Rankings" about={<AboutRankings />} meta={<PresenceLine presence={presence} />} />
      <Tabs id="rankings" label="Rankings" active={tab} onChange={setTab} tabs={TABS} />
      <TabPanel id="rankings" active={tab}>
        <p className="text-sm text-muted2 mb-4">{COUNTS[tab]}</p>
        <ErrorBoundary name="Rankings" key={`${tab}:${day}`}>
          <Suspense fallback={<ListSkeleton />}>
            {tab === 'overall' ? <OverallTab onPresence={onPresence} /> : <PeriodTab period={tab} onPresence={onPresence} />}
          </Suspense>
        </ErrorBoundary>
      </TabPanel>
    </Page>
  );
}
