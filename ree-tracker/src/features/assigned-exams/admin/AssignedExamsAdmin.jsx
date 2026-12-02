// Admin › Assigned exams: the exams the admin has put together from the bank,
// drafts and published, the builder for a new one or an edit (?exam=new or
// ?exam=<id>, so Back leaves it), one exam's results (?results=<id>) and the
// module-pack import (?import=1, PackImport) and a set's proofread
// (?proof=<id>, ProofreadSet: every item with its key and explanation).
// Learners see only published ones.
//
// The list (2026-12-01): subject tabs (Math, ESAS, EE, Mixed), then one card
// per module (the topic a set is about, in syllabus order) holding its sets,
// each series' test before its practice set; search, type and draft or
// published narrow it. A row shows what it is (its short title inside the
// card, the full one beneath) and how it went; Proofread, Results and Edit
// (and Publish, for a draft) are on it, and More holds the rest: the kind,
// Lock, Unpublish and Delete. A card's own More publishes all its drafts at
// once, or takes all its sets back to draft (a module pack's sets go together).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { toDisplaySubject } from '@ree/shared';
import { Badge, Button, Card, EmptyState, FormField, Input, SectionHeader, SegmentedControl, Select, Skeleton, StatusPill } from '../../../components/ui';
import { BarChart3, ClipboardList, FileUp, ListChecks, Lock, LockOpen, Ellipsis, Pencil, Plus, Trash2 } from '../../../components/ui/icons';
import { EXAM_KINDS, examLength, groupByModule, kindCounts, kindOf, shortTitle, subjectOf, subjectTabs, topicsLine, whenLabel } from '../examMath';
import { plainError } from '../../shared-quizzes/quizFilesApi';
import { deleteAdminExam, listAdminExams, setAdminExamKind, setAdminExamLocked, setAdminExamStatus, setAdminExamsStatus } from '../assignedExamsApi';
import ExamBuilder from './ExamBuilder';
import ExamResults from './ExamResults';
import PackImport from './PackImport';
import ProofreadSet from './ProofreadSet';

const day = (at) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const STATUS_FILTERS = [{ value: 'all', label: 'All' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Drafts' }];

function ExamRow({ exam, moduleName, busy, onEdit, onProof, onResults, onStatus, onLock, onKind, onDelete }) {
  const [more, setMore] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const published = exam.status === 'published';
  const subject = exam.subject === 'Mixed' ? 'Mixed subjects' : toDisplaySubject(exam.subject);
  const moreId = `more-${exam.id}`;
  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="neutral">{kindOf(exam.kind).label}</Badge>
              <StatusPill tone={published ? 'success' : 'neutral'}>{published ? 'Published' : 'Draft'}</StatusPill>
              {exam.locked && <StatusPill tone="amber">Locked</StatusPill>}
              {!exam.locked && exam.availability === 'upcoming' && <StatusPill tone="velocity">Scheduled</StatusPill>}
              {!exam.locked && exam.availability === 'closed' && <StatusPill tone="neutral">Closed</StatusPill>}
            </div>
            <p className="font-semibold text-textMain break-words min-w-0">{shortTitle(exam.title, moduleName)}</p>
            {shortTitle(exam.title, moduleName) !== exam.title && <p className="text-xs text-muted2 break-words min-w-0">{exam.title}</p>}
            <p className="text-sm text-muted2">
              {subject} · {exam.itemCount} items · {examLength(exam.timeLimitSecs)}
              {' · '}{published ? `posted ${day(exam.publishedAt)}` : `saved ${day(exam.updatedAt)}`}
            </p>
            {exam.topics?.length > 1 && <p className="text-sm text-muted2 break-words">{topicsLine(exam.topics)}</p>}
            {(exam.opensAt || exam.closesAt) && (
              <p className="text-sm text-muted2">
                {[exam.opensAt && `Opens ${whenLabel(exam.opensAt)}`, exam.closesAt && `Closes ${whenLabel(exam.closesAt)}`].filter(Boolean).join(' · ')}
              </p>
            )}
            {exam.takers > 0 && (
              <p className="text-sm text-textMain">
                {exam.takers} {exam.takers === 1 ? 'learner' : 'learners'} took it · average {exam.average}% on the first try
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button size="sm" variant="secondary" onClick={() => onProof(exam)} disabled={busy}>
              <ListChecks size={14} strokeWidth={1.75} aria-hidden="true" /> Proofread
            </Button>
            {published && (
              <Button size="sm" variant="secondary" onClick={() => onResults(exam)} disabled={busy}>
                <BarChart3 size={14} strokeWidth={1.75} aria-hidden="true" /> Results
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => onEdit(exam)} disabled={busy}>
              <Pencil size={14} strokeWidth={1.75} aria-hidden="true" /> Edit
            </Button>
            {!published && (
              <Button size="sm" onClick={() => onStatus(exam, 'published')} loading={busy} disabled={busy}>Publish</Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => { setMore((m) => !m); setConfirmDelete(false); }} aria-expanded={more} aria-controls={moreId} aria-label={`More for ${exam.title}`}>
              <Ellipsis size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </div>
        {more && (
          <div id={moreId} className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
            <FormField label="Type" className="w-40">
              <Select value={exam.kind || 'exam'} onChange={(e) => onKind(exam, e.target.value)} disabled={busy}>
                {EXAM_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </Select>
            </FormField>
            {published && (
              <Button size="sm" variant="secondary" onClick={() => onLock(exam, !exam.locked)} disabled={busy}>
                {exam.locked ? <LockOpen size={14} strokeWidth={1.75} aria-hidden="true" /> : <Lock size={14} strokeWidth={1.75} aria-hidden="true" />}
                {exam.locked ? 'Unlock' : 'Lock'}
              </Button>
            )}
            {published && (
              <Button size="sm" variant="secondary" onClick={() => onStatus(exam, 'draft')} disabled={busy}>Unpublish</Button>
            )}
            {confirmDelete ? (
              <>
                <Button size="sm" variant="ghost" tone="danger" onClick={() => onDelete(exam)} loading={busy} disabled={busy}>Delete for good</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)} disabled={busy}>Keep it</Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" tone="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" /> Delete
              </Button>
            )}
          </div>
        )}
    </li>
  );
}

/** One module's card: its sets, and a More that publishes its drafts or takes them all back. */
function ModuleCard({ group, busy, onAll, children }) {
  const [more, setMore] = useState(false);
  const drafts = group.exams.filter((e) => e.status !== 'published');
  const live = group.exams.filter((e) => e.status === 'published');
  const headingId = `module-${group.key.replace(/[^a-z0-9]+/gi, '-')}`;
  return (
    <section aria-labelledby={headingId}>
      <Card padding="sm" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h3 id={headingId} className="text-base font-semibold text-textMain">{group.name}</h3>
          <div className="flex items-center gap-1">
            <p className="text-sm text-muted2">{group.exams.length} {group.exams.length === 1 ? 'set' : 'sets'}</p>
            {group.exams.length > 1 && (
              <Button size="sm" variant="ghost" onClick={() => setMore((m) => !m)} aria-expanded={more} aria-label={`More for ${group.name}`}>
                <Ellipsis size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
        {more && (
          <div className="flex flex-wrap gap-2 border-b border-border pb-3">
            {drafts.length > 0 && (
              <Button size="sm" onClick={() => onAll(drafts, 'published')} loading={busy} disabled={busy}>Publish {drafts.length} {drafts.length === 1 ? 'draft' : 'drafts'}</Button>
            )}
            {live.length > 0 && (
              <Button size="sm" variant="secondary" onClick={() => onAll(live, 'draft')} disabled={busy}>Unpublish all {live.length}</Button>
            )}
          </div>
        )}
        {children}
      </Card>
    </section>
  );
}

export default function AssignedExamsAdmin() {
  const [params, setParams] = useSearchParams();
  const editing = params.get('exam');
  const viewing = params.get('results');
  const importing = params.get('import');
  const proofing = params.get('proof');
  const [state, setState] = useState({ items: null, error: '' });
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [status, setStatus] = useState('all');
  const [subject, setSubject] = useState(null);

  const load = useCallback(() => listAdminExams().then(
    (items) => setState({ items, error: '' }),
    (err) => setState({ items: null, error: plainError(err) }),
  ), []);
  useEffect(() => { if (!editing && !viewing && !importing && !proofing) load(); }, [editing, viewing, importing, proofing, load]);

  const show = (key, id) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    next.delete('exam');
    next.delete('results');
    next.delete('import');
    next.delete('proof');
    if (id) next.set(key, id);
    return next;
  });
  const open = (id) => show('exam', id);

  const patch = (exam, saved) => setState((s) => ({ ...s, items: s.items.map((e) => (e.id === exam.id ? { ...e, ...saved } : e)) }));
  const act = async (exam, fn) => {
    setBusyId(exam.id);
    try {
      await fn();
    } catch (err) {
      toast.error(plainError(err));
    }
    setBusyId(null);
  };

  const onStatus = (exam, next) => act(exam, async () => {
    patch(exam, await setAdminExamStatus(exam.id, next));
    toast.success(next === 'published' ? 'Published for every learner.' : 'Back to draft. Learners no longer see it.');
  });
  const onLock = (exam, locked) => act(exam, async () => {
    patch(exam, { ...(await setAdminExamLocked(exam.id, locked)), availability: locked ? 'locked' : undefined });
    toast.success(locked ? 'Locked. Learners see it but can’t start it.' : 'Unlocked.');
    if (!locked) load();
  });
  const onKind = (exam, next) => act(exam, async () => {
    patch(exam, await setAdminExamKind(exam.id, next));
    toast.success(`Moved to ${kindOf(next).plural}.`);
  });
  // A module's sets in one go: one request (learners hear once), one toast.
  const [bulkKey, setBulkKey] = useState(null);
  const onAll = async (group, exams, next) => {
    setBulkKey(group.key);
    try {
      const saved = await setAdminExamsStatus(exams.map((e) => e.id), next);
      const byId = new Map(saved.map((e) => [e.id, e]));
      setState((s) => ({ ...s, items: s.items.map((e) => (byId.has(e.id) ? { ...e, ...byId.get(e.id) } : e)) }));
      const sets = saved.length === 1 ? '1 set' : `${saved.length} sets`;
      toast.success(next === 'published' ? `Published ${sets} for every learner.` : `${sets} back to draft. Learners no longer see ${saved.length === 1 ? 'it' : 'them'}.`);
    } catch (err) {
      toast.error(plainError(err));
    }
    setBulkKey(null);
  };
  const onDelete = (exam) => act(exam, async () => {
    await deleteAdminExam(exam.id);
    setState((s) => ({ ...s, items: s.items.filter((e) => e.id !== exam.id) }));
    toast.success('Exam deleted. Past sittings keep their results.');
  });

  const items = state.items;
  const tabs = useMemo(() => subjectTabs(items), [items]);
  const active = tabs.some((t) => t.value === subject) ? subject : tabs[0]?.value;
  const inSubject = useMemo(() => (items || []).filter((e) => subjectOf(e) === active), [items, active]);
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return inSubject.filter((e) => (kind === 'all' || kindOf(e.kind).value === kind)
      && (status === 'all' || e.status === status)
      && (!words || e.title.toLowerCase().includes(words)));
  }, [inSubject, search, kind, status]);
  const groups = groupByModule(shown);
  const counts = kindCounts(inSubject);

  if (importing) return <PackImport onDone={() => show('import', null)} onProof={(id) => show('proof', id)} />;
  if (proofing) return <ProofreadSet key={proofing} examId={proofing} onBack={() => show('proof', null)} onResults={(id) => show('results', id)} />;
  if (viewing) return <ExamResults key={viewing} examId={viewing} onBack={() => show('results', null)} />;
  if (editing) return <ExamBuilder key={editing} examId={editing === 'new' ? null : editing} onDone={() => open(null)} />;

  const newButton = (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => show('import', '1')}>
        <FileUp size={16} strokeWidth={1.75} aria-hidden="true" /> Import pack
      </Button>
      <Button onClick={() => open('new')}>
        <Plus size={16} strokeWidth={2} aria-hidden="true" /> New exam
      </Button>
    </div>
  );
  const filtering = search.trim() || kind !== 'all' || status !== 'all';
  const clear = () => { setSearch(''); setKind('all'); setStatus('all'); };

  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title="Assigned exams"
        description="Put an exam, quiz, problem set or practice set together from the question bank. Once published, every learner finds it in Exams › Assigned and can take it alone or as a battle."
        actions={items?.length ? newButton : null}
      />
      {state.error ? (
        <EmptyState title="Couldn’t load the exams" description={state.error} action={<Button variant="secondary" onClick={load}>Try again</Button>} />
      ) : !items ? (
        <div className="flex flex-col gap-3"><Skeleton className="h-12" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No exams yet" description="Pick questions from the bank, set the time, and publish it for your learners." action={newButton} />
      ) : (
        <>
          {tabs.length > 1 && (
            <SegmentedControl
              label="Subject"
              value={active}
              onChange={(v) => { setSubject(v); setKind('all'); }}
              options={tabs.map((t) => ({ value: t.value, label: `${t.label} · ${t.count}` }))}
              className="sm:max-w-md"
            />
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_auto] sm:items-end" role="search" aria-label="Find an exam">
            <FormField label="Search">
              <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Title" />
            </FormField>
            <FormField label="Type">
              <Select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="all">All types · {inSubject.length}</option>
                {counts.map((k) => <option key={k.value} value={k.value}>{k.plural} · {k.count}</option>)}
              </Select>
            </FormField>
            <SegmentedControl label="Show" size="sm" value={status} onChange={setStatus} options={STATUS_FILTERS} />
          </div>

          {groups.length === 0 ? (
            <EmptyState
              compact
              title="No exams match"
              description="Try another type or fewer words."
              action={filtering && <Button variant="secondary" size="sm" onClick={clear}>Clear filters</Button>}
            />
          ) : groups.map((g) => (
            <ModuleCard key={g.key} group={g} busy={bulkKey === g.key} onAll={(exams, next) => onAll(g, exams, next)}>
              <ul className="flex flex-col divide-y divide-border">
                {g.exams.map((exam) => (
                  <ExamRow
                    key={exam.id}
                    exam={exam}
                    moduleName={g.key === 'mixed' ? null : g.name}
                    busy={busyId === exam.id}
                    onEdit={(e) => open(e.id)}
                    onProof={(e) => show('proof', e.id)}
                    onResults={(e) => show('results', e.id)}
                    onStatus={onStatus}
                    onLock={onLock}
                    onKind={onKind}
                    onDelete={onDelete}
                  />
                ))}
              </ul>
            </ModuleCard>
          ))}
        </>
      )}
    </div>
  );
}
