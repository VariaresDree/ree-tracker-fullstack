// src/features/analytics/sections/FocusTime.jsx
//
// Progress › Habits › Focus time: the Pomodoro's focus blocks (deep/focus-time)
// — the last two weeks in a line, and how the last 30 days split across the
// board's subjects beside their PRC weights, so "EE is 45% of the board but
// 20% of my focus" is visible. This week runs against a weekly goal the
// learner sets (FocusGoal). Pick what a block is for on the timer; fix or
// delete a logged block under Recent blocks.
import { toDisplaySubject } from '@ree/shared';
import { ProgressIndicator } from '../../../components/ui';
import { useDeepAnalytics } from '../useDeepAnalytics';
import { DeepStatus, SectionCard } from './shared';
import { formatMinutes } from '../../../utils/time';
import { focusGapLine, pct } from './focusGap';
import RecentFocusBlocks from './RecentFocusBlocks';
import FocusGoal from './FocusGoal';

export default function FocusTime() {
  const { data, status, retry } = useDeepAnalytics('focus-time');
  const days = data?.days || [];
  const total14 = days.reduce((a, d) => a + d.minutes, 0);
  const activeDays = days.filter((d) => d.minutes > 0).length;
  const last30 = data?.last30 || { minutes: 0, blocks: 0 };
  const shares = data?.shares || [];
  const gap = data?.boardMinutes > 0 ? focusGapLine(shares) : null;

  return (
    <SectionCard title="Focus time">
      <DeepStatus status={status} retry={retry}>
        {last30.blocks === 0 ? (
          <div className="flex flex-col gap-6">
            <p className="text-sm text-muted2">
              Start a focus block on the timer, and pick what it’s for. Finished blocks (and any you stop after five minutes) show here, split by subject.
            </p>
            <FocusGoal week={data?.week} goal={data?.goal} shares={shares} onSaved={retry} />
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <FocusGoal week={data?.week} goal={data?.goal} shares={shares} onSaved={retry} />

            {/* A line, not a second chart of the same fortnight: Study time above has each day. */}
            <p className="text-sm text-muted2">
              {total14 === 0
                ? <>No focus blocks in the last 14 days. In the last 30: {formatMinutes(last30.minutes)}.</>
                : <><strong className="font-semibold text-textMain">{formatMinutes(total14)}</strong> of focus on <strong className="font-semibold text-textMain">{activeDays} of the last 14 days</strong>.</>}
            </p>

            {data?.boardMinutes > 0 && (
              <div className="flex flex-col gap-3">
                <h3 className="text-eyebrow">Your focus by subject, last 30 days, against the board</h3>
                {gap && <p className="text-sm text-textMain">{gap}</p>}
                <ul className="flex flex-col gap-3">
                  {shares.map((s) => (
                    <li key={s.subject} className="flex flex-col gap-1.5">
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="text-textMain font-medium">{toDisplaySubject(s.subject)}</span>
                        <span className="text-muted2 tabular-nums">
                          {pct(s.share)}% of your focus{s.weight != null && <> · {pct(s.weight)}% of the board</>}
                        </span>
                      </div>
                      <ProgressIndicator
                        value={pct(s.share)}
                        tone={s.weight != null && s.weight - s.share >= 0.15 ? 'amber' : 'success'}
                        size="sm"
                        ariaLabel={`${toDisplaySubject(s.subject)}: ${pct(s.share)}% of your focus${s.weight != null ? `, ${pct(s.weight)}% of the board` : ''}`}
                      />
                    </li>
                  ))}
                </ul>
                {last30.bySubject?.General > 0 && (
                  <p className="text-xs text-muted2">Plus {formatMinutes(last30.bySubject.General)} marked General, not counted in the split.</p>
                )}
              </div>
            )}

            <RecentFocusBlocks blocks={data?.recent} onChanged={retry} />
          </div>
        )}
      </DeepStatus>
    </SectionCard>
  );
}
