// Admin › Assigned exams › Import pack (?import=1): a module pack (a
// handout's questions and the sets made from them, docs/module-packs.md),
// usually written by a cloud session and opened here on a phone: a file (what
// a session hands over when it can't make a gist), a secret gist's Raw link,
// or pasted text. Each asks the server for a dry run, which lists any problems
// (grouped by item) and what would go in; every item shows with its key and its
// explanation before Import writes it all in one request (backend
// services/modulePack.js), or nothing when anything is wrong.
// Once in, each set links to its Proofread. Several files, or one .zip of them
// (packFiles.js), go to the list in PackBatch.jsx instead.
import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { toDisplaySubject } from '@ree/shared';
import FileDrop from '../../../components/FileDrop';
import { Badge, Button, Card, FormField, Input, SectionHeader, SegmentedControl, Textarea } from '../../../components/ui';
import { ChevronLeft, FileText, ListChecks } from '../../../components/ui/icons';
import { plainError } from '../../shared-quizzes/quizFilesApi';
import { importModulePack } from '../assignedExamsApi';
import { alreadyIn, examLength, groupProblems, groupWarnings, importLabel, keyOf, packItems } from '../examMath';
import ItemProof from './ItemProof';
import PackBatch from './PackBatch';
import { parsePack, readPackFiles } from './packFiles';
import Problems from './PackProblems';

const SOURCES = [{ value: 'file', label: 'File' }, { value: 'link', label: 'Link' }, { value: 'paste', label: 'Paste' }];
const PAGE = 20;

/** The pack's items as learners will meet them, with the key marked; a filter to the ones with problems. */
function PackItems({ questions: given, figures, problems }) {
  // A pack's pictures are in the file until it is imported, so the preview shows them from there.
  const questions = useMemo(() => {
    const show = (s) => String(s ?? '').replace(/\]\(figure:([\w.-]+)\)/g, (whole, name) => {
      const data = figures?.[name];
      if (!data) return whole;
      if (data.startsWith('data:')) return `](${data})`;
      return `](data:image/${data.startsWith('iVBOR') ? 'png' : data.startsWith('UklGR') ? 'webp' : 'jpeg'};base64,${data})`;
    });
    return given.map((q) => (Object.keys(figures || {}).length ? { ...q, text: show(q.text), options: q.options?.map(show), answer: show(q.answer), explanation: show(q.explanation) } : q));
  }, [given, figures]);
  const byRef = useMemo(() => new Map(groupProblems(problems).filter((g) => g.ref !== null).map((g) => [g.ref, g.lines])), [problems]);
  const flagged = questions.filter((q) => byRef.has(String(q.ref)));
  const [show, setShow] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  const list = show === 'problems' ? flagged : questions;
  if (!questions.length) return null;
  return (
    <section aria-labelledby="pack-items" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="pack-items" className="text-eyebrow text-muted2">Items, as learners will see them</p>
        {flagged.length > 0 && (
          <SegmentedControl
            label="Show items"
            size="sm"
            value={show}
            onChange={(v) => { setShow(v); setLimit(PAGE); }}
            options={[{ value: 'all', label: `All · ${questions.length}` }, { value: 'problems', label: `With problems · ${flagged.length}` }]}
          />
        )}
      </div>
      <ol aria-label="Items in the pack" className="flex flex-col gap-3">
        {list.slice(0, limit).map((q) => (
          <ItemProof
            key={String(q.ref)}
            label={`Item ${q.ref}`}
            meta={[q.topic, q.type === 'conceptual' ? 'conceptual' : null].filter(Boolean).join(' · ')}
            text={q.text}
            options={q.options}
            answer={keyOf(q)}
            explanation={q.explanation}
            problems={byRef.get(String(q.ref)) || []}
          />
        ))}
      </ol>
      {list.length > limit && (
        <div>
          <Button variant="secondary" size="sm" onClick={() => setLimit((n) => n + PAGE)}>
            Show {Math.min(PAGE, list.length - limit)} more of {list.length - limit}
          </Button>
        </div>
      )}
    </section>
  );
}

export default function PackImport({ onDone, onProof }) {
  const [source, setSource] = useState('file');
  const [pack, setPack] = useState(null);
  const [check, setCheck] = useState(null);
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pasted, setPasted] = useState('');
  const [link, setLink] = useState('');
  const [done, setDone] = useState(null);
  const [batch, setBatch] = useState(null);

  const previewPack = async (parsed) => {
    setError('');
    setCheck(null);
    setDone(null);
    setBusy(true);
    try {
      setCheck(await importModulePack(parsed, { dryRun: true }));
      setPack(parsed);
      setPublish(parsed.publish !== false);
    } catch (err) {
      setError(plainError(err));
    }
    setBusy(false);
  };
  const preview = async (text) => {
    let parsed;
    try {
      parsed = parsePack(text);
    } catch (err) {
      setCheck(null);
      setError(err.message);
      return;
    }
    await previewPack(parsed);
  };

  // A gist's Raw link (gist.githubusercontent.com) is served to any page, so it can be read here.
  const fromLink = async () => {
    setError('');
    let url;
    try {
      url = new URL(link.trim());
      if (url.protocol !== 'https:') throw new Error();
    } catch {
      setError('That isn’t a link. Paste the pack’s Raw link, starting https://');
      return;
    }
    setBusy(true);
    let text;
    try {
      const res = await fetch(url.href);
      if (!res.ok) throw new Error(`The link answered ${res.status}.`);
      text = await res.text();
    } catch (err) {
      setBusy(false);
      setError(`Couldn’t open that link (${err.message}). Open it, download the file, and pick it under File instead.`);
      return;
    }
    await preview(text);
  };

  // One pack gets the full preview; several get a line each and one button.
  const onFiles = async (files) => {
    setError('');
    setCheck(null);
    setBusy(true);
    const found = await readPackFiles(files);
    setBusy(false);
    if (found.length > 1) setBatch(found);
    else if (found[0]?.pack) await previewPack(found[0].pack);
    else setError(found[0]?.error || 'No pack in there. Pick .json files, or a .zip of them.');
  };

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await importModulePack({ ...pack, publish }, { dryRun: false });
      if (!res.ok) {
        setCheck(res);
      } else {
        setDone(res);
        // Drafts or published is about sets; a pack with none only adds questions or replaces explanations.
        // A set the pack replaces keeps its own status, so only new sets are drafts or published.
        toast.success(res.sets?.some((s) => !s.replaced)
          ? (publish ? 'Imported and published.' : 'Imported as drafts.')
          : (res.updated && !res.created ? 'Explanations replaced.' : 'Imported.'));
      }
    } catch (err) {
      setError(plainError(err));
    }
    setBusy(false);
  };

  const reset = () => { setDone(null); setCheck(null); setPack(null); setPasted(''); setLink(''); };
  const p = check?.preview;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Button variant="ghost" size="sm" onClick={onDone}>
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Assigned exams
        </Button>
      </div>
      <SectionHeader
        title="Import module packs"
        description="A pack holds a module’s questions (with answers and solutions) and the sets made from them, such as its test and practice set. Open the file, link or text a session gave you; you’ll see every item before anything is saved. Pick many files, or one .zip, to check and import them together."
      />

      {batch && <PackBatch entries={batch} onDone={onDone} onReset={() => setBatch(null)} onProof={onProof} />}

      {!done && !batch && (
        <Card padding="md" className="flex flex-col gap-4">
          <SegmentedControl label="Open the pack from" value={source} onChange={(v) => { setSource(v); setError(''); }} options={SOURCES} className="sm:max-w-sm" />
          {source === 'file' && (
            <FileDrop label="Pick a module pack" title="Pick pack files" hint={busy ? 'Reading…' : 'One or many .json files, or one .zip of them'} accept=".json,application/json,.zip,application/zip,application/x-zip-compressed" compact onFiles={onFiles} />
          )}
          {source === 'link' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <FormField label="Pack link" hint="The Raw link the cloud session gave you.">
                <Input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://gist.githubusercontent.com/…" />
              </FormField>
              <Button variant="secondary" onClick={fromLink} disabled={busy || !link.trim()} loading={busy}>Check link</Button>
            </div>
          )}
          {source === 'paste' && (
            <>
              <FormField label="Paste the pack" hint="The whole file, from { to }.">
                <Textarea rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder='{ "format": "ree-module-pack/1", … }' />
              </FormField>
              <div>
                <Button variant="secondary" size="sm" onClick={() => preview(pasted)} disabled={busy || !pasted.trim()} loading={busy}>Check pasted pack</Button>
              </div>
            </>
          )}
        </Card>
      )}

      {error && <p role="alert" className="text-sm text-[var(--accent-danger)]">{error}</p>}

      {p && !done && (
        <Card padding="md" className="flex flex-col gap-4" aria-labelledby="pack-preview">
          <div className="flex flex-col gap-1">
            <h3 id="pack-preview" className="text-h3 text-textMain">{toDisplaySubject(p.subject)} · {p.topic}</h3>
            <p className="text-sm text-muted2">
              {p.questions.total} questions{p.pictures ? `, ${p.pictures} picture${p.pictures === 1 ? '' : 's'}` : ''}: {p.questions.new} new
              {p.questions.reused > 0 && `, ${p.questions.reused} already in the bank (reused, not copied)`}
              {p.questions.repeats > 0 && `, ${p.questions.repeats} repeating another in the pack`}
              {p.questions.updated > 0 && `. ${p.questions.updated} of those get the pack's explanation`}
              {p.questions.tagged > 0 && `. ${p.questions.tagged} bank questions get their subtopic`}
            </p>
          </div>
          {p.sets.length > 0 && (
            <ul className="flex flex-col divide-y divide-border">
              {p.sets.map((s) => (
                <li key={s.title} className="flex flex-wrap items-center gap-2 py-2 first:pt-0 last:pb-0">
                  {s.section && <Badge tone="neutral">{s.section}</Badge>}
                  <span className="font-medium text-textMain break-words min-w-0">{s.title}</span>
                  <span className="text-sm text-muted2">
                    {packItems(s)} · {examLength(s.minutes * 60)}
                    {s.topic ? ` · ${s.topic}` : s.replaces ? ' · keeps its section and topic' : ''}
                  </span>
                  {s.replaces && <Badge tone="amber">Replaces the set's items</Badge>}
                </li>
              ))}
            </ul>
          )}
          {check.problems.length > 0 && <Problems problems={check.problems} />}
          {check.warnings.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-muted2">
              {groupWarnings(check.warnings).map((x) => <li key={x}>{x}</li>)}
            </ul>
          )}
          {check.problems.length === 0 && alreadyIn(p) && (
            <p className="text-sm text-textMain">
              {alreadyIn(p) === 'published' ? 'Already imported and published, with these same items. There is nothing left to do.' : 'Imported before, but still a draft. Import it again to publish it.'}
            </p>
          )}
          {check.problems.length === 0 && alreadyIn(p) !== 'published' && (
            <>
              {p.sets.some((s) => !s.replaces) && (
                <label className="flex items-start gap-2 text-sm text-textMain">
                  <input type="checkbox" className="mt-1" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
                  <span>Publish the sets for every learner now (those with notifications on hear of them once). Leave it off to save them as drafts.</span>
                </label>
              )}
              <div>
                <Button onClick={run} loading={busy} disabled={busy}>
                  <FileText size={16} strokeWidth={1.75} aria-hidden="true" /> {importLabel(p)}
                </Button>
              </div>
            </>
          )}
          <PackItems questions={pack?.questions || []} figures={pack?.figures} problems={check.problems} />
        </Card>
      )}

      {done && (
        <Card padding="md" className="flex flex-col gap-3" role="status">
          <p className="font-semibold text-textMain">
            Imported {done.created} new questions.{done.updated > 0 ? ` Replaced ${done.updated} explanations; the old ones are kept in each question's history and the new ones wait in Explanation review.` : ''}
          </p>
          {done.sets.length > 0 && (
            <ul className="flex flex-col divide-y divide-border">
              {done.sets.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <span className="text-sm text-textMain min-w-0 break-words">{s.title}: {s.items} items, {s.replaced ? 'its items replaced' : (s.status === 'published' ? 'published' : 'saved as a draft')}</span>
                  {onProof && (
                    <Button size="sm" variant="secondary" onClick={() => onProof(s.id)} aria-label={`Proofread ${s.title}`}>
                      <ListChecks size={14} strokeWidth={1.75} aria-hidden="true" /> Proofread
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={onDone}>Back to the list</Button>
            <Button variant="secondary" onClick={reset}>Import another</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
