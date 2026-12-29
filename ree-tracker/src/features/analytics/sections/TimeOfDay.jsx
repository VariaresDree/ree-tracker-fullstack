// src/features/analytics/sections/TimeOfDay.jsx
//
// Progress › Habits › Accuracy by time of day (deep/time-of-day; CELE round):
// how the last 90 days of answers went in each part of the day, with board
// hours (8 AM–5 PM) marked. The CELE tracker's author reviewed at night and,
// in the refresher, moved to mornings because the board starts at 8 AM; this
// shows whether that's worth doing. A headline only when both sides have 30
// answers and differ by 8 points, and never from answers given in seconds: a
// run of guesses one morning said "you're 45 points worse in the morning".
import { useDeepAnalytics } from '../useDeepAnalytics';
import { GENERAL_AVERAGE } from '@ree/shared';
import { MarkBar } from '../../../components/ui/MarkBar';
import { listed, MIN_BAND, quickBands } from '../../progress/habitFacts';
import { DeepStatus, SectionCard } from './shared';

const hoursLabel = (b) => {
  const fmt = (h) => (h === 0 ? '12 AM' : h === 12 ? '12 PM' : h < 12 ? `${h} AM` : `${h - 12} PM`);
  return `${fmt(b.from)}–${fmt(b.to)}`;
};

function headlineText(h, quick) {
  if (quick) return `Your ${quick.label.toLowerCase()} answers took about ${quick.avgSeconds} seconds each, which looks like guessing. Don’t read much into the hours yet.`;
  if (!h) return null;
  if (h.gap > 0) {
    return `You’re ${Math.round(h.gap)} points more accurate in the ${h.label.toLowerCase()} (${Math.round(h.bandAccuracy)}%) than in board hours (${Math.round(h.boardAccuracy)}%). The board starts at 8 AM: from the refresher on, move some sessions into the morning.`;
  }
  return `You’re ${Math.round(-h.gap)} points more accurate in board hours (${Math.round(h.boardAccuracy)}%) than in the ${h.label.toLowerCase()} (${Math.round(h.bandAccuracy)}%). Keep your hardest sessions in the daytime.`;
}

export default function TimeOfDay() {
  const { data, status, retry } = useDeepAnalytics('time-of-day');
  const bands = data?.bands || [];
  // The rest share a line: a row each for "no answers" was half the card.
  const judged = bands.filter((b) => b.answers >= MIN_BAND);
  const few = bands.filter((b) => b.answers < MIN_BAND).map((b) => `${b.label.toLowerCase()} (${hoursLabel(b)})`);
  const headline = headlineText(data?.headline, quickBands(bands)[0]);

  return (
    <SectionCard title="Accuracy by time of day">
      <DeepStatus status={status} retry={retry}>
        {!data || data.total === 0 ? (
          <p className="text-sm text-muted2">Answer some questions to see which hours suit you. It reads your last 90 days.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {headline && <p className="text-sm text-textMain">{headline}</p>}
            {judged.length > 0 && (
              <ul className="flex flex-col divide-y divide-border/60" aria-label="Accuracy by time of day, last 90 days">
                {judged.map((b) => (
                  <li key={b.id} className="flex flex-col gap-2 py-3 first:pt-0">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 text-sm font-medium text-textMain">
                        {b.label} <span className="text-xs font-normal text-muted2">{hoursLabel(b)}{b.board ? ' · board hours' : ''}</span>
                      </span>
                      <span className="text-sm font-semibold text-textMain tabular-nums">{Math.round(b.accuracy)}%</span>
                    </span>
                    <MarkBar value={b.accuracy} mark={GENERAL_AVERAGE} fill={b.board ? 'var(--accent-velocity)' : 'var(--color-reeCyan)'} />
                    <span className="text-xs text-muted2 tabular-nums">{b.answers} answers{b.avgSeconds != null ? ` · ${b.avgSeconds}s each` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
            {few.length > 0 && <p className="text-sm text-muted2">Too few answers to say: {listed(few)}.</p>}
            <p className="text-xs text-muted2">By when you answered, in Manila time. The line marks the {GENERAL_AVERAGE}% pass mark.</p>
          </div>
        )}
      </DeepStatus>
    </SectionCard>
  );
}
