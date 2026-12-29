// src/features/admin/health/systemState.js
//
// System in one glance: AI, the scheduled jobs, the versions and the errors, each as
// good, worth a look, or broken, with one line saying why. Pure.
export const JOB_LABEL = { reminders: 'Daily reminders', 'subtopic-tags': 'Subtopic tagging', 'answer-check': 'Answer check' };
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** How one scheduled job is doing: { tone, text }. */
export function jobStatus(j) {
  if (!j.last) return { tone: 'neutral', text: 'No run yet' };
  if (!j.last.ok) return { tone: 'danger', text: 'Failed' };
  if (j.late) return { tone: 'amber', text: 'Late' };
  return { tone: 'success', text: 'On time' };
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`);

function aiLine(status) {
  if (!status?.tasks) return { state: 'unknown', text: 'Not checked yet.' };
  const tasks = Object.values(status.tasks);
  const by = (...states) => tasks.filter((t) => states.includes(t.state)).map((t) => t.label);
  const down = by('down', 'missing', 'unconfigured');
  if (down.length) return { state: 'bad', text: `No model can answer for ${list(down)}.` };
  const strained = by('backup', 'slow', 'degraded');
  if (strained.length) return { state: 'look', text: `${list(strained)}: slow, or on a backup model. Still answering.` };
  // The server remembers calls only since it started, and calls a model nobody has used fine.
  const used = tasks.filter((t) => t.chain?.some((m) => m.calls > 0)).length;
  if (!used) return { state: 'unknown', text: 'Not used since the server started. AI models can test them.' };
  return { state: 'good', text: `${used} of ${tasks.length} features used since the server started, and answering.` };
}

function jobsLine(jobs, pushOn) {
  if (!jobs?.length) return { state: 'unknown', text: 'Not checked yet.' };
  const named = (tone) => jobs.filter((j) => jobStatus(j).tone === tone).map((j) => JOB_LABEL[j.job] || j.job);
  const [failed, late, never] = ['danger', 'amber', 'neutral'].map(named);
  if (failed.length) return { state: 'bad', text: `${list(failed)} failed last time.` };
  if (late.length) return { state: 'look', text: `${list(late)}: no run for over two hours.` };
  if (pushOn === false) return { state: 'look', text: 'Running, but push reminders are off, so none are sent.' };
  if (never.length) return { state: 'look', text: `${list(never)}: no run recorded yet.` };
  return { state: 'good', text: `All ${jobs.length} on time.` };
}

function versionsLine(versions, current) {
  const of = (all) => all.reduce((n, v) => n + v.people, 0);
  const old = of(versions.filter((v) => v.version !== current));
  if (!versions.length) return { state: 'unknown', text: 'No one opened the app in the last 7 days.' };
  // Not a fault: a phone updates itself when the app is next opened.
  return { state: 'good', text: old ? `${plural(old, 'person', 'people')} last used another version. It updates when they open the app.` : 'Everyone is on this version.' };
}

function errorsLine(errors, now) {
  if (!errors.length) return { state: 'good', text: 'None reported.' };
  const recent = errors.filter((e) => now - new Date(e.lastSeenAt).getTime() < WEEK_MS).length;
  if (recent) return { state: 'look', text: `${plural(recent, 'kind')} in the last 7 days.` };
  return { state: 'good', text: `None in the last 7 days. ${plural(errors.length, 'older one')} to dismiss.` };
}

/** @returns {Array<{ id: string, label: string, state: 'good' | 'look' | 'bad' | 'unknown', text: string }>} */
export function glanceOf({ ai, jobs, pushOn, versions, errors, current, now }) {
  return [
    { id: 'ai', label: 'AI', ...aiLine(ai) },
    { id: 'jobs', label: 'Scheduled jobs', ...jobsLine(jobs, pushOn) },
    { id: 'versions', label: 'App versions', ...versionsLine(versions, current) },
    { id: 'errors', label: 'Errors', ...errorsLine(errors, now) },
  ];
}

/** The line above them. */
export function verdictOf(lines) {
  const bad = lines.filter((l) => l.state === 'bad').length;
  const look = lines.filter((l) => l.state === 'look').length;
  const unknown = lines.filter((l) => l.state === 'unknown').length;
  if (bad) return `${plural(bad, 'thing')} not working`;
  if (look) return `Working, with ${plural(look, 'thing')} to look at`;
  return unknown ? `Nothing wrong found, ${unknown} not checked` : 'Everything is working';
}
