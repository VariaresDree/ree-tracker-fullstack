// src/features/rankings/WeekTab.jsx
import { useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchWeek } from './rankingsApi';
import { RankRow } from './RankRow';
import StandingCard from './StandingCard';
import useOwnRowPin from './useOwnRowPin';
import useRankingsLoad from './useRankingsLoad';
import { ListSkeleton, LoadError } from './ListState';

// "206 answers": the number, with a smaller unit after it.
function AnswerCount({ n }) {
  return <>{n}<span className="text-micro font-normal text-muted2"> {n === 1 ? 'answer' : 'answers'}</span></>;
}

export default function WeekTab({ onPresence }) {
  const uid = useAuth().currentUser?.uid;
  const [ownRef, pinned] = useOwnRowPin();
  const fetcher = useCallback(() => fetchWeek().then((r) => { if (r?.presence) onPresence?.(r.presence); return r; }), [onPresence]);
  const state = useRankingsLoad(fetcher);
  const load = state.reload;

  if (state.status === 'error') return <LoadError onRetry={load} error={state.error} />;
  if (state.status === 'loading') return <ListSkeleton />;

  const { items = [], me = null } = state.data;
  const mine = items.find((r) => r.uid === uid);
  const row = (r, extra = {}) => (
    <RankRow key={r.uid} rank={r.rank} name={r.displayName} main={<AnswerCount n={r.answers} />}
      detail={`${r.accuracy}% right · ${r.days} ${r.days === 1 ? 'day' : 'days'}`}
      presence={r.presence} me={r.uid === uid} {...extra} />
  );
  return (
    <div className="flex flex-col gap-4">
      <StandingCard standing={me} tab="week" />
      {items.length === 0 ? (
        <p className="text-sm text-muted2 py-6 text-center">No answers yet this week.</p>
      ) : (
        <ol aria-label="This week's ranking" className="flex flex-col gap-1">
          {items.map((r) => row(r, r.uid === uid ? { rowRef: ownRef } : {}))}
          {mine && pinned && row(mine, { pinned: true })}
        </ol>
      )}
    </div>
  );
}
