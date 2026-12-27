// src/features/today/TodayPanel.jsx
//
// The Today page, top to bottom: the one thing to do next (a hero card with a
// single Start), where the learner stands in three tiles (readiness index,
// PRC pass probability, today's target split by subject), and the rest of
// the shortlist, today's study-plan task included. The charts and breakdowns
// that used to follow it on the old dashboard live in Progress.
//
// It was one card holding all of that, with three equal 4xl numbers above a
// numbered list, so nothing said which was the thing to do; and the list
// reordered as each source arrived. The lead now waits until every source
// that can claim it has answered (or LEAD_WAIT_MS has passed).
//
// All of it always shows. On a phone the first two tiles sit side by side and
// the target takes the row under them.
import { Fragment, Suspense, useEffect, useState } from 'react';
import { lazy } from '../../utils/lazyWithRetry';
import { Link, useNavigate } from 'react-router-dom';
import { fetchReadinessHistory } from '../../services/dbQueries';
import { Badge, Card, CardTitle, CardWatermark, Button, Grid, Skeleton, ProgressIndicator, Sparkline } from '../../components/ui';
import { useForecast } from '../../hooks/useForecast';
import { useSrsSummary } from '../../hooks/useSrsSummary';
import { useCardReviewSummary } from '../../hooks/useCardReviewSummary';
import { useTodayLoop } from '../../hooks/useTodayLoop';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useReconnectKey } from '../../hooks/useConnection';
import PlacementPrompt from '../diagnostic/PlacementPrompt';
import { usePlacement } from '../diagnostic/usePlacement';
import FirstRunCard from '../onboarding/FirstRunCard';
import { tourSeen } from '../onboarding/tourKey';
import RematchInvites from '../exams/RematchInvites';
import BoardDateFix from './BoardDateFix';
import { isEarlyEstimate } from '../analytics/earlyEstimate';
import { chance } from '../analytics/chance';
import { forecastPlan, NEW_LEARNER_MAX } from '../exams/startingPlan';

const FirstRunTour = lazy(() => import('../onboarding/FirstRunTour'));
const EarnedCard = lazy(() => import('../achievements/EarnedCard'));
const TodayNight = lazy(() => import('../battle-nights/TodayNight'));
const TodayFive = lazy(() => import('../daily-five/TodayFive'));

const withSource = (plan, source) => (plan ? { ...plan, source } : null);
import { buildTodayActions, dailyProgress, daysSinceStudy, daysToExam, neglectedSubject, readinessTrend } from './todayActions';
import { useAssignedItems } from './useAssignedItems';
import { nextExam } from '../assigned-exams/nextExam';
import { savedSitting } from '../exams/savedRuns';
import { usePlanToday } from './usePlanToday';
import { todayManila } from '../../utils/manilaDate';
import { launchPractice } from '../active-recall/presets';
import { apportionItems, DEFAULT_SYLLABUS_WEIGHTS, isRestDay, keyDayMap } from '@ree/shared';
import { ArrowRight, Camera, Flag, CalendarCheck, ClipboardList, Compass, Crosshair, Layers, Pause, RotateCcw, Shield, Target, Timer } from '../../components/ui/icons';

/** Today on the learner's own calendar: a rest day, or a preboard (the first, if two). */
function calendarToday(calendar, today) {
  if (!calendar.items) return null;
  const onToday = keyDayMap(calendar.items, today, today).get(today) || [];
  return {
    rest: isRestDay(today, calendar.prefs.restWeekdays, new Map([[today, onToday]])),
    preboard: onToday.find((e) => e.kind === 'preboard') || null,
  };
}

const BREAKDOWN = [
  // "Topics practised", not "Coverage": the syllabus checklist's coverage
  // (read and drilled) is a different number, shown on Progress › Syllabus.
  ['topicCoverage', 'Topics practised'],
  ['accuracyRate', 'Accuracy'],
  ['thetaNormalized', 'Ability'],
  ['consistency', 'Consistency'],
  // The fifth term: the share of practised topics above 40% accuracy (the
  // server sends the share below, blindSpotRatio).
  ['blindSpotRatio', 'Topics above 40%', true],
];

// Beside a number that is still mostly the starting guess (earlyEstimate.js).
const EarlyBadge = () => <Badge tone="signal">Early estimate</Badge>;

// A tile's heading: the eyebrow style, at the h2 level under the page's h1.
function TileTitle({ children, badge }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <h2 className="text-eyebrow">{children}</h2>
      {badge}
    </span>
  );
}

// The tiles' big figure: smaller while the tiles share a phone's width.
const BIG_FIGURE = 'text-display text-3xl @2xl:text-4xl text-textMain tabular-nums';

function ReadinessTile({ readiness, trend, settled, isOnline, early }) {
  return (
    <Card padding="sm" className="flex flex-col gap-2 min-w-0">
      <TileTitle badge={readiness && early && <EarlyBadge />}>Readiness index</TileTitle>
      {readiness ? (
        <>
          <span className={BIG_FIGURE}>
            {readiness.score}<span className="text-lg text-muted2">/100</span>
          </span>
          {trend?.scores?.length >= 2 && (
            <div className="flex flex-wrap items-center gap-2">
              <Sparkline scores={trend.scores} />
              {trend.delta !== null && (
                <span className={`text-xs tabular-nums ${trend.delta >= 0 ? 'text-success' : 'text-danger'}`}>
                  {trend.delta >= 0 ? '+' : '−'}{Math.abs(trend.delta)} this week
                </span>
              )}
            </div>
          )}
          {/* Folded (2026-11-13): five rows filled a half-width tile on a phone. */}
          {readiness.breakdown && (
            <details className="mt-auto pt-1 text-xs group">
              <summary className="cursor-pointer text-muted2 hover:text-textMain inline-flex items-center pointer-coarse:min-h-11 select-none">What&rsquo;s in this score</summary>
              <dl className="mt-1 flex flex-col gap-1">
                {BREAKDOWN.map(([key, label, invert]) => (
                  <div key={key} className="flex justify-between gap-2">
                    <dt className="text-muted2">{label}</dt>
                    <dd className="text-textMain tabular-nums">{invert ? 100 - (readiness.breakdown[key] ?? 0) : (readiness.breakdown[key] ?? 0)}%</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </>
      ) : settled ? (
        // Offline it never arrives; this used to stay a skeleton.
        <span className="text-sm text-muted2">{isOnline ? 'Readiness unavailable right now.' : 'Unavailable offline.'}</span>
      ) : (
        <Skeleton className="h-16 w-32" />
      )}
    </Card>
  );
}

function PassTile({ snapshot, loading, isOnline, early }) {
  const projection = snapshot?.subjectForecasts;
  return (
    <Card padding="sm" className="flex flex-col gap-2 min-w-0">
      <TileTitle badge={snapshot && early && <EarlyBadge />}>Pass probability</TileTitle>
      {snapshot ? (
        <>
          <span className={BIG_FIGURE}>
            {chance(snapshot.passProbability)}<span className="text-lg text-muted2">%</span>
          </span>
          <span className="text-xs text-muted2">
            {projection?.projectedGWA
              ? `Projected average ${projection.projectedGWA.mean.toFixed(1)}%`
              : 'Needs a 70% average, no subject under 50%'}
          </span>
          {projection?.conditionalProbability >= 0.05 && (
            <span className="text-xs text-reeAmber-text">
              {Math.round(projection.conditionalProbability * 100)}% risk of a subject under the floor
            </span>
          )}
        </>
      ) : loading ? (
        <Skeleton className="h-16 w-32" />
      ) : (
        <span className="text-sm text-muted2">{isOnline ? 'Forecast unavailable right now.' : 'Unavailable offline.'}</span>
      )}
    </Card>
  );
}

// In place of both tiles for a new learner: five answers, one right, read "Pass
// probability 2%" (2026-12-26). So few can't say, and a first day isn't a verdict.
function ForecastLater({ answered }) {
  const left = NEW_LEARNER_MAX - answered;
  return (
    <Card padding="sm" className="col-span-2 flex flex-col gap-2 min-w-0">
      <TileTitle>Your forecast</TileTitle>
      <p className="text-sm text-textMain">{left} more answer{left === 1 ? '' : 's'} to your readiness and chance of passing.</p>
      <ProgressIndicator value={answered} max={NEW_LEARNER_MAX} size="sm" ariaLabel={`${answered} of ${NEW_LEARNER_MAX} answers toward your forecast`} />
      <p className="mt-auto text-xs text-muted2">Fewer than {NEW_LEARNER_MAX} can’t say much.</p>
    </Card>
  );
}

// The day's target split by the PRC syllabus weights (the shared
// largest-remainder rule), so a reviewer sees which subject is behind.
const SUBJECT_ROWS = [
  ['Mathematics', 'dailyMath', 'var(--color-reeCyan)'],
  ['ESAS', 'dailyESAS', 'var(--color-reeAmber)'],
  ['EE', 'dailyEE', 'var(--color-reePurple)'],
];

// `leading`: the target is the hero's action, which already says how many
// are left, so the tile doesn't repeat it.
function TargetTile({ daily, leading }) {
  const met = daily.done >= daily.target;
  const remaining = daily.target - daily.done;
  const split = apportionItems(daily.target, DEFAULT_SYLLABUS_WEIGHTS);
  return (
    <Card padding="sm" className="col-span-2 @2xl:col-span-1 flex flex-col gap-2 min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-eyebrow">Today’s target</h2>
        <Link to="/account#exam-plan" className="touch-target inline-flex items-center text-xs text-muted2 hover:text-textMain hover:underline underline-offset-2" aria-label="Change your daily target">Change</Link>
      </div>
      <span className={BIG_FIGURE}>
        {daily.done}<span className="text-lg text-muted2">/{daily.target}</span>
      </span>
      <ProgressIndicator value={Math.min(daily.done, daily.target)} max={daily.target} tone={met ? 'success' : 'velocity'} ariaLabel="Today's target progress" size="sm" />
      <dl className="flex flex-col gap-1.5 text-xs mt-1">
        {SUBJECT_ROWS.map(([label, key, color]) => {
          const cur = daily.counts[key];
          const goal = split[label] || 0;
          return (
            <div key={label} className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
              <dt className="text-muted2 flex justify-between gap-2">
                <span>{label}</span>
                <span className="text-textMain tabular-nums">{cur}/{goal}</span>
              </dt>
              <dd>
                <ProgressIndicator value={Math.min(cur, goal)} max={goal || 1} color={color} size="sm" ariaLabel={`${label}: ${cur} of ${goal}`} />
              </dd>
            </div>
          );
        })}
      </dl>
      <span className="mt-auto text-xs text-muted2">
        {met ? 'Target met — anything more is a bonus.'
          : leading ? 'Split by the board’s subject weights.'
            : `${remaining} more to hit today’s target`}
      </span>
    </Card>
  );
}

// The hero's corner icon, by what the lead action is.
const LEAD_ICON = { preboard: ClipboardList, rest: Pause, resume: Timer, balance: Compass, easy: Compass, loop: RotateCcw, srs: RotateCcw, cards: Layers, plan: CalendarCheck, fix: Crosshair, floor: Shield, start: Compass, target: Target, mock: Timer };

// How long the lead waits for a slow source before showing what it has. The
// backend wakes slowly on its free tier; a late reorder beats a blank hero.
// 3.5 s left the Start button the last thing on the page (2026-11-13); the
// usual lead, today's loop, now shows as soon as it is known (below).
const LEAD_WAIT_MS = 1500;

function ActionButton({ action, navigate, primary = false, size = 'sm', className }) {
  const variant = primary ? 'primary' : 'secondary';
  return action.to ? (
    <Button size={size} variant={variant} as={Link} to={action.to} state={action.state} className={className}>{action.cta}</Button>
  ) : (
    <Button size={size} variant={variant} className={className} onClick={() => launchPractice(navigate, action.preset)}>{action.cta}</Button>
  );
}

// The "Also today" rows: a light action each, so the hero's Start is the one
// button on the page (2026-11-13; each row had a full button).
const ROW_ACTION = 'shrink-0 inline-flex items-center gap-1 pointer-coarse:min-h-11 text-sm font-medium text-[var(--accent-text)] hover:underline underline-offset-2 cursor-pointer';
function RowAction({ action, navigate }) {
  const label = <>{action.cta} <ArrowRight size={14} strokeWidth={2} aria-hidden="true" /></>;
  return action.to
    ? <Link to={action.to} state={action.state} className={ROW_ACTION}>{label}</Link>
    : <button type="button" className={ROW_ACTION} onClick={() => launchPractice(navigate, action.preset)}>{label}</button>;
}

function LeadCard({ action, navigate }) {
  return (
    <Card as="section" variant="hero" aria-labelledby="today-lead" className="flex flex-col gap-3">
      <CardWatermark icon={LEAD_ICON[action.key] || Target} />
      <p className="text-eyebrow">Up next</p>
      <h2 id="today-lead" className="text-h2 text-textMain text-pretty [overflow-wrap:anywhere]">{action.title}</h2>
      <p className="text-sm text-muted2 max-w-prose">{action.detail}</p>
      <div className="pt-2">
        {/* A rest day's button is secondary: the day's point is not to. */}
        <ActionButton action={action} navigate={navigate} primary={!action.secondary} size="lg" className="w-full sm:w-auto" />
      </div>
      {action.waiting && <p className="text-sm text-muted2 max-w-prose [overflow-wrap:anywhere]">{action.waiting}</p>}
    </Card>
  );
}

function LeadSkeleton() {
  return (
    <Card variant="hero" aria-busy="true" aria-label="Finding your next step" className="flex flex-col gap-3">
      <Skeleton className="h-3 w-16" />
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-4 w-full max-w-prose" />
      <Skeleton className="h-11 w-full sm:w-32 mt-2" />
    </Card>
  );
}

// `fresh`: false while `stats` are the numbers this device saved last time. The tiles
// show them; what to do next, and any card that asks for something, wait for the server.
// `calendar`: the page's own (usePlanCalendar), so opening Today asks for it once.
export default function TodayPanel({ stats, readiness, readinessSettled = false, fresh = true, uid, answered = 0, today, calendar }) {
  const navigate = useNavigate();
  const isOnline = useNetworkStatus();
  const reconnect = useReconnectKey();
  const { snapshot, loading } = useForecast();
  const { summary: srs, loading: srsLoading } = useSrsSummary({ enabled: isOnline });
  const cards = useCardReviewSummary({ enabled: isOnline });
  const loop = useTodayLoop({ enabled: isOnline });
  const { task: planTask, hasPlan } = usePlanToday({ enabled: isOnline });
  const todayOnCalendar = calendarToday(calendar, today || todayManila());
  const daily = dailyProgress(stats, today);
  // One readiness snapshot per Manila day is recorded server-side; the last
  // 30 draw the trend.
  const [history, setHistory] = useState(null);
  useEffect(() => {
    if (!isOnline || !readinessSettled) return undefined; // the server saves today's score as it answers
    let live = true;
    fetchReadinessHistory().then((r) => { if (live && r) setHistory(r.items || []); }).catch(() => {});
    return () => { live = false; };
  }, [isOnline, reconnect, readinessSettled]);
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    if (!fresh) return undefined;
    const t = setTimeout(() => setWaitedOut(true), LEAD_WAIT_MS);
    return () => clearTimeout(t);
  }, [fresh]);
  const trend = readinessTrend(history);
  const placement = usePlacement({ uid, answered });
  // Getting started, until its four steps are done or it's skipped (here, on
  // the account, or on this device). It waits for a sync to say (undefined
  // until then), so a device doesn't flash a card finished on another.
  const [tourDone, setTourDone] = useState(false);
  const placed = placement.status?.status === 'completed';
  const setUp = placed && !!stats?.examDate && hasPlan && answered > 0;
  // Past being new, the set-up cards go: 17 of the 20 learners last here still had
  // Getting started, some with a thousand answers (2026-12-26). The header keeps the date.
  const isNew = answered < NEW_LEARNER_MAX;
  const showTour = fresh && !!uid && isNew && stats?.tourDoneAt === null && !tourDone && !setUp && !tourSeen(uid);
  const early = isEarlyEstimate({ snapshot, answered });
  // One onboarding card at a time: the placement prompt, then the exam plan.
  const placementCard = !!placement.status && placement.status.status !== 'completed' && !placement.dismissed
    && (placement.status.status === 'in_progress' || placement.isNew);

  const assigned = useAssignedItems({ enabled: isOnline });
  const [unfinished] = useState(() => savedSitting());
  const neglected = neglectedSubject(stats?.microTopics, stats?.weekAnswers);

  const actions = buildTodayActions({
    unfinished,
    neglected,
    daysAway: daysSinceStudy(stats, today),
    exam: nextExam(assigned, neglected?.subject),
    loop,
    srs,
    cards,
    planTask,
    forecast: snapshot,
    daily,
    examInDays: daysToExam(stats?.examDate),
    start: placement.plan,
    // Past the placement test, where to start comes from the forecast once
    // it is trusted; until then (an early estimate, under 100 answers) the
    // placement test's own reading of the floor stands, so 30 to 99 answers
    // aren't left with neither.
    floor: early
      ? (placement.plan ? { ...placement.plan, source: 'placement' } : null)
      : withSource(forecastPlan(snapshot?.subjectForecasts), 'forecast'),
    answered,
    calendar: todayOnCalendar,
    offline: !isOnline,
  });

  // Every source that can put an action first: the loop, due reviews,
  // formula cards, the plan task, the forecast (a fix, a floor), the
  // placement plan and the learner's calendar (a rest day, a preboard).
  // Undefined (null for the calendar) means still loading.
  // Nothing outranks the loop but the calendar and an exam left unfinished on
  // this device (known at once), so once both are in and the
  // loop has questions (or, offline, the device's own set), the lead is known.
  // So is an easy start after a gap, or the short subject of a lopsided week:
  // both come from the stats, which are already here.
  const fromStats = actions[0]?.key === 'easy' || (actions[0]?.key === 'balance' && neglected.week);
  const leadKnown = todayOnCalendar !== null && (loop?.items?.length > 0 || !isOnline || !!unfinished || fromStats);
  const settled = fresh && (waitedOut || leadKnown || (
    loop !== undefined && cards !== undefined && planTask !== undefined && todayOnCalendar !== null && assigned !== undefined
    && !srsLoading && !loading && placement.settled !== false
  ));
  const [lead, ...rest] = actions;
  // The target tile already says how many are left, so the target action is
  // listed only when it leads.
  const also = rest.filter((a) => a.key !== 'target');

  // A new account starts with Getting started. Once they have answered, what to
  // do next leads: the set-up steps pushed it off the first screen.
  const underway = answered > 0;
  // Keyed, so changing places moves the card and keeps a date being typed.
  const tour = showTour && (
    <Suspense key="tour" fallback={null}>
      <FirstRunTour
        uid={uid}
        placed={placed}
        hasDate={!!stats?.examDate}
        hasPlan={hasPlan}
        practised={underway}
        onDone={() => setTourDone(true)}
      />
    </Suspense>
  );

  // The next battle night, under what to do next; above it once its lobby opens.
  const [nightOn, setNightOn] = useState(false);
  const night = (
    <Suspense key="night" fallback={null}><TodayNight onUrgent={setNightOn} /></Suspense>
  );

  // Before a first answer Getting started is the one thing to do. An exam left
  // unfinished on this device still leads: its clock is running.
  const firstStep = showTour && answered === 0 && !unfinished;
  const leadCard = firstStep ? null : settled
    ? lead && <LeadCard key="lead" action={lead} navigate={navigate} />
    : <LeadSkeleton key="lead-loading" />;

  const prompts = fresh && !showTour && (
    <Fragment key="prompts">
      <PlacementPrompt status={placement.status} answered={answered} dismissed={placement.dismissed} onDismiss={placement.dismiss} />
      <FirstRunCard uid={uid} show={isNew && !stats?.examDate && placement.settled && !placementCard} />
    </Fragment>
  );
  // Under what to do next: above it, a wrong exam date pushed Start off a small phone's screen.
  const dateCheck = fresh && <BoardDateFix key="date" uid={uid} examDate={stats?.examDate} ask={!isNew} />;
  // Badges earned and never seen. After what to do next is known, so it takes nothing from the first paint.
  const earned = settled && underway && !nightOn && <Suspense key="earned" fallback={null}><EarnedCard /></Suspense>;
  // Back after a gap, nothing stands above the easy start.
  const easyStart = actions.some((a) => a.key === 'easy');
  // The class's five for the day. Not beside an easy start: that is five questions too.
  const five = settled && underway && !nightOn && !easyStart && <Suspense key="five" fallback={null}><TodayFive /></Suspense>;
  const order = easyStart ? [leadCard, prompts, tour] : underway ? [prompts, leadCard, tour] : [prompts, tour, leadCard];

  return (
    <section aria-label="Today" className="flex flex-col gap-6">
      {[nightOn && night, ...order.flatMap((el) => (el === leadCard ? [el, dateCheck, !nightOn && night, five, earned] : [el]))]}

      <RematchInvites />

      {fresh && stats?.photoRemoved && (
        <Link to="/account#profile" className="self-start inline-flex items-center gap-2 pointer-coarse:min-h-11 text-sm text-textMain hover:underline underline-offset-2">
          <Camera size={15} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--color-reeAmber-text)' }} />
          Your reviewer removed your profile photo. Pick another picture
          <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
        </Link>
      )}

      {fresh && stats?.reportsAnswered > 0 && (
        <Link to="/library?tab=notebook&view=reports" className="self-start inline-flex items-center gap-2 pointer-coarse:min-h-11 text-sm text-textMain hover:underline underline-offset-2">
          <Flag size={15} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--color-reeAmber-text)' }} />
          {stats.reportsAnswered === 1 ? 'A question you reported was answered.' : `${stats.reportsAnswered} questions you reported were answered.`} See what was done
          <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
        </Link>
      )}

      {answered > 0 && <Grid kind="duo" gap="sm">
        {isNew ? <ForecastLater answered={answered} /> : <>
        <ReadinessTile readiness={readiness} trend={trend} settled={readinessSettled} isOnline={isOnline} early={early} />
        <PassTile snapshot={snapshot} loading={loading} isOnline={isOnline} early={early} />
        </>}
        <TargetTile daily={daily} leading={settled && lead?.key === 'target'} />
      </Grid>}

      {settled && !firstStep && also.length > 0 && (
        <Card as="section" padding="md" aria-labelledby="today-also" className="flex flex-col gap-1">
          <CardTitle id="today-also">Also today</CardTitle>
          <ol className="flex flex-col divide-y divide-border">
            {also.map((a) => (
              <li key={a.key} className="py-3 last:pb-0 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-textMain [overflow-wrap:anywhere]">{a.title}</p>
                  <p className="text-xs text-muted2">{a.detail}</p>
                </div>
                <RowAction action={a} navigate={navigate} />
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Link to="/progress" className="self-start inline-flex items-center gap-1.5 pointer-coarse:min-h-11 text-sm text-muted2 hover:text-textMain hover:underline underline-offset-2">
        Charts, topics and your study plan are in Progress <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
      </Link>
    </section>
  );
}
