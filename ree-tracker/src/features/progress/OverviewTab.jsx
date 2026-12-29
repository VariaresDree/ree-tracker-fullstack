// src/features/progress/OverviewTab.jsx
//
// Progress › Overview: am I on track? The PRC-rule board forecast leads, with
// the one next step (TrajectoryCard). Then the totals behind it, how they
// changed (OverTime) and the AI report; then the ability trend. Each figure once
// (2026-12-29): the streak and the time per question are in Habits.
//
// With no answers yet, all of that would read 0%, 0, 0.0s and empty charts, so one
// card says what will be here and where to begin.
import { abilityPercent } from '../../utils/ability';
import { Suspense, useState } from 'react';
import { lazy } from '../../utils/lazyWithRetry';
import { Link } from 'react-router-dom';
import { Badge, KpiTile, Panel, SegmentedControl } from '../../components/ui';
import { ArrowRight, AudioWaveform } from '../../components/ui/icons';
import { SkeletonChart } from '../../components/SkeletonLoaders';
import { TrajectoryCard } from '../analytics/TrajectoryCard';
import AiBoardReport from './AiBoardReport';
import OverTime from './OverTime';
import NothingYet from './NothingYet';
import { weekFacts } from './habitFacts';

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

  if (stats && !kpi.answered) {
    return (
      <div className="flex flex-col gap-6">
        <NothingYet
          icon={AudioWaveform}
          title="Your progress starts with your first answer"
          description="Your accuracy, pace, ability trend and pass forecast appear here as you practise."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <TrajectoryCard answered={stats?.totalAnswered} />

      <Panel title="Your review so far" action={<AiBoardReport stats={stats} />} bodyClassName="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-3">
          <KpiTile
            compact
            label="Questions answered"
            value={kpi.answered.toLocaleString()}
            hint={today ? `${weekFacts(stats?.activityCalendar, today).answered.toLocaleString()} in the last 7 days` : undefined}
          />
          <KpiTile compact label="Accuracy" value={kpi.accuracy} suffix="%" hint="of all your answers" />
        </div>
        <OverTime today={today} />
      </Panel>

      <Panel
        icon={AudioWaveform}
        eyebrow="Ability"
        title="Ability trend"
        bodyClassName="flex flex-col min-h-[260px] @xl:min-h-[300px] [&>*]:flex-1"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {/* The same percent Today shows; on phones too (it was hidden below sm). */}
            <Badge tone="velocity" className="tabular-nums whitespace-nowrap">Ability {abilityPercent(theta)}%</Badge>
            <SegmentedControl size="sm" label="Time range" value={range} onChange={setRange} options={RANGES} />
          </div>
        }
      >
        <Suspense fallback={<SkeletonChart className="h-full" />}>
          <ThetaVelocityChart history={stats?.thetaHistory} range={range} />
        </Suspense>
      </Panel>

      <Link
        to="/progress?tab=achievements"
        className="self-start inline-flex items-center gap-1.5 pointer-coarse:min-h-11 text-sm text-muted2 hover:text-textMain hover:underline underline-offset-2"
      >
        Your badges, records and certificate are in Achievements <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
      </Link>

      <Link
        to="/exams?tab=history"
        className="self-start inline-flex items-center gap-1.5 pointer-coarse:min-h-11 text-sm text-muted2 hover:text-textMain hover:underline underline-offset-2"
      >
        Your past mock sittings are in Exams <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
      </Link>
    </div>
  );
}
