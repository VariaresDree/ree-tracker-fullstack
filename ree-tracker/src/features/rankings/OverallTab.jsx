// src/features/rankings/OverallTab.jsx
//
// Each row: the score, the subject line, then the streak (a grey flame while
// the streak is alive on yesterday's answers and not yet extended today, as
// the old Exams list drew it), and a Details button for active days, answered
// and accuracy.
import { useCallback, useState } from 'react';
import { Button } from '../../components/ui';
import { Flame } from '../../components/ui/icons';
import { useAuth } from '../../contexts/AuthContext';
import { fetchOverall } from './rankingsApi';
import { RankRow } from './RankRow';
import StandingCard from './StandingCard';
import { RANKED_MIN } from './constants';
import useOwnRowPin from './useOwnRowPin';
import useRankingsLoad from './useRankingsLoad';
import { ListSkeleton, LoadError } from './ListState';

const subjectText = (label, v) => (v === 'few' ? `${label}: few answers` : `${label} ${v}`);
const detailOf = (s = {}) => [subjectText('EE', s.EE), subjectText('ESAS', s.ESAS), subjectText('Math', s.Mathematics)].join(' · ');

// No word from the server is not a no: only studiedToday === false greys it.
const isResting = (r) => r.streak > 0 && r.studiedToday === false;

function StreakLine({ row }) {
  if (!(row.streak > 0)) return null;
  const resting = isResting(row);
  return (
    <span
      data-streak
      className={`inline-flex items-center gap-1 text-micro tabular-nums ${resting ? 'text-muted' : ''}`}
      style={resting ? undefined : { color: 'var(--color-reeAmber-text)' }}
    >
      <Flame size={12} strokeWidth={2} aria-hidden="true" className="shrink-0" />
      {row.streak}-day streak
      {resting && <span className="sr-only">, no answers yet today</span>}
    </span>
  );
}

const detailsOf = (r) => (Number.isFinite(r.answered)
  ? `Active days ${r.activeDays ?? 0} · Answered ${r.answered} · Accuracy ${r.accuracy ?? 0}%`
  : undefined);

function mergeByUid(old, next) {
  const seen = new Set(old.map((r) => r.uid));
  return [...old, ...next.filter((r) => !seen.has(r.uid))];
}

export default function OverallTab({ onPresence }) {
  const uid = useAuth().currentUser?.uid;
  const [ownRef, pinned] = useOwnRowPin();
  const fetcher = useCallback(() => fetchOverall(null).then((r) => { if (r?.presence) onPresence?.(r.presence); return r; }), [onPresence]);
  const first = useRankingsLoad(fetcher);
  const load = first.reload;
  // Pages after the first, for the load they extend; a refresh starts clean.
  const [extra, setExtra] = useState({ tick: -1, items: [], cursor: undefined, stale: false, more: 'idle' });
  const added = extra.tick === first.tick ? extra : { items: [], cursor: undefined, stale: false, more: 'idle' };

  const showMore = async () => {
    const cursor = added.cursor === undefined ? first.data.nextCursor : added.cursor;
    setExtra({ ...added, tick: first.tick, more: 'loading' });
    try {
      const r = await fetchOverall(cursor);
      if (r.presence) onPresence?.(r.presence);
      setExtra(r.stale
        ? { ...added, tick: first.tick, stale: true, cursor: null, more: 'idle' }
        : { tick: first.tick, items: mergeByUid(added.items, r.items || []), cursor: r.nextCursor ?? null, stale: false, more: 'idle' });
    } catch {
      setExtra({ ...added, tick: first.tick, more: 'error' });
    }
  };

  if (first.status === 'error') return <LoadError onRetry={load} error={first.error} />;
  if (first.status === 'loading') return <ListSkeleton />;

  const r1 = first.data;
  const items = mergeByUid(r1.items || [], added.items);
  const me = r1.me ?? null;
  const provisional = r1.provisional || [];
  const stale = !!r1.stale || added.stale;
  const cursor = added.cursor === undefined ? (r1.nextCursor ?? null) : added.cursor;
  const more = added.more;
  const mine = items.find((r) => r.uid === uid);
  const row = (r, extra = {}) => (
    <RankRow
      key={r.uid}
      rank={r.rank}
      name={r.displayName}
      main={r.score}
      detail={detailOf(r.subjects)}
      extra={<StreakLine row={r} />}
      details={detailsOf(r)}
      change={r.change}
      presence={r.presence}
      me={r.uid === uid}
      {...extra}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <StandingCard standing={me} tab="overall" />
      {/* The grey flame's meaning, said once, and only when one shows. */}
      {items.some(isResting) && (
        <p className="text-xs text-muted2">A grey flame means no answers yet today. That streak ends at midnight unless they answer.</p>
      )}
      {items.length === 0 && !stale ? (
        <p className="text-sm text-muted2 py-6 text-center">No one is ranked yet.</p>
      ) : (
        <ol aria-label="Overall ranking" className="flex flex-col gap-1">
          {items.map((r) => row(r, r.uid === uid ? { rowRef: ownRef } : {}))}
          {mine && pinned && row(mine, { pinned: true })}
        </ol>
      )}
      {stale && (
        <div role="status" className="flex items-center justify-between gap-3 p-3 rounded-[var(--radius-default)] bg-surface2">
          <span className="text-sm text-textMain">Rankings updated</span>
          <Button variant="secondary" onClick={load}>Refresh</Button>
        </div>
      )}
      {more === 'error' && <p role="alert" className="text-sm text-danger">Couldn't load more. Try again.</p>}
      {cursor && !stale && (
        <Button variant="secondary" onClick={showMore} disabled={more === 'loading'} className="self-center">
          {more === 'error' ? 'Retry' : 'Show more'}
        </Button>
      )}
      {provisional.length > 0 && (
        <section aria-labelledby="provisional-h" className="flex flex-col gap-1">
          <h2 id="provisional-h" className="text-sm font-semibold text-textMain">Provisional (not ranked yet)</h2>
          <ul className="flex flex-col gap-1">
            {provisional.map((p) => (
              <RankRow key={p.uid} name={p.displayName} main="" detail={`${p.items ?? Math.max(0, RANKED_MIN - p.needed)} of ${RANKED_MIN} questions`} presence={p.presence} me={p.uid === uid} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
