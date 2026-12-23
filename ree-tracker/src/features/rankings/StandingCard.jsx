// src/features/rankings/StandingCard.jsx
//
// "Your standing" for the open tab, from that tab's `me`. Null renders nothing.
import { Card } from '../../components/ui';
import { ChangeMark } from './RankRow';
import { RANKED_MIN } from './constants';

function Lines({ title, lines, change }) {
  return (
    <Card padding="md" aria-label="Your standing" className="flex flex-col gap-1">
      <p className="text-eyebrow">Your standing</p>
      <p className="text-lg font-bold text-textMain tabular-nums">{title}</p>
      {change}
      {lines.map((l) => <p key={l} className="text-sm text-muted2 tabular-nums">{l}</p>)}
    </Card>
  );
}

function Overall({ s }) {
  if (s.provisional || s.rank == null) {
    if (!(s.needed > 0)) {
      return <Lines title="Not ranked right now" lines={['Answer a question to rejoin the leaderboard']} />;
    }
    return (
      <Lines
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
  return <Lines title={place} change={change} lines={[`Score ${s.score}${gap}`]} />;
}

export default function StandingCard({ standing, tab }) {
  if (!standing) return null;
  if (tab === 'overall') return <Overall s={standing} />;
  const when = tab === 'today' ? 'today' : 'this week';
  if (standing.rank == null) return <Lines title={`Not on the list ${when} yet`} lines={['Get one question right to join it.']} />;
  const gap = standing.gapToNext > 0 ? ` · ${standing.gapToNext} behind #${standing.rank - 1}` : '';
  return <Lines title={`#${standing.rank} of ${standing.of} ${when}`} lines={[`${standing.right} ${standing.right === 1 ? 'question' : 'questions'} right${gap}`]} />;
}
