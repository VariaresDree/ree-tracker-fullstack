// src/features/progress/BankCoverage.jsx
//
// Progress › Topics › Question bank: how many of the bank's questions you've
// answered, the next step up, whether your answers lately were new or repeats,
// and which topic to try next (coverageFigures.js). A tap on a topic opens its
// sheet: its figures, and a set of its questions you've never answered.
// Display only: nothing here feeds readiness or the forecast.
import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { todayManila, toDisplaySubject } from '@ree/shared';
import { Button, cn, EmptyState, Modal, Panel, ProgressIndicator, SegmentedControl } from '../../components/ui';
import { ChevronRight, GraduationCap, LayoutGrid, Play } from '../../components/ui/icons';
import { MarkBar } from '../../components/ui/MarkBar';
import { launchPractice, topicsPreset, unseenPreset } from '../active-recall/presets';
import { useDeepAnalytics } from '../analytics/useDeepAnalytics';
import { DeepStatus } from '../analytics/sections/shared';
import { topicLessonLink } from '../lessons/lessonContent';
import { daysToExam } from '../today/todayActions';
import { behindBoard, byNeed, loopVerdict, nextStep, paceLine, percentText, RECENT_WEEKS, sumTopics, weekColumns } from './coverageFigures';
import { boardShare } from './topicFigures';

const SUBJECTS = ['Mathematics', 'ESAS', 'EE'];
const n = (v) => v.toLocaleString();
const NEW = { background: 'var(--accent)' };
const REPEAT = { background: 'color-mix(in srgb, var(--text-muted) 55%, transparent)' };
const COUNTS = [10, 20, 50].map((v) => ({ value: v, label: String(v) }));

const weekLabel = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const stepWords = (step) => (step.all ? `${n(step.left)} to finish them all` : `${n(step.left)} more to reach ${n(step.to)}`);

/** A bar that runs to the next step, with the step's number at its end: beside "9 of 2,258" a nearly full bar alone would read as nearly finished. */
function StepBar({ seen, step }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex-1 min-w-0"><MarkBar value={seen} max={step?.to || 1} fill={step ? 'var(--accent)' : 'var(--accent-success)'} /></span>
      {step && <span className="text-xs text-muted2 tabular-nums">{n(step.to)}</span>}
    </span>
  );
}

function Swatch({ style, children }) {
  return <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block size-2.5 rounded-[3px]" style={style} />{children}</span>;
}

/** A column a week: new answers at the foot, repeats above. The new ones are numbered, so colour isn't all there is. */
function WeekColumns({ weeks }) {
  const top = Math.max(...weeks.map((w) => w.answered));
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-8 gap-1.5" aria-label="New and repeated answers by week">
        {weeks.map((w, i) => (
          <li key={w.week} className="flex flex-col items-center gap-1 min-w-0">
            <span className="sr-only">Week of {weekLabel(w.week)}: {n(w.fresh)} new, {n(w.answered - w.fresh)} repeats</span>
            <span aria-hidden="true" className="w-full h-28 flex flex-col justify-end items-center gap-1" title={`${n(w.fresh)} new of ${n(w.answered)}`}>
              <span className="text-xs font-semibold tabular-nums text-textMain">{w.answered > 0 ? n(w.fresh) : ''}</span>
              <span className="w-full max-w-8 flex flex-col gap-0.5" style={{ height: w.answered ? `${Math.max(6, (w.answered / top) * 78)}%` : 2 }}>
                {w.answered === 0 && <span className="h-0.5 bg-surface3 rounded-full" />}
                {w.answered > w.fresh && <span className="rounded-[3px]" style={{ ...REPEAT, flexGrow: w.answered - w.fresh, flexBasis: 0 }} />}
                {w.fresh > 0 && <span className="rounded-[3px] min-h-1" style={{ ...NEW, flexGrow: w.fresh, flexBasis: 0 }} />}
              </span>
            </span>
            {/* Eight dates don't fit across a phone: every other one, the latest always. */}
            <span aria-hidden="true" className={cn('text-xs text-muted2 tabular-nums whitespace-nowrap', i % 2 === 0 && 'invisible sm:visible')}>{weekLabel(w.week)}</span>
          </li>
        ))}
      </ul>
      <p aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted2">
        <Swatch style={NEW}>New to you (numbered)</Swatch>
        <Swatch style={REPEAT}>Repeats</Swatch>
      </p>
    </div>
  );
}

function Loop({ weeks }) {
  const v = loopVerdict(weeks.slice(-RECENT_WEEKS));
  return (
    <Panel eyebrow="New or repeats" title={v.title} bodyClassName="flex flex-col gap-4">
      <p className="text-sm text-muted2">
        {v.answered > 0 && <span className="text-textMain tabular-nums">{v.share}% of your last {n(v.answered)} answers, over 4 weeks, were new questions. </span>}
        {v.advice}
      </p>
      <WeekColumns weeks={weeks} />
    </Panel>
  );
}

/** How many of each subject you've answered; a tap switches the list below. */
function SubjectTiles({ sums, active, onPick }) {
  return (
    <div role="group" aria-label="Subject" className="grid grid-cols-3 gap-2">
      {SUBJECTS.map((s) => {
        const c = sums[s];
        return (
          <button
            key={s}
            type="button"
            aria-pressed={s === active}
            aria-label={`${toDisplaySubject(s)}: ${n(c.seen)} of ${n(c.total)} questions answered`}
            onClick={() => onPick(s)}
            className={cn(
              'flex flex-col gap-1.5 min-w-0 p-3 rounded-[var(--radius-default)] border text-left cursor-pointer transition-colors',
              s === active
                ? 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] border-[color-mix(in_srgb,var(--accent)_45%,transparent)]'
                : 'bg-surface2 border-border hover:bg-surface3',
            )}
          >
            <span className="text-sm font-medium text-textMain">{toDisplaySubject(s)}</span>
            <span className="text-2xl leading-none font-semibold tabular-nums text-textMain">{n(c.seen)}</span>
            <StepBar seen={c.seen} step={nextStep(c.seen, c.total)} />
            <span className="text-xs text-muted2 tabular-nums">of {n(c.total)}</span>
          </button>
        );
      })}
    </div>
  );
}

function TopicRow({ t, first, onOpen }) {
  const step = nextStep(t.seen, t.total);
  const right = t.seen > 0 ? `${Math.round((t.right / t.seen) * 100)}% right` : 'Not tried yet';
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`${t.topic}: ${n(t.seen)} of ${n(t.total)} answered, ${right}, ${step ? stepWords(step) : 'all answered'}${first ? '. Try this first' : ''}`}
      onClick={() => onOpen(t.topic)}
      className="w-full min-h-11 px-2 py-3 flex items-center gap-3 text-left rounded-[var(--radius-default)] cursor-pointer hover:bg-surface2 transition-colors"
    >
      <span className="flex-1 min-w-0 flex flex-col gap-1.5">
        <span className="flex justify-between gap-3">
          <span className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-textMain leading-snug [overflow-wrap:anywhere]">
            {t.topic}
            {first && <span className="px-2 rounded-full text-xs font-medium text-[var(--accent-text)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]">Try first</span>}
          </span>
          <span className="shrink-0 text-sm text-muted2 tabular-nums"><span className="font-semibold text-textMain">{n(t.seen)}</span> of {n(t.total)}</span>
        </span>
        <StepBar seen={t.seen} step={step} />
        <span className="text-xs text-muted2 tabular-nums">{right} · {step ? `${n(t.total - t.seen)} left` : 'all answered'}</span>
      </span>
      <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted" />
    </button>
  );
}

function Fact({ term, children }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted2">{term}</dt>
      <dd className="text-base font-semibold text-textMain tabular-nums">{children}</dd>
    </div>
  );
}

function TopicSheet({ t, subject, onPractise, onClose }) {
  const [count, setCount] = useState(20);
  const label = toDisplaySubject(subject);
  const left = t.total - t.seen;
  const step = nextStep(t.seen, t.total);
  const items = boardShare(subject, t.topic);
  const size = Math.min(count, left);
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow={label}
      title={t.topic}
      footer={left > 0 ? (
        <Button onClick={() => onPractise(unseenPreset({ subject, topic: t.topic, count: size }))}>
          <Play size={16} strokeWidth={1.75} aria-hidden="true" /> Practise {n(size)} new {size === 1 ? 'question' : 'questions'}
        </Button>
      ) : (
        <Button onClick={() => onPractise(topicsPreset({ subject, topics: [t.topic] }))}>
          <Play size={16} strokeWidth={1.75} aria-hidden="true" /> Practise it again
        </Button>
      )}
    >
      <div className="flex flex-col gap-5">
        {step ? (
          <ProgressIndicator value={t.seen} max={step.to} label={stepWords(step)} ariaLabel={`${t.topic}: ${stepWords(step)}`} />
        ) : <p className="text-sm text-textMain">You’ve answered every question here.</p>}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Fact term="Answered">{n(t.seen)} of {n(t.total)}</Fact>
          <Fact term="Never tried">{n(left)}</Fact>
          <Fact term="Right the last time">{t.seen ? `${n(t.right)} of ${n(t.seen)}` : '—'}</Fact>
          <Fact term={`Items on the board’s ${label} paper`}>{items ? `About ${Number.isInteger(items) ? items : items.toFixed(1)}` : 'No set count'}</Fact>
        </dl>
        {left > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-textMain" aria-hidden="true">How many new questions?</p>
            <SegmentedControl label="How many new questions?" value={count} onChange={setCount} options={COUNTS} />
          </div>
        )}
        <Button as={Link} to={topicLessonLink(subject, t.topic)} variant="secondary" size="sm" className="self-start">
          <GraduationCap size={15} strokeWidth={1.75} aria-hidden="true" /> Read the lesson
        </Button>
      </div>
    </Modal>
  );
}

function Coverage({ data, examDate }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { topics, sums } = useMemo(() => {
    const by = Object.fromEntries(SUBJECTS.map((s) => [s, data.topics.filter((t) => t.subject === toDisplaySubject(s))]));
    return { topics: by, sums: Object.fromEntries(SUBJECTS.map((s) => [s, sumTopics(by[s])])) };
  }, [data.topics]);
  const all = sumTopics(Object.values(sums));
  const behind = behindBoard(Object.fromEntries(SUBJECTS.map((s) => [s, sums[s].seen])));
  // The same ?subject= as Results and Syllabus; without one, the subject that needs it most.
  const subject = SUBJECTS.includes(params.get('subject')) ? params.get('subject') : behind?.subject || SUBJECTS[0];
  const ordered = byNeed(subject, topics[subject]);

  // The subject and the open topic are in the URL, so Back closes the sheet and a
  // way back from the lesson lands here.
  const withParams = (change) => (prev) => {
    const next = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(change)) if (v) next.set(k, v); else next.delete(k);
    return next;
  };
  const setSubject = (value) => setParams(withParams({ subject: value }), { replace: true });
  const openTopic = (topic) => setParams(withParams({ subject, open: topic }), { state: { bankOpen: true } });
  const closeSheet = () => {
    if (location.state?.bankOpen) navigate(-1);
    else setParams(withParams({ open: null }), { replace: true });
  };
  const practise = (preset) => launchPractice(navigate, preset);

  if (all.total === 0) return <EmptyState icon={LayoutGrid} title="The question bank is empty" description="Your coverage shows here once there are questions to answer." />;

  const label = toDisplaySubject(subject);
  const step = nextStep(all.seen, all.total);
  const weeks = weekColumns(data.weeks, todayManila());
  const pace = paceLine(all, loopVerdict(weeks.slice(-RECENT_WEEKS)).fresh, daysToExam(examDate));
  const open = ordered.find((t) => t.topic === params.get('open'));
  const toTry = ordered[0]?.seen < ordered[0]?.total ? ordered[0].topic : null;

  return (
    <div className="flex flex-col gap-6">
      <div className={cn('grid gap-6', all.seen > 0 && 'lg:grid-cols-2')}>
        <Panel eyebrow="Question bank" title="Questions you’ve answered" bodyClassName="flex flex-col gap-4">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-5xl leading-none text-display tabular-nums text-textMain">{n(all.seen)}</span>
            <span className="text-sm text-muted2 tabular-nums">of {n(all.total)} in the bank, {percentText(all.seen, all.total)}</span>
          </p>
          {step
            ? <ProgressIndicator size="lg" value={all.seen} max={step.to} label={stepWords(step)} ariaLabel={`Questions answered: ${stepWords(step)}`} />
            : <p className="text-sm text-textMain">Every question answered. New ones show here as they’re added.</p>}
          <p className="text-sm text-muted2 tabular-nums">
            {all.seen > 0
              ? `You got ${n(all.right)} of them right the last time you met them (${Math.round((all.right / all.seen) * 100)}%).${pace ? ` ${pace}` : ''}`
              : 'No one needs to finish the bank. The wider you go, the fewer surprises on the day.'}
          </p>
          {all.left > 0 && (
            <Button className="self-start mt-auto" onClick={() => practise(unseenPreset())}>
              <Play size={16} strokeWidth={1.75} aria-hidden="true" /> Practise 20 new questions
            </Button>
          )}
        </Panel>
        {all.seen > 0 && <Loop weeks={weeks} />}
      </div>

      <Panel eyebrow="By topic" title="Where to go next" bodyClassName="flex flex-col gap-4">
        {behind && (
          <p className="text-sm text-textMain tabular-nums">
            {toDisplaySubject(behind.subject)} is {behind.board}% of the board and {behind.share}% of the questions you’ve answered.
          </p>
        )}
        <SubjectTiles sums={sums} active={subject} onPick={setSubject} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted2">Topics with many board items and few of your answers come first. Each bar runs to your next step.</p>
          {sums[subject].left > 0 && <Button size="sm" variant="secondary" onClick={() => practise(unseenPreset({ subject }))}>20 new in {label}</Button>}
        </div>
        <ul className="grid lg:grid-cols-2 lg:gap-x-6 -mx-2" aria-label={`${label} topics`}>
          {ordered.map((t) => (
            <li key={t.topic} className="border-b border-border/60 min-w-0">
              <TopicRow t={t} first={t.topic === toTry} onOpen={openTopic} />
            </li>
          ))}
        </ul>
      </Panel>

      {open && <TopicSheet key={open.topic} t={open} subject={subject} onPractise={practise} onClose={closeSheet} />}
    </div>
  );
}

/** @param {{ examDate?: string|null }} props */
export default function BankCoverage({ examDate = null }) {
  // Always asked for again: you come back here from the set you just did.
  const { data, status, retry } = useDeepAnalytics('bank-coverage', { staleMs: 0 });
  return (
    <DeepStatus status={status} retry={retry}>
      {data && <Coverage data={data} examDate={examDate} />}
    </DeepStatus>
  );
}
