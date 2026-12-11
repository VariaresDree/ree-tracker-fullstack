import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Card, EmptyState, FormField, Input, SectionHeader, Select, Skeleton } from '../../../components/ui';
import { ChevronDown, ChevronLeft, ChevronUp, Pencil, Plus, Trash2 } from '../../../components/ui/icons';
import { plainError } from '../../shared-quizzes/quizFilesApi';
import { addExamSection, deleteExamSection, listExamSections, orderExamSections, saveExamSection } from '../assignedExamsApi';

// Admin › Assigned exams › Sections (?sections=1): the sections both lists
// group sets by (Preboard, Weekly Exam, Refresher, Test or Evaluation,
// Practice Problems, Quizzes, Topic Check, and any the admin adds), shared by
// every subject. Add, rename, re-order, and say how a section's sets start
// for learners (timed, or untimed practice). A section holding sets is
// deleted only once they move to another.
const MODES = [{ value: 'timed', label: 'Timed' }, { value: 'practice', label: 'Untimed practice' }];

function SectionRow({ section, index, count, others, busy, onSave, onMode, onShift, onDelete }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(section.name);
  const [deleting, setDeleting] = useState(false);
  const [moveTo, setMoveTo] = useState(others[0]?.id || '');
  const label = section.name;
  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
      {/* Phone: the name with its buttons, then "Sets start" beneath; wider: one line. */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
        {renaming ? (
          <form
            className="col-span-2 flex flex-wrap items-end gap-2 sm:col-span-1"
            onSubmit={async (e) => { e.preventDefault(); if (await onSave(section, name)) setRenaming(false); }}
          >
            <FormField label="Name" className="min-w-0 flex-1">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
            </FormField>
            <Button type="submit" size="sm" loading={busy} disabled={busy || !name.trim()}>Save</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { setRenaming(false); setName(section.name); }} disabled={busy}>Cancel</Button>
          </form>
        ) : (
          <div className="min-w-0 self-center">
            <p className="font-semibold text-textMain break-words">{label}</p>
            <p className="text-sm text-muted2">{count} {count === 1 ? 'set' : 'sets'}</p>
          </div>
        )}
        <FormField label="Sets start" className="order-last col-span-2 sm:order-none sm:col-span-1">
          <Select value={section.mode} onChange={(e) => onMode(section, e.target.value)} disabled={busy}>
            {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Select>
        </FormField>
        <div className="flex items-center justify-end gap-0.5 self-center sm:self-end">
          <Button size="sm" variant="ghost" onClick={() => onShift(index, -1)} disabled={busy || index === 0} aria-label={`Move up: ${label}`}>
            <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onShift(index, 1)} disabled={busy || index === others.length} aria-label={`Move down: ${label}`}>
            <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          {!renaming && (
            <Button size="sm" variant="ghost" onClick={() => setRenaming(true)} disabled={busy} aria-label={`Rename ${label}`}>
              <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}
          <Button size="sm" variant="ghost" tone="danger" onClick={() => setDeleting((d) => !d)} disabled={busy} aria-expanded={deleting} aria-label={`Delete ${label}`}>
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      </div>
      {deleting && (
        <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
          {count > 0 ? (
            <FormField label={`Move its ${count} ${count === 1 ? 'set' : 'sets'} to`} className="w-full sm:w-56">
              <Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} disabled={busy}>
                {others.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </FormField>
          ) : <p className="text-sm text-muted2">It holds no sets.</p>}
          <Button size="sm" variant="ghost" tone="danger" onClick={() => onDelete(section, count > 0 ? moveTo : null)} loading={busy} disabled={busy || (count > 0 && !moveTo)}>
            {count > 0 ? 'Move and delete' : 'Delete for good'}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDeleting(false)} disabled={busy}>Keep it</Button>
        </div>
      )}
    </li>
  );
}

export default function SectionsManager({ onBack }) {
  const [state, setState] = useState({ items: null, error: '' });
  const [busy, setBusy] = useState(null);
  const [draft, setDraft] = useState({ name: '', mode: 'timed' });

  const load = useCallback(() => listExamSections().then(
    (items) => setState({ items, error: '' }),
    (err) => setState({ items: null, error: plainError(err) }),
  ), []);
  useEffect(() => { load(); }, [load]);

  // One change at a time; a refusal (a name taken, a stale order) is said and the list re-read.
  const run = async (key, fn, done) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast.success(done);
      setBusy(null);
      return true;
    } catch (err) {
      toast.error(plainError(err));
      await load();
      setBusy(null);
      return false;
    }
  };
  const patchItem = (saved) => setState((s) => ({ ...s, items: s.items.map((x) => (x.id === saved.id ? { ...x, ...saved } : x)) }));

  const onSave = (section, name) => run(section.id, async () => patchItem(await saveExamSection(section.id, { name })), 'Renamed.');
  const onMode = (section, mode) => run(section.id, async () => patchItem(await saveExamSection(section.id, { mode })),
    mode === 'practice' ? `${section.name} sets now start as untimed practice.` : `${section.name} sets now start timed.`);
  const onShift = (i, by) => {
    const ids = state.items.map((s) => s.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    return run('order', async () => setState({ items: await orderExamSections(ids), error: '' }));
  };
  const onDelete = (section, moveTo) => run(section.id, async () => {
    await deleteExamSection(section.id, moveTo);
    await load();
  }, moveTo ? `Deleted. Its sets moved to ${state.items.find((s) => s.id === moveTo)?.name}.` : 'Deleted.');
  const onAdd = (e) => {
    e.preventDefault();
    return run('add', async () => {
      const added = await addExamSection({ name: draft.name.trim(), mode: draft.mode });
      setState((s) => ({ ...s, items: [...s.items, { ...added, sets: 0 }] }));
      setDraft({ name: '', mode: 'timed' });
    }, 'Section added. Move sets into it from a set’s More or a card’s Arrange.');
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Assigned exams
        </Button>
      </div>
      <SectionHeader
        title="Sections"
        description="The groups learners see sets in, the same for every subject: Preboard, Test or Evaluation, Practice Problems and so on. The order here is the order in both lists."
      />
      {state.error ? (
        <EmptyState title="Couldn’t load the sections" description={state.error} action={<Button variant="secondary" onClick={load}>Try again</Button>} />
      ) : !state.items ? (
        <div className="flex flex-col gap-3"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
      ) : (
        <>
          <Card padding="sm">
            <ol className="flex flex-col divide-y divide-border" aria-label="Sections in order">
              {state.items.map((s, i) => (
                <SectionRow
                  key={s.id}
                  section={s}
                  index={i}
                  count={s.sets ?? 0}
                  others={state.items.filter((x) => x.id !== s.id)}
                  busy={busy !== null}
                  onSave={onSave}
                  onMode={onMode}
                  onShift={onShift}
                  onDelete={onDelete}
                />
              ))}
            </ol>
          </Card>
          <Card padding="sm">
            <form onSubmit={onAdd} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_auto] sm:items-end">
              <FormField label="New section">
                <Input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} maxLength={60} placeholder="Mock Board, Drills, …" />
              </FormField>
              <FormField label="Sets start">
                <Select value={draft.mode} onChange={(e) => setDraft((d) => ({ ...d, mode: e.target.value }))}>
                  {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </Select>
              </FormField>
              <Button type="submit" loading={busy === 'add'} disabled={busy !== null || !draft.name.trim()}>
                <Plus size={16} strokeWidth={2} aria-hidden="true" /> Add section
              </Button>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
