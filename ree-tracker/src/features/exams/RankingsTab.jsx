// src/features/exams/RankingsTab.jsx
//
// Exams › Rankings: your rank, then every active reviewer by ability score,
// loaded 20 at a time as you scroll. Moved out of the Arena page.
import { abilityPercent } from '../../utils/ability';
import { memo, useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { fetchPaginatedLeaderboard } from '../../services/dbQueries';
import { useAuth } from '../../contexts/AuthContext';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useManilaDay } from '../../hooks/useManilaDay';
import { Badge, Button, Card, CardEyebrow, CardHeader, CardTitle, EmptyState, Grid, Skeleton, StatusPill } from '../../components/ui';
import { ChevronDown, ChevronUp, Flame, Trophy } from '../../components/ui/icons';
import YourRankCard from './YourRankCard';
import { mergeByUid } from './rankingsPaging';

const PAGE = 20;

// Podium colours encode rank, not brand: the --rank-* tokens, with the
// number mixed toward the text colour so it reads on light themes too.
const RANK_HUE = ['var(--rank-gold)', 'var(--rank-silver)', 'var(--rank-bronze)'];
const rankStyle = (index) => {
  const hue = RANK_HUE[index];
  if (!hue) return undefined;
  return {
    background: `color-mix(in srgb, ${hue} 18%, transparent)`,
    borderColor: hue,
    color: `color-mix(in srgb, ${hue} 55%, var(--text-main))`,
  };
};

// A streak that is alive on yesterday's answers and not yet extended today. It
// drew the same amber flame as one already extended, which read as "the streak
// doesn't reset at midnight" (2026-11-14). The flame is grey until the day's
// first answer. Only when the server says so: no word (an older server) is not
// a "no".
const isResting = (agent) => agent.streak > 0 && agent.studiedToday === false;

// One expanded-detail stat cell.
function RankDetailStat({ label, value, accent }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-default)] bg-surface2/40 border border-border2/50 py-2">
      <span className={`text-base font-bold tabular-nums ${accent ? '' : 'text-textMain'}`} style={accent ? { color: `var(--accent-${accent})` } : undefined}>{value}</span>
      <span className="text-micro text-muted uppercase tracking-wide mt-0.5 text-center px-1">{label}</span>
    </div>
  );
}

// Memoized so the infinite-scroll list re-renders only the rows whose data
// changed, not the whole (growing) list on each page. The summary keeps the
// headline (streak + θ) visible; tapping a row shows active days, answered and
// accuracy.
const LeaderboardRow = memo(function LeaderboardRow({ agent, rank, isMe, rowRef }) {
  const [open, setOpen] = useState(false);
  const detailId = `agent-detail-${agent.uid}`;

  return (
    <div
      ref={rowRef}
      className={`rounded-[var(--radius-default)] mb-1 border transition-colors ${isMe ? 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] border-[color-mix(in_srgb,var(--accent)_30%,transparent)] shadow-sm' : 'border-transparent hover:bg-surface2'}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 sm:gap-3 p-3 text-left rounded-[var(--radius-default)] cursor-pointer hover-glow"
      >
        <div className="shrink-0 w-8 sm:w-10 flex justify-center">
          <div
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs font-bold tabular-nums ${rank && rank <= 3 ? '' : 'bg-surface2 border-border2 text-muted'}`}
            style={rank ? rankStyle(rank - 1) : undefined}
          >
            {rank ?? '—'}
          </div>
        </div>
        <div className="flex-1 min-w-0 flex flex-col">
          <span className={`min-w-0 text-sm font-bold flex items-center gap-2 ${isMe ? 'text-[var(--accent-text)]' : 'text-textMain'}`}>
            <span className="min-w-0 truncate" title={agent.displayName}>{agent.displayName}</span>
            {isMe && <Badge tone="velocity" className="uppercase shrink-0">You</Badge>}
          </span>
          <span className="text-micro text-muted2 tabular-nums truncate">{agent.questionsAnswered || 0} answered</span>
        </div>
        <div className="shrink-0 w-12 flex flex-col items-end">
          <span className={`text-sm font-bold tabular-nums inline-flex items-center gap-1 ${isResting(agent) ? 'text-muted' : ''}`} style={isResting(agent) ? undefined : { color: 'var(--color-reeAmber-text)' }}>
            <Flame size={13} strokeWidth={2} aria-hidden="true" />{agent.streak || 0}
            {isResting(agent) && <span className="sr-only">, no answers yet today</span>}
          </span>
          <span className="text-micro text-muted uppercase tracking-wide">Streak</span>
        </div>
        <div className="shrink-0 w-14 flex flex-col items-end">
          <span className="text-sm font-bold font-mono tabular-nums" style={{ color: 'var(--accent-signal)' }}>{abilityPercent(agent.thetaRating || 0)}%</span>
          <span className="text-micro text-muted uppercase tracking-wide">Ability</span>
        </div>
        <div className="shrink-0 flex justify-end text-muted">
          {open ? <ChevronUp size={18} strokeWidth={2} aria-hidden="true" /> : <ChevronDown size={18} strokeWidth={2} aria-hidden="true" />}
        </div>
      </button>

      {open && (
        <Grid kind="tiles" gap="sm" id={detailId} className="px-3 pb-3 pt-0.5 animate-in fade-in slide-in-from-top-1">
          <RankDetailStat label="Active days" value={agent.activeDays || 0} />
          <RankDetailStat label="Answered" value={agent.questionsAnswered || 0} />
          <RankDetailStat label="Accuracy" value={`${Math.round((agent.accuracy || 0) * 100)}%`} accent="success" />
        </Grid>
      )}
    </div>
  );
});

// A new Manila day starts the tab over, so the list and Your rank load again.
// Streaks are judged by the day: a tab left open past midnight kept yesterday's
// until the learner left and came back (it loads once per mount).
export default function RankingsTab() {
  const day = useManilaDay();
  return <Rankings key={day} />;
}

function Rankings() {
  const { currentUser } = useAuth();
  const isOnline = useNetworkStatus();
  const [leaderboard, setLeaderboard] = useState([]);
  // Your own row, when the server sends it beside the first page, and the
  // cursor for the next page. `stale` means the ranking was rebuilt since the
  // list began, so more pages would not line up with the ones shown.
  const [me, setMe] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [stale, setStale] = useState(false);
  const [isLoadingRankings, setIsLoadingRankings] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const hasMore = nextCursor !== null && !stale;
  // The first page, and a fresh start after a stale reply.
  const applyFirstPage = ({ agents, me: mine, nextCursor: cursor }) => {
    setLeaderboard(agents || []);
    setMe(mine || null);
    setNextCursor(cursor ?? null);
    setStale(false);
  };
  // A failed load shows an error with Try again — it used to fall through to
  // "No rankings yet", as if nobody had answered a question.
  const [loadError, setLoadError] = useState(false);
  // Load the rankings ONCE per mount / reconnect. An older effect depended on
  // `leaderboard` and re-fired whenever it changed; offline,
  // fetchPaginatedLeaderboard returns a fresh [] each call, so the empty-array
  // guard stayed true and the effect looped forever (the reported hang).
  const rankingsLoadedRef = useRef(false);

  // Back online after a failed load: the effect below asks again, so show
  // that instead of the old error until it answers (adjusted while
  // rendering, the way React suggests for a change in an input).
  const [wasOnline, setWasOnline] = useState(isOnline);
  if (wasOnline !== isOnline) {
    setWasOnline(isOnline);
    if (isOnline && loadError) {
      setLoadError(false);
      setIsLoadingRankings(true);
    }
  }

  // State is set only in the request's callbacks. Offline, nothing is
  // fetched and the spinner gives way to the offline state (showLoading);
  // when connectivity returns, isOnline flips and this loads for real.
  useEffect(() => {
    if (rankingsLoadedRef.current || !isOnline) return;    // load once — never re-fire on `leaderboard` change
    rankingsLoadedRef.current = true;
    fetchPaginatedLeaderboard(PAGE, null).then(
      (page) => {
        // No mounted check: StrictMode's mount-unmount-mount would drop this
        // first load, and a setState after unmount is a no-op anyway.
        if (page.failed) {
          // A failed request resolves empty; it is an error, not "no rankings".
          rankingsLoadedRef.current = false;
          setLoadError(true);
          setIsLoadingRankings(false);
          return;
        }
        applyFirstPage(page);
        setLoadError(false);
        setIsLoadingRankings(false);
      },
      () => {
        rankingsLoadedRef.current = false;          // transient failure — allow a retry
        setLoadError(true);
        setIsLoadingRankings(false);
      },
    );
  }, [isOnline]);
  const showLoading = isOnline && isLoadingRankings;

  const observer = useRef(null);
  // Tracks whether this component is still mounted, so an in-flight page fetch
  // cannot setState after teardown.
  const mountedRef = useRef(true);
  useEffect(() => () => {
    mountedRef.current = false;
    // The ref callback below only runs on unmount when React passes null;
    // disconnecting here makes teardown unconditional.
    observer.current?.disconnect();
    observer.current = null;
  }, []);

  const lastElementRef = useCallback((node) => {
    if (showLoading || isFetchingMore) return;

    // Always release the previous observer...
    observer.current?.disconnect();
    observer.current = null;

    // ...and only build a new one when there is actually a node to watch.
    if (!node) return;

    observer.current = new IntersectionObserver(async (entries) => {
      if (!entries[0].isIntersecting || !hasMore) return;
      setIsFetchingMore(true);
      try {
        const { agents, nextCursor: cursor, stale: isStale, failed } = await fetchPaginatedLeaderboard(PAGE, nextCursor);
        if (!mountedRef.current) return;
        if (failed) {
          // Keep the rows and the cursor so the next scroll tries again.
          toast.error("Couldn't load more of the rankings.");
        } else if (isStale) {
          setStale(true);
        } else {
          setLeaderboard((prev) => mergeByUid(prev || [], agents || []));
          setNextCursor(cursor ?? null);
        }
      } catch {
        if (mountedRef.current) toast.error("Couldn't load more of the rankings.");
      } finally {
        if (mountedRef.current) setIsFetchingMore(false);
      }
    });

    observer.current.observe(node);
  }, [showLoading, isFetchingMore, hasMore, nextCursor]);

  // Retry after an offline or failed load (the load effect fires once).
  const retryRankings = async () => {
    if (!navigator.onLine) return toast.error('Still offline. Reconnect and try again.');
    setIsLoadingRankings(true);
    try {
      const page = await fetchPaginatedLeaderboard(PAGE, null);
      if (page.failed) {
        // Keep any rows already shown; an empty list shows the error state.
        setLoadError(true);
        if ((leaderboard || []).length > 0) toast.error("Couldn't refresh the rankings.");
      } else {
        applyFirstPage(page);
        setLoadError(false);
        rankingsLoadedRef.current = true;       // mark loaded so the effect won't re-fetch
      }
    } catch {
      setLoadError(true);
    }
    setIsLoadingRankings(false);
  };

  // Rows carry the server's rank. "Your rank" uses the rank in the list when
  // you're in it: it comes from a separate request, which can straddle a
  // snapshot rebuild and briefly disagree with the list below it.
  const myRow = (leaderboard || []).find((a) => a.uid === currentUser?.uid);
  const myListRank = myRow?.rank ?? null;
  const showMe = me && !(leaderboard || []).some((a) => a.uid === me.uid);

  return (
    <div className="flex flex-col gap-6">
      <YourRankCard listRank={myListRank} />

      {/* As tall as the list, up to 70% of the screen, then it scrolls. It
          was a fixed 65vh (500px at least), so a short list left a tall
          empty card. */}
      <Card elevated className="overflow-hidden flex flex-col max-h-[70vh] animate-in fade-in slide-in-from-bottom-2">
        <CardHeader className="border-b border-border shrink-0">
          <div className="min-w-0">
            <CardEyebrow>Rankings</CardEyebrow>
            <CardTitle className="mt-0.5 flex items-center gap-2">
              <Trophy size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" style={{ color: 'var(--color-reeAmber-text)' }} /> All reviewers, by ability score
            </CardTitle>
          </div>
          <StatusPill tone={isOnline ? 'signal' : 'danger'}>{isOnline ? 'Live' : 'Offline'}</StatusPill>
        </CardHeader>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2 stagger-fade-in">
          {showLoading ? (
            // Rows in the list's own shape, not a spinner in the middle.
            <div role="status" className="flex flex-col gap-2 p-1">
              <span className="sr-only">Loading rankings…</span>
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14" />)}
            </div>
          ) : (leaderboard || []).length === 0 && !showMe ? (
            loadError && isOnline ? (
              <EmptyState
                icon={Trophy}
                title="Couldn't load the rankings"
                description="Something went wrong on our side or the connection dropped."
                action={<Button onClick={retryRankings}>Try again</Button>}
              />
            ) : !isOnline ? (
              <EmptyState
                icon={Trophy}
                title="You're offline"
                description="Reconnect to view the rankings."
                action={<Button onClick={retryRankings}>Try again</Button>}
              />
            ) : (
              <EmptyState
                icon={Trophy}
                title="No rankings yet"
                description="Rankings appear once reviewers start answering questions."
              />
            )
          ) : (
            <>
              {/* The grey flame's meaning, said once, and only when one shows. */}
              {(leaderboard || []).some(isResting) && (
                <p className="px-3 pt-1 pb-2 text-xs text-muted2">
                  A grey flame means no answers yet today. That streak ends at midnight unless they answer.
                </p>
              )}
              {showMe && (
                <LeaderboardRow key={me.uid} agent={me} rank={me.rank ?? null} isMe rowRef={null} />
              )}
              {(leaderboard || []).map((agent, idx) => (
                <LeaderboardRow
                  key={agent.uid}
                  agent={agent}
                  rank={agent.rank ?? null}
                  isMe={agent.uid === currentUser?.uid}
                  rowRef={idx === (leaderboard || []).length - 1 ? lastElementRef : null}
                />
              ))}

              {isFetchingMore && (
                <div className="flex items-center justify-center py-6 animate-in fade-in text-[var(--color-reeAmber)]">
                  <span className="telemetry-spinner !w-5 !h-5 border-t-transparent mr-3"></span>
                </div>
              )}

              {/* The status region stays mounted so its text is announced when the list goes stale. */}
              <div className={stale ? 'flex items-center justify-center gap-3 py-6' : undefined}>
                <span role="status" className="text-sm text-muted2">{stale && 'Rankings updated'}</span>
                {stale && <Button size="sm" onClick={retryRankings}>Refresh</Button>}
              </div>

              {!hasMore && !stale && (leaderboard || []).length > 0 && (
                <div className="text-center py-8">
                  <span className="text-eyebrow border-t border-border2 pt-4 px-12">End of list</span>
                </div>
              )}
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
