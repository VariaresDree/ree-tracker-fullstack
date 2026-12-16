// src/features/rankings/OverallTab.jsx
import { useCallback, useState } from 'react';
import { Button } from '../../components/ui';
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

  if (first.status === 'error') return <LoadError onRetry={load} />;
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
      change={r.change}
      presence={r.presence}
      me={r.uid === uid}
      {...extra}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <StandingCard standing={me} tab="overall" />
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
