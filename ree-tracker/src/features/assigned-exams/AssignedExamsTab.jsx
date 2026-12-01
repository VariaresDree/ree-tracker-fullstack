// Exams › Assigned: the sets the reviewer (the admin) published from the
// question bank.
//
// Since 2026-12-01 the list is a subject's modules: tabs for Math, ESAS and
// EE (and Mixed), then one card per module (Algebra, Trigonometry, …, in
// syllabus order) holding its sets, the test before its practice set. Show
// narrows it to what's left to take or what's taken.
//
// Start opens "Before you start", where the learner picks how:
//   - Timed: the simulator with the reviewer's time (the retake path,
//     features/exams/review/retake.js); the server tags the sitting with the
//     exam, and only these count in the reviewer's results.
//   - Practice: no time limit, each answer shown as you go (Practice with the
//     exam's items in order, itemsPreset keepOrder). Not in the results.
//   - Battle: hosts a ranked battle on the exam and opens its lobby.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Badge, Button, Card, EmptyState, Modal, ProgressIndicator, SegmentedControl, Skeleton, StatusPill } from '../../components/ui';
import { ClipboardList, Clock, FileText, Play, RotateCcw } from '../../components/ui/icons';
import { createMultiplayerBattle } from '../../services/dbQueries';
import { plainError } from '../shared-quizzes/quizFilesApi';
import { launchPractice, itemsPreset } from '../active-recall/presets';
import { getAssignedExamRun, listAssignedExams } from './assignedExamsApi';
import { savedSitting } from '../exams/savedRuns';
import {
  availabilityLine, classLine, examLength, groupByModule, isDone, kindOf, learnerSection, PASS, practisedLine, shortTitle, subjectOf, subjectTabs, topicsLine, triesLine,
} from './examMath';

// The pill for a set a learner can't start now.
const SHUT = { locked: { tone: 'amber', label: 'Locked' }, upcoming: { tone: 'velocity', label: 'Not open yet' }, closed: { tone: 'neutral', label: 'Closed' } };

const SHOW = [{ value: 'all', label: 'All' }, { value: 'todo', label: 'To take' }, { value: 'taken', label: 'Taken' }];

// A practice set is meant to be worked through untimed; a test, on the clock.
const isPractice = (exam) => exam.kind === 'practice-set';
const lengthLine = (exam) => (isPractice(exam)
  ? `${exam.itemCount} items · untimed, or ${examLength(exam.timeLimitSecs)} timed`
  : `${exam.itemCount} items · ${examLength(exam.timeLimitSecs)} timed, or untimed practice`);

// One row per set. Only the module's next set to take gets the filled button,
// so a card never shows a stack of equal purple bars.
const RESUME = { resumeDraft: true };

function ExamRow({ exam, moduleName, next, saved, onStart }) {
  const navigate = useNavigate();
  const resuming = saved?.assignedExamId === exam.id;
  const practised = practisedLine(exam.practised, exam.itemCount);
  const shut = SHUT[exam.availability];
  const when = availabilityLine(exam);
  const kind = kindOf(exam.kind);
  const titleId = `exam-${exam.id}`;
  const covers = topicsLine(exam.topics);
  const title = shortTitle(exam.title, moduleName);
  return (
    <li className="min-w-0 py-3 first:pt-0 last:pb-0">
      <article aria-labelledby={titleId} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0 flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="neutral">{kind.label}</Badge>
            {exam.mine
              ? <StatusPill tone={exam.mine.best >= PASS ? 'success' : 'amber'}>{triesLine(exam.mine)}</StatusPill>
              : !shut && <StatusPill tone="velocity">{next ? 'Up next' : 'New'}</StatusPill>}
            {shut && <StatusPill tone={shut.tone}>{shut.label}</StatusPill>}
          </div>
          <p id={titleId} className="font-semibold text-textMain break-words">{title}</p>
          {title !== exam.title && <p className="text-xs text-muted2 break-words">{exam.title}</p>}
          <p className="text-sm text-muted2">{lengthLine(exam)}</p>
          {covers && exam.topics.length > 1 && <p className="text-sm text-muted2 break-words">{covers}</p>}
          {exam.description && <p className="text-sm text-muted2 line-clamp-2 break-words">{exam.description}</p>}
          {practised && <p className="text-sm text-muted2">{practised}</p>}
          {exam.class && <p className="text-sm text-muted2">{classLine(exam.class)}</p>}
          {resuming && <p className="text-sm text-textMain">Unfinished: {saved.summary}</p>}
          {exam.mine?.lastSessionId && (
            <Link to={`/exams/sittings/${encodeURIComponent(exam.mine.lastSessionId)}`} className="text-sm font-medium text-[var(--accent-velocity)] hover:underline self-start" aria-label={`Review last try: ${exam.title}`}>
              Review last try
            </Link>
          )}
          {when && <p className={shut ? 'text-sm text-textMain' : 'text-sm text-muted2'}>{when}</p>}
        </div>
        {!shut && resuming && (
          <Button size="sm" onClick={() => navigate('/simulator', { state: RESUME })} className="self-start shrink-0 sm:self-center" aria-label={`Resume: ${exam.title}`}>
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> Resume
          </Button>
        )}
        {!shut && !resuming && (
          <Button
            size="sm"
            variant={next ? 'primary' : 'secondary'}
            onClick={() => onStart(exam)}
            className="self-start shrink-0 sm:self-center"
            aria-label={`${exam.mine ? 'Take again' : 'Start'}: ${exam.title}`}
          >
            <Play size={14} strokeWidth={1.75} aria-hidden="true" /> {exam.mine ? 'Take again' : 'Start'}
          </Button>
        )}
      </article>
    </li>
  );
}

function ModuleCard({ group, saved, onStart }) {
  const headingId = `module-${group.key.replace(/[^a-z0-9]+/gi, '-')}`;
  const taken = group.exams.filter(isDone).length;
  const total = group.exams.length;
  const next = group.exams.find((e) => learnerSection(e) === 'todo');
  return (
    <section aria-labelledby={headingId}>
      <Card padding="sm" className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 id={headingId} className="text-base font-semibold text-textMain">{group.name}</h3>
            <p className="text-sm text-muted2 tabular-nums">{taken} of {total} {total === 1 ? 'set' : 'sets'} done</p>
          </div>
          <ProgressIndicator size="sm" value={taken} max={total} tone={taken === total ? 'success' : 'velocity'} ariaLabel={`${group.name}: ${taken} of ${total} sets done`} />
        </div>
        <ul className="flex flex-col divide-y divide-border">
          {group.exams.map((exam) => (
            <ExamRow key={exam.id} exam={exam} moduleName={group.name} next={exam === next} saved={saved} onStart={onStart} />
          ))}
        </ul>
      </Card>
    </section>
  );
}

const MODES = [
  { value: 'timed', label: 'Timed' },
  { value: 'practice', label: 'Practice' },
  { value: 'battle', label: 'Battle' },
];

/** "Before you start": what the set is, and how to take it (timed, untimed practice or a battle). */
export function StartSheet({ exam, onClose }) {
  const navigate = useNavigate();
  const uid = useAuth()?.currentUser?.uid;
  const [mode, setMode] = useState(isPractice(exam) ? 'practice' : 'timed');
  const [state, setState] = useState({ loading: false, error: '' });
  const length = examLength(exam.timeLimitSecs);
  // The simulator holds one timed sitting at a time: starting another replaces it.
  const [saved] = useState(() => savedSitting());
  const replacing = mode === 'timed' && saved;

  const start = async () => {
    setState({ loading: true, error: '' });
    try {
      if (mode === 'battle') {
        // The server takes the exam's questions and time; the lobby shows the code to share.
        const id = await createMultiplayerBattle({ mode: 'assigned', assignedExamId: exam.id }, exam.timeLimitSecs);
        navigate(`/battle/${id}`);
        return;
      }
      const run = await getAssignedExamRun(exam.id);
      if (mode === 'practice') {
        launchPractice(navigate, itemsPreset(run.questions, { keepOrder: true }));
        return;
      }
      navigate('/simulator', {
        state: {
          retake: {
            ownerUid: uid,
            kind: 'assigned',
            sourceSessionId: null,
            assigned: { id: run.id, title: run.title, timeLimitSecs: run.timeLimitSecs },
            questions: run.questions,
          },
        },
      });
    } catch (err) {
      setState({ loading: false, error: plainError(err) });
    }
  };

  const note = {
    timed: `${length} on the clock; when it runs out, your answers are submitted. Answers and explanations show after you submit. ${exam.mine ? 'Your reviewer sees your first timed attempt; this one counts toward your best.' : 'Your reviewer sees your first timed attempt, so take it when you’re ready.'}`,
    practice: 'No time limit. Each answer and its explanation show as you go, in the same order. It goes into your own review and mistakes, not your reviewer’s results.',
    battle: `Race friends on the same ${exam.itemCount} items with the same ${length}. Ranked: your rating moves. You get a code to share in the lobby.`,
  }[mode];

  return (
    <Modal
      open
      onClose={onClose}
      title="Before you start"
      icon={FileText}
      eyebrow={exam.title}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={state.loading}>Not now</Button>
          {replacing && (
            <Button variant="secondary" onClick={() => navigate('/simulator', { state: RESUME })} disabled={state.loading}>Resume that one</Button>
          )}
          <Button onClick={start} loading={state.loading} disabled={state.loading}>
            {mode === 'battle' ? 'Host battle' : mode === 'practice' ? 'Start practice' : replacing ? 'Start anyway' : 'Start timed'}
          </Button>
        </>
      )}
    >
      <ul className="flex flex-col gap-2 text-sm text-textMain">
        <li className="flex gap-2"><ClipboardList size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" /> {exam.itemCount} items, numbered as your reviewer set them. Pass mark {PASS}%.</li>
        <li className="flex gap-2"><Clock size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" /> {length} when timed.</li>
      </ul>
      <div className="mt-4 flex flex-col gap-2">
        <p className="text-sm font-medium text-textMain" aria-hidden="true">How do you want to take it?</p>
        <SegmentedControl label="How do you want to take it?" value={mode} onChange={setMode} options={MODES} />
        <p className="text-sm text-muted2" aria-live="polite">{note}</p>
      </div>
      {replacing && (
        <p role="alert" className="text-sm text-textMain mt-3">
          You have an unfinished exam on this device ({saved.summary}). Starting this one timed replaces it.
        </p>
      )}
      {state.error && <p role="alert" className="text-sm text-[var(--accent-danger)] mt-3">{state.error}</p>}
    </Modal>
  );
}

export default function AssignedExamsTab() {
  const [state, setState] = useState({ items: null, error: '' });
  const [taking, setTaking] = useState(null);
  const [subject, setSubject] = useState(null);
  const [show, setShow] = useState('all');

  const load = useCallback((fresh = false) => listAssignedExams({ fresh }).then(
    (items) => setState({ items, error: '' }),
    (err) => setState({ items: null, error: plainError(err) }),
  ), []);
  useEffect(() => { load(); }, [load]);

  const items = state.items;
  const tabs = useMemo(() => subjectTabs(items), [items]);
  // Opens on the first subject with something to take.
  const firstTodo = tabs.find((t) => (items || []).some((e) => subjectOf(e) === t.value && learnerSection(e) === 'todo'));
  const active = tabs.some((t) => t.value === subject) ? subject : (firstTodo || tabs[0])?.value;
  const inSubject = (items || []).filter((e) => subjectOf(e) === active);
  const counts = { all: inSubject.length, todo: inSubject.filter((e) => learnerSection(e) === 'todo').length, taken: inSubject.filter(isDone).length };
  const shown = inSubject.filter((e) => show === 'all' || (show === 'todo' ? learnerSection(e) === 'todo' : isDone(e)));
  const saved = useMemo(() => savedSitting(), []);
  const groups = groupByModule(shown);

  if (state.error) {
    return <EmptyState title="Couldn’t load the assigned exams" description={state.error} action={<Button variant="secondary" onClick={() => load(true)}>Try again</Button>} />;
  }
  if (!items) return <div className="flex flex-col gap-3"><Skeleton className="h-10" /><Skeleton className="h-44" /><Skeleton className="h-44" /></div>;
  if (items.length === 0) {
    return <EmptyState icon={FileText} title="No assigned exams yet" description="When your reviewer posts one, it shows here." />;
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">Assigned exams</h2>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        {tabs.length > 1 && (
          <SegmentedControl
            label="Subject"
            value={active}
            onChange={(v) => { setSubject(v); setShow('all'); }}
            options={tabs.map((t) => ({ value: t.value, label: `${t.label} · ${t.count}` }))}
            className="sm:max-w-md"
          />
        )}
        <SegmentedControl
          label="Show"
          size="sm"
          value={show}
          onChange={setShow}
          options={SHOW.map((o) => ({ ...o, label: `${o.label} · ${counts[o.value]}` }))}
          className="sm:max-w-xs"
        />
      </div>
      {groups.length === 0 ? (
        <EmptyState
          compact
          title={show === 'todo' ? 'Nothing left to take here' : 'Nothing taken yet'}
          description={show === 'todo' ? 'You’ve taken every open set in this subject.' : 'Sets you take show here with your best score.'}
          action={<Button variant="secondary" size="sm" onClick={() => setShow('all')}>Show all</Button>}
        />
      ) : groups.map((g) => <ModuleCard key={g.key} group={g} saved={saved} onStart={setTaking} />)}
      {taking && <StartSheet exam={taking} onClose={() => setTaking(null)} />}
    </div>
  );
}
