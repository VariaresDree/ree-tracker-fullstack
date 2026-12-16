// Small pure rules for assigned exams, shared by the builder and its tests.
import { boardPaceSeconds, matchOption, normalizeSubject, toDisplaySubject } from '@ree/shared';

// The server's limits (backend schemas/assignedExamSchemas.js): any size up to
// a full PRC board's worth, any time up to a day.
export const MIN_ITEMS = 1;
export const MAX_ITEMS = 300;
export const MAX_MINUTES = 24 * 60;

/** The board's pace for these questions, in whole minutes (at least one). */
export function paceMinutes(questions) {
  const secs = questions.reduce((sum, q) => sum + (boardPaceSeconds(normalizeSubject(q.subject)) || 180), 0);
  return Math.max(1, Math.round(secs / 60));
}

/** An exam's length as people say it: "45 min", "2 h", "2 h 24 min". */
export function examLength(secs) {
  const m = Math.max(1, Math.round((secs || 0) / 60));
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

/** "Math 12 · EE 28": how many of each subject, in the order they were picked. */
export function subjectMix(questions) {
  const counts = {};
  for (const q of questions) {
    const s = toDisplaySubject(normalizeSubject(q.subject));
    counts[s] = (counts[s] || 0) + 1;
  }
  return Object.entries(counts).map(([s, n]) => `${s} ${n}`).join(' · ');
}

export const PASS = 70; // the board's passing general average

/** The simulator's state to pick up the timed sitting left on this device. */
export const RESUME = { resumeDraft: true };

/** "Best 78% · 2 tries"; null before the first. */
export function triesLine(mine) {
  if (!mine) return null;
  return `Best ${mine.best}% · ${mine.attempts} ${mine.attempts === 1 ? 'try' : 'tries'}`;
}

/** "Class average 64% · 12 took it". The server sends it only once the learner has sat it and 3 have. */
export const classLine = (c) => (c ? `Class average ${c.average}% · ${c.takers} took it` : null);

/** "Fri, Nov 28, 8:00 AM", in this device's time. */
export const whenLabel = (at) => new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** An instant as a datetime-local field's value (this device's time), or ''. */
export function toLocalInput(at) {
  if (!at) return '';
  const d = new Date(at);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local field's value (this device's time) as an instant, or null. */
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);

// Learners see open exams first, then the ones still to open, then the rest.
const AVAILABILITY_ORDER = { open: 0, upcoming: 1, locked: 2, closed: 3 };
export const byAvailability = (a, b) => (AVAILABILITY_ORDER[a.availability] ?? 0) - (AVAILABILITY_ORDER[b.availability] ?? 0);

/**
 * When an exam can be taken, in a line: null when there is nothing to say
 * (open, with no closing date).
 */
export function availabilityLine(exam) {
  switch (exam.availability) {
    case 'locked': return 'Your reviewer has locked it for now.';
    case 'upcoming': return `Opens ${whenLabel(exam.opensAt)}`;
    case 'closed': return exam.closesAt ? `Closed ${whenLabel(exam.closesAt)}` : 'Closed';
    default: return exam.closesAt ? `Closes ${whenLabel(exam.closesAt)}` : null;
  }
}

/** When a set became available, in ms: the later of its publish and open times (0 when neither is set). */
export const availableAt = (exam) => Math.max(Date.parse(exam?.publishedAt) || 0, Date.parse(exam?.opensAt) || 0);

/**
 * New for a learner: open now, not done, and available after `seenAt` (their
 * previous visit to Assigned). Without a seen time nothing counts as new.
 */
export function isNewFor(exam, seenAt) {
  const seen = seenAt ? Date.parse(seenAt) : NaN;
  if (Number.isNaN(seen)) return false;
  return (exam.availability ?? 'open') === 'open' && availableAt(exam) > seen && !isDone(exam);
}

/** The exams that are new for this learner (Today's line, the tab's badge). */
export const newExams = (items, seenAt) => (items || []).filter((e) => isNewFor(e, seenAt));

/** Where a set sits for this learner: 'todo', 'taken', 'upcoming' or 'shut'. */
export function learnerSection(exam) {
  const state = exam.availability ?? 'open';
  if (state === 'upcoming') return 'upcoming';
  if (state !== 'open') return 'shut';
  return isDone(exam) ? 'taken' : 'todo';
}

/** Done: taken timed at least once, or every item answered (untimed practice counts). */
export const isDone = (exam) => !!exam?.mine || (exam?.practised?.answered ?? 0) >= (exam?.itemCount || Infinity);

/** "Practised 120 of 294 · 78% right": the set's items answered in any mode, each by its latest answer. */
export function practisedLine(practised, itemCount) {
  if (!practised?.answered) return null;
  return `Practised ${practised.answered} of ${itemCount} · ${Math.round((practised.right / practised.answered) * 100)}% right`;
}


/** "Trigonometry, Algebra and 2 more": what an exam covers, biggest share first. */
export function topicsLine(topics, max = 2) {
  const names = (topics || []).map((t) => t.topic);
  if (names.length <= max + 1) return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] || '');
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}


const SUBJECT_TAG = /\s*\((?:MATH|ESAS|EE)\)/gi;
/**
 * A set's title inside its topic card: "Algebra - Test (MATH) CG2026A" under
 * Algebra reads "Test CG2026A"; "Fault Analysis - Test (EE) CG2026A" under
 * Power System Analysis keeps its handout's name, without the subject tag the
 * tab already gives. Anything else stays as the reviewer wrote it.
 */
export function shortTitle(title, moduleName) {
  let t = String(title ?? '').replace(SUBJECT_TAG, '');
  if (moduleName) {
    const name = moduleName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    t = t.replace(new RegExp(`^${name}\\s*[-–—:]\\s*`, 'i'), '');
  }
  return t.replace(/\s+/g, ' ').trim() || title;
}

/** "Import 40 questions and 2 sets", or "Replace 348 explanations" for a pack that only re-does them. */
export function importLabel(p) {
  const parts = [];
  if (p.questions.new > 0 || (!p.questions.updated && !p.sets.length)) parts.push(`${p.questions.new} questions`);
  if (p.questions.updated > 0) parts.push(`${p.questions.updated} explanations`);
  if (p.sets.length) parts.push(`${p.sets.length} ${p.sets.length === 1 ? 'set' : 'sets'}`);
  const verb = p.questions.updated > 0 && p.questions.new === 0 && !p.sets.length ? 'Replace' : 'Import';
  return `${verb} ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}`;
}

/**
 * A pack's problems for the preview: the pack-wide ones first, then each
 * item's, in the handout's order. "Item 12: …" and "Item 12 appears twice …"
 * file under 12. [{ ref: string|null, lines: string[] }].
 */
export function groupProblems(problems) {
  const general = [];
  const byRef = new Map();
  for (const p of problems || []) {
    const m = /^Item (\S+?)(?::\s*|\s+)(.*)$/.exec(p);
    if (!m) { general.push(p); continue; }
    if (!byRef.has(m[1])) byRef.set(m[1], []);
    byRef.get(m[1]).push(m[2]);
  }
  const items = [...byRef].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([ref, lines]) => ({ ref, lines }));
  return [...(general.length ? [{ ref: null, lines: general }] : []), ...items];
}

const KEY_LETTERS = 'ABCDEF';
/** The choice a pack item's answer names, by its text or its letter (A to F), as the server reads it; null when none. */
export function keyOf(q) {
  const options = q?.options || [];
  const byText = matchOption(q?.answer, options);
  if (byText) return byText;
  const letter = /^\(?([A-Fa-f])[).]?$/.exec(String(q?.answer ?? '').trim());
  const at = letter ? KEY_LETTERS.indexOf(letter[1].toUpperCase()) : -1;
  return at >= 0 && at < options.length ? options[at] : null;
}

/** A problem as the server words it, without its markdown (**Key idea:** reads Key idea:). */
export const plainProblem = (p) => String(p).replace(/\*\*/g, '');
