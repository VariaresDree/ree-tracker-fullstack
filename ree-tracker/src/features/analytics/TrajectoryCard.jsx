// src/features/analytics/TrajectoryCard.jsx
//
// Progress › Overview's lead: am I on track? How far the pass mark is, in words
// (forecastHeadline), then the projected average and the chance of passing,
// each subject against the floor and the mark, and one button for the subject
// with the most to gain.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Gauge } from '../../components/ui/icons';
import { adaptivePreset } from '../active-recall/presets';
import { Badge, Button, Card, CardEyebrow, CardWatermark, Skeleton, Stat } from '../../components/ui';
import { MarkBar } from '../../components/ui/MarkBar';
import { useForecast } from '../../hooks/useForecast';
import { fetchForecastHistory } from '../../services/dbQueries';
import { todayManila } from '../../utils/manilaDate';
import { changeWords, passPoints, trendOf } from '../progress/journey';
import { DEFAULT_SYLLABUS_WEIGHTS, GENERAL_AVERAGE, SUBJECT_FLOOR, toDisplaySubject } from '@ree/shared';
import { chance } from './chance';
import { isEarlyEstimate } from './earlyEstimate';
import { passFill } from './passBar';
import { forecastHeadline } from './forecastHeadline';

const SUBJECTS = ['Mathematics', 'ESAS', 'EE'];

// One-line definition of the feature, shown in every state so the user
// understands what they're looking at even before any data lands.
const pctOf = (w) => Math.round(w * 100);
const ABOUT_TRAJECTORY =
  `Your chance of passing under the PRC rule: a 70% weighted average (Mathematics ${pctOf(DEFAULT_SYLLABUS_WEIGHTS.Mathematics)}%, ESAS ${pctOf(DEFAULT_SYLLABUS_WEIGHTS.ESAS)}%, EE ${pctOf(DEFAULT_SYLLABUS_WEIGHTS.EE)}%) with no subject below 50%. It counts your first try at each question, recent ones most.`;

function Lead({ title, badge, children }) {
  return (
    <Card as="section" variant="hero" aria-labelledby="forecast-lead" className="@container flex flex-col gap-5 min-w-0">
      <CardWatermark icon={Gauge} corner="top" />
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex flex-col gap-1">
          <CardEyebrow>Board forecast</CardEyebrow>
          <h2 id="forecast-lead" className="text-h2 text-textMain text-pretty">{title}</h2>
        </div>
        {badge}
      </div>
      {children}
    </Card>
  );
}

/** "Up 3 points since Nov 1.", ending on the chance shown; null with no earlier day to compare. */
function usePassChange(pass) {
  const [days, setDays] = useState(null);
  useEffect(() => {
    let live = true;
    fetchForecastHistory().then((r) => { if (live) setDays(r?.items ?? null); }, () => {});
    return () => { live = false; };
  }, []);
  const today = todayManila();
  return pass == null ? null : changeWords(trendOf([...passPoints(days).filter((p) => p.day < today), { day: today, value: pass * 100 }]));
}

/** @param {{ answered?: number }} props  answers so far, so "Early estimate" agrees with Today's */
export function TrajectoryCard({ answered = Infinity } = {}) {
  const { snapshot, loading, error, recompute } = useForecast();
  const passChange = usePassChange(snapshot?.passProbability);

  if (loading && !snapshot) {
    return (
      <Lead title="Projecting your board outcome">
        <p className="text-xs text-muted2">{ABOUT_TRAJECTORY}</p>
        <Skeleton className="h-14 w-32" />
        <Skeleton className="h-3" />
        <Skeleton className="h-3" />
        <Skeleton className="h-3" />
      </Lead>
    );
  }

  // No snapshot means the service was unreachable — the backend always computes
  // an estimate on the fly when it CAN respond, so a missing snapshot is never
  // "no data", it's "couldn't connect". Don't render a misleading 0% here.
  if (!snapshot) {
    return (
      <Lead title="Forecast unavailable">
        <p className="text-muted2 text-sm">
          {error ? 'The forecast service is unreachable. Retry in a moment.' : 'It needs a connection. The rest of this page still works.'}
        </p>
        <Button variant="secondary" size="sm" className="self-start" onClick={recompute} loading={loading} disabled={loading}>Try again</Button>
      </Lead>
    );
  }

  const pass = snapshot.passProbability ?? 0;
  const projection = snapshot.subjectForecasts || null;
  const conditional = projection?.conditionalProbability ?? 0;
  const gwa = projection?.projectedGWA;
  const binding = projection?.bindingSubject;
  // Cold start: no topic-level signal yet means the projection is mostly the
  // prior. Say so rather than implying these are hardened numbers.
  const early = isEarlyEstimate({ snapshot, answered });

  return (
    <Lead title={forecastHeadline({ projection, pass, early })} badge={early ? <Badge tone="signal">Early estimate</Badge> : null}>
      <div className="grid gap-6 @3xl:grid-cols-2 @3xl:gap-10">
        <div className="flex flex-col gap-5 min-w-0">
          <div className="grid grid-cols-2 gap-4">
            {gwa ? (
              <div className="flex flex-col gap-1">
                <span className="text-eyebrow">Projected average</span>
                <span className="text-display text-4xl leading-none text-textMain tabular-nums">{gwa.mean.toFixed(1)}%</span>
                <span className="text-xs text-muted2 tabular-nums">likely {Math.round(gwa.low)}–{Math.round(gwa.high)}%</span>
              </div>
            ) : (
              <Stat label="Topnotcher chance" value={chance(snapshot.topnotcherProbability)} suffix="%" />
            )}
            <div className="flex flex-col gap-1">
              <Stat label="Chance of passing" value={chance(pass)} suffix="%" />
              {passChange && <span className="text-xs text-muted2">{passChange}</span>}
            </div>
          </div>

          {conditional >= 0.05 && (
            <p className="text-xs rounded-[var(--radius-default)] border px-3 py-2"
              style={{ borderColor: 'color-mix(in srgb, var(--color-reeAmber) 40%, transparent)', color: 'var(--text-main)' }}>
              <strong className="font-semibold">{chance(conditional)}% chance of a conditional result</strong> — the
              average is met but a subject falls under {SUBJECT_FLOOR}%, so that subject would have to be retaken.
            </p>
          )}

          {binding && (
            <Button as={Link} to="/practice" state={{ preset: adaptivePreset({ subject: binding, count: 20 }) }} size="lg" className="w-full @md:w-auto @md:self-start">
              Practise {toDisplaySubject(binding)} <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
            </Button>
          )}
        </div>

        {projection?.subjects && (
          <div className="flex flex-col gap-3 min-w-0" role="group" aria-label="Projected rating by subject">
            <div className="flex justify-between gap-3 text-micro text-muted2">
              <span>Projected rating by subject</span>
              <span>floor {SUBJECT_FLOOR}% · pass {GENERAL_AVERAGE}%</span>
            </div>
            {SUBJECTS.map((s) => (
              <SubjectRow key={s} subject={s} data={projection.subjects[s]} isBinding={s === binding} />
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-border/60 pt-4">
        <p className="text-xs text-muted2 max-w-prose">{ABOUT_TRAJECTORY}</p>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted2 tabular-nums">
          <span>Topnotcher {chance(snapshot.topnotcherProbability)}% (estimate)</span>
          {/* Inline text-link visually; the tap AREA grows to 44px on touch
              via padding + matching negative margin. */}
          <button
            type="button"
            onClick={recompute}
            disabled={loading}
            className="cursor-pointer underline-offset-2 hover:underline disabled:opacity-50 pointer-coarse:p-4 pointer-coarse:-m-4 rounded-sm"
          >
            {loading ? 'Working it out…' : 'Work it out again'}
          </button>
        </div>
      </div>
    </Lead>
  );
}

// Whole numbers, except just under a line: 49.7 read "50%" beside a warning that
// it's under 50.
const figureOf = (n) => ([SUBJECT_FLOOR, GENERAL_AVERAGE].some((line) => n < line && Math.round(n) >= line) ? n.toFixed(1) : Math.round(n));

function SubjectRow({ subject, data, isBinding }) {
  if (!data) return null;
  const clamp = (n) => Math.max(0, Math.min(100, n));
  const expected = clamp(data.expected);
  const low = clamp(data.low);
  const high = clamp(data.high);
  const belowFloor = expected < SUBJECT_FLOOR;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-textMain font-medium flex items-center gap-2">
          {toDisplaySubject(subject)}
          {isBinding && <Badge tone="velocity">Most to gain</Badge>}
        </span>
        <span className="tabular-nums text-textMain">
          {figureOf(expected)}%
          <span className="text-muted2 text-xs"> ({Math.round(low)}–{Math.round(high)})</span>
          {belowFloor && <span className="sr-only"> — below the {SUBJECT_FLOOR}% floor</span>}
        </span>
      </div>
      {/* Exactly 0: an older server sends no count, which isn't the same as none. */}
      {data.answered === 0 && <p className="text-xs text-muted2">No first tries counted yet: average assumed</p>}
      <MarkBar value={expected} low={low} high={high} floor={SUBJECT_FLOOR} mark={GENERAL_AVERAGE} fill={passFill(expected)} />
    </div>
  );
}
