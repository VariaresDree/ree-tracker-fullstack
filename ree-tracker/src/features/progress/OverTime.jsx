// src/features/progress/OverTime.jsx
//
// Progress › Overview › Over time: readiness, and each board subject's accuracy by week, a row
// each with its figure and its change in words. The line is decoration (Sparkline is hidden from
// screen readers); the weeks are in a table below. The chance of passing is in the forecast above,
// with its own change (2026-12-29: it showed in both places). With no history at all (a new
// account, or a server that doesn't have these routes yet) nothing is drawn.
import { useEffect, useState } from 'react';
import { toDisplaySubject } from '@ree/shared';
import { DataTable, Sparkline } from '../../components/ui';
import { fetchReadinessHistory } from '../../services/dbQueries';
import { useDeepAnalytics } from '../analytics/useDeepAnalytics';
import { MIN_WEEK_ANSWERS, SUBJECTS, balanceLine, changeWords, readinessPoints, shortDay, subjectTrends, trendOf, weekRows } from './journey';

function Row({ label, about, trend, unit = '', every = 'day', needs }) {
  return (
    <li className="flex flex-col gap-1 border-t border-border/60 py-3 min-w-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 flex flex-col gap-0.5">
          <p className="text-sm font-medium text-textMain">{label}</p>
          <p className="text-xs text-muted2">{trend ? changeWords(trend) ?? `The trend starts with your next ${every}.` : needs}</p>
        </div>
        {trend && (
          <>
            <Sparkline scores={trend.values} width={60} height={24} />
            <p className="text-h3 text-textMain tabular-nums shrink-0 min-w-12 text-right">{trend.latest}{unit}</p>
          </>
        )}
      </div>
      {about && <p className="text-xs text-muted2">{about}</p>}
    </li>
  );
}

const cell = (subject) => (row) => (row[subject]
  ? <span className="tabular-nums">{row[subject].pct}% <span className="text-muted2">of {row[subject].answered}</span></span>
  : <span className="text-muted2">No answers</span>);
const WEEK_COLUMNS = [
  { key: 'week', label: 'Week of', render: (row) => shortDay(row.week) },
  ...SUBJECTS.map((subject) => ({ key: subject, label: toDisplaySubject(subject), align: 'right', render: cell(subject) })),
];

export default function OverTime({ today }) {
  const [readiness, setReadiness] = useState(null); // null while loading, or when there is none
  const weekly = useDeepAnalytics('weekly-accuracy');

  useEffect(() => {
    let live = true;
    fetchReadinessHistory().then((r) => r?.items, () => null).then((items) => { if (live) setReadiness(trendOf(readinessPoints(items))); });
    return () => { live = false; };
  }, []);

  const items = weekly.data?.items;
  const subjects = subjectTrends(items);
  if (!readiness && subjects.every((s) => !s.trend)) return null;

  const balance = today ? balanceLine(items, today) : null;
  const rows = weekRows(items);
  return (
    <div className="@container flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-eyebrow">Over time</h3>
        <p className="text-xs text-muted2">Each subject shows its latest week.</p>
      </div>
      {balance && <p className="text-sm text-textMain">{balance}</p>}
      <ul className="grid @3xl:grid-cols-2 @3xl:gap-x-10">
        <Row
          label="Readiness index" trend={readiness} needs="Shows once you have studied on a day."
          about="How much you’ve covered, how well and how steadily, out of 100. It isn’t your chance of passing."
        />
        {subjects.map((s) => (
          <Row
            key={s.subject}
            label={`${toDisplaySubject(s.subject)} accuracy`}
            trend={s.trend}
            unit="%"
            every="week"
            needs={`Shows after ${MIN_WEEK_ANSWERS} answers in a week.`}
          />
        ))}
      </ul>
      {rows.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-[var(--accent-text)] underline underline-offset-2 inline-flex items-center pointer-coarse:min-h-11">
            Accuracy week by week
          </summary>
          <DataTable className="mt-3" columns={WEEK_COLUMNS} rows={rows} rowKey={(row) => row.week} />
        </details>
      )}
    </div>
  );
}
