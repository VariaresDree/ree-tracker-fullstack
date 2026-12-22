// src/features/progress/TopicResults.jsx
//
// Progress › Topics › Results: one line a topic, with a bar against the pass
// mark, the most to gain on the board first (topicFigures.js). A tap opens the
// topic's sheet: its figures, and Practise, the lesson and its formula cards.
//
// It was the "heatmap": three lines a topic, mastery and answers right side by
// side as two different percentages, in the order of most answered.
import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { boardPaceSeconds, GENERAL_AVERAGE, toDisplaySubject } from '@ree/shared';
import { useStore } from '../../store/useStore';
import { Button, EmptyState, Modal, Panel, SegmentedControl } from '../../components/ui';
import { MarkBar } from '../../components/ui/MarkBar';
import { BookOpen, ChevronRight, Crosshair, GraduationCap, LayoutGrid } from '../../components/ui/icons';
import { farFill, goodFill, nearFill, passBar } from '../analytics/passBar';
import { topicLessonLink } from '../lessons/lessonContent';
import { topicCardsLink } from '../reference/topicCards';
import { boardShare, topicResults } from './topicFigures';

const SUBJECTS = ['Mathematics', 'ESAS', 'EE'].map((s) => ({ value: s, label: toDisplaySubject(s) }));
const MODES = [{ value: 'lately', label: 'Lately' }, { value: 'all', label: 'All time' }, { value: 'speed', label: 'Speed' }];
const NO_TOPICS = {};
// A topic with no answers. 44px on touch, like the rows above it.
const CHIP = 'inline-flex items-center min-h-8 pointer-coarse:min-h-11 px-3 py-1 rounded-full border border-border bg-surface2 text-xs text-muted2 text-left [overflow-wrap:anywhere] cursor-pointer hover:bg-surface3 hover:text-textMain transition-colors';

const plural = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

const share = (pct, said, about = '') => {
  const short = GENERAL_AVERAGE - pct;
  return {
    figure: `${pct}%`,
    bar: passBar(pct),
    words: `${about}${pct}% right ${said}${short > 0 ? `, ${plural(short, 'point')} short of ${GENERAL_AVERAGE}%` : `, past the ${GENERAL_AVERAGE}% mark`}`,
  };
};

/** What a row shows in this view: its figure, its bar (none without a figure) and the same in words. */
function reading(t, mode, pace) {
  if (mode === 'all') return share(t.allTime, 'in all');
  if (mode === 'speed') {
    if (t.avgSecs == null) return { figure: '—', bar: null, words: 'no timing yet' };
    const over = t.avgSecs - pace;
    return {
      figure: `${t.avgSecs}s`,
      bar: { value: t.avgSecs, max: pace * 2, mark: pace, fill: over <= 0 ? goodFill : over <= 30 ? nearFill : farFill },
      words: `${t.avgSecs} seconds a question, ${over > 0 ? `${over} over` : 'inside'} the board’s pace`,
    };
  }
  return t.lately == null ? { figure: '—', bar: null, words: 'not enough answers yet' } : share(t.lately, 'lately', 'about ');
}

/** The small line under a topic's name, when this view has one. */
function noteOf(t, mode) {
  if (mode === 'all') return `${t.correct} of ${t.attempts} right`;
  return mode === 'lately' && t.fadingDays ? `last practised ${plural(t.fadingDays, 'day')} ago` : null;
}

function Fact({ term, children }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted2">{term}</dt>
      <dd className="text-base font-semibold text-textMain tabular-nums">{children}</dd>
    </div>
  );
}

function TopicSheet({ name, topic, subject, onPractise, onClose }) {
  const items = boardShare(subject, name);
  const label = toDisplaySubject(subject);
  const cards = topicCardsLink(subject, name);
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow={label}
      title={name}
      footer={<Button onClick={() => onPractise(name, subject)}><Crosshair size={16} strokeWidth={1.75} aria-hidden="true" /> Practise this topic</Button>}
    >
      <div className="flex flex-col gap-5">
        {topic ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Fact term="Right lately, estimated">{topic.lately == null ? 'Too few answers' : `${topic.lately}%`}</Fact>
            <Fact term="Right in all">{topic.correct} of {topic.attempts}</Fact>
            <Fact term={`Average time (board: ${boardPaceSeconds(subject)}s)`}>{topic.avgSecs == null ? '—' : `${topic.avgSecs}s`}</Fact>
            <Fact term="Last practised">{topic.daysSince == null ? '—' : topic.daysSince < 1 ? 'Today' : `${plural(topic.daysSince, 'day')} ago`}</Fact>
          </dl>
        ) : (
          <p className="text-sm text-muted2">No answers yet. A first set shows where you stand.</p>
        )}
        <p className="text-sm text-muted2">
          {items > 0
            ? `Worth about ${Number.isInteger(items) ? items : items.toFixed(1)} of the 100 ${label} items in PRC’s table.`
            : 'PRC’s table gives this topic no count of its own.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button as={Link} to={topicLessonLink(subject, name)} variant="secondary" size="sm">
            <GraduationCap size={15} strokeWidth={1.75} aria-hidden="true" /> Read the lesson
          </Button>
          <Button as={Link} to={cards.to} state={cards.state} variant="secondary" size="sm">
            <BookOpen size={15} strokeWidth={1.75} aria-hidden="true" /> Formula cards
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** @param {{ stats: object, onPractise: (topic: string, subject: string) => void }} props */
export default function TopicResults({ stats, onPractise }) {
  const navigate = useNavigate();
  const location = useLocation();
  // The subject (Topics › Syllabus reads the same one) and the open topic are in
  // the URL, so coming Back from a lesson lands where you left, and Back on a
  // phone closes the sheet instead of leaving the page.
  const [params, setParams] = useSearchParams();
  const subject = SUBJECTS.some((s) => s.value === params.get('subject')) ? params.get('subject') : 'Mathematics';
  const [mode, setMode] = useState('lately');
  const withParam = (key, value) => (prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  };
  const setSubject = (next) => setParams(withParam('subject', next), { replace: true });
  const setOpenName = (name) => setParams(withParam('open', name), { state: { topicOpen: true } });
  const closeSheet = () => {
    if (location.state?.topicOpen) navigate(-1);
    else setParams(withParam('open', null), { replace: true });
  };
  // A narrow selector: subscribing to the whole store re-rendered this on
  // every answer and every sync.
  const names = useStore((s) => s.dynamicTOS)?.[subject];
  const micro = stats?.microTopics || NO_TOPICS;
  const { answered, unanswered } = useMemo(() => topicResults(names, micro, subject, mode), [names, micro, subject, mode]);
  const pace = boardPaceSeconds(subject) ?? 144;
  const label = toDisplaySubject(subject);
  const openName = names?.includes(params.get('open')) ? params.get('open') : null;

  return (
    <Panel icon={Crosshair} eyebrow="By topic" title="How often you’re right" bodyClassName="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
        <SegmentedControl label="Subject" value={subject} onChange={setSubject} options={SUBJECTS} />
        <SegmentedControl label="Show" value={mode} onChange={setMode} options={MODES} />
      </div>

      {answered.length > 0 && (
        <>
          <p className="text-xs text-muted2">
            {mode === 'speed'
              ? `Slowest first. The line marks the board’s pace, ${pace} seconds a question.`
              : `${mode === 'all' ? 'Lowest first, over every answer.' : 'Most to gain on the board first. An estimate from your recent answers: it starts low with few, and drops with time away.'} The line marks the ${GENERAL_AVERAGE}% pass mark.`}
          </p>
          <ul className="flex flex-col -mx-2" aria-label={`${label} topics`}>
            {answered.map((t) => {
              const r = reading(t, mode, pace);
              const note = noteOf(t, mode);
              return (
                <li key={t.name} className="border-b border-border/60 last:border-b-0">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`${t.name}: ${r.words}${note ? `, ${note}` : ''}`}
                    onClick={() => setOpenName(t.name)}
                    className="@container w-full min-h-11 px-2 py-2.5 flex items-center gap-3 text-left rounded-[var(--radius-default)] cursor-pointer hover:bg-surface2 transition-colors"
                  >
                    <span className="flex-1 min-w-0 grid grid-cols-[minmax(0,1fr)_3.25rem] @xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_3.25rem] items-center gap-x-3 gap-y-2">
                      <span className="min-w-0 text-sm font-medium text-textMain leading-snug [overflow-wrap:anywhere]">
                        {t.name}
                        {note && <span className="block text-xs font-normal text-muted2 tabular-nums">{note}</span>}
                      </span>
                      <span className="text-right text-sm font-semibold tabular-nums text-textMain @xl:order-last">{r.figure}</span>
                      <span className="col-span-2 @xl:col-span-1">{r.bar && <MarkBar {...r.bar} />}</span>
                    </span>
                    <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {unanswered.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted2">No answers yet</p>
          <ul className="flex flex-wrap gap-2" aria-label={`${label} topics with no answers`}>
            {unanswered.map((name) => (
              <li key={name} className="max-w-full">
                <button type="button" aria-haspopup="dialog" onClick={() => setOpenName(name)} className={CHIP}>{name}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {answered.length + unanswered.length === 0 && (
        <EmptyState compact icon={LayoutGrid} title="No topics for this subject yet" description="They appear once the syllabus for it loads." />
      )}

      {openName && (
        <TopicSheet name={openName} topic={answered.find((t) => t.name === openName)} subject={subject} onPractise={onPractise} onClose={closeSheet} />
      )}
    </Panel>
  );
}
