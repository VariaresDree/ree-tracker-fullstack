// src/features/progress/TopicResults.jsx
//
// Progress › Topics › Results: one line a topic, with a bar against the pass
// mark and the word for where it stands, the most to gain on the board first
// (topicFigures.js, topicWords.js). The key above says what each word means and
// how many topics have it; a tap on one shows only those. A tap on a topic opens
// its sheet: its figures, and Practise, the lesson and its formula cards.
//
// It was the "heatmap": three lines a topic, mastery and answers right side by
// side as two different percentages, in the order of most answered.
import { useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { boardPaceSeconds, GENERAL_AVERAGE, toDisplaySubject } from '@ree/shared';
import { useStore } from '../../store/useStore';
import { Button, cn, EmptyState, Modal, Panel, SegmentedControl } from '../../components/ui';
import { MarkBar } from '../../components/ui/MarkBar';
import { BookOpen, ChevronRight, Crosshair, GraduationCap, LayoutGrid } from '../../components/ui/icons';
import { topicLessonLink } from '../lessons/lessonContent';
import { topicCardsLink } from '../reference/topicCards';
import { boardShare, topicResults } from './topicFigures';
import { adviceFor, wordFor, wordsFor } from './topicWords';
import { balanceLine, pickSubject, startSubject } from '../../utils/subjectBalance';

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
    bar: { value: pct, mark: GENERAL_AVERAGE },
    words: `${about}${pct}% right ${said}${short > 0 ? `, ${plural(short, 'point')} short of ${GENERAL_AVERAGE}%` : `, past the ${GENERAL_AVERAGE}% mark`}`,
  };
};

/** What a row shows in this view: its figure, its bar (none without a figure) and the same in words. Its word gives the bar its colour. */
function reading(t, mode, pace) {
  if (mode === 'all') return share(t.allTime, 'in all');
  if (mode === 'speed') {
    if (t.avgSecs == null) return { figure: '—', bar: null, words: '' };
    const over = t.avgSecs - pace;
    return {
      figure: `${t.avgSecs}s`,
      bar: { value: t.avgSecs, max: pace * 2, mark: pace },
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

const Dot = ({ fill }) => <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: fill }} />;

/** What the words and colours mean, with each one's topics counted. A tap shows only those. */
function Key({ ref, words, counts, picked, onPick }) {
  return (
    <div ref={ref} role="group" aria-label="What the words mean" className="grid grid-cols-1 min-[350px]:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
      {words.filter((w) => !w.rare || counts[w.key]).map((w) => {
        const n = counts[w.key] || 0;
        return (
          <button
            key={w.key}
            type="button"
            disabled={n === 0}
            aria-pressed={picked === w.key}
            aria-label={`${w.label}, ${w.range}: ${plural(n, 'topic')}`}
            onClick={() => onPick(picked === w.key ? null : w.key)}
            className={cn(
              'flex flex-wrap items-center gap-1.5 min-w-0 min-h-14 px-2 sm:px-2.5 py-2 rounded-[var(--radius-default)] border text-left transition-colors',
              picked === w.key
                ? 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] border-[color-mix(in_srgb,var(--accent)_45%,transparent)]'
                : 'bg-surface2 border-border',
              n > 0 ? 'cursor-pointer hover:bg-surface3' : 'cursor-default',
            )}
          >
            <Dot fill={w.fill} />
            <span className="flex-1 min-w-min flex flex-col leading-snug">
              <span className="text-sm font-medium text-textMain">{w.label}</span>
              <span className="text-xs text-muted2 tabular-nums">{w.range}</span>
            </span>
            <span className={cn('text-lg font-semibold tabular-nums', n > 0 ? 'text-textMain' : 'text-muted2')}>{n}</span>
          </button>
        );
      })}
    </div>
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

function TopicSheet({ name, topic, subject, onPractise, onClose }) {
  const items = boardShare(subject, name);
  const label = toDisplaySubject(subject);
  const cards = topicCardsLink(subject, name);
  const word = topic && wordFor(topic, 'lately');
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow={label}
      title={name}
      footer={<Button onClick={() => onPractise(name, subject)}><Crosshair size={16} strokeWidth={1.75} aria-hidden="true" /> Practise this topic</Button>}
    >
      <div className="flex flex-col gap-5">
        {topic && (
          <div className="flex flex-col gap-1">
            <p className="flex items-center gap-2 text-base font-semibold text-textMain"><Dot fill={word.fill} />{word.label}</p>
            <p className="text-sm text-muted2">{adviceFor(topic)}</p>
          </div>
        )}
        {topic ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Fact term="Right lately, estimated">{topic.lately == null ? 'Too few answers' : `${topic.lately}%`}</Fact>
            <Fact term="Right in all">{topic.correct} of {topic.attempts}</Fact>
            <Fact term={`Average time (board: ${boardPaceSeconds(subject)}s)`}>{topic.avgSecs == null ? '—' : `${topic.avgSecs}s · ${wordFor(topic, 'speed', boardPaceSeconds(subject)).label}`}</Fact>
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
  // Until one is picked, the subject furthest behind its share of the board, once it has
  // results to show. Read once: it doesn't move under the learner.
  const [start] = useState(() => {
    const s = startSubject(stats);
    return s && (s.picked || Object.values(stats.microTopics || {}).some((t) => t?.subject === s.subject && t.attempts > 0)) ? s : null;
  });
  const subject = SUBJECTS.some((s) => s.value === params.get('subject')) ? params.get('subject') : start?.subject || 'Mathematics';
  const [mode, setMode] = useState('lately');
  // The word picked in the key. It goes when the subject or the view does.
  const [pick, setPick] = useState(null);
  const keyRef = useRef(null);
  const withParam = (key, value) => (prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  };
  const setSubject = (next) => { setPick(null); pickSubject(next); setParams(withParam('subject', next), { replace: true }); };
  const showMode = (next) => { setPick(null); setMode(next); };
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
  const wordOf = new Map(answered.map((t) => [t.name, wordFor(t, mode, pace)]));
  const counts = {};
  for (const w of wordOf.values()) counts[w.key] = (counts[w.key] || 0) + 1;
  const words = wordsFor(mode, pace);
  // A subject reached by Back or Forward isn't the one it was picked in.
  const picked = pick?.subject === subject ? words.find((w) => w.key === pick.key && counts[w.key]) : null;
  const showAll = () => {
    // The button goes with the pick: focus returns to the word.
    keyRef.current?.querySelector('[aria-pressed="true"]')?.focus();
    setPick(null);
  };
  const listed = picked ? answered.filter((t) => wordOf.get(t.name).key === picked.key) : answered;
  const openName = names?.includes(params.get('open')) ? params.get('open') : null;

  return (
    <Panel icon={Crosshair} eyebrow="By topic" title="How often you’re right" bodyClassName="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
        <SegmentedControl label="Subject" value={subject} onChange={setSubject} options={SUBJECTS} />
        <SegmentedControl label="Show" value={mode} onChange={showMode} options={MODES} />
      </div>
      {start?.weight && !params.get('subject') && <p className="text-sm text-muted2">{balanceLine(start)}</p>}

      {answered.length > 0 && (
        <>
          <Key ref={keyRef} words={words} counts={counts} picked={picked?.key} onPick={(key) => setPick(key && { subject, key })} />
          <p className="text-xs text-muted2">
            {mode === 'speed'
              ? `Slowest first. The line marks the board’s pace, ${pace} seconds a question.`
              : `${mode === 'all' ? 'Lowest first, over every answer. The word and colour are how it’s going lately.' : 'Most to gain on the board first. An estimate from your recent answers: it starts low with few, and drops with time away.'} The line marks the ${GENERAL_AVERAGE}% pass mark.`}
            {' Tap a word above to see only its topics.'}
          </p>
          <ul className="flex flex-col -mx-2" aria-label={`${label} topics`}>
            {listed.map((t) => {
              const r = reading(t, mode, pace);
              const word = wordOf.get(t.name);
              const note = noteOf(t, mode);
              return (
                <li key={t.name} className="border-b border-border/60 last:border-b-0">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`${t.name}: ${[word.said ?? word.label, r.words, note].filter(Boolean).join(', ')}`}
                    onClick={() => setOpenName(t.name)}
                    className="@container w-full min-h-11 px-2 py-2.5 flex items-center gap-3 text-left rounded-[var(--radius-default)] cursor-pointer hover:bg-surface2 transition-colors"
                  >
                    <span className="flex-1 min-w-0 grid grid-cols-[minmax(0,1fr)_3.25rem] @xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_3.25rem] items-center gap-x-3 gap-y-2">
                      <span className="min-w-0 text-sm font-medium text-textMain leading-snug [overflow-wrap:anywhere]">
                        {t.name}
                        {note && <span className="block text-xs font-normal text-muted2 tabular-nums">{note}</span>}
                      </span>
                      <span className="text-right text-sm font-semibold tabular-nums text-textMain @xl:order-last">{r.figure}</span>
                      <span className="col-span-2 @xl:col-span-1 flex items-center gap-3">
                        <span className={cn('shrink-0 flex items-center gap-2 text-xs font-medium text-textMain', mode === 'all' ? 'w-36' : 'w-28')}><Dot fill={word.fill} />{word.said ?? word.label}</span>
                        <span className="flex-1 min-w-0">{r.bar && <MarkBar {...r.bar} fill={word.fill} />}</span>
                      </span>
                    </span>
                    <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
          {picked && <Button variant="secondary" size="sm" className="self-start" onClick={showAll}>Show all topics</Button>}
        </>
      )}

      {!picked && unanswered.length > 0 && (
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
