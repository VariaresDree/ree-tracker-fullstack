// Admin › Question bank › Fix: how much of the bank has been checked, and the
// switch for the server's hourly check (services/answerCheck.js). The in-app AI
// answers each unchecked question without being told the key; one it agrees with
// is marked, and one it twice disagrees with is listed below to settle. Checking
// was 25 questions at a time through another AI, by hand (2026-12-29).
import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Card, Grid, ProgressIndicator, SegmentedControl, Skeleton } from '../../../components/ui';
import { ListChecks } from '../../../components/ui/icons';
import { apiRequest } from '../../../services/dbQueries';

const FLAG = 'answer-check';
// The older questions an AI wrote, which another AI checked with the key in view (2026-12-30).
const AGAIN_FLAG = 'answer-recheck';
// Pressed by hand: enough to see it work, not enough to use up the day's free AI.
const ROUNDS = 10;
const n = (x) => Number(x || 0).toLocaleString();
const when = (at) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const fetchStatus = () => apiRequest('/api/questions/answer-check', 'GET', null, { timeoutMs: 30_000 });
const runBatch = () => apiRequest('/api/questions/answer-check/run', 'POST', {}, { timeoutMs: 240_000 });

/** What the last hourly run did, in a line. */
function lastLine(run) {
  const s = run?.summary;
  if (!s || s.skipped) return null;
  if (s.done && !s.asked) return `Last run ${when(run.startedAt)}: nothing was left to check.`;
  return `Last run ${when(run.startedAt)}: ${n(s.asked)} answered, ${n(s.checked)} agreed, ${n(s.listed)} to settle.${s.stopped ? ' It stopped early because the AI was busy; it goes on next hour.' : ''}`;
}

export default function BankCheck({ onListed }) {
  const [status, setStatus] = useState(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(null); // { asked, checked, listed } while pressed by hand
  const stop = useRef(false);

  const load = useCallback(() => fetchStatus().then((s) => { setStatus(s); setFailed(false); }).catch(() => setFailed(true)), []);
  useEffect(() => { load(); return () => { stop.current = true; }; }, [load]);

  const change = async (value) => {
    const enabled = value === 'on';
    setSaving(true);
    try {
      await apiRequest(`/api/config/flags/${FLAG}`, 'PUT', { enabled, description: 'The in-app AI answers unchecked questions, a few batches an hour.' });
      setStatus((s) => s && { ...s, enabled });
      toast.success(enabled ? 'The hourly check is on. It starts at the next hour.' : 'The hourly check is off.');
    } catch (err) {
      toast.error(err.message || 'Couldn’t change it. Try again.');
    } finally { setSaving(false); }
  };

  const changeAgain = async (value) => {
    const enabled = value === 'on';
    setSaving(true);
    try {
      await apiRequest(`/api/config/flags/${AGAIN_FLAG}`, 'PUT', { enabled, description: 'The hourly check goes over the older AI-written questions too.' });
      setStatus((s) => s && { ...s, again: { ...s.again, enabled } });
      toast.success(enabled ? 'The older questions are next, once the unchecked ones are done.' : 'The older questions are left as they are.');
    } catch (err) {
      toast.error(err.message || 'Couldn’t change it. Try again.');
    } finally { setSaving(false); }
  };

  const checkNow = async () => {
    stop.current = false;
    const sum = { asked: 0, checked: 0, listed: 0 };
    setNow({ ...sum });
    try {
      for (let i = 0; i < ROUNDS && !stop.current; i += 1) {
        const r = await runBatch();
        for (const k of Object.keys(sum)) sum[k] += r[k] || 0;
        setNow({ ...sum });
        if (r.done || r.stopped) break;
      }
      toast.success(`${n(sum.asked)} answered: ${n(sum.checked)} agreed, ${n(sum.listed)} to settle.`);
    } catch (err) {
      toast.error(err.message || 'The check stopped. What it had finished is kept.');
    } finally {
      setNow(null);
      if (sum.asked) load();
      if (sum.listed) onListed?.();
    }
  };

  const total = status?.subjects.reduce((t, s) => t + s.total, 0) || 0;
  const checked = status?.subjects.reduce((t, s) => t + s.checked, 0) || 0;
  const left = total - checked;
  const older = status?.again?.left || 0;
  const seen = status?.again?.seen || 0;

  return (
    <Card as="section" elevated padding="md" className="flex flex-col gap-5 min-w-0" aria-labelledby="bank-check-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <h3 id="bank-check-title" className="text-h3 text-textMain flex items-center gap-2">
            <ListChecks size={18} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-text)]" /> Checking the bank
          </h3>
          <p className="text-sm text-muted2 mt-1 max-w-prose">
            Every hour from 6 AM to 11 PM, the in-app AI answers some unchecked questions without seeing the key. Where it agrees, the question is marked checked. Where it still disagrees after a second look, it’s listed below for you.
          </p>
        </div>
        {status && (
          <SegmentedControl size="sm" label="Hourly check" value={status.enabled ? 'on' : 'off'} onChange={change}
            options={[{ value: 'on', label: 'On', disabled: saving }, { value: 'off', label: 'Off', disabled: saving }]} />
        )}
      </div>

      {!status && !failed && <Skeleton className="h-28" />}
      {failed && !status && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm" style={{ color: 'var(--accent-danger)' }}>Couldn’t load how far the check has got.</p>
          <Button size="sm" variant="secondary" onClick={load}>Try again</Button>
        </div>
      )}
      {status && (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2 text-textMain">
            <span className="text-display text-3xl tabular-nums">{total ? Math.floor((checked / total) * 100) : 0}%</span>
            <span className="text-sm">checked · <span className="tabular-nums">{left > 0 ? `${n(left)} of ${n(total)} questions left` : `all ${n(total)} questions`}</span></span>
          </p>
          <Grid kind="cards" gap="sm">
            {status.subjects.map((s) => (
              <ProgressIndicator key={s.subject} value={s.checked} max={s.total}
                tone={s.checked >= s.total ? 'success' : 'velocity'}
                ariaLabel={`${s.subject}: ${n(s.checked)} of ${n(s.total)} checked`}
                label={<><span className="font-semibold text-textMain">{s.subject}</span> · {s.checked >= s.total ? 'all checked' : `${n(s.total - s.checked)} left`}</>} />
            ))}
          </Grid>
          <div className="flex flex-wrap items-center gap-3">
            {now ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => { stop.current = true; }}>Stop after this batch</Button>
                <p role="status" className="text-sm text-textMain tabular-nums">Asking the AI… {n(now.asked)} answered, {n(now.checked)} agreed, {n(now.listed)} to settle</p>
              </>
            ) : (left > 0 || (status.again?.enabled && older > 0)) && <Button size="sm" variant="secondary" onClick={checkNow}>Check some now</Button>}
            {!now && lastLine(status.lastRun) && <p className="text-sm text-muted2">{lastLine(status.lastRun)}</p>}
          </div>
          {older > 0 && (
            <div className="flex flex-wrap items-start justify-between gap-3 border-t border-border pt-4">
              <div className="min-w-0 flex-1 basis-72">
                <p className="text-sm font-semibold text-textMain">Go over the older ones again</p>
                <p className="text-sm text-muted2 mt-0.5 max-w-prose">
                  <span className="tabular-nums">{n(older)}</span> older questions written by an AI were checked by another AI that could see the key. This answers them without it, once the unchecked ones are done.{seen > 0 && ` The ${n(seen)} learners have answered go first.`}
                </p>
              </div>
              <SegmentedControl size="sm" label="Go over the older ones again" value={status.again.enabled ? 'on' : 'off'} onChange={changeAgain}
                options={[{ value: 'on', label: 'On', disabled: saving }, { value: 'off', label: 'Off', disabled: saving }]} />
            </div>
          )}
        </>
      )}
    </Card>
  );
}
