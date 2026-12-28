// One group of the wrong-topic list (Admin › Question bank › Subtopics › In a
// wrong topic, 2026-12-28): questions the second look places in another topic of
// the same subject, with the subtopic each would get. Those the AI was sure of
// start ticked. The admin moves the ticked ones in one go, or leaves them.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Skeleton } from '../../../components/ui';
import LatexRenderer from '../../../components/LatexRenderer';
import { apiRequest } from '../../../services/dbQueries';

const newKey = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const n = (x) => Number(x || 0).toLocaleString();

export default function MoveGroup({ group, onResolved }) {
  const [items, setItems] = useState(null);
  const [ticked, setTicked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  // A big group comes 200 at a time: the next load, once these are answered.
  const [page, setPage] = useState(0);

  useEffect(() => {
    let live = true;
    apiRequest(`/api/questions/tag-moves?${new URLSearchParams({ from: group.fromId, to: group.toId })}`, 'GET', null, { timeoutMs: 30_000 })
      .then((res) => {
        if (!live) return;
        setItems(res.items);
        setTicked(new Set(res.items.filter((i) => i.sure).map((i) => i.id)));
      })
      .catch((err) => toast.error(err.message || "Couldn't load these questions."));
    return () => { live = false; };
  }, [group.fromId, group.toId, page]);

  const toggle = (id) => setTicked((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const answer = async (move) => {
    const ids = items.filter((i) => ticked.has(i.id)).map((i) => i.id);
    setBusy(true);
    try {
      const res = await apiRequest('/api/questions/tag-moves', 'POST', { ids, move }, { timeoutMs: 30_000, idempotencyKey: newKey() });
      const left = items.filter((i) => !ids.includes(i.id));
      setItems(left);
      setTicked(new Set());
      onResolved?.(ids.length);
      if (res.refused?.length) toast.error(`${n(res.refused.length)} weren't moved: they or their subtopic changed since.`);
      else toast.success(move ? `${n(res.moved)} moved to ${group.to}.` : `${n(res.kept)} left in ${group.from}.`);
      if (!left.length && group.count > ids.length) { setItems(null); setPage((p) => p + 1); }
    } catch (err) {
      toast.error(err.message || 'Nothing was moved. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!items) return <Skeleton className="h-24" />;
  if (!items.length) return <p className="text-sm text-muted2">Nothing left in this group.</p>;

  const count = ticked.size;
  const allTicked = count === items.length;
  return (
    <div className="flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => answer(true)} disabled={busy || !count} loading={busy}>Move {n(count)}</Button>
        <Button variant="ghost" onClick={() => answer(false)} disabled={busy || !count}>Leave {n(count)} here</Button>
      </div>
      <label className="flex items-center gap-2 text-sm text-muted2 cursor-pointer w-fit min-h-11">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[var(--accent)]"
          checked={allTicked}
          onChange={() => setTicked(allTicked ? new Set() : new Set(items.map((i) => i.id)))}
        />
        {allTicked ? 'Untick all' : 'Tick all'} · {n(count)} of {n(items.length)} ticked
      </label>
      <ul className="flex flex-col gap-2">
        {items.map((q) => (
          <li key={q.id}>
            <label className="flex items-start gap-3 bg-bg border border-border rounded-[var(--radius-lg)] p-3 cursor-pointer min-w-0">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
                checked={ticked.has(q.id)}
                onChange={() => toggle(q.id)}
                aria-label={`Include: ${String(q.text || '').slice(0, 80)}`}
              />
              <span className="flex flex-col gap-1 min-w-0">
                <span className="text-sm text-textMain math-scroll-mobile min-w-0 line-clamp-3 [&_p]:!m-0"><LatexRenderer content={q.text} /></span>
                <span className="text-xs text-muted2">to {q.subtopic}{q.sure ? '' : ' · not sure'}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
