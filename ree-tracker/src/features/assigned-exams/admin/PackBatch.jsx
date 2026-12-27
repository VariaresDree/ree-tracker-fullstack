// Admin › Assigned exams › Import pack with several packs picked: each is
// checked in turn (the same dry run as one pack), then Import writes the ones
// with no problems, one request each. The sets go in as drafts and are
// published together at the end, so learners hear of them once and never see
// half the batch. A pack with a problem doesn't hold up the others, and one
// that is in already (an earlier try whose reply was lost) says so.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Card, ProgressIndicator, StatusPill } from '../../../components/ui';
import { Check, FileText, ListChecks } from '../../../components/ui/icons';
import { plainError } from '../../shared-quizzes/quizFilesApi';
import { importModulePack, setAdminExamsStatus } from '../assignedExamsApi';
import { alreadyIn, examLength, groupWarnings, packItems } from '../examMath';
import Problems from './PackProblems';

const PILL = {
  waiting: { tone: 'neutral', label: 'Waiting' },
  checking: { tone: 'neutral', label: 'Checking…' },
  ready: { tone: 'velocity', label: 'Ready' },
  // The check itself failed (offline, or a server still waking up).
  unchecked: { tone: 'amber', label: 'Not checked' },
  problem: { tone: 'danger', label: 'Needs a fix' },
  already: { tone: 'success', label: 'Already imported' },
  importing: { tone: 'velocity', label: 'Importing…' },
  done: { tone: 'success', label: 'Imported' },
};
const plural = (n, one) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;
const sum = (rows, pick) => rows.reduce((n, r) => n + pick(r), 0);

function PackLine({ row, onProof }) {
  const p = row.check?.preview;
  const title = p?.sets.length ? p.sets.map((s) => s.title).join(', ') : row.name;
  const pill = PILL[row.state];
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-textMain break-words">{title}</p>
          <p className="text-sm text-muted2 break-words">
            {p
              ? [
                p.sets.length === 1 ? `${packItems(p.sets[0])} · ${examLength(p.sets[0].minutes * 60)}` : null,
                `${p.questions.new} new`,
                p.questions.reused > 0 ? `${p.questions.reused} already in the bank` : null,
              ].filter(Boolean).join(' · ')
              : row.name}
          </p>
        </div>
        <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
      </div>
      {row.state === 'ready' && alreadyIn(p) === 'draft' && <p className="text-sm text-muted2">Imported before, but still a draft. Import it again to publish it.</p>}
      {row.error && <p role="alert" className="text-sm text-[var(--accent-danger)]">{row.error}</p>}
      {row.check?.problems.length > 0 && <Problems problems={row.check.problems} />}
      {row.state === 'ready' && row.check.warnings.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-muted2">{groupWarnings(row.check.warnings).map((w) => <li key={w}>{w}</li>)}</ul>
      )}
      {row.state === 'done' && onProof && row.res.sets.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {row.res.sets.map((s) => (
            <Button key={s.id} size="sm" variant="secondary" onClick={() => onProof(s.id)} aria-label={`Proofread ${s.title}`}>
              <ListChecks size={14} strokeWidth={1.75} aria-hidden="true" /> Proofread
            </Button>
          ))}
        </div>
      )}
    </li>
  );
}

export default function PackBatch({ entries, onDone, onReset, onProof }) {
  const [rows, setRows] = useState(() => entries.map((e) => ({ ...e, state: e.pack ? 'waiting' : 'problem' })));
  const [publish, setPublish] = useState(() => entries.every((e) => !e.pack || e.pack.publish !== false));
  const [phase, setPhase] = useState('checking'); // checking | ready | importing | publishing | done
  // New sets imported but not published yet, and why when that failed.
  const [unpublished, setUnpublished] = useState({ ids: [], error: '' });
  const [published, setPublished] = useState({ n: 0, of: 0 });
  const live = useRef(true);
  const patch = (i, change) => { if (live.current) setRows((all) => all.map((r, n) => (n === i ? { ...r, ...change } : r))); };

  // One at a time: each check reads the whole bank on a small server.
  const check = async (list, stopped = () => false) => {
    for (const i of list) {
      patch(i, { state: 'checking', error: '' });
      try {
        const res = await importModulePack(entries[i].pack, { dryRun: true });
        if (stopped()) return;
        patch(i, { check: res, state: !res.ok ? 'problem' : alreadyIn(res.preview) === 'published' ? 'already' : 'ready' });
      } catch (err) {
        if (stopped()) return;
        patch(i, { error: plainError(err), state: 'unchecked' });
      }
    }
    setPhase('ready');
  };
  const indexesWhere = (list, test) => list.flatMap((r, i) => (test(r) ? [i] : []));

  useEffect(() => {
    live.current = true;
    let stop = false;
    Promise.resolve().then(() => check(indexesWhere(entries, (e) => e.pack), () => stop));
    return () => { stop = true; live.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const publishSets = async (ids) => {
    setPhase('publishing');
    setPublished({ n: 0, of: ids.length });
    try {
      await setAdminExamsStatus(ids, 'published', (n) => setPublished({ n, of: ids.length }));
      setUnpublished({ ids: [], error: '' });
      toast.success('Imported and published.');
    } catch (err) {
      setUnpublished({ ids, error: plainError(err) });
    }
    setPhase('done');
  };

  const run = async () => {
    setPhase('importing');
    const ids = [];
    for (const [i, row] of rows.entries()) {
      if (row.state !== 'ready') continue;
      patch(i, { state: 'importing', error: '' });
      try {
        const res = await importModulePack({ ...row.pack, publish: false }, { dryRun: false });
        if (!res.ok) { patch(i, { check: res, state: 'problem' }); continue; }
        ids.push(...res.sets.filter((s) => !s.replaced && s.status !== 'published').map((s) => s.id));
        patch(i, { res, state: 'done' });
      } catch (err) {
        // Back to ready: Import tries it again. If it did go in, the server finds its own set and adds nothing.
        patch(i, { state: 'ready', error: `${plainError(err)} Press Import to try this one again.` });
      }
    }
    const all = [...unpublished.ids, ...ids];
    if (publish && all.length) { await publishSets(all); return; }
    if (ids.length) toast.success('Imported as drafts.');
    setPhase('done');
  };

  const ready = rows.filter((r) => r.state === 'ready');
  const done = rows.filter((r) => r.state === 'done');
  const problems = rows.filter((r) => r.state === 'problem');
  const already = rows.filter((r) => r.state === 'already');
  const unchecked = rows.filter((r) => r.state === 'unchecked');
  const left = problems.length + ready.length + unchecked.length;
  const working = phase === 'importing' || phase === 'publishing';
  const settled = rows.filter((r) => !['waiting', 'checking'].includes(r.state)).length;
  const toImport = rows.filter((r) => ['ready', 'importing', 'done'].includes(r.state)).length;
  const status = {
    checking: `Checking ${Math.min(settled + 1, rows.length)} of ${rows.length}…`,
    ready: [ready.length && `${plural(ready.length, 'pack')} ready`, already.length && `${already.length} already imported`, problems.length && `${problems.length} with problems`, unchecked.length && `${unchecked.length} not checked`].filter(Boolean).join(', '),
    importing: `Importing ${Math.min(done.length + 1, toImport)} of ${toImport}. Keep this page open.`,
    publishing: `Publishing the sets: ${published.n} of ${published.of}. Keep this page open.`,
    done: `Imported ${plural(done.length, 'pack')}: ${plural(sum(done, (r) => r.res.created), 'new question')}, ${plural(sum(done, (r) => r.res.sets.length), 'set')}.${left ? ` ${left} left out.` : ''}`,
  }[phase];

  return (
    <Card padding="md" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p role="status" className="text-base font-semibold text-textMain">{status}</p>
        {(phase === 'checking' || phase === 'importing') && (
          <ProgressIndicator
            size="sm"
            value={phase === 'checking' ? settled : done.length}
            max={phase === 'checking' ? rows.length : toImport}
            ariaLabel={phase === 'checking' ? 'Packs checked' : 'Packs imported'}
          />
        )}
      </div>
      {unpublished.error && (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm text-textMain">
          <p>The sets are in, but still drafts: {unpublished.error}</p>
          <Button size="sm" variant="secondary" onClick={() => publishSets(unpublished.ids)}>Publish them now</Button>
        </div>
      )}
      {ready.length > 0 && !working && phase !== 'checking' && (
        <div className="flex flex-col gap-3">
          <label className="flex items-start gap-2 text-sm text-textMain">
            <input type="checkbox" className="mt-1" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
            <span>Publish every set for learners once all are in (those with notifications on hear of them once). Leave it off to save them as drafts.</span>
          </label>
          <div>
            <Button onClick={run}>
              <FileText size={16} strokeWidth={1.75} aria-hidden="true" /> Import {plural(ready.length, 'pack')} ({plural(sum(ready, (r) => r.check.preview.questions.new), 'new question')})
            </Button>
          </div>
        </div>
      )}
      <ul aria-label="Packs" className="flex flex-col divide-y divide-border">
        {rows.map((r, i) => <PackLine key={`${r.name}-${i}`} row={r} onProof={working ? undefined : onProof} />)}
      </ul>
      {!working && phase !== 'checking' && (
        <div className="flex flex-wrap gap-2">
          {done.length + already.length > 0 && (
            <Button onClick={onDone}><Check size={16} strokeWidth={1.75} aria-hidden="true" /> Back to the list</Button>
          )}
          {unchecked.length > 0 && (
            <Button variant="secondary" onClick={() => { setPhase('checking'); check(indexesWhere(rows, (r) => r.state === 'unchecked')); }}>Check again</Button>
          )}
          <Button variant="secondary" onClick={onReset}>Pick other files</Button>
        </div>
      )}
    </Card>
  );
}
