// Today and This week: who got the most questions right since midnight or
// Monday (Manila). Each question counts once; a tie goes to the accuracy.
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState } from '../../components/ui';
import { Trophy } from '../../components/ui/icons';
import { fetchPeriod } from './rankingsApi';
import StandingCard from './StandingCard';
import RankList from './RankList';
import useRankingsLoad from './useRankingsLoad';
import { ListSkeleton, LoadError } from './ListState';

const COPY = {
  today: { label: 'Today', empty: 'No one is on today’s list yet' },
  week: { label: 'This week', empty: 'No one is on this week’s list yet' },
};
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export default function PeriodTab({ period, onPresence }) {
  const navigate = useNavigate();
  const fetcher = useCallback(() => fetchPeriod(period).then((r) => { if (r?.presence) onPresence?.(r.presence); return r; }), [period, onPresence]);
  const state = useRankingsLoad(fetcher);
  if (state.status === 'error') return <LoadError onRetry={state.reload} error={state.error} />;
  if (state.status === 'loading') return <ListSkeleton />;

  const { items = [], me = null } = state.data;
  const copy = COPY[period];
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title={copy.empty}
        description="Get a question right to take first place."
        action={<Button onClick={() => navigate('/practice')}>Practise now</Button>}
      />
    );
  }
  const rows = items.map((r) => ({
    uid: r.uid,
    rank: r.rank,
    name: r.displayName,
    avatar: r.avatar,
    frame: r.frame,
    banner: r.banner,
    badge: r.badge,
    main: r.right,
    unit: 'right',
    detail: period === 'week' ? `${r.accuracy}% accuracy · ${days(r.days)}` : `${r.accuracy}% accuracy`,
    // Everyone on Today's list is active today.
    presence: period === 'today' && r.presence === 'today' ? null : r.presence,
    facts: [['Questions right', r.right], ['Answers', r.answers], ['Accuracy', `${r.accuracy}%`], ...(period === 'week' ? [['Days studied', r.days]] : [])],
  }));
  return (
    <div className="flex flex-col gap-6">
      <StandingCard standing={me} tab={period} />
      <RankList rows={rows} label={copy.label} />
    </div>
  );
}
