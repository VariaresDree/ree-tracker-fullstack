// Admin › Assigned exams › New exam (or Edit): pick questions from the bank,
// name the exam, set its time, save it as a draft or publish it for every
// learner. Two panes side by side on wide screens; on a phone one at a time,
// switched by "Bank" / "Your exam". Learners get the questions in the order
// numbered here (move one up or down, or type its number), each with their
// own order of choices. A save that can't go says why under the field; Back
// asks first while there are changes not saved.
//
// Where it sits (2026-12-11): its Section (Preboard, Test or Evaluation, …;
// the section's mode says whether learners start it timed) and its syllabus
// Topic, or the whole subject. A new set can leave both to the server: the
// section from its title, the topic from the one 70% of its items share.
import { useEffect, useId, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { normalizeSubject, toDisplaySubject } from '@ree/shared';
import { useStore } from '../../../store/useStore';
import {
  Badge, Button, Card, EmptyState, FormField, Input, SectionHeader, SegmentedControl, Select, Skeleton,
  StatusPill, StickyToolbar, Textarea,
} from '../../../components/ui';
import { Check, ChevronDown, ChevronLeft, ChevronUp, Shuffle, Trash2 } from '../../../components/ui/icons';
import LatexRenderer from '../../../components/LatexRenderer';
import ExplanationBody from '../../quiz/ExplanationBody';
import { fetchPaginatedQuestions, fetchVaultQuestions } from '../../../services/dbQueries';
import { difficultyOf, difficultyTone } from '../../library/difficulty';
import { plainError } from '../../shared-quizzes/quizFilesApi';
import { getAdminExam, getExamContext, saveAdminExam } from '../assignedExamsApi';
import { fromLocalInput, MAX_ITEMS, MAX_MINUTES, MIN_ITEMS, paceMinutes, subjectMix, toLocalInput } from '../examMath';
import { topicChoices } from '../organize';

const PAGE = 30;
const EMPTY_FORM = { title: '', description: '', minutes: '', opensAt: '', closesAt: '' };
/** What a save would send, as one string: Back compares it with the last one loaded or saved. */
const editSignature = (form, picked, place) => JSON.stringify([form, picked.map((q) => q.id), place]);
// Left to the server (a new set): the section from the title, the topic from the items.
const AUTO = 'auto';
const NEW_PLACE = { sectionId: AUTO, topicId: AUTO };
/** The picked questions' one subject, or Mixed (its Topic field then lists every subject's). */
const subjectOfPicked = (picked) => {
  const subjects = new Set(picked.map((q) => normalizeSubject(q.subject)));
  return subjects.size === 1 ? [...subjects][0] : 'Mixed';
};

const RANDOM_SIZES = [10, 25, 50, 100];
const letter = (i) => String.fromCharCode(65 + i);

function Choices({ q }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Button size="sm" variant="ghost" className="self-start -ml-2" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide choices' : 'Show choices'}
      </Button>
      {open && (
      <div id={id} className="text-sm">
      <ol className="flex flex-col gap-1.5">
        {(q.options || []).map((option, i) => {
          const isKey = option === q.answer;
          return (
            <li key={`${i}-${option}`} className="flex gap-2 items-start min-w-0">
              <span className="font-mono text-xs text-muted2 pt-0.5">{letter(i)}</span>
              <div className="min-w-0 flex-1 math-scroll-mobile"><LatexRenderer content={option} /></div>
              {isKey && <StatusPill dot={false} tone="success"><Check size={12} strokeWidth={2.5} aria-hidden="true" /> Key</StatusPill>}
            </li>
          );
        })}
      </ol>
      {q.fixedExplanation && <div className="mt-3 text-muted2"><ExplanationBody text={q.fixedExplanation} /></div>}
      </div>
      )}
    </div>
  );
}

function QuestionMeta({ q }) {
  const diff = difficultyOf(q);
  return (
    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
      <Badge tone="signal">{toDisplaySubject(normalizeSubject(q.subject))}</Badge>
      <span className="text-xs font-bold text-textMain truncate max-w-full">{q.subtopic || 'Uncategorized'}</span>
      <StatusPill dot={false} tone={difficultyTone(diff)}>{diff.toLowerCase()}</StatusPill>
      {q.isFlagged && <StatusPill tone="danger">Reported</StatusPill>}
    </div>
  );
}

function BankRow({ q, picked, full, onToggle }) {
  return (
    <li>
      <Card variant="inset" padding="sm" className="flex gap-3 items-start">
        <label className="flex items-start pt-0.5 pointer-coarse:min-h-11 cursor-pointer">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
            checked={picked}
            disabled={!picked && full}
            onChange={() => onToggle(q)}
            aria-label={`Pick: ${String(q.text || '').slice(0, 60)}`}
          />
        </label>
        <div className="min-w-0 flex-1 flex flex-col gap-2">
          <QuestionMeta q={q} />
          <div className="text-sm text-textMain leading-relaxed math-scroll-mobile min-w-0 break-words"><LatexRenderer content={q.text} /></div>
          <Choices q={q} />
        </div>
      </Card>
    </li>
  );
}

/** The question's number, typed: it moves there on Enter or when the box loses focus. */
function PlaceBox({ index, count, onMoveTo }) {
  const [draft, setDraft] = useState(String(index + 1));
  const commit = () => {
    const to = Number(draft);
    if (Number.isInteger(to) && to >= 1 && to <= count && to !== index + 1) onMoveTo(index, to - 1);
    else setDraft(String(index + 1));
  };
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={1}
      max={count}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      aria-label={`Number of question ${index + 1}`}
      className="w-16 text-center tabular-nums"
    />
  );
}

function PickedRow({ q, index, last, count, onRemove, onMove, onMoveTo }) {
  return (
    <li>
      <Card variant="inset" padding="sm" className="flex gap-3 items-start">
        <PlaceBox key={`${q.id}-${index}`} index={index} count={count} onMoveTo={onMoveTo} />
        <div className="min-w-0 flex-1 flex flex-col gap-1.5">
          <QuestionMeta q={q} />
          <div className="text-sm text-textMain leading-relaxed line-clamp-3 min-w-0 break-words"><LatexRenderer content={q.text} /></div>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-0.5 sm:flex-row">
          <Button size="sm" variant="ghost" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label={`Move question ${index + 1} up`}>
            <ChevronUp size={14} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onMove(index, 1)} disabled={last} aria-label={`Move question ${index + 1} down`}>
            <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          <Button size="sm" variant="ghost" tone="danger" onClick={() => onRemove(q)} aria-label={`Remove question ${index + 1}`}>
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      </Card>
    </li>
  );
}

/** The bank, filtered by subject, topic and words, a page at a time. */
function useBank(subject, topic, search) {
  const [state, setState] = useState({ key: null, items: [], next: null, more: false, error: '' });
  const [loadingMore, setLoadingMore] = useState(false);
  const key = `${subject}|${topic}|${search}`;
  useEffect(() => {
    let live = true;
    fetchPaginatedQuestions(null, subject, topic, PAGE, 'recent', search).then(
      ({ items, nextOffset }) => { if (live) setState({ key, items, next: nextOffset, more: items.length === PAGE, error: '' }); },
      (err) => { if (live) setState({ key, items: [], next: null, more: false, error: plainError(err) }); },
    );
    return () => { live = false; };
  }, [key, subject, topic, search]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const { items, nextOffset } = await fetchPaginatedQuestions(state.next, subject, topic, PAGE, 'recent', search);
      setState((s) => ({ ...s, items: [...s.items, ...items], next: nextOffset, more: items.length === PAGE }));
    } catch (err) {
      toast.error(plainError(err));
    }
    setLoadingMore(false);
  };
  return { ...state, loading: state.key !== key, loadingMore, loadMore };
}

export default function ExamBuilder({ examId = null, onDone }) {
  const dynamicTOS = useStore((s) => s.dynamicTOS) || {};
  const [loading, setLoading] = useState(!!examId);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [picked, setPicked] = useState([]);
  const [status, setStatus] = useState('draft');
  const [place, setPlace] = useState(NEW_PLACE);
  const [context, setContext] = useState({ sections: [], syllabus: [] });
  const [missing, setMissing] = useState(0);
  const [takers, setTakers] = useState(0);
  const [saving, setSaving] = useState(null);
  const [view, setView] = useState('bank');
  const [tried, setTried] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // What was last loaded or saved, to tell whether Back would lose anything.
  const [baseline, setBaseline] = useState(() => editSignature(EMPTY_FORM, [], NEW_PLACE));

  const [subject, setSubject] = useState('All');
  const [topic, setTopic] = useState('All');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchDraft.trim()), 350);
    return () => clearTimeout(t);
  }, [searchDraft]);
  const bank = useBank(subject, topic, search);

  useEffect(() => {
    if (!examId) return undefined;
    let live = true;
    getAdminExam(examId).then(
      (item) => {
        if (!live) return;
        const loaded = {
          title: item.title,
          description: item.description || '',
          minutes: String(Math.round(item.timeLimitSecs / 60)),
          opensAt: toLocalInput(item.opensAt),
          closesAt: toLocalInput(item.closesAt),
        };
        setForm(loaded);
        setPicked(item.questions || []);
        const placed = { sectionId: item.sectionId || '', topicId: item.topicId || '' };
        setBaseline(editSignature(loaded, item.questions || [], placed));
        setStatus(item.status);
        setPlace(placed);
        setMissing(item.missing || 0);
        setTakers(item.takers || 0);
        setLoading(false);
      },
      (err) => { if (live) { setLoadError(plainError(err)); setLoading(false); } },
    );
    return () => { live = false; };
  }, [examId]);

  // The sections and the syllabus, for the Section and Topic fields.
  useEffect(() => {
    let live = true;
    getExamContext().then((ctx) => { if (live) setContext({ sections: ctx.sections || [], syllabus: ctx.syllabus || [] }); }, () => {});
    return () => { live = false; };
  }, []);

  const pickedIds = useMemo(() => new Set(picked.map((q) => q.id)), [picked]);
  const full = picked.length >= MAX_ITEMS;
  const autoMinutes = paceMinutes(picked);
  const minutes = form.minutes === '' ? autoMinutes : Number(form.minutes);

  const toggle = (q) => setPicked((prev) => (
    prev.some((p) => p.id === q.id) ? prev.filter((p) => p.id !== q.id) : (prev.length >= MAX_ITEMS ? prev : [...prev, q])
  ));

  // Straight to a number: the others close up around it.
  const moveTo = (from, to) => setPicked((prev) => {
    const next = [...prev];
    const [q] = next.splice(from, 1);
    next.splice(to, 0, q);
    return next;
  });

  // Swap with the neighbour above (-1) or below (+1): the numbers learners see.
  const move = (index, by) => setPicked((prev) => {
    const to = index + by;
    if (to < 0 || to >= prev.length) return prev;
    const next = [...prev];
    [next[index], next[to]] = [next[to], next[index]];
    return next;
  });

  const [addingRandom, setAddingRandom] = useState(false);
  const [randomSize, setRandomSize] = useState(RANDOM_SIZES[0]);
  const addRandom = async () => {
    setAddingRandom(true);
    try {
      const pool = await fetchVaultQuestions(subject, topic, randomSize * 3, 'random');
      const fresh = (pool || []).filter((q) => !pickedIds.has(q.id)).slice(0, Math.min(randomSize, MAX_ITEMS - picked.length));
      if (fresh.length === 0) toast('Every question here is already in the exam.');
      else {
        setPicked((prev) => [...prev, ...fresh]);
        toast.success(`Added ${fresh.length} at random.`);
      }
    } catch (err) {
      toast.error(plainError(err));
    }
    setAddingRandom(false);
  };

  const dirty = editSignature(form, picked, place) !== baseline;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const back = () => (dirty && !saving ? setLeaving(true) : onDone(null));

  const pickedSubject = subjectOfPicked(picked);
  const chosenSection = context.sections.find((x) => x.id === place.sectionId);
  const sectionHint = place.sectionId === AUTO ? 'Read off the title: Preboard, Topic Check, Practice Problems, …'
    : chosenSection ? (chosenSection.mode === 'practice' ? 'Learners start it as untimed practice.' : 'Learners start it timed.') : undefined;
  const titleError = !form.title.trim() ? 'Give the exam a title.' : undefined;
  const timeError = !(minutes >= 1 && minutes <= MAX_MINUTES) ? `Set a time between 1 and ${MAX_MINUTES} minutes (24 hours).` : undefined;
  const closeError = form.opensAt && form.closesAt && new Date(form.closesAt) <= new Date(form.opensAt) ? 'It has to close after it opens.' : undefined;
  const itemsError = picked.length < MIN_ITEMS ? 'Pick at least one question.' : undefined;
  const problem = !form.title.trim() ? 'Give the exam a title.'
    : picked.length < MIN_ITEMS ? 'Pick at least one question.'
      : !(minutes >= 1 && minutes <= MAX_MINUTES) ? `Set a time between 1 and ${MAX_MINUTES} minutes (24 hours).`
        : form.opensAt && form.closesAt && new Date(form.closesAt) <= new Date(form.opensAt) ? 'It has to close after it opens.'
          : null;

  const save = async (nextStatus) => {
    if (problem) { setTried(true); toast.error(problem); return; }
    setSaving(nextStatus);
    try {
      const saved = await saveAdminExam(examId, {
        title: form.title.trim(),
        description: form.description.trim() || null,
        questionIds: picked.map((q) => q.id),
        timeLimitSecs: Math.round(minutes * 60),
        status: nextStatus,
        ...(place.sectionId !== AUTO ? { sectionId: place.sectionId || null } : {}),
        ...(place.topicId !== AUTO ? { topicId: place.topicId || null } : {}),
        opensAt: fromLocalInput(form.opensAt),
        closesAt: fromLocalInput(form.closesAt),
      });
      toast.success(nextStatus === 'published' ? (status === 'published' ? 'Changes saved.' : 'Published for every learner.') : 'Draft saved.');
      setBaseline(editSignature(form, picked, place));
      onDone(saved);
    } catch (err) {
      toast.error(plainError(err));
      setSaving(null);
    }
  };

  if (loading) return <div className="flex flex-col gap-3"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-64" /></div>;
  if (loadError) {
    return (
      <EmptyState
        title="Couldn’t open that exam"
        description={loadError}
        action={<Button variant="secondary" onClick={() => onDone(null)}>Back to assigned exams</Button>}
      />
    );
  }

  const subjects = Object.keys(dynamicTOS);
  const topics = subject !== 'All' ? (dynamicTOS[subject] || []) : [];
  const published = status === 'published';

  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={examId ? 'Edit exam' : 'New exam'}
        description="Pick questions from the bank. Learners get them in the order numbered under Your exam (move one up or down to change it), each with their own order of choices; answers and explanations show after they submit."
        actions={(
          <Button variant="ghost" size="sm" onClick={back}>
            <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" /> All assigned exams
          </Button>
        )}
      />
      {leaving && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-[var(--radius-default)] border border-border bg-surface2/60 p-3 text-sm text-textMain">
          <span className="min-w-0 flex-1">You have changes not saved. Leave anyway?</span>
          <Button size="sm" variant="ghost" tone="danger" onClick={() => onDone(null)}>Leave without saving</Button>
          <Button size="sm" variant="secondary" onClick={() => setLeaving(false)}>Keep editing</Button>
        </div>
      )}

      <StickyToolbar role="region" aria-label="Save this exam">
        <span className="text-sm text-textMain tabular-nums" aria-live="polite">
          {picked.length} picked · up to {MAX_ITEMS}
        </span>
        <div className="flex flex-wrap gap-2">
          {!published && (
            <Button size="sm" variant="secondary" onClick={() => save('draft')} loading={saving === 'draft'} disabled={!!saving}>Save draft</Button>
          )}
          <Button size="sm" onClick={() => save('published')} loading={saving === 'published'} disabled={!!saving}>
            {published ? 'Save changes' : 'Publish'}
          </Button>
        </div>
      </StickyToolbar>

      {takers > 0 && (
        <p className="text-sm text-textMain">
          <StatusPill tone="amber">{takers} took it</StatusPill>{' '}
          Changes apply to new sittings. The results so far stay as they were taken.
        </p>
      )}

      {missing > 0 && (
        <p role="status" className="text-sm text-textMain">
          <StatusPill tone="amber">{missing} removed from the bank</StatusPill>{' '}
          {missing === 1 ? 'A question was' : `${missing} questions were`} deleted from the bank after you picked {missing === 1 ? 'it' : 'them'}. Saving leaves {missing === 1 ? 'it' : 'them'} out.
        </p>
      )}

      <div className="lg:hidden">
        <SegmentedControl
          label="Show"
          fullWidth
          value={view}
          onChange={setView}
          options={[{ value: 'bank', label: 'Bank' }, { value: 'exam', label: `Your exam · ${picked.length}` }]}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        <div className={view === 'bank' ? 'min-w-0' : 'min-w-0 max-lg:hidden'}>
          <section aria-labelledby="exam-bank" className="flex flex-col gap-3 min-w-0">
            <h3 id="exam-bank" className="text-eyebrow text-muted2">Question bank</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Subject">
                <Select value={subject} onChange={(e) => { setSubject(e.target.value); setTopic('All'); }}>
                  <option value="All">All subjects</option>
                  {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
              </FormField>
              <FormField label="Topic">
                <Select value={topic} onChange={(e) => setTopic(e.target.value)} disabled={subject === 'All'}>
                  <option value="All">All topics</option>
                  {topics.map((t) => <option key={t} value={t}>{t}</option>)}
                </Select>
              </FormField>
            </div>
            <FormField label="Search" hint="Words in the question, or its id.">
              <Input type="search" value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder="e.g. synchronous motor" />
            </FormField>
            <div className="flex flex-wrap items-end gap-2">
              <FormField label="At random" className="w-28">
                <Select value={randomSize} onChange={(e) => setRandomSize(Number(e.target.value))}>
                  {RANDOM_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </FormField>
              <Button variant="secondary" onClick={addRandom} loading={addingRandom} disabled={addingRandom || full}>
                <Shuffle size={14} strokeWidth={1.75} aria-hidden="true" /> Add {randomSize} at random
              </Button>
            </div>

            {bank.loading ? (
              <div className="flex flex-col gap-2"><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
            ) : bank.error ? (
              <EmptyState compact title="Couldn’t load the bank" description={bank.error} />
            ) : bank.items.length === 0 ? (
              <EmptyState compact title="No questions match" description="Try another subject or topic, or fewer words." />
            ) : (
              <>
                <ul className="flex flex-col gap-2">
                  {bank.items.map((q) => <BankRow key={q.id} q={q} picked={pickedIds.has(q.id)} full={full} onToggle={toggle} />)}
                </ul>
                {bank.more && (
                  <Button variant="secondary" size="sm" className="self-center" onClick={bank.loadMore} loading={bank.loadingMore} disabled={bank.loadingMore}>
                    Load more
                  </Button>
                )}
              </>
            )}
          </section>
        </div>

        <div className={view === 'exam' ? 'min-w-0' : 'min-w-0 max-lg:hidden'}>
          <section aria-labelledby="exam-own" className="flex flex-col gap-3 min-w-0">
            <h3 id="exam-own" className="text-eyebrow text-muted2">Your exam</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Section" hint={sectionHint}>
                <Select value={place.sectionId} onChange={(e) => setPlace((p) => ({ ...p, sectionId: e.target.value }))}>
                  {!examId && <option value={AUTO}>From the title</option>}
                  {examId && !place.sectionId && <option value="">No section</option>}
                  {context.sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </Select>
              </FormField>
              <FormField label="Syllabus topic" hint={place.topicId === AUTO ? 'The one most of its items are in, or the whole subject.' : undefined}>
                <Select value={place.topicId} onChange={(e) => setPlace((p) => ({ ...p, topicId: e.target.value }))}>
                  {!examId && <option value={AUTO}>From the questions</option>}
                  {topicChoices(pickedSubject, context.syllabus).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  {place.topicId && place.topicId !== AUTO && !context.syllabus.some((t) => t.id === place.topicId) && <option value={place.topicId}>Its current topic</option>}
                </Select>
              </FormField>
            </div>
            <FormField label="Title" required error={tried ? titleError : undefined}>
              <Input value={form.title} maxLength={120} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            </FormField>
            <FormField label="Note for learners" hint="Optional. What it covers, or when to take it.">
              <Textarea rows={2} value={form.description} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </FormField>
            <FormField label="Time (minutes)" hint={`The board’s pace for these questions is ${autoMinutes} min.`} error={tried ? timeError : undefined}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_MINUTES}
                className="max-w-32"
                value={form.minutes === '' ? String(autoMinutes) : form.minutes}
                onChange={(e) => setForm((f) => ({ ...f, minutes: e.target.value }))}
              />
            </FormField>
            <fieldset className="flex flex-col gap-2 min-w-0">
              <legend className="text-label mb-1">When learners can take it</legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Opens">
                  <Input type="datetime-local" value={form.opensAt} onChange={(e) => setForm((f) => ({ ...f, opensAt: e.target.value }))} />
                </FormField>
                <FormField label="Closes" error={tried ? closeError : undefined}>
                  <Input type="datetime-local" value={form.closesAt} min={form.opensAt || undefined} onChange={(e) => setForm((f) => ({ ...f, closesAt: e.target.value }))} />
                </FormField>
              </div>
              <p className="text-xs text-muted2">Leave either empty for no limit. Learners see it before it opens and after it closes, but can only start it in between; a sitting started before it closes still counts. Lock it from the list to stop it at any time.</p>
            </fieldset>
            {picked.length > 0 && <p className="text-sm text-muted2">{subjectMix(picked)}</p>}
            {tried && itemsError && <p role="alert" className="text-sm text-[var(--accent-danger)]">{itemsError}</p>}
            {picked.length === 0 ? (
              <EmptyState compact title="No questions yet" description="Tick questions in the bank, or add some at random." />
            ) : (
              <ol className="flex flex-col gap-2">
                {picked.map((q, i) => <PickedRow key={q.id} q={q} index={i} count={picked.length} last={i === picked.length - 1} onRemove={toggle} onMove={move} onMoveTo={moveTo} />)}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
