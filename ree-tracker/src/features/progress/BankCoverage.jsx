// src/features/progress/BankCoverage.jsx
//
// Progress › Topics › Question bank: how much of the bank you've answered, in all
// and by topic, what's left, and whether your answers lately were new questions or
// ones you'd seen (coverageFigures.js). A tap on a topic starts a set of its questions
// you've never answered. Display only: nothing here feeds readiness or the forecast.
import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { todayManila, toDisplaySubject } from '@ree/shared';
import { Button, EmptyState, Panel } from '../../components/ui';
import { ChevronRight, LayoutGrid, Play } from '../../components/ui/icons';
import { MarkBar } from '../../components/ui/MarkBar';
import { launchPractice, unseenPreset } from '../active-recall/presets';
import { useDeepAnalytics } from '../analytics/useDeepAnalytics';
import { DeepStatus } from '../analytics/sections/shared';
import { SubjectRings } from '../syllabus/SubjectTiles';
import { daysToExam } from '../today/todayActions';
import { byLeastCovered, loopVerdict, paceLine, percentText, recentWeeks, sumTopics } from './coverageFigures';

const SUBJECTS = ['Mathematics', 'ESAS', 'EE'];
const n = (v) => v.toLocaleString();
const FILL = { fill: 'var(--accent)' };

function Loop({ weeks }) {
  const v = loopVerdict(weeks);
  return (
    <Panel eyebrow="The last 4 weeks" title="New questions or repeats?" bodyClassName="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold text-textMain">{v.title}</p>
        {v.answered > 0 && (
          <p className="text-sm text-muted2 tabular-nums">{n(v.fresh)} new and {n(v.repeats)} {v.repeats === 1 ? 'repeat' : 'repeats'} in {n(v.answered)} {v.answered === 1 ? 'answer' : 'answers'}: {v.share}% new.</p>
        )}
        <p className="text-sm text-muted2">{v.advice}</p>
      </div>
      {weeks.length > 0 && (
        <ul className="flex flex-col gap-2.5" aria-label="New answers by week">
          {weeks.map((w) => (
            <li key={w.week} className="flex flex-col gap-1.5">
              <span className="flex justify-between gap-3 text-xs text-muted2 tabular-nums">
                <span>Week of {new Date(`${w.week}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}</span>
                <span><span className="font-semibold text-textMain">{n(w.fresh)}</span> new of {n(w.answered)}</span>
              </span>
              <MarkBar value={w.fresh} max={w.answered} {...FILL} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function TopicRow({ t, onPractise }) {
  const left = t.total - t.seen;
  const words = `${n(t.seen)} of ${n(t.total)} answered`;
  const body = (
    <span className="flex-1 min-w-0 flex flex-col gap-1.5">
      <span className="flex justify-between gap-3">
        <span className="min-w-0 text-sm font-medium text-textMain leading-snug [overflow-wrap:anywhere]">{t.topic}</span>
        <span className="shrink-0 text-sm font-semibold text-textMain tabular-nums">{percentText(t.seen, t.total)}</span>
      </span>
      <MarkBar value={t.seen} max={t.total} {...(left ? FILL : { fill: 'var(--accent-success)' })} />
      <span className="flex justify-between gap-3 text-xs text-muted2 tabular-nums">
        <span>{words}{t.seen > 0 && ` · ${Math.round((t.right / t.seen) * 100)}% right`}</span>
        <span className="shrink-0">{left ? `${n(left)} left` : 'All answered'}</span>
      </span>
    </span>
  );
  if (!left) return <div className="px-2 py-2.5">{body}</div>;
  return (
    <button
      type="button"
      aria-label={`Practise new ${t.topic} questions: ${words}, ${n(left)} left`}
      onClick={() => onPractise(t.topic)}
      className="w-full min-h-11 px-2 py-2.5 flex items-center gap-3 text-left rounded-[var(--radius-default)] cursor-pointer hover:bg-surface2 transition-colors"
    >
      {body}
      <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted" />
    </button>
  );
}

function Coverage({ data, examDate }) {
  const navigate = useNavigate();
  // The same ?subject= as Results and Syllabus.
  const [params, setParams] = useSearchParams();
  const subject = SUBJECTS.includes(params.get('subject')) ? params.get('subject') : SUBJECTS[0];
  const setSubject = (value) => setParams((prev) => { const p = new URLSearchParams(prev); p.set('subject', value); return p; }, { replace: true });
  const bySubject = useMemo(() => new Map(SUBJECTS.map((s) => [s, data.topics.filter((t) => t.subject === toDisplaySubject(s))])), [data.topics]);
  const all = sumTopics([...bySubject.values()].flat());
  const mine = sumTopics(bySubject.get(subject));
  const label = toDisplaySubject(subject);
  const weeks = recentWeeks(data.weeks, todayManila());
  const pace = paceLine(all, loopVerdict(weeks).fresh, daysToExam(examDate));
  const practise = (preset) => launchPractice(navigate, unseenPreset(preset));
  if (all.total === 0) return <EmptyState icon={LayoutGrid} title="The question bank is empty" description="Your coverage shows here once there are questions to answer." />;
  const tiles = SUBJECTS.map((s) => {
    const c = sumTopics(bySubject.get(s));
    return { subject: s, label: toDisplaySubject(s), percent: c.total ? Math.floor((c.seen / c.total) * 100) : 0, covered: n(c.seen), total: n(c.total) };
  });

  return (
    <div className="flex flex-col gap-6">
      <Panel eyebrow="Question bank" title="How much you’ve answered" bodyClassName="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-4xl text-display tabular-nums text-textMain">{percentText(all.seen, all.total)}</span>
            <span className="text-sm text-muted2 tabular-nums">{n(all.seen)} of {n(all.total)} questions answered at least once</span>
          </p>
          <p className="text-sm text-muted2 tabular-nums">
            {all.left ? `${n(all.left)} to go.` : 'Every question answered. New ones show here as they’re added.'}
            {all.seen > 0 && ` You got ${n(all.right)} right the last time you met them (${Math.round((all.right / all.seen) * 100)}%).`}
          </p>
          {pace && <p className="text-sm text-muted2">{pace}</p>}
        </div>
        {all.left > 0 && (
          <Button className="self-start" onClick={() => practise({})}>
            <Play size={16} strokeWidth={1.75} aria-hidden="true" /> Practise 20 new questions
          </Button>
        )}
      </Panel>

      <Loop weeks={weeks} />

      <Panel eyebrow="By topic" title="What’s left in each" bodyClassName="flex flex-col gap-4">
        <SubjectRings tiles={tiles} active={subject} onPick={setSubject} noun="questions answered" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted2">Least covered first. Tap a topic for 20 of its questions you’ve never answered.</p>
          {mine.left > 0 && <Button size="sm" variant="secondary" onClick={() => practise({ subject })}>20 new in {label}</Button>}
        </div>
        <ul className="flex flex-col -mx-2" aria-label={`${label} topics`}>
          {byLeastCovered(bySubject.get(subject)).map((t) => (
            <li key={t.topic} className="border-b border-border/60 last:border-b-0">
              <TopicRow t={t} onPractise={(topic) => practise({ subject, topic })} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

/** @param {{ examDate?: string|null }} props */
export default function BankCoverage({ examDate = null }) {
  const { data, status, retry } = useDeepAnalytics('bank-coverage');
  return (
    <DeepStatus status={status} retry={retry}>
      {data && <Coverage data={data} examDate={examDate} />}
    </DeepStatus>
  );
}
