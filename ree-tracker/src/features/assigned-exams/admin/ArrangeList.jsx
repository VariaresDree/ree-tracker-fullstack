import { useMemo, useState } from 'react';
import { Button, FormField, Select } from '../../../components/ui';
import { ChevronDown, ChevronUp } from '../../../components/ui/icons';
import { shortTitle } from '../examMath';
import { cardId, topicChoices } from '../organize';

// A card's Arrange (Admin › Assigned exams › a card's More › Arrange): each
// group's sets in the order learners see them, moved up or down; ticked sets
// moved to another section and/or topic. Save order sends each changed group
// once (its sets' places become 0, 1, …); Move sends the ticked sets at once,
// keeping their places.
const KEEP = 'keep';

export default function ArrangeList({ block, ctx, subject, busy, onSave, onMove, onCancel }) {
  const start = useMemo(() => Object.fromEntries(block.groups.map((g) => [g.key, g.exams.map((e) => e.id)])), [block]);
  const [order, setOrder] = useState(start);
  const [picked, setPicked] = useState(() => new Set());
  const [to, setTo] = useState({ sectionId: KEEP, topicId: KEEP });
  const byId = useMemo(() => new Map(block.exams.map((e) => [e.id, e])), [block]);
  const changed = block.groups.filter((g) => order[g.key].some((id, i) => id !== start[g.key][i]));

  const shift = (key, i, by) => setOrder((o) => {
    const ids = o[key].slice();
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    return { ...o, [key]: ids };
  });
  const tick = (id) => setPicked((p) => {
    const next = new Set(p);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const move = () => onMove([...picked], {
    ...(to.sectionId !== KEEP ? { sectionId: to.sectionId || null } : {}),
    ...(to.topicId !== KEEP ? { topicId: to.topicId || null } : {}),
  });
  const nameFor = (g) => (block.kind === 'section' ? g.name : block.name);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted2">Move sets up or down inside their group, or tick some and move them to another section or topic.</p>
      {block.groups.map((g) => {
        const id = `${cardId(g.key)}-arrange`;
        const ids = order[g.key];
        return (
          <div key={g.key} className="flex flex-col gap-2">
            <p id={id} className="text-xs font-semibold uppercase tracking-wide text-muted2">{g.name}</p>
            <ol aria-labelledby={id} className="flex flex-col divide-y divide-border">
              {ids.map((examId, i) => {
                const exam = byId.get(examId);
                const title = shortTitle(exam.title, nameFor(g));
                const box = `pick-${examId}`;
                return (
                  <li key={examId} className="flex items-center gap-2 py-2">
                    <input
                      id={box}
                      type="checkbox"
                      checked={picked.has(examId)}
                      onChange={() => tick(examId)}
                      className="size-5 shrink-0 accent-[var(--accent)]"
                    />
                    <span className="w-6 shrink-0 text-right text-sm tabular-nums text-muted2" aria-hidden="true">{i + 1}</span>
                    <label htmlFor={box} className="min-w-0 flex-1 text-sm text-textMain break-words cursor-pointer">{title}</label>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="ghost" onClick={() => shift(g.key, i, -1)} disabled={busy || i === 0} aria-label={`Move up: ${exam.title}`}>
                        <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => shift(g.key, i, 1)} disabled={busy || i === ids.length - 1} aria-label={`Move down: ${exam.title}`}>
                        <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
      <div className="flex flex-col gap-3 border-t border-border pt-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <FormField label={`Move ${picked.size || 'ticked'} ${picked.size === 1 ? 'set' : 'sets'} to section`}>
            <Select value={to.sectionId} onChange={(e) => setTo((t) => ({ ...t, sectionId: e.target.value }))} disabled={busy}>
              <option value={KEEP}>Keep its section</option>
              {ctx.sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </FormField>
          <FormField label="and topic">
            <Select value={to.topicId} onChange={(e) => setTo((t) => ({ ...t, topicId: e.target.value }))} disabled={busy}>
              <option value={KEEP}>Keep its topic</option>
              {topicChoices(subject, ctx.syllabus).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </FormField>
          <Button variant="secondary" onClick={move} disabled={busy || picked.size === 0 || (to.sectionId === KEEP && to.topicId === KEEP)}>Move</Button>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>{changed.length ? 'Cancel' : 'Done'}</Button>
          <Button onClick={() => onSave(changed.map((g) => order[g.key]))} loading={busy} disabled={busy || changed.length === 0}>Save order</Button>
        </div>
      </div>
    </div>
  );
}
