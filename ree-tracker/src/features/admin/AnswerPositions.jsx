// src/features/admin/AnswerPositions.jsx
//
// Admin › Question bank › Answer positions: where the correct answer sits
// across the live bank (GET /api/questions/option-audit). Learners see every
// question's choices in an order drawn for each sitting, and new questions are
// stored shuffled, so a bank that still leans toward A no longer shows; this
// checks the balance and lists the rows to fix:
//   • answers that aren't one of their options (can't be graded); one that
//     matches an option up to form (a missing `$`, a dropped full stop) is
//     fixed here in one press (POST /api/questions/option-audit/fix-keys);
//   • explanations that name an option by letter, which stop matching once
//     the choices are shuffled;
//   • questions kept in their stored order because an option points at
//     others ("Both A and B", "either of the above").
//   • math that won't render (a stray `$`) and questions with two identical
//     options.
// What has to be fixed comes first, then a line for each check that found
// nothing, then the balance (2026-12-29: the four bars led, above the faults).
// Every listed id opens that question in the editor (QuestionEditModal), so
// a row can be fixed here without looking it up elsewhere.
// Checked on demand: a check reads the whole live bank (about 1 KB a question
// out of the database), so nothing else here does. The last result is kept on
// this device and shown on opening, and a fix or an edit updates it in place:
// checking again after each one read the bank 183 times in four weeks.
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchOptionAudit, fixOptionKeys, fetchQuestionById, updateQuestionInBank } from '../../services/dbQueries';
import { readUserCache, writeUserCache } from '../../services/userCache';
import QuestionEditModal from '../library/QuestionEditModal';
import LatexRenderer from '../../components/LatexRenderer';
import { Button, Card, Grid, ProgressIndicator } from '../../components/ui';
import { Check, ListChecks } from '../../components/ui/icons';

const LETTERS = ['A', 'B', 'C', 'D'];
const CACHE = 'optionAudit';
const n = (x) => Number(x || 0).toLocaleString();
// Ids, or key fixes ({ id }), without the ones in `gone`.
const without = (list, gone) => (list || []).filter((x) => !gone.includes(x.id ?? x));

function IdList({ ids, total, onOpen }) {
  if (!ids?.length) return null;
  return (
    <div className="flex flex-col gap-1">
      {total > ids.length && <p className="text-xs text-muted2">First {ids.length}:</p>}
      <ul className="flex flex-wrap gap-1.5" aria-label="Questions to fix">
        {ids.map((id) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onOpen(id)}
              className="touch-target font-mono text-xs px-2 py-1 rounded-[var(--radius-default)] border border-border bg-surface2 text-textMain hover:border-[var(--accent)] cursor-pointer"
              aria-label={`Open question ${id}`}
              title="Open in the editor"
            >
              {id.length > 13 ? `${id.slice(0, 8)}…` : id}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Finding({ count, children, ids, onOpen }) {
  return (
    <li className="flex flex-col gap-1.5">
      <p className="text-sm text-textMain">
        <span className="font-semibold tabular-nums">{n(count)}</span> {children}
      </p>
      <IdList ids={ids} total={count} onOpen={onOpen} />
    </li>
  );
}

function KeyFixes({ fixes, onFixed }) {
  const [status, setStatus] = useState('idle');
  // One request per press: a second click before the first re-render would
  // find the keys already fixed and report nothing done.
  const busy = useRef(false);
  if (!fixes?.length) return null;

  const fix = async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus('saving');
    try {
      onFixed(await fixOptionKeys(fixes.map((f) => f.id)));
      setStatus('idle');
    } catch {
      setStatus('error');
    } finally {
      busy.current = false;
    }
  };

  return (
    <li className="flex flex-col gap-2 pl-3 border-l-2 border-border">
      <p className="text-xs text-muted2">
        {fixes.length === 1 ? 'This one matches an option' : `These ${fixes.length} match an option`} except for form (a missing $, a full stop), so {fixes.length === 1 ? 'it' : 'they'} can take the option’s exact text:
      </p>
      <ul className="flex flex-col gap-1 text-xs">
        {fixes.map((f) => (
          <li key={f.id} className="text-textMain break-words">
            <span className="font-mono text-muted2">{f.from}</span> → <LatexRenderer content={f.to} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={fix} loading={status === 'saving'} disabled={status === 'saving'}>
          {fixes.length === 1 ? 'Use the option’s text' : `Use the options’ text (${fixes.length})`}
        </Button>
        {status === 'error' && <p className="text-xs" role="alert" style={{ color: 'var(--accent-danger)' }}>Couldn’t save. Try again.</p>}
      </div>
    </li>
  );
}

export default function AnswerPositions() {
  const [state, setState] = useState({ status: 'idle', audit: null });
  const [fixNote, setFixNote] = useState('');
  // The question open in the editor, and its save.
  const [editing, setEditing] = useState(null);
  const [edit, setEdit] = useState({ saving: false, error: '', loadingId: null });
  const uid = useAuth()?.currentUser?.uid;

  // The last check on this device, unless one has already come back.
  useEffect(() => {
    let live = true;
    readUserCache(uid, CACHE).then((saved) => {
      if (live && saved?.positions) setState((s) => (s.audit ? s : { status: 'done', audit: saved }));
    });
    return () => { live = false; };
  }, [uid]);

  const keep = (audit) => {
    setState({ status: 'done', audit });
    writeUserCache(uid, CACHE, audit);
  };

  const open = async (id) => {
    setEdit({ saving: false, error: '', loadingId: id });
    try {
      setEditing(await fetchQuestionById(id));
      setEdit({ saving: false, error: '', loadingId: null });
    } catch (err) {
      setEdit({ saving: false, error: `Couldn’t open that question: ${err.message}`, loadingId: null });
    }
  };
  const closeEditor = () => { setEditing(null); setEdit({ saving: false, error: '', loadingId: null }); };
  const saveEdit = async (q) => {
    setEdit((e) => ({ ...e, saving: true, error: '' }));
    try {
      await updateQuestionInBank(q.id, q);
      closeEditor();
      setFixNote('Question saved.');
      // It leaves the lists; whether the edit cleared its finding is for the next check.
      const { audit } = state;
      keep({
        ...audit,
        samples: Object.fromEntries(Object.entries(audit.samples).map(([k, ids]) => [k, without(ids, [q.id])])),
        keyFixes: without(audit.keyFixes, [q.id]),
      });
    } catch (err) {
      setEdit((e) => ({ ...e, saving: false, error: `Couldn’t save: ${err.message}` }));
    }
  };

  const check = async () => {
    setState((s) => ({ ...s, status: 'loading' }));
    try {
      keep(await fetchOptionAudit());
    } catch {
      setState((s) => ({ ...s, status: 'error' }));
    }
  };

  const { status, audit } = state;
  const p = audit?.positions;
  const findings = !audit ? [] : [
    { id: 'missing', count: p.missing, fine: 'Every answer is one of its options.', one: 'answer isn’t one of the options, so it can’t be graded. Edit the answer to the exact option text.', many: 'answers aren’t one of the options, so they can’t be graded. Edit the answer to the exact option text.' },
    { id: 'brokenMath', count: audit.brokenMath, fine: 'All the math is closed, so it renders.', one: 'question has math that may not render: a stray $ leaves the rest as raw LaTeX.', many: 'questions have math that may not render: a stray $ leaves the rest as raw LaTeX.' },
    { id: 'duplicateOptions', count: audit.duplicateOptions, fine: 'No question has two identical options.', one: 'question has two identical options. Replace one with a real distractor.', many: 'questions have two identical options. Replace one with a real distractor.' },
    { id: 'letterInExplanation', count: audit.letterInExplanation, fine: 'No explanation names an option by its letter.', one: 'explanation names an option by letter (“option B”). Name the option by its content.', many: 'explanations name an option by letter (“option B”). Name the option by its content.' },
  ].filter((f) => f.count != null);
  const toFix = findings.reduce((sum, f) => sum + f.count, 0);

  return (
    <Card as="section" elevated padding="md" className="flex flex-col gap-4" aria-labelledby="answer-positions-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <h3 id="answer-positions-title" className="text-h3 text-textMain flex items-center gap-2">
            <ListChecks size={18} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-text)]" /> How the questions are stored
          </h3>
          <p className="text-sm text-muted2 max-w-prose">
            Faults that stop a question from being graded or shown properly. Open a listed one to fix it here.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => { setFixNote(''); check(); }} loading={status === 'loading'} disabled={status === 'loading'}>
          {audit ? 'Check again' : 'Check the bank'}
        </Button>
      </header>

      {status === 'error' && <p className="text-sm" role="alert" style={{ color: 'var(--accent-danger)' }}>Couldn’t check the bank. Try again.</p>}
      {edit.loadingId && <p className="text-xs text-muted2" role="status">Opening the question…</p>}
      {!editing && edit.error && <p className="text-sm" role="alert" style={{ color: 'var(--accent-danger)' }}>{edit.error}</p>}
      <QuestionEditModal question={editing} onChange={setEditing} onClose={closeEditor} onSave={saveEdit} saving={edit.saving} error={edit.error} />

      {audit && (
        <div className="flex flex-col gap-5" aria-live="polite">
          <p className="text-sm text-textMain tabular-nums">
            {toFix ? `${n(toFix)} to fix` : 'Nothing to fix'} in {n(audit.total)} live questions{audit.checkedAt ? ` · checked ${new Date(audit.checkedAt).toLocaleString()}` : ''}
          </p>
          {fixNote && <p className="text-sm text-textMain" role="status">{fixNote}</p>}
          <ul className="flex flex-col gap-4 empty:hidden">
            {findings.filter((f) => f.count > 0).map((f) => (
              <Finding key={f.id} count={f.count} ids={audit.samples[f.id]} onOpen={open}>{f.count === 1 ? f.one : f.many}</Finding>
            ))}
            <KeyFixes
              key={audit.checkedAt}
              fixes={audit.keyFixes}
              onFixed={({ fixed, skipped }) => {
                // A key that is already its option's text is done, whoever fixed it.
                const doneIds = [...fixed, ...skipped.filter((k) => k.reason === 'already-an-option').map((k) => k.id)];
                const done = doneIds.length;
                const left = skipped.length - (done - fixed.length);
                setFixNote(`Fixed ${done} ${done === 1 ? 'answer' : 'answers'}${left ? `; ${left} had changed since the check and ${left === 1 ? 'was' : 'were'} left alone` : ''}.`);
                // Those keys can be graded now; none of the ones tried is offered again.
                keep({
                  ...audit,
                  positions: { ...p, missing: Math.max(0, p.missing - done) },
                  samples: { ...audit.samples, missing: without(audit.samples.missing, doneIds) },
                  keyFixes: without(audit.keyFixes, [...fixed, ...skipped.map((k) => k.id)]),
                });
              }}
            />
          </ul>
          <ul className="flex flex-col gap-1.5 text-sm text-muted2 empty:hidden" aria-label="Checked and fine">
            {findings.filter((f) => f.count === 0).map((f) => (
              <li key={f.id} className="flex items-start gap-2">
                <Check size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 mt-0.5" style={{ color: 'var(--accent-success)' }} /> {f.fine}
              </li>
            ))}
          </ul>

          <section aria-label="Where the answers are stored" className="flex flex-col gap-3 border-t border-border pt-4">
            <p className="text-eyebrow">Where the answers are stored</p>
            <Grid as="ul" kind="kpi" aria-label="Correct answer by position">
              {LETTERS.map((l) => (
                <li key={l} className="flex flex-col gap-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold text-textMain">{l}</span>
                    <span className="text-muted2 tabular-nums">{audit.shares[l]}% · {n(p[l])}</span>
                  </div>
                  <ProgressIndicator value={audit.shares[l]} size="sm" tone={audit.shares[l] > 35 ? 'amber' : 'velocity'} ariaLabel={`Answer at ${l}: ${audit.shares[l]}% of questions`} />
                </li>
              ))}
            </Grid>
            <p className="text-sm text-muted2 max-w-prose">
              Learners see the choices in a new order each sitting, so an uneven split gives nothing away.
              {p.fixedOrder > 0 && ` ${n(p.fixedOrder)} ${p.fixedOrder === 1 ? 'question keeps' : 'questions keep'} the stored order, because an option points at others (“Both A and B”).`}
            </p>
          </section>
        </div>
      )}
    </Card>
  );
}
