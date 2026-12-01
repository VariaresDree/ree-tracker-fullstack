// Admin › Assigned exams › Import pack (?import=1): a module pack (a
// handout's questions and the sets made from them, docs/module-packs.md),
// usually written by a cloud session and opened here on a phone: from its
// link (a secret gist's Raw link), a file, or pasted text. Each asks the
// server for a dry run, which lists any problems and what
// would go in; Import writes it all in one request (backend
// services/modulePack.js), or nothing when anything is wrong.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { toDisplaySubject } from '@ree/shared';
import FileDrop from '../../../components/FileDrop';
import { Badge, Button, Card, FormField, Input, SectionHeader, Textarea } from '../../../components/ui';
import { ChevronLeft, FileText } from '../../../components/ui/icons';
import { plainError } from '../../shared-quizzes/quizFilesApi';
import { importModulePack } from '../assignedExamsApi';
import { examLength, importLabel, kindOf } from '../examMath';

/** The pack in a file or pasted text; a readable reason when it isn't one. */
function parsePack(text) {
  let pack;
  try {
    pack = JSON.parse(text);
  } catch {
    throw new Error('That isn’t a pack: the text isn’t valid JSON. Copy the whole file, from { to }.');
  }
  if (pack?.format !== 'ree-module-pack/1') throw new Error('That isn’t a module pack (its "format" should be "ree-module-pack/1").');
  return pack;
}

export default function PackImport({ onDone }) {
  const [pack, setPack] = useState(null);
  const [check, setCheck] = useState(null);
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pasted, setPasted] = useState('');
  const [link, setLink] = useState('');
  const [done, setDone] = useState(null);

  const preview = async (text) => {
    setError('');
    setCheck(null);
    setDone(null);
    let parsed;
    try {
      parsed = parsePack(text);
    } catch (err) {
      setError(err.message);
      return;
    }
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
      setError(`Couldn’t open that link (${err.message}). Open it, download the file, and pick it below instead.`);
      return;
    }
    setBusy(false);
    preview(text);
  };

  const onFiles = async ([file]) => {
    if (file) preview(await file.text());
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
        toast.success(res.sets?.length
          ? (publish ? 'Imported and published.' : 'Imported as drafts.')
          : (res.updated && !res.created ? 'Explanations replaced.' : 'Imported.'));
      }
    } catch (err) {
      setError(plainError(err));
    }
    setBusy(false);
  };

  const p = check?.preview;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Button variant="ghost" size="sm" onClick={onDone}>
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Assigned exams
        </Button>
      </div>
      <SectionHeader
        title="Import a module pack"
        description="A pack holds a module’s questions (with answers and solutions) and the sets made from them, such as its test and practice set. Open the link, file or text a cloud session gave you; you’ll see what goes in before anything is saved."
      />

      {!done && (
        <Card padding="md" className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <FormField label="Pack link" hint="The Raw link the cloud session gave you.">
              <Input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://gist.githubusercontent.com/…" />
            </FormField>
            <Button variant="secondary" onClick={fromLink} disabled={busy || !link.trim()}>Check link</Button>
          </div>
          <FileDrop label="Pick a module pack" title="Pick a pack file" hint=".json, from a cloud session" accept=".json,application/json" compact onFiles={onFiles} />
          <FormField label="Or paste the pack" hint="The whole file, from { to }.">
            <Textarea rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder='{ "format": "ree-module-pack/1", … }' />
          </FormField>
          <div>
            <Button variant="secondary" size="sm" onClick={() => preview(pasted)} disabled={busy || !pasted.trim()} loading={busy && !check}>Check pasted pack</Button>
          </div>
        </Card>
      )}

      {error && <p role="alert" className="text-sm text-[var(--accent-danger)]">{error}</p>}

      {p && !done && (
        <Card padding="md" className="flex flex-col gap-4" aria-labelledby="pack-preview">
          <div className="flex flex-col gap-1">
            <h3 id="pack-preview" className="text-base font-semibold text-textMain">{toDisplaySubject(p.subject)} · {p.topic}</h3>
            <p className="text-sm text-muted2">
              {p.questions.total} questions: {p.questions.new} new
              {p.questions.reused > 0 && `, ${p.questions.reused} already in the bank (reused, not copied)`}
              {p.questions.repeats > 0 && `, ${p.questions.repeats} repeating another in the pack`}
              {p.questions.updated > 0 && `. ${p.questions.updated} of those get the pack's explanation`}
            </p>
          </div>
          {p.sets.length > 0 && (
            <ul className="flex flex-col divide-y divide-border">
              {p.sets.map((s) => (
                <li key={s.title} className="flex flex-wrap items-center gap-2 py-2 first:pt-0 last:pb-0">
                  <Badge tone="neutral">{kindOf(s.kind).label}</Badge>
                  <span className="font-medium text-textMain break-words min-w-0">{s.title}</span>
                  <span className="text-sm text-muted2">{s.items} items · {examLength(s.minutes * 60)}</span>
                </li>
              ))}
            </ul>
          )}
          {check.problems.length > 0 && (
            <div role="alert" className="flex flex-col gap-1 text-sm">
              <p className="font-semibold text-[var(--accent-danger)]">Nothing can go in until these are fixed in the pack:</p>
              <ul className="list-disc pl-5 text-textMain">
                {check.problems.map((x) => <li key={x}>{x}</li>)}
              </ul>
            </div>
          )}
          {check.warnings.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-muted2">
              {check.warnings.map((x) => <li key={x}>{x}</li>)}
            </ul>
          )}
          {check.problems.length === 0 && (
            <>
              {p.sets.length > 0 && (
                <label className="flex items-start gap-2 text-sm text-textMain">
                  <input type="checkbox" className="mt-1" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
                  <span>Publish the sets for every learner now (those with notifications on hear of them). Leave it off to save them as drafts.</span>
                </label>
              )}
              <div>
                <Button onClick={run} loading={busy} disabled={busy}>
                  <FileText size={16} strokeWidth={1.75} aria-hidden="true" /> {importLabel(p)}
                </Button>
              </div>
            </>
          )}
        </Card>
      )}

      {done && (
        <Card padding="md" className="flex flex-col gap-3" role="status">
          <p className="font-semibold text-textMain">
            Imported {done.created} new questions.{done.updated > 0 ? ` Replaced ${done.updated} explanations; the old ones are kept in each question's history.` : ''}
          </p>
          {done.sets.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-textMain">
              {done.sets.map((s) => <li key={s.id}>{s.title}: {s.items} items, {s.status === 'published' ? 'published' : 'saved as a draft'}</li>)}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={onDone}>Back to the list</Button>
            <Button variant="secondary" onClick={() => { setDone(null); setCheck(null); setPack(null); setPasted(''); setLink(''); }}>Import another</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
