// src/features/rankings/ExamsTab.jsx
//
// A picker of the sets that have a ranking, then the chosen set's list. The
// server refuses a set you haven't sat (fetchExamRanking gives { hidden: true }),
// so a hidden set never has names or scores to show.
import { useCallback, useState } from 'react';
import { EmptyState, Select } from '../../components/ui';
import { Trophy } from '../../components/ui/icons';
import { useAuth } from '../../contexts/AuthContext';
import { labelText, setLabel } from '../assigned-exams/setLabel';
import { fetchExamPicker, fetchExamRanking } from './rankingsApi';
import { RankRow } from './RankRow';
import StandingCard from './StandingCard';
import useOwnRowPin from './useOwnRowPin';
import useRankingsLoad from './useRankingsLoad';
import { ListSkeleton, LoadError } from './ListState';

// A time of 0 or none is unknown (the server sends null and sorts it last).
function formatTime(secs) {
  const s = Math.round(Number(secs));
  if (!Number.isFinite(s) || s <= 0) return '—';
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  const h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}

const labelOf = (e) => labelText(setLabel(e.title)) || e.title;

function ExamList({ id }) {
  const uid = useAuth().currentUser?.uid;
  const [ownRef, pinned] = useOwnRowPin();
  const fetcher = useCallback(() => fetchExamRanking(id), [id]);
  const state = useRankingsLoad(fetcher);
  const load = state.reload;

  if (state.status === 'error') return <LoadError onRetry={load} error={state.error} />;
  if (state.status === 'loading') return <ListSkeleton />;
  const d = state.data;
  if (d.hidden) {
    return <EmptyState icon={Trophy} compact title="Sit it to see the ranking." description="Your first timed try counts." />;
  }
  const { stats, items = [], me = null } = d;
  const mine = items.find((r) => r.uid === uid);
  const row = (r, extra = {}) => (
    <RankRow key={r.uid} rank={r.rank} name={r.displayName} main={`${r.score}%`} detail={formatTime(r.timeSecs)}
      presence={r.presence} me={r.uid === uid} {...extra} />
  );
  return (
    <div className="flex flex-col gap-4">
      <StandingCard standing={me} tab="exams" />
      {stats && (
        <p className="text-sm text-muted2 tabular-nums">
          {stats.takers} took it · average {stats.average}% · median {stats.median}% · top {stats.top}%
        </p>
      )}
      <ol aria-label="Exam ranking" className="flex flex-col gap-1">
        {items.map((r) => row(r, r.uid === uid ? { rowRef: ownRef } : {}))}
        {mine && pinned && row(mine, { pinned: true })}
      </ol>
    </div>
  );
}

// Exams replies carry no presence, so the header line stays as it was.
export default function ExamsTab() {
  const [chosen, setChosen] = useState(null);
  const pickerState = useRankingsLoad(fetchExamPicker);
  const picker = { status: pickerState.status, items: pickerState.data?.items || [] };
  const load = pickerState.reload;

  if (picker.status === 'error') return <LoadError onRetry={load} error={pickerState.error} />;
  if (picker.status === 'loading') return <ListSkeleton />;
  if (picker.items.length === 0) {
    return <EmptyState icon={Trophy} compact title="No exam rankings yet" description="A set appears here once 3 people have taken it." />;
  }
  // The server puts Preboard and Weekly Exam first, then newest: the first visible is the default.
  const current = picker.items.find((e) => e.id === chosen) || picker.items.find((e) => e.visible) || picker.items[0];
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-textMain">Exam set</span>
        <Select value={current.id} onChange={(e) => setChosen(e.target.value)}>
          {picker.items.map((e) => (
            <option key={e.id} value={e.id}>{labelOf(e)}{e.visible ? '' : ' · not taken yet'}</option>
          ))}
        </Select>
      </label>
      <ExamList key={current.id} id={current.id} />
    </div>
  );
}
