// src/features/rankings/StandingCard.jsx
//
// "Your standing" for the open tab, from that tab's `me`, over your banner. Null renders nothing.
import { useAuth } from '../../contexts/AuthContext';
import { Card } from '../../components/ui';
import FramedAvatar from '../people/FramedAvatar';
import BannerFade from './BannerFade';
import { ChangeMark } from './RankRow';
import { RANKED_MIN } from './constants';

function Lines({ look, title, lines, change }) {
  const { currentUser } = useAuth();
  return (
    <Card padding="sm" glass={false} aria-label="Your standing" className="@container group relative isolate overflow-hidden min-h-28 flex items-center gap-3 @2xl:gap-4">
      <BannerFade banner={look?.banner} uid={currentUser?.uid} className="right-0 w-[56%] @2xl:w-[60%]" />
      <FramedAvatar name={currentUser?.displayName} avatar={look?.avatar} frame={look?.frame} className="size-20 @2xl:size-24 -m-2" initial="!text-xl" />
      <div className="min-w-0 flex-1 flex flex-col gap-0.5 [text-shadow:0_0_3px_var(--bg-surface),0_0_8px_var(--bg-surface),0_0_14px_var(--bg-surface)]">
        <p className="text-eyebrow">Your standing</p>
        <p className="text-lg @2xl:text-xl font-bold text-textMain tabular-nums">{title}</p>
        {change}
        {lines.map((l) => <p key={l} className="text-sm text-textMain tabular-nums">{l}</p>)}
      </div>
    </Card>
  );
}

function Overall({ s }) {
  if (s.provisional || s.rank == null) {
    if (!(s.needed > 0)) {
      return <Lines look={s} title="Not ranked right now" lines={['Answer a question to rejoin the leaderboard']} />;
    }
    return (
      <Lines
        look={s}
        title={`Not ranked yet · ${Math.max(0, RANKED_MIN - s.needed)} of ${RANKED_MIN} questions`}
        lines={[`Answer ${s.needed} more to get a rank`]}
      />
    );
  }
  const place = `#${s.rank} of ${s.of}${s.topPercent != null ? ` · Top ${s.topPercent}%` : ''}`;
  const gap = Number.isFinite(s.gapToNext) && s.gapToNext > 0 && s.rank > 1 ? ` · ${s.gapToNext} behind #${s.rank - 1}` : '';
  const change = Number.isFinite(s.change) && s.change !== 0
    ? (
      <p className="text-sm">
        <ChangeMark change={s.change} />
        <span aria-hidden="true" className="text-muted2"> since last week</span>
      </p>
    )
    : null;
  return <Lines look={s} title={place} change={change} lines={[`Score ${s.score}${gap}`]} />;
}

export default function StandingCard({ standing, tab }) {
  if (!standing) return null;
  if (tab === 'overall') return <Overall s={standing} />;
  const when = tab === 'today' ? 'today' : 'this week';
  if (standing.rank == null) return <Lines look={standing} title={`Not on the list ${when} yet`} lines={['Get one question right to join it.']} />;
  const gap = standing.gapToNext > 0 ? ` · ${standing.gapToNext} behind #${standing.rank - 1}` : '';
  return <Lines look={standing} title={`#${standing.rank} of ${standing.of} ${when}`} lines={[`${standing.right} ${standing.right === 1 ? 'question' : 'questions'} right${gap}`]} />;
}
