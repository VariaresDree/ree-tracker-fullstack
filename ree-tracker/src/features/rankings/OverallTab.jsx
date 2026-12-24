// Overall: the board-readiness score, a page of 50 at a time. A row's small
// line is the streak (a grey flame while it is alive on yesterday's answers and
// not yet extended today); subjects and the rest are in the learner's sheet.
import { useCallback, useState } from 'react';
import { Button } from '../../components/ui';
import { Flame } from '../../components/ui/icons';
import { useAuth } from '../../contexts/AuthContext';
import { fetchOverall } from './rankingsApi';
import { RankRow } from './RankRow';
import RankList from './RankList';
import ProfileCard from '../people/ProfileCard';
import StandingCard from './StandingCard';
import { RANKED_MIN } from './constants';
import useRankingsLoad from './useRankingsLoad';
import { ListSkeleton, LoadError } from './ListState';

const SUBJECTS = [['EE', 'EE'], ['ESAS', 'ESAS'], ['Mathematics', 'Math']];

// No word from the server is not a no: only studiedToday === false greys it.
const isResting = (r) => r.streak > 0 && r.studiedToday === false;

function Streak({ row }) {
  if (!(row.streak > 0)) return null;
  const resting = isResting(row);
  return (
    <span
      data-streak
      className={`inline-flex items-center gap-1 ${resting ? 'text-muted2' : ''}`}
      style={resting ? undefined : { color: 'var(--color-reeAmber-text)' }}
    >
      <Flame size={12} strokeWidth={2} aria-hidden="true" className="shrink-0" />
      {row.streak}-day streak
      {resting && <span className="sr-only">, no answers yet today</span>}
    </span>
  );
}

const rowOf = (r) => ({
  uid: r.uid,
  rank: r.rank,
  name: r.displayName,
  avatar: r.avatar,
  frame: r.frame,
  banner: r.banner,
  badge: r.badge,
  main: r.score,
  unit: 'score',
  detail: r.streak > 0 ? <Streak row={r} /> : null,
  change: r.change,
  presence: r.presence,
  subjects: SUBJECTS.map(([key, label]) => ({ label, value: Number.isFinite(r.subjects?.[key]) ? r.subjects[key] : null })),
  facts: [
    ['Streak', r.streak > 0 ? `${r.streak} ${r.streak === 1 ? 'day' : 'days'}` : 'None now'],
    ['Active days', r.activeDays ?? 0],
    ['Answers', (r.answered ?? 0).toLocaleString('en-US')],
    ['Accuracy', `${r.accuracy ?? 0}%`],
  ],
});

function mergeByUid(old, next) {
  const seen = new Set(old.map((r) => r.uid));
  return [...old, ...next.filter((r) => !seen.has(r.uid))];
}

export default function OverallTab({ onPresence }) {
  const uid = useAuth().currentUser?.uid;
  const fetcher = useCallback(() => fetchOverall(null).then((r) => { if (r?.presence) onPresence?.(r.presence); return r; }), [onPresence]);
  const first = useRankingsLoad(fetcher);
  const load = first.reload;
  const [openUid, setOpenUid] = useState(null); // a learner with no place yet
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
  const provisional = r1.provisional || [];
  const stale = !!r1.stale || added.stale;
  const cursor = added.cursor === undefined ? (r1.nextCursor ?? null) : added.cursor;
  const more = added.more;
  const opened = provisional.find((p) => p.uid === openUid);

  return (
    <div className="flex flex-col gap-6">
      <StandingCard standing={r1.me ?? null} tab="overall" />
      {items.length === 0 && !stale
        ? <p className="text-sm text-muted2 py-6 text-center">No one is ranked yet.</p>
        : items.length > 0 && <RankList rows={items.map(rowOf)} label="Overall" />}
      {stale && (
        <div role="status" className="flex items-center justify-between gap-3 p-3 rounded-[var(--radius-default)] bg-surface2">
          <span className="text-sm text-textMain">Leaderboard updated</span>
          <Button variant="secondary" onClick={load}>Refresh</Button>
        </div>
      )}
      {more === 'error' && <p role="alert" className="text-sm text-danger">Couldn’t load more. Try again.</p>}
      {cursor && !stale && (
        <Button variant="secondary" onClick={showMore} disabled={more === 'loading'} className="self-center">
          {more === 'error' ? 'Retry' : 'Show more'}
        </Button>
      )}
      {/* The grey flame's meaning, said once, and only when one shows. */}
      {items.some(isResting) && (
        <p className="text-xs text-muted2">A grey flame means no answers yet today. That streak ends at midnight unless they answer.</p>
      )}
      {provisional.length > 0 && (
        <section aria-labelledby="provisional-h" className="flex flex-col gap-2">
          <h2 id="provisional-h" className="text-sm font-semibold text-textMain">Not ranked yet</h2>
          <p className="text-sm text-muted2 -mt-1">A place comes after {RANKED_MIN} different questions.</p>
          <ul className="flex flex-col gap-2">
            {provisional.map((p) => (
              <RankRow key={p.uid} uid={p.uid} name={p.displayName} avatar={p.avatar} frame={p.frame} badge={p.badge} onOpen={setOpenUid} main={p.items ?? Math.max(0, RANKED_MIN - p.needed)} unit={`of ${RANKED_MIN}`} presence={p.presence} me={p.uid === uid} />
            ))}
          </ul>
          {opened && <ProfileCard uid={opened.uid} name={opened.displayName} avatar={opened.avatar} frame={opened.frame} onClose={() => setOpenUid(null)} />}
        </section>
      )}
    </div>
  );
}
