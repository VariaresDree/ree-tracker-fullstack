// Exams › Assigned: the sets the reviewer (the admin) published from the
// question bank.
//
// Since 2026-12-11 the list follows the syllabus. Subject tabs (Math, ESAS,
// EE); then, By topic (the default), a Whole subject card first (the
// preboards) and one card per syllabus topic in syllabus order, each holding
// its sets under their sections (Test or Evaluation, Practice Problems, Topic
// Check, …); or, By section, one card per section holding its sets under
// their topics. The reviewer places and orders every set (Admin › Assigned
// exams), so both lists read the same. A card shows how far the learner is
// and the set to take next; with more than FOLD_ABOVE cards each folds to
// that one line. Search finds a set by title, topic or section in every
// subject; Show narrows to what's left to take or what's taken; the subject,
// view and card picked stay in the address; an unfinished timed set is
// offered at the top.
//
// Start opens "Before you start", where the learner picks how:
//   - Timed: the simulator with the reviewer's time (the retake path,
//     features/exams/review/retake.js); the server tags the sitting with the
//     exam, and only these count in the reviewer's results.
//   - Practice: no time limit, each answer shown as you go (Practice with the
//     exam's items in order, itemsPreset keepOrder). Not in the results.
//     A set in a practice section (Practice Problems) opens on this.
//   - Battle: hosts a ranked battle on the exam and opens its lobby.
//   - Print: the exam as a printed set (Paper sets): the question paper, an answer
//     sheet a phone can score and the key, in the print preview. Up to 150
//     questions a set, so a longer exam prints a part at a time. ?how=print opens
//     the sheet on it (Admin › Assigned exams › More).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PAPER_SET_LIMITS } from '@ree/shared/paperSets';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Card, EmptyState, FormField, Modal, ProgressIndicator, SegmentedControl, Select, Skeleton } from '../../components/ui';
import { ClipboardList, Clock, FileText, Layers, Play, Printer, RotateCcw, Trophy } from '../../components/ui/icons';
import { createMultiplayerBattle } from '../../services/dbQueries';
import { plainError } from '../shared-quizzes/quizFilesApi';
import { launchPractice, itemsPreset } from '../active-recall/presets';
import { getAssignedExamRun, listAssignedBoard } from './assignedExamsApi';
import { savedSitting } from '../exams/savedRuns';
import { examLength, isDone, isNewFor, learnerSection, leftToPractise, PASS, RESUME } from './examMath';
import { labelText, setLabel } from './setLabel';
import { examParts, LEFT_AT_ONCE, partLabel } from './parts';
import { FOLD_ABOVE, nextSet, startsAsPractice, subjectName, subjectOf, WHOLE } from './organize';
import { useAssignedList } from './useAssignedList';
import GroupCard, { SetGroups } from './GroupCard';
import ListToolbar, { PHONE } from './ListToolbar';
import useMediaQuery from '../../hooks/useMediaQuery';
import { useStore } from '../../store/useStore';
import { balanceLine, pickSubject, startSubject } from '../../utils/subjectBalance';
import SetRow from './SetRow';

const SHOW = [{ value: 'all', label: 'All' }, { value: 'todo', label: 'To take' }, { value: 'taken', label: 'Taken' }];
const SHOWN = { all: () => true, todo: (e) => learnerSection(e) === 'todo', taken: isDone };

// "Preboard · Power System Analysis": where a set sits, above its title.
const placeLine = (exam, ctx) => {
  const topic = ctx.topicOf(exam);
  return [ctx.sectionOf(exam).name, topic.id == null ? `Whole ${subjectName(exam)}` : topic.name].join(' · ');
};

// A card (a topic, the whole subject, or a section). Folded (a long list), it
// shows how far the learner is and the one set to take next, with its
// button, so most visits need no opening.
// `primary`: the list's one filled button is this card's.
function LearnerCard({ block, ctx, saved, seenAt, onStart, foldable, open, onToggle, subject, primary }) {
  const navigate = useNavigate();
  const taken = block.exams.filter(isDone).length;
  const total = block.exams.length;
  const next = nextSet(block.exams, ctx.sectionOf);
  const unfinished = saved && block.exams.find((e) => e.id === saved.assignedExamId && !['shut', 'upcoming'].includes(learnerSection(e)));
  const lead = unfinished || next;
  const verb = unfinished ? 'Resume' : lead && startsAsPractice(lead, ctx.sectionOf(lead)) && leftToPractise(lead) > 0 ? 'Continue' : 'Start';
  return (
    <GroupCard
      block={block}
      subject={subject}
      foldable={foldable}
      open={open}
      onToggle={onToggle}
      meta={<p className="text-sm text-muted2 tabular-nums">{taken} of {total} {total === 1 ? 'set' : 'sets'} done</p>}
      above={<ProgressIndicator size="sm" value={taken} max={total} tone={taken === total ? 'success' : 'velocity'} ariaLabel={`${block.name}: ${taken} of ${total} sets done`} />}
      folded={(
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-muted2 break-words">
            {lead ? (
              <>{unfinished ? 'Unfinished' : 'Up next'}: <span className="font-medium text-textMain">{labelText(setLabel(lead.title))}</span></>
            ) : taken === total ? 'Every set taken. Open to take one again.' : 'Nothing open to take right now.'}
          </p>
          {lead && (
            <Button
              size="sm"
              variant={primary ? 'primary' : 'secondary'}
              onClick={() => (unfinished ? navigate('/simulator', { state: RESUME }) : onStart(lead))}
              className="shrink-0"
              aria-label={`${verb}: ${lead.title}`}
            >
              {unfinished ? <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> : <Play size={14} strokeWidth={1.75} aria-hidden="true" />}
              {verb}
            </Button>
          )}
        </div>
      )}
    >
      <SetGroups
        block={block}
        renderRow={(exam) => (
          <SetRow
            key={exam.id}
            exam={exam}
            practice={startsAsPractice(exam, ctx.sectionOf(exam))}
            next={exam === next}
            primary={primary}
            fresh={isNewFor(exam, seenAt)}
            saved={saved}
            onStart={onStart}
          />
        )}
      />
    </GroupCard>
  );
}

const MODES = [
  { value: 'timed', label: 'Timed' },
  { value: 'practice', label: 'Practice' },
  { value: 'battle', label: 'Battle' },
  { value: 'print', label: 'Print' },
];

/**
 * "Before you start": what the set is and where it sits (`place`: "Practice
 * Problems · Power System Analysis"), and how to take it (timed, untimed
 * practice, a battle or on paper). `practice`: its section starts it untimed.
 * `how`: the way picked when it opens, over the section's.
 */
export function StartSheet({ exam, place, practice = exam.kind === 'practice-set', section, how, onClose }) {
  const navigate = useNavigate();
  const uid = useAuth()?.currentUser?.uid;
  const [mode, setMode] = useState(how || (practice ? 'practice' : 'timed'));
  const [state, setState] = useState({ loading: false, error: '' });
  // A long paper can be taken a part at a time; a battle is always on all of it.
  const parts = examParts(exam);
  // Practice on a set already started carries on with the items not answered yet.
  const left = mode === 'practice' ? leftToPractise(exam) : 0;
  const [picked, setPick] = useState(null);
  // One printed set holds 150 questions (@ree/shared paperSets): a longer exam prints in parts.
  const tooLong = mode === 'print' && exam.itemCount > PAPER_SET_LIMITS.items;
  const pick = picked === null || (picked === 'left' && !left) || (picked === 'all' && tooLong) ? (left ? 'left' : tooLong ? 0 : 'all') : picked;
  const part = mode === 'battle' ? null : parts[pick] || null;
  const length = examLength((part || exam).timeLimitSecs);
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
      if (mode === 'print') {
        const [{ createPrintedSetFromConfig }, { assignedPrintConfig }] = await Promise.all([
          import('../paper-sets/printedSetsApi'), import('../exam-export/drawAssignedPaper'),
        ]);
        const { set } = await createPrintedSetFromConfig(assignedPrintConfig(exam, part));
        navigate(`/print/${set.id}`);
        return;
      }
      const run = await getAssignedExamRun(exam.id, part ? { from: part.from, to: part.to } : pick === 'left' ? { left: LEFT_AT_ONCE } : null);
      // An API from before parts were asked for sends the whole set.
      const questions = part && run.questions.length > part.to - part.from + 1 ? run.questions.slice(part.from - 1, part.to) : run.questions;
      if (mode === 'practice') {
        const answered = new Set(pick === 'left' ? run.answeredIds : []);
        const rest = questions.filter((q) => !answered.has(q.id)).slice(0, pick === 'left' ? LEFT_AT_ONCE : undefined);
        launchPractice(navigate, itemsPreset(rest.length ? rest : questions, { keepOrder: true }));
        return;
      }
      navigate('/simulator', {
        state: {
          retake: {
            ownerUid: uid,
            kind: part ? 'part' : 'assigned',
            sourceSessionId: null,
            assigned: { id: run.id, title: part ? `${labelText(setLabel(run.title))} · ${partLabel(part).toLowerCase()}` : run.title, timeLimitSecs: part ? part.timeLimitSecs : run.timeLimitSecs, ...(section?.id && section.id !== 'unsorted' ? { section: section.name } : {}) },
            questions,
          },
        },
      });
    } catch (err) {
      setState({ loading: false, error: plainError(err) });
    }
  };

  const note = {
    timed: part ? `${length} on the clock for these ${part.to - part.from + 1} items. A part is for practice: it doesn’t set your place or count for your reviewer. For those, take all ${exam.itemCount} items, best while they’re still new to you.` : `${length} on the clock; when it runs out, your answers are submitted. Answers and explanations show after you submit. ${exam.mine ? 'Your first timed try is the one that sets your place and your reviewer’s results; this one counts toward your best.' : 'Your first timed try sets your place in this set and counts for your reviewer, so take it when you’re ready. Only your reviewer sees everyone’s places.'}`,
    practice: `${pick === 'left' ? 'Picks up with the items you haven’t answered. ' : ''}No time limit. Each answer and its explanation show as you go, in the same order. It goes into your own review and mistakes, not your reviewer’s results. Stop whenever you like: next time it carries on with what’s left.`,
    battle: `Race friends on the same ${exam.itemCount} items with the same ${length}. Ranked: your rating moves. You get a code to share in the lobby.`,
    print: `${tooLong ? `One printed set holds up to ${PAPER_SET_LIMITS.items} questions, so this one prints a part at a time. ` : ''}Opens a preview of the question paper, an answer sheet, and the key with solutions. Print it or save it as a PDF, then scan your answer sheet to score it. It doesn’t set your place or count for your reviewer.`,
  }[mode];

  return (
    <Modal
      open
      onClose={onClose}
      title={labelText(setLabel(exam.title))}
      icon={FileText}
      eyebrow="Before you start"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={state.loading}>Not now</Button>
          {replacing && (
            <Button variant="secondary" onClick={() => navigate('/simulator', { state: RESUME })} disabled={state.loading}>Resume that one</Button>
          )}
          <Button onClick={start} loading={state.loading} disabled={state.loading}>
            {mode === 'print' && !state.loading && <Printer size={16} strokeWidth={1.75} aria-hidden="true" />}
            {mode === 'print' ? 'Print this exam' : mode === 'battle' ? 'Host battle' : mode === 'practice' ? 'Start practice' : replacing ? 'Start anyway' : 'Start timed'}
          </Button>
        </>
      )}
    >
      <ul className="flex flex-col gap-2 text-sm text-textMain">
        {place && <li className="flex gap-2"><Layers size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" /> {place}</li>}
        <li className="flex gap-2"><ClipboardList size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" /> {exam.itemCount} items, numbered as your reviewer set them. Pass mark {PASS}%.</li>
        <li className="flex gap-2"><Clock size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" /> {length} when timed.</li>
        {exam.mine && <li className="flex gap-2"><Trophy size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" /> Your best: {exam.mine.best}% · {exam.mine.attempts} {exam.mine.attempts === 1 ? 'try' : 'tries'}</li>}
      </ul>
      <div className="mt-4 flex flex-col gap-2">
        <p className="text-sm font-medium text-textMain" aria-hidden="true">How do you want to take it?</p>
        <SegmentedControl label="How do you want to take it?" value={mode} onChange={setMode} options={MODES} />
        {(parts.length > 0 || left > 0) && mode !== 'battle' && (
          <FormField label="How much of it?">
            <Select value={pick} onChange={(e) => setPick(e.target.value)}>
              {left > 0 && <option value="left">{left > LEFT_AT_ONCE ? `What’s left · the next ${LEFT_AT_ONCE} of ${left} items` : `What’s left · ${left} ${left === 1 ? 'item' : 'items'}`}</option>}
              {!tooLong && <option value="all">All {exam.itemCount} items · {examLength(exam.timeLimitSecs)}</option>}
              {parts.map((p, i) => <option key={p.from} value={i}>{partLabel(p)} · {examLength(p.timeLimitSecs)}</option>)}
            </Select>
          </FormField>
        )}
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
  const navigate = useNavigate();
  const [state, setState] = useState({ data: null, error: '' });
  const [picked, setPicked] = useState(null);
  // ?start=<set id>: Today's link opens that set's Start sheet. Closing it drops the id.
  const [params, setParams] = useSearchParams();
  const startId = params.get('start');
  const setTaking = (exam) => {
    setPicked(exam);
    if (startId) setParams((prev) => { const p = new URLSearchParams(prev); p.delete('start'); p.delete('how'); return p; }, { replace: true });
  };
  const [show, setShow] = useState('all');
  const small = useMediaQuery(PHONE);

  const load = useCallback((fresh = false) => listAssignedBoard({ fresh }).then(
    (data) => setState({ data, error: '' }),
    (err) => setState({ data: null, error: plainError(err) }),
  ), []);
  useEffect(() => { load(); }, [load]);

  // Opens on the subject last picked, else the one furthest behind its share of the
  // board, else the first, if it has something to take. Read once, so an answer
  // syncing in doesn't change the tab under the learner.
  const [start] = useState(() => startSubject(useStore.getState().stats));
  const firstSubject = useCallback((tabs, items) => {
    const toTake = (t) => items.some((e) => subjectOf(e) === t.value && learnerSection(e) === 'todo');
    const lead = tabs.find((t) => t.value === start?.subject);
    return ((lead && (start.picked || toTake(lead)) ? lead : tabs.find(toTake)) || tabs[0])?.value;
  }, [start]);
  const list = useAssignedList(state.data, { filter: SHOWN[show], firstSubject });
  const { items, context: ctx, base, blocks, searching, search, foldable, folds } = list;
  const counts = { all: base.length, todo: base.filter(SHOWN.todo).length, taken: base.filter(isDone).length };
  const saved = useMemo(() => savedSitting(), []);
  const taking = picked || (startId && items.find((e) => e.id === startId && (e.availability ?? 'open') === 'open')) || null;
  // A timed set left unfinished on this device, wherever it sits in the list.
  const unfinished = saved && items.find((e) => e.id === saved.assignedExamId && !['shut', 'upcoming'].includes(learnerSection(e)));

  if (state.error) {
    return <EmptyState title="Couldn’t load the assigned exams" description={state.error} action={<Button variant="secondary" onClick={() => load(true)}>Try again</Button>} />;
  }
  if (!state.data) return <div className="flex flex-col gap-3"><Skeleton className="h-10" /><Skeleton className="h-44" /><Skeleton className="h-44" /></div>;
  if (items.length === 0) {
    return <EmptyState icon={FileText} title="No assigned exams yet" description="When your reviewer posts one, it shows here." action={<Button size="sm" variant="secondary" as={Link} to="/practice">Practise meanwhile</Button>} />;
  }

  const many = items.length > FOLD_ABOVE * 2;
  // One filled button: Resume at the top, or the first card with something to take.
  // One a card was fifteen of them down the page, and none of them stood out.
  const leadKey = unfinished ? null : blocks.find((b) => nextSet(b.exams, ctx.sectionOf))?.key;
  // A phone with a long list: Show sits in the Filter sheet, with the other pickers.
  const phone = small && many;
  const showing = { value: show, onChange: setShow, options: SHOW.map((o) => ({ value: o.value, name: o.label, label: `${o.label} · ${counts[o.value]}` })) };
  const pickLabel = (b) => `${b.kind === WHOLE ? 'Whole subject' : b.name} · ${b.exams.filter(isDone).length} of ${b.exams.length} done`;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">Assigned exams</h2>
      {unfinished && (
        <Card padding="sm" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-textMain">Continue where you left off</p>
            <p className="text-sm text-muted2 break-words">{labelText(setLabel(unfinished.title))} · {saved.summary}</p>
          </div>
          <Button size="sm" onClick={() => navigate('/simulator', { state: RESUME })} className="self-start shrink-0 sm:self-center" aria-label={`Continue: ${unfinished.title}`}>
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> Resume
          </Button>
        </Card>
      )}
      <ListToolbar
        // Another subject or topic starts on All. In the sheet, a topic keeps the Show picked just above it.
        list={{ ...list, setSubject: (v) => { pickSubject(v); list.setSubject(v); setShow('all'); }, setFocus: (v) => { list.setFocus(v); if (!phone) setShow('all'); } }}
        pickLabel={pickLabel} compact={!many} phone={phone} show={phone ? showing : null}
      />
      {start?.weight && !params.get('subject') && list.subject === start.subject && !searching && <p className="text-sm text-muted2">{balanceLine(start)}</p>}
      {/* On a phone Show is in the sheet, so this row is only for a list long enough to fold. */}
      {(!phone || foldable) && (
        <div className="flex flex-wrap items-center justify-between gap-1 sm:gap-2">
          {phone
            ? <p className="text-sm text-muted2 tabular-nums">{list.shown.length} sets{show === 'all' && `, ${counts.taken} taken`}</p>
            : <SegmentedControl label="Show" size="sm" {...showing} tight className="sm:max-w-xs" />}
          {foldable && (
            <Button size="sm" variant="ghost" className="max-sm:px-1.5" onClick={() => folds.setAll(!folds.allOpen)}>
              {folds.allOpen ? 'Fold all' : 'Open all'}
            </Button>
          )}
        </div>
      )}
      {searching && (
        <p className="text-sm text-muted2" aria-live="polite">
          {base.length === 0 ? `No set matches “${search.trim()}”.` : `${base.length} ${base.length === 1 ? 'set matches' : 'sets match'} “${search.trim()}” in every subject.`}
        </p>
      )}
      {blocks.length === 0 ? (
        searching && base.length === 0 ? (
          <EmptyState compact title="Nothing matches" description="Try a topic or section name, or fewer words." action={<Button variant="secondary" size="sm" onClick={() => list.setSearch('')}>Clear search</Button>} />
        ) : (
          <EmptyState
            compact
            title={show === 'todo' ? 'Nothing left to take here' : 'Nothing taken yet'}
            description={show === 'todo' ? 'You’ve taken every open set here.' : 'Sets you take show here with your best score.'}
            action={<Button variant="secondary" size="sm" onClick={() => setShow('all')}>Show all</Button>}
          />
        )
      ) : blocks.map((b) => (
        <LearnerCard
          key={b.key}
          block={b}
          ctx={ctx}
          saved={saved}
          seenAt={state.data?.seenAt}
          onStart={setTaking}
          foldable={foldable}
          primary={b.key === leadKey}
          open={folds.isOpen(b.key)}
          onToggle={() => folds.toggle(b.key)}
          subject={searching && list.tabs.length > 1 && b.kind !== 'section' ? subjectName(b.exams[0]) : null}
        />
      ))}
      {taking && <StartSheet exam={taking} place={placeLine(taking, ctx)} practice={startsAsPractice(taking, ctx.sectionOf(taking))} section={ctx.sectionOf(taking)} how={MODES.some((m) => m.value === params.get('how')) ? params.get('how') : undefined} onClose={() => setTaking(null)} />}
    </div>
  );
}
