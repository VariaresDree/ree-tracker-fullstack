// src/features/rankings/TabPlaceholder.jsx
//
// Stand-ins for the three tab bodies until they are built (OverallTab, WeekTab,
// ExamsTab). Each tab receives `onPresence`, which it calls with the `presence`
// of its list reply; the page shows that in its header. These fetch only to
// feed that line, so the seam works end to end. Replace the lazy import in
// RankingsPage.jsx with the real component and delete this file.
import { useEffect } from 'react';
import { EmptyState } from '../../components/ui';
import { Trophy } from '../../components/ui/icons';
import { fetchOverall, fetchWeek } from './rankingsApi';

function Placeholder({ load, onPresence, title }) {
  useEffect(() => {
    if (!load) return undefined;
    let live = true;
    Promise.resolve(load()).then((r) => { if (live && r?.presence) onPresence?.(r.presence); }, () => {});
    return () => { live = false; };
  }, [load, onPresence]);
  return <EmptyState icon={Trophy} title={title} description="This list is on its way." compact />;
}

export const OverallPlaceholder = (props) => <Placeholder {...props} load={fetchOverall} title="Overall ranking" />;
export const WeekPlaceholder = (props) => <Placeholder {...props} load={fetchWeek} title="This week's ranking" />;
export const ExamsPlaceholder = (props) => <Placeholder {...props} load={null} title="Exam rankings" />;
