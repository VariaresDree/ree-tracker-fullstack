// Admin › Assigned exams: the sets the admin has put together from the bank,
// drafts and published, the builder for a new one or an edit (?exam=new or
// ?exam=<id>, so Back leaves it), one set's results (?results=<id>), the
// module-pack import (?import=1, PackImport), a set's proofread (?proof=<id>,
// ProofreadSet: every item with its key and explanation) and the sections
// (?sections=1, SectionsManager). Learners see only published sets.
//
// The list (2026-12-11) is the learners' list with the admin's tools: subject
// tabs, By topic (a Whole subject card, then every syllabus topic in order,
// each holding its sets under their sections) or By section (each section's
// sets under their topics). Topics with no set yet are named in one line at
// the end, so gaps in the syllabus show. Search, the topic or section picker
// and draft or published narrow it.
//
// A row shows what a set is and how it went; Proofread, Results and Edit (and
// Publish, for a draft) are on it, and More holds the rest: its section and
// topic, Lock, Unpublish and Delete. A card's own More publishes its drafts
// at once, takes its sets back to draft, or opens Arrange (ArrangeList):
// sets moved up or down inside their group, or ticked and moved to another
// section or topic.
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, EmptyState, SectionHeader, SegmentedControl, Skeleton, StatusPill } from '../../../components/ui';
import { ClipboardList, Ellipsis, FileUp, Layers, Plus } from '../../../components/ui/icons';
import { shortTitle } from '../examMath';
import { emptyTopics, subjectName, WHOLE } from '../organize';
import { useAssignedList } from '../useAssignedList';
import GroupCard, { SetGroups } from '../GroupCard';
import ListToolbar from '../ListToolbar';
import { plainError } from '../../shared-quizzes/quizFilesApi';
import { arrangeAdminExams, deleteAdminExam, listAdminExams, setAdminExamLocked, setAdminExamStatus, setAdminExamsStatus } from '../assignedExamsApi';
import AdminSetRow from './AdminSetRow';
import ArrangeList from './ArrangeList';
import ExamBuilder from './ExamBuilder';
import ExamResults from './ExamResults';
import PackImport from './PackImport';
import ProofreadSet from './ProofreadSet';
import SectionsManager from './SectionsManager';

const STATUS_FILTERS = [{ value: 'all', label: 'All' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Drafts' }];
const STATUS = { all: () => true, published: (e) => e.status === 'published', draft: (e) => e.status !== 'published' };

/**
 * One card's frame: its counts, and a More that publishes its drafts, takes
 * them all back, or opens Arrange. Folded (a long list), one line names its sets.
 */
function AdminCard({ block, busy, arranging, onAll, onArrange, foldable, open, onToggle, subject, children }) {
  const [more, setMore] = useState(false);
  const drafts = block.exams.filter((e) => e.status !== 'published');
  const live = block.exams.filter((e) => e.status === 'published');
  const names = block.exams.map((e) => shortTitle(e.title, block.kind === 'topic' ? block.name : null));
  return (
    <GroupCard
      block={block}
      subject={subject}
      foldable={foldable && !arranging}
      open={open || arranging}
      onToggle={onToggle}
      meta={(
        <div className="flex items-center gap-1">
          {drafts.length > 0 && <StatusPill tone="neutral">{drafts.length} {drafts.length === 1 ? 'draft' : 'drafts'}</StatusPill>}
          <p className="text-sm text-muted2">{block.exams.length} {block.exams.length === 1 ? 'set' : 'sets'}</p>
          {!arranging && (
            <Button size="sm" variant="ghost" onClick={() => setMore((m) => !m)} aria-expanded={more} aria-label={`More for ${block.name}`}>
              <Ellipsis size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
      above={more && !arranging && (
        <div className="flex flex-wrap gap-2 border-y border-border py-3">
          {drafts.length > 0 && (
            <Button size="sm" onClick={() => onAll(drafts, 'published')} loading={busy} disabled={busy}>Publish {drafts.length} {drafts.length === 1 ? 'draft' : 'drafts'}</Button>
          )}
          {live.length > 1 && (
            <Button size="sm" variant="secondary" onClick={() => onAll(live, 'draft')} disabled={busy}>Unpublish all {live.length}</Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => { setMore(false); onArrange(); }} disabled={busy}>
            <Layers size={14} strokeWidth={1.75} aria-hidden="true" /> Arrange
          </Button>
        </div>
      )}
      folded={<p className="text-sm text-muted2 break-words line-clamp-2">{names.join(' · ')}</p>}
    >
      {children}
    </GroupCard>
  );
}

export default function AssignedExamsAdmin() {
  const [params, setParams] = useSearchParams();
  const editing = params.get('exam');
  const viewing = params.get('results');
  const importing = params.get('import');
  const proofing = params.get('proof');
  const sectioning = params.get('sections');
  const [state, setState] = useState({ data: null, error: '' });
  const [busyId, setBusyId] = useState(null);
  const [status, setStatus] = useState('all');
  const [arrangeKey, setArrangeKey] = useState(null);
  const elsewhere = editing || viewing || importing || proofing || sectioning;

  const load = useCallback(() => listAdminExams().then(
    (data) => setState({ data, error: '' }),
    (err) => setState({ data: null, error: plainError(err) }),
  ), []);
  useEffect(() => { if (!elsewhere) load(); }, [elsewhere, load]);

  const list = useAssignedList(state.data, { filter: STATUS[status] });
  const { items, context: ctx, subject, view, focus, searching, search, shown, blocks, foldable, folds } = list;

  const show = (key, id) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    for (const k of ['exam', 'results', 'import', 'proof', 'sections']) next.delete(k);
    if (id) next.set(key, id);
    return next;
  });
  const open = (id) => show('exam', id);

  const merge = (saved) => {
    const byId = new Map(saved.map((e) => [e.id, e]));
    setState((s) => ({ ...s, data: { ...s.data, items: s.data.items.map((e) => (byId.has(e.id) ? { ...e, ...byId.get(e.id) } : e)) } }));
  };
  const act = async (key, fn) => {
    setBusyId(key);
    try {
      await fn();
    } catch (err) {
      toast.error(plainError(err));
    }
    setBusyId(null);
  };

  const onStatus = (exam, next) => act(exam.id, async () => {
    merge([{ ...(await setAdminExamStatus(exam.id, next)), id: exam.id }]);
    toast.success(next === 'published' ? 'Published for every learner.' : 'Back to draft. Learners no longer see it.');
  });
  const onLock = (exam, locked) => act(exam.id, async () => {
    merge([{ ...(await setAdminExamLocked(exam.id, locked)), id: exam.id, availability: locked ? 'locked' : undefined }]);
    toast.success(locked ? 'Locked. Learners see it but can’t start it.' : 'Unlocked.');
    if (!locked) load();
  });
  // A set's section or topic from its More: moved, keeping its place.
  const onPlace = (exam, change) => act(exam.id, async () => {
    merge(await arrangeAdminExams({ ids: [exam.id], ...change, keepOrder: true }));
    const where = 'sectionId' in change
      ? ctx.sections.find((s) => s.id === change.sectionId)?.name || 'no section'
      : change.topicId ? ctx.syllabus.find((t) => t.id === change.topicId)?.name : 'the whole subject';
    toast.success(`Moved to ${where}.`);
  });
  // A card's sets in one go: one request (learners hear once), one toast.
  const onAll = (block, exams, next) => act(block.key, async () => {
    const saved = await setAdminExamsStatus(exams.map((e) => e.id), next);
    merge(saved);
    const sets = saved.length === 1 ? '1 set' : `${saved.length} sets`;
    toast.success(next === 'published' ? `Published ${sets} for every learner.` : `${sets} back to draft. Learners no longer see ${saved.length === 1 ? 'it' : 'them'}.`);
  });
  const onSaveOrder = (block, groups) => act(block.key, async () => {
    for (const ids of groups) merge(await arrangeAdminExams({ ids }));
    toast.success('Order saved. Learners see the same order.');
    setArrangeKey(null);
  });
  const onMove = (block, ids, change) => act(block.key, async () => {
    merge(await arrangeAdminExams({ ids, ...change, keepOrder: true }));
    toast.success(`Moved ${ids.length === 1 ? '1 set' : `${ids.length} sets`}.`);
  });
  const onDelete = (exam) => act(exam.id, async () => {
    await deleteAdminExam(exam.id);
    setState((s) => ({ ...s, data: { ...s.data, items: s.data.items.filter((e) => e.id !== exam.id) } }));
    toast.success('Exam deleted. Past sittings keep their results.');
  });

  if (importing) return <PackImport onDone={() => show('import', null)} onProof={(id) => show('proof', id)} />;
  if (proofing) return <ProofreadSet key={proofing} examId={proofing} onBack={() => show('proof', null)} onResults={(id) => show('results', id)} />;
  if (viewing) return <ExamResults key={viewing} examId={viewing} onBack={() => show('results', null)} />;
  if (editing) return <ExamBuilder key={editing} examId={editing === 'new' ? null : editing} onDone={() => open(null)} />;
  if (sectioning) return <SectionsManager onBack={() => show('sections', null)} />;

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => show('import', '1')}>
        <FileUp size={16} strokeWidth={1.75} aria-hidden="true" /> Import pack
      </Button>
      <Button variant="secondary" onClick={() => show('sections', '1')}>
        <Layers size={16} strokeWidth={1.75} aria-hidden="true" /> Sections
      </Button>
      <Button onClick={() => open('new')}>
        <Plus size={16} strokeWidth={2} aria-hidden="true" /> New exam
      </Button>
    </div>
  );
  const filtering = searching || status !== 'all' || focus !== 'all';
  const clear = () => { list.setSearch(''); setStatus('all'); list.setFocus('all'); };
  // Every syllabus topic of the subject shows: the ones with no set yet, in a line.
  const gaps = !searching && focus === 'all' && view === 'topic' && status === 'all' ? emptyTopics(list.inSubject, subject, ctx.syllabus) : [];
  const pickLabel = (b) => `${b.kind === WHOLE ? 'Whole subject' : b.name} · ${b.exams.length} ${b.exams.length === 1 ? 'set' : 'sets'}`;

  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title="Assigned exams"
        description="Put sets together from the question bank and place each under a syllabus topic and a section (Preboard, Test or Evaluation, Practice Problems, …). Once published, every learner finds them in Exams › Assigned, in the order you arrange here."
        actions={items.length ? actions : null}
      />
      {state.error ? (
        <EmptyState title="Couldn’t load the exams" description={state.error} action={<Button variant="secondary" onClick={load}>Try again</Button>} />
      ) : !state.data ? (
        <div className="flex flex-col gap-3"><Skeleton className="h-12" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No exams yet" description="Pick questions from the bank, set the time, and publish it for your learners." action={actions} />
      ) : (
        <>
          <ListToolbar list={list} pickLabel={pickLabel} searchLabel="Find an exam">
            <SegmentedControl label="Show" size="sm" value={status} onChange={setStatus} options={STATUS_FILTERS} />
          </ListToolbar>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted2" aria-live="polite">
              {searching
                ? `${shown.length} ${shown.length === 1 ? 'set matches' : 'sets match'} “${search.trim()}” in every subject.`
                : `${blocks.length} ${view === 'section' ? (blocks.length === 1 ? 'section' : 'sections') : (blocks.length === 1 ? 'card' : 'cards')} · ${shown.length} ${shown.length === 1 ? 'set' : 'sets'}`}
            </p>
            {foldable && (
              <Button size="sm" variant="ghost" onClick={() => folds.setAll(!folds.allOpen)}>
                {folds.allOpen ? 'Fold all' : 'Open all'}
              </Button>
            )}
          </div>

          {blocks.length === 0 ? (
            <EmptyState
              compact
              title="No exams match"
              description="Try another topic, section or fewer words."
              action={filtering && <Button variant="secondary" size="sm" onClick={clear}>Clear filters</Button>}
            />
          ) : blocks.map((b) => {
            const arranging = arrangeKey === b.key;
            return (
              <AdminCard
                key={b.key}
                block={b}
                busy={busyId === b.key}
                arranging={arranging}
                onAll={(exams, next) => onAll(b, exams, next)}
                onArrange={() => setArrangeKey(b.key)}
                foldable={foldable}
                open={folds.isOpen(b.key)}
                onToggle={() => folds.toggle(b.key)}
                subject={searching && list.tabs.length > 1 && b.kind !== 'section' ? subjectName(b.exams[0]) : null}
              >
                {arranging ? (
                  <ArrangeList
                    key={b.exams.map((e) => `${e.id}:${e.sectionId}:${e.topicId}:${e.sortOrder}`).join(',')}
                    block={b}
                    ctx={ctx}
                    subject={b.subject || subject}
                    busy={busyId === b.key}
                    onSave={(groups) => onSaveOrder(b, groups)}
                    onMove={(ids, change) => onMove(b, ids, change)}
                    onCancel={() => setArrangeKey(null)}
                  />
                ) : (
                  <SetGroups
                    block={b}
                    renderRow={(exam, g) => (
                      <AdminSetRow
                        key={exam.id}
                        exam={exam}
                        cardName={b.kind === 'section' ? g.name : b.name}
                        ctx={ctx}
                        busy={busyId === exam.id}
                        onEdit={(e) => open(e.id)}
                        onProof={(e) => show('proof', e.id)}
                        onResults={(e) => show('results', e.id)}
                        onStatus={onStatus}
                        onLock={onLock}
                        onPlace={onPlace}
                        onDelete={onDelete}
                      />
                    )}
                  />
                )}
              </AdminCard>
            );
          })}
          {gaps.length > 0 && (
            <p className="text-sm text-muted2 break-words">
              <span className="font-medium text-textMain">No sets yet:</span> {gaps.map((t) => t.name).join(' · ')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
