// Admin › Question bank › Fix › Questions to check (2026-11-16): signs that a
// live key is wrong, and one tap to settle each (server services/keyCheck.js).
// Every question had been through "Fix questions with another AI", yet two EE
// keys were still wrong while their own explanations worked out the right
// option. The strongest sign leads: the explanation itself names another option.
//
// Settling many (2026-11-16): a filter by kind, a tick on each, "Tick all",
// and one bar to keep them as they are, use each explanation's answer, or take
// them out of the bank (POST /key-checks/resolve-bulk). Duplicates show which
// two options read the same, and can be marked "They differ".
//
// Repeats (2026-12-26): the same question in the bank twice, both wordings
// shown. "Keep one" merges the copy into the one that stays (server
// services/repeats.js); one button merges every copy with the same words in the
// same order. The rest name the words that differ, so a page is a quick read.
//
// Two keys (2026-12-28): one question in the bank twice, and the copies disagree.
// Both keys and explanations show; the one tapped becomes the key of both.
//
// The AI disagrees (2026-12-29): one the hourly check (server services/answerCheck.js)
// answered another way twice, with the solution it would give. Taking its answer takes that too.
import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, EmptyState, Grid, SegmentedControl, Skeleton, StatusPill, StickyToolbar } from '../../components/ui';
import { Check, Layers, Pencil, RefreshCw, ShieldAlert, Trash2 } from '../../components/ui/icons';
import LatexRenderer from '../../components/LatexRenderer';
import ReadingMarkdown from '../../components/ReadingMarkdown';
import ExplanationBody from '../quiz/ExplanationBody';
import QuestionEditModal from '../library/QuestionEditModal';
import { apiRequest, fetchQuestionById, updateQuestionInBank } from '../../services/dbQueries';

const fetchChecks = () => apiRequest('/api/questions/key-checks', 'GET', null, { timeoutMs: 30_000 });
const runScan = () => apiRequest('/api/questions/key-checks/scan', 'POST', {}, { timeoutMs: 120_000 });
const settle = (id, body) => apiRequest(`/api/questions/key-checks/${encodeURIComponent(id)}/resolve`, 'POST', body, {
  timeoutMs: 45_000,
  idempotencyKey: crypto?.randomUUID?.() ?? `${id}-${Date.now()}`,
});

const settleMany = (ids, action) => apiRequest('/api/questions/key-checks/resolve-bulk', 'POST', { ids, action }, {
  timeoutMs: 120_000,
  idempotencyKey: crypto?.randomUUID?.() ?? `bulk-${Date.now()}`,
});

const mergeExact = () => apiRequest('/api/questions/key-checks/merge-exact', 'POST', {}, {
  timeoutMs: 120_000,
  idempotencyKey: crypto?.randomUUID?.() ?? `exact-${Date.now()}`,
});

const REPEAT = 'repeats-another';
const TWO_KEYS = 'two-answers';
const isRepeat = (item) => item.reason === REPEAT;
const AI_DISAGREES = 'ai-disagrees';
const NEEDS_CONTEXT = 'needs-context'; // "In Prob. 23, …": edit it so it stands alone
const KEY_REASONS = ['explanation-names-other', AI_DISAGREES, 'learners-chose-other'];
const KINDS = [
  { value: 'explanation-names-other', label: 'Explanation disagrees' },
  { value: AI_DISAGREES, label: 'AI disagrees' },
  { value: TWO_KEYS, label: 'Two keys' },
  { value: NEEDS_CONTEXT, label: 'Something missing' },
  { value: 'explanation-doubts', label: 'Explanation in doubt' },
  { value: 'learners-chose-other', label: 'Learners disagree' },
  { value: 'duplicate-options', label: 'Same options' },
  { value: REPEAT, label: 'Repeats' },
];
const n = (x) => Number(x || 0).toLocaleString();
const plural = (k, one, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;
const letter = (i) => String.fromCharCode(65 + i);
const when = (at) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** What a merge did, in a sentence. */
const mergedLine = (res) => `${plural(res.settled ?? res.closed ?? 1, 'copy', 'copies')} merged.${res.exams ? ` ${plural(res.exams, 'assigned exam')} updated.` : ''}`;

/** What the finding says, in a line. */
function headline(item) {
  const d = item.detail || {};
  if (item.reason === 'explanation-names-other') return { tone: 'danger', text: 'Its explanation works out another option' };
  if (item.reason === AI_DISAGREES) return { tone: 'danger', text: d.option ? 'The AI answered another option, twice' : 'The AI found no right choice, twice' };
  if (item.reason === TWO_KEYS) return { tone: 'danger', text: 'In the bank twice, with two different keys' };
  if (item.reason === NEEDS_CONTEXT) return { tone: 'danger', text: 'It leans on something the learner can’t see' };
  if (item.reason === 'explanation-doubts') return { tone: 'danger', text: 'Its explanation says the numbers or choices don’t fit' };
  if (item.reason === 'learners-chose-other') return { tone: 'amber', text: `${n(d.chose)} of ${n(d.learners)} learners chose another option` };
  if (isRepeat(item)) return { tone: 'neutral', text: d.exact ? 'The same question twice' : 'The same question, reworded' };
  const [a, b] = Array.isArray(d.options) ? d.options : [];
  return { tone: 'neutral', text: a != null ? `Options ${letter(a)} and ${letter(b)} are the same answer` : 'Two options are the same answer' };
}
/** Whether a finding names the option to use: its explanation's, or the AI's. */
const namesOption = (item) => ['explanation-names-other', AI_DISAGREES].includes(item.reason) && item.question.options.includes(item.detail?.option);

function CheckCard({ item, busy, selected, onSelect, onSettle, onEdit }) {
  const { question: q, detail, reason, picks = [], other } = item;
  const twoKeys = reason === TWO_KEYS;
  const twins = reason === 'duplicate-options' && Array.isArray(detail?.options) ? detail.options : [];
  const [confirmRemove, setConfirmRemove] = useState(false);
  const byAi = reason === AI_DISAGREES;
  const named = namesOption(item) ? detail.option : null;
  const crowd = reason === 'learners-chose-other' ? detail?.option : null;
  const learnersOn = (o) => picks.find((p) => p.option === o)?.learners || 0;
  const head = headline(item);
  // Its own key first, then the other copy's.
  const keys = twoKeys && other ? [q.answer, other.option] : [];
  // The two solutions a decision needs, side by side and open; any other is folded.
  const versus = byAi && detail?.explanation ? [['The bank’s solution', q.fixedExplanation], ['The AI’s solution', detail.explanation]] : [];
  const explanations = versus.length ? [] : [[twoKeys ? 'This copy’s explanation' : 'Whole explanation', q.fixedExplanation], ['The other copy’s explanation', other?.fixedExplanation]].filter(([, text]) => text);
  const namedIndex = named ? q.options.indexOf(named) : -1;
  return (
    <li>
      <Card padding="md" className="flex flex-col gap-3 min-w-0">
        <div className="flex items-start gap-1">
          <label className="shrink-0 inline-flex items-center justify-center w-7 h-7 -ml-1.5 pointer-coarse:w-11 pointer-coarse:h-11 pointer-coarse:-my-2 cursor-pointer">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)] cursor-pointer" checked={selected} onChange={(e) => onSelect(item.id, e.target.checked)} aria-label={`Tick: ${q.text.slice(0, 60)}`} />
          </label>
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 pt-0.5">
            <StatusPill tone={head.tone}>{head.text}</StatusPill>
            <Badge tone="neutral">{q.subject} · {q.subtopic}</Badge>
          </div>
        </div>
        <div className="reading text-sm text-textMain math-scroll-mobile min-w-0 [&_p]:!m-0"><ReadingMarkdown text={q.text} /></div>
        {twoKeys && (
          <div className="min-w-0">
            <p className="text-eyebrow text-muted2 mb-0.5">The other copy</p>
            <div className="reading text-sm text-textMain math-scroll-mobile min-w-0 [&_p]:!m-0">
              {other ? <ReadingMarkdown text={other.text} /> : 'The other copy has changed or left the bank. Check the bank again.'}
            </div>
          </div>
        )}
        <ol className="flex flex-col gap-1 text-sm min-w-0" aria-label="Options">
          {q.options.map((o, i) => {
            const isKey = o === q.answer;
            const twin = twins.includes(i) ? twins.find((j) => j !== i) : null;
            const flagged = o === named || o === crowd || twin != null || keys.includes(o);
            return (
              <li key={i} className={`flex flex-wrap items-baseline gap-2 min-w-0 rounded-[var(--radius-sm)] px-1.5 py-1 ${isKey ? 'font-semibold text-textMain' : 'text-muted2'}`}
                style={flagged ? { background: 'color-mix(in srgb, var(--color-reeAmber) 14%, transparent)' } : undefined}>
                <span className="font-mono opacity-60 shrink-0">{letter(i)}.</span>
                <div className="reading min-w-0 grow basis-48"><ReadingMarkdown text={o} /></div>
                {isKey && <Badge tone="success" className="shrink-0"><Check size={12} strokeWidth={2.5} aria-hidden="true" /> Key</Badge>}
                {o === named && <Badge tone="signal" className="shrink-0">{byAi ? 'AI’s answer' : 'Explanation’s answer'}</Badge>}
                {keys[1] === o && <Badge tone="signal" className="shrink-0">The other copy’s key</Badge>}
                {twin != null && <Badge tone="amber" className="shrink-0">Same as {letter(twin)}</Badge>}
                {learnersOn(o) > 0 && <span className="shrink-0 tabular-nums">{plural(learnersOn(o), 'learner')}</span>}
              </li>
            );
          })}
        </ol>
        {named && detail?.line && (
          <p className="text-xs text-muted2 min-w-0">
            <span className="text-eyebrow block mb-0.5">Its explanation ends</span>
            <span className="text-sm text-textMain math-scroll-mobile"><LatexRenderer inline content={detail.line} /></span>
          </p>
        )}
        {[NEEDS_CONTEXT, 'explanation-doubts'].includes(reason) && detail?.line && (
          <p className="text-xs text-muted2 min-w-0">
            <span className="text-eyebrow block mb-0.5">{reason === NEEDS_CONTEXT ? 'It says' : 'Its explanation says'}</span>
            <span className="text-sm text-textMain break-words">“…{detail.line}…”</span>
          </p>
        )}
        {byAi && detail?.value && (
          <p className="text-xs text-muted2 min-w-0">
            <span className="text-eyebrow block mb-0.5">The AI works out</span>
            <span className="text-sm text-textMain break-words"><LatexRenderer inline content={detail.value} /></span>
          </p>
        )}
        {byAi && detail?.issue && (
          <p className="text-xs text-muted2 min-w-0">
            <span className="text-eyebrow block mb-0.5">The AI says</span>
            <span className="text-sm text-textMain break-words"><LatexRenderer inline content={detail.issue} /></span>
          </p>
        )}
        {versus.length > 0 && (
          <Grid kind="pair" gap="sm">
            {versus.map(([label, text]) => (
              <section key={label} aria-label={label} className="min-w-0 rounded-[var(--radius-default)] border border-border bg-bg p-3">
                <p className="text-eyebrow text-muted2 mb-1.5">{label}</p>
                <div className="text-sm leading-relaxed min-w-0">{text ? <ExplanationBody text={text} /> : 'It has none.'}</div>
              </section>
            ))}
          </Grid>
        )}
        {explanations.map(([label, text]) => (
          <details key={label} className="text-xs text-muted2">
            <summary className="cursor-pointer font-medium text-textMain">{label}</summary>
            <div className="mt-2 leading-relaxed min-w-0"><ExplanationBody text={text} /></div>
          </details>
        ))}
        <div className="flex flex-wrap gap-2">
          {named && namedIndex >= 0 && (
            <Button size="sm" onClick={() => onSettle(item, { action: 'use-option', answer: named }, `Key changed to ${letter(namedIndex)}.`)} disabled={busy} loading={busy}>
              Make {letter(namedIndex)} the key
            </Button>
          )}
          {keys.map((k) => {
            const at = letter(q.options.indexOf(k));
            return <Button key={k} size="sm" onClick={() => onSettle(item, { action: 'use-option', answer: k }, `Both copies now have ${at} as the key.`)} disabled={busy} loading={busy}>{at} is right</Button>;
          })}
          <Button size="sm" variant="secondary" onClick={() => onSettle(item, { action: 'keep' }, 'Kept. It won’t come back unless the question changes.')} disabled={busy}>
            {twoKeys || reason === 'duplicate-options' ? 'They differ' : [NEEDS_CONTEXT, 'explanation-doubts'].includes(reason) ? 'It’s fine' : 'Key is right'}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onEdit(item)} disabled={busy}><Pencil size={14} strokeWidth={1.75} aria-hidden="true" /> Edit</Button>
          {confirmRemove ? (
            <>
              <Button size="sm" variant="ghost" tone="danger" onClick={() => onSettle(item, { action: 'remove' }, 'Taken out of the bank.')} disabled={busy}>Take it out of the bank</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)} disabled={busy}>Keep it</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" tone="danger" onClick={() => setConfirmRemove(true)} disabled={busy}><Trash2 size={14} strokeWidth={1.75} aria-hidden="true" /> Remove</Button>
          )}
        </div>
      </Card>
    </li>
  );
}

/** One question the bank has twice: both wordings, and the choices and key they share. */
function RepeatCard({ item, busy, selected, onSelect, onSettle }) {
  const { question: q, keep, apart } = item;
  const head = headline(item);
  const copies = [['Stays', keep?.text], ['Merged into it', q.text]];
  return (
    <li>
      <Card padding="md" className="flex flex-col gap-3 min-w-0">
        <div className="flex items-start gap-1">
          <label className="shrink-0 inline-flex items-center justify-center w-7 h-7 -ml-1.5 pointer-coarse:w-11 pointer-coarse:h-11 pointer-coarse:-my-2 cursor-pointer">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)] cursor-pointer" checked={selected} onChange={(e) => onSelect(item.id, e.target.checked)} aria-label={`Tick: ${q.text.slice(0, 60)}`} />
          </label>
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 pt-0.5">
            <StatusPill tone={head.tone}>{head.text}</StatusPill>
            <Badge tone="neutral">{q.subject} · {q.subtopic}</Badge>
          </div>
        </div>
        <dl className="flex flex-col gap-2 min-w-0">
          {copies.map(([label, text]) => (
            <div key={label} className="min-w-0">
              <dt className="text-eyebrow text-muted2 mb-0.5">{label}</dt>
              <dd className="reading text-sm text-textMain math-scroll-mobile min-w-0 [&_p]:!m-0">{text ? <ReadingMarkdown text={text} /> : 'That copy is no longer in the bank. Check the bank again.'}</dd>
            </div>
          ))}
        </dl>
        {apart && (
          <p className="text-xs text-muted2 min-w-0 break-words">
            {apart.stays.length + apart.goes.length === 0
              ? 'The same words, in another order or with other signs.'
              : <>Words apart: {[apart.stays, apart.goes].map((w, i) => (
                <span key={i}>{i > 0 && ' → '}<span className="text-textMain font-medium">{w.join(', ') || 'none'}</span></span>
              ))}</>}
          </p>
        )}
        <p className="text-xs text-muted2 min-w-0">
          {item.detail?.otherChoices ? 'Their wrong choices differ. Both have the key' : 'Both have the same choices and the key'} <span className="text-textMain font-medium math-scroll-mobile"><LatexRenderer inline content={q.answer} /></span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onSettle(item, { action: 'merge' }, null)} disabled={busy || !keep} loading={busy}>Keep one</Button>
          <Button size="sm" variant="secondary" onClick={() => onSettle(item, { action: 'keep' }, 'Kept both. They won’t come back unless one changes.')} disabled={busy}>They differ</Button>
        </div>
      </Card>
    </li>
  );
}

export default function KeyCheck({ onTotal }) {
  const [state, setState] = useState({ status: 'loading', items: [], total: 0, lastScan: null });
  const [scanning, setScanning] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [editing, setEditing] = useState(null); // { item, question }
  const [edit, setEdit] = useState({ saving: false, error: '' });
  const [kind, setKind] = useState('all');
  const [selected, setSelected] = useState(() => new Set());
  const [bulk, setBulk] = useState(null); // the bulk action running
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false);

  const [confirmExact, setConfirmExact] = useState(false);

  const load = useCallback(() => fetchChecks()
    .then((res) => setState({ status: 'done', ...res }))
    .catch(() => setState((s) => ({ ...s, status: 'error' }))), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (state.status === 'done') onTotal?.(state.total); }, [state.status, state.total, onTotal]);

  const scan = async () => {
    setScanning(true);
    try {
      const res = await runScan();
      toast.success(res.added
        ? `${plural(res.scanned, 'question')} checked: ${n(res.added)} new to look at.`
        : `${plural(res.scanned, 'question')} checked: nothing new.`);
      await load();
    } catch (err) {
      toast.error(err.message || 'The check stopped. Try again.');
    } finally { setScanning(false); }
  };

  // What the server closed: "Key is right" closes only the key findings; the rest close all of the question's.
  const drop = (item, keyOnly = false) => setState((s) => {
    const closes = (x) => x.question.id === item.question.id && (!keyOnly || KEY_REASONS.includes(x.reason));
    const items = s.items.filter((x) => !closes(x));
    return { ...s, items, total: Math.max(0, s.total - (s.items.length - items.length)) };
  });

  const onSettle = async (item, body, message) => {
    setBusyId(item.id);
    try {
      const res = await settle(item.id, body);
      drop(item, body.action === 'keep' && KEY_REASONS.includes(item.reason));
      if (body.action === 'merge') toast.success(mergedLine(res));
      else toast.success(res.regraded ? `${message} ${plural(res.regraded, 'past answer')} regraded.` : message);
    } catch (err) {
      toast.error(err.message || 'Nothing was changed. Try again.');
    } finally { setBusyId(null); }
  };

  const select = (id, on) => setSelected((s) => {
    const next = new Set(s);
    if (on) next.add(id); else next.delete(id);
    return next;
  });

  const BULK_DONE = { keep: 'kept as they are', remove: 'taken out of the bank', 'use-option': 'given the suggested answer' };
  const onBulk = async (action, list) => {
    setBulk(action);
    setConfirmBulkRemove(false);
    try {
      const res = await settleMany(list.map((x) => x.id), action);
      if (res.settled && action === 'merge') toast.success(mergedLine(res));
      else if (res.settled) toast.success(`${plural(res.settled, 'question')} ${BULK_DONE[action]}.${res.regraded ? ` ${plural(res.regraded, 'past answer')} regraded.` : ''}`);
      if (res.failed?.length) toast.error(`${plural(res.failed.length, 'question')} couldn’t be settled: ${res.failed[0].error}`);
      setSelected(new Set());
      await load();
    } catch (err) {
      toast.error(err.message || 'Nothing was changed. Try again.');
    } finally { setBulk(null); }
  };

  const onMergeExact = async () => {
    setBulk('exact');
    setConfirmExact(false);
    try {
      const res = await mergeExact();
      if (res.settled) toast.success(mergedLine(res));
      if (res.failed?.length) toast.error(`${plural(res.failed.length, 'copy', 'copies')} couldn’t be merged: ${res.failed[0].error}`);
      setSelected(new Set());
      await load();
    } catch (err) {
      toast.error(err.message || 'It stopped partway. Reload the list to see what was merged.');
    } finally { setBulk(null); }
  };

  const onEdit = async (item) => {
    setBusyId(item.id);
    try {
      setEditing({ item, question: await fetchQuestionById(item.question.id) });
      setEdit({ saving: false, error: '' });
    } catch (err) {
      toast.error(`Couldn’t open that question: ${err.message}`);
    } finally { setBusyId(null); }
  };
  const saveEdit = async (q) => {
    setEdit({ saving: true, error: '' });
    try {
      await updateQuestionInBank(q.id, q);
      await settle(editing.item.id, { action: 'edited' });
      drop(editing.item);
      toast.success('Saved. The next check looks at it again.');
      setEditing(null);
    } catch (err) {
      setEdit({ saving: false, error: `Couldn’t save: ${err.message}` });
    }
  };

  const { status, items, total, lastScan, byReason = {}, exactRepeats = 0 } = state;
  const kinds = KINDS.filter((k) => byReason[k.value] > 0);
  const shown = useMemo(() => (kind === 'all' ? items : items.filter((x) => x.reason === kind)), [items, kind]);
  const picked = shown.filter((x) => selected.has(x.id));
  const explained = picked.filter(namesOption);
  const copies = picked.filter(isRepeat);
  // A repeat is merged, not removed: removing it would leave a gap in its exams.
  const removable = picked.filter((x) => !isRepeat(x));
  const allPicked = shown.length > 0 && picked.length === shown.length;
  return (
    <section aria-labelledby="key-check-title" className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h3 id="key-check-title" className="text-h3 text-textMain flex items-center gap-2">
          <ShieldAlert size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--accent-danger)' }} /> Questions to check
        </h3>
        <p className="text-sm text-muted2 max-w-prose">
          Signs that a key is wrong, and questions the bank has twice. A key you change regrades past answers. What you keep won’t come back unless the question changes.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-textMain tabular-nums min-w-0" aria-live="polite">
          {lastScan
            ? <>Last checked {when(lastScan.startedAt)}{lastScan.summary?.scanned ? ` · ${plural(lastScan.summary.scanned, 'question')}` : ''}{status === 'done' ? ` · ${n(total)} to look at` : ''}</>
            : 'The bank hasn’t been checked yet.'}
        </p>
        <Button size="sm" variant={lastScan ? 'secondary' : 'primary'} className="ml-auto" onClick={scan} loading={scanning} disabled={scanning}>
          <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" /> {scanning ? 'Checking the bank…' : 'Check the bank'}
        </Button>
      </div>

      {status === 'loading' && <Skeleton className="h-40" />}
      {status === 'error' && <p role="alert" className="text-sm" style={{ color: 'var(--accent-danger)' }}>Couldn’t load the questions to check. Check the connection and open this again.</p>}
      {status === 'done' && items.length === 0 && lastScan && (
        <EmptyState compact title="Nothing to look at" description="No question shows a sign of a wrong key, and none is in the bank twice. Check again after adding or fixing questions." />
      )}
      {kinds.length > 1 && (
        <SegmentedControl
          label="Show"
          size="sm"
          value={kind}
          onChange={(v) => { setKind(v); setConfirmBulkRemove(false); }}
          options={[{ value: 'all', label: `All · ${n(total)}` }, ...kinds.map((k) => ({ value: k.value, label: `${k.label} · ${n(byReason[k.value])}` }))]}
        />
      )}
      {exactRepeats > 0 && (kind === 'all' || kind === REPEAT) && (
        <Card padding="md" className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-textMain min-w-0 flex-1 basis-56">
            <span className="font-semibold tabular-nums">{plural(exactRepeats, 'repeat')}</span> {exactRepeats === 1 ? 'has' : 'have'} the same key as another question, and the same words but for one or two that a copy leaves out. They can be merged without a look.
          </p>
          {confirmExact ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={onMergeExact} disabled={!!bulk}>Merge {n(exactRepeats)}</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmExact(false)} disabled={!!bulk}>Not now</Button>
            </div>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setConfirmExact(true)} loading={bulk === 'exact'} disabled={!!bulk}>
              <Layers size={14} strokeWidth={1.75} aria-hidden="true" /> {bulk === 'exact' ? 'Merging…' : 'Merge the sure ones'}
            </Button>
          )}
        </Card>
      )}
      {shown.length > 1 && (
        <StickyToolbar role="region" aria-label="Settle the ticked ones">
          <label className="inline-flex items-center gap-2 text-sm text-textMain pointer-coarse:min-h-11 cursor-pointer">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)] cursor-pointer" checked={allPicked}
              onChange={(e) => setSelected(e.target.checked ? new Set(shown.map((x) => x.id)) : new Set())} />
            <span className="tabular-nums" aria-live="polite">{picked.length ? `${n(picked.length)} of ${n(shown.length)} ticked` : `Tick all ${n(shown.length)}`}</span>
          </label>
          {picked.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {explained.length > 0 && (
                <Button size="sm" onClick={() => onBulk('use-option', explained)} loading={bulk === 'use-option'} disabled={!!bulk}>
                  Use the suggested answer · {n(explained.length)}
                </Button>
              )}
              {copies.length > 0 && (
                <Button size="sm" onClick={() => onBulk('merge', copies)} loading={bulk === 'merge'} disabled={!!bulk}>
                  Keep one of each · {n(copies.length)}
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => onBulk('keep', picked)} loading={bulk === 'keep'} disabled={!!bulk}>
                <Check size={14} strokeWidth={2} aria-hidden="true" /> Keep as is · {n(picked.length)}
              </Button>
              {removable.length > 0 && (confirmBulkRemove ? (
                <>
                  <Button size="sm" variant="ghost" tone="danger" onClick={() => onBulk('remove', removable)} loading={bulk === 'remove'} disabled={!!bulk}>Take {n(removable.length)} out of the bank</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmBulkRemove(false)} disabled={!!bulk}>Keep them</Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" tone="danger" onClick={() => setConfirmBulkRemove(true)} disabled={!!bulk}>
                  <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" /> Remove · {n(removable.length)}
                </Button>
              ))}
            </div>
          )}
        </StickyToolbar>
      )}
      {shown.length > 0 && (
        <ol className="flex flex-col gap-3">
          {shown.map((item) => {
            const props = { item, busy: busyId === item.id || !!bulk, selected: selected.has(item.id), onSelect: select, onSettle };
            return isRepeat(item) ? <RepeatCard key={item.id} {...props} /> : <CheckCard key={item.id} {...props} onEdit={onEdit} />;
          })}
        </ol>
      )}
      {items.length > 0 && total > items.length && (
        <p className="text-xs text-muted2">Showing {n(items.length)} of {n(total)}. More show as you settle these.</p>
      )}
      <QuestionEditModal
        question={editing?.question || null}
        onChange={(question) => setEditing((e) => ({ ...e, question }))}
        onClose={() => setEditing(null)}
        onSave={saveEdit}
        saving={edit.saving}
        error={edit.error}
      />
    </section>
  );
}
