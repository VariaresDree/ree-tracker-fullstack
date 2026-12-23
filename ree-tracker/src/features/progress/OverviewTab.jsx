// src/features/progress/OverviewTab.jsx
//
// Progress › Overview: am I on track? The PRC-rule board forecast leads, with
// the one next step (TrajectoryCard). Then the totals behind it, this week
// against last under the questions answered, and the AI report. Then the
// trends: ability, and the journey, and what's been reached. The totals used to lead, and the forecast
// sat below them.
//
// With no answers yet, all of that would read 0%, 0, 0.0s and empty charts, so one
// card says what will be here and where to begin.
import { abilityPercent } from '../../utils/ability';
import { Suspense, useState } from 'react';
import { lazy } from '../../utils/lazyWithRetry';
import { Link } from 'react-router-dom';
import { Badge, Grid, KpiTile, Panel, SegmentedControl } from '../../components/ui';
import { ArrowRight, AudioWaveform } from '../../components/ui/icons';
import { SkeletonChart } from '../../components/SkeletonLoaders';
import { TrajectoryCard } from '../analytics/TrajectoryCard';
import LazyMount from '../reference/LazyMount';
import Achievements from './Achievements';
import AiBoardReport from './AiBoardReport';
import JourneyCard from './JourneyCard';
import NothingYet from './NothingYet';
import { weeklyAnswers } from './weeklyAnswers';

// Recharts is the heaviest dependency here; the KPIs paint before it arrives.
const ThetaVelocityChart = lazy(() => import('../../components/ThetaVelocityChart'));

const RANGES = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

export default function OverviewTab({ stats, kpi, today }) {
  const [range, setRange] = useState('day');
  const theta = Number(stats?.irt?.theta || 0);
  const week = today ? weeklyAnswers(stats?.activityCalendar, today) : null;

  // /progress?tab=overview#achievements: where Settings used to have them. Read only once
  // they're near the screen, since they ask the server for two more things.
  const reached = <div id="achievements" className="scroll-mt-[calc(var(--sticky-top,0.75rem)+0.75rem)]"><LazyMount estimate={560}><Achievements /></LazyMount></div>;

  if (stats && !kpi.answered) {
    return (
      <div className="flex flex-col gap-6">
        <NothingYet
          icon={AudioWaveform}
          title="Your progress starts with your first answer"
          description="Your accuracy, pace, ability trend and pass forecast appear here as you practise."
        />
        {reached}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <TrajectoryCard answered={stats?.totalAnswered} />

      <Panel title="Your review so far" action={<AiBoardReport stats={stats} />}>
        <Grid kind="kpi" gap="sm">
          <KpiTile compact label="Accuracy" value={kpi.accuracy} suffix="%" />
          <KpiTile
            compact
            label="Questions answered"
            value={kpi.answered.toLocaleString()}
            hint={week ? `${week.thisWeek} this week · ${week.lastWeek} last week` : undefined}
          />
          <KpiTile compact label="Average time" value={kpi.avgSec} precision={1} suffix="s" hint="per question" />
          <KpiTile compact label="Day streak" value={kpi.streak} hint={kpi.streak === 1 ? 'day' : 'days'} />
        </Grid>
      </Panel>

      <Panel
        icon={AudioWaveform}
        eyebrow="Ability"
        title="Ability trend"
        bodyClassName="flex flex-col min-h-[260px] @xl:min-h-[300px] [&>*]:flex-1"
        action={
          <div className="flex items-center gap-2">
            {/* The same percent Today shows; on phones too (it was hidden below sm). */}
            <Badge tone="velocity" className="tabular-nums">Ability {abilityPercent(theta)}%</Badge>
            <SegmentedControl size="sm" label="Time range" value={range} onChange={setRange} options={RANGES} />
          </div>
        }
      >
        <Suspense fallback={<SkeletonChart className="h-full" />}>
          <ThetaVelocityChart history={stats?.thetaHistory} range={range} />
        </Suspense>
      </Panel>

      <JourneyCard today={today} />

      {reached}

      <Link
        to="/exams?tab=history"
        className="self-start inline-flex items-center gap-1.5 pointer-coarse:min-h-11 text-sm text-muted2 hover:text-textMain hover:underline underline-offset-2"
      >
        Your past mock sittings are in Exams <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
      </Link>
    </div>
  );
}
