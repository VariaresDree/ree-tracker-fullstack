// Small pure rules for assigned exams, shared by the builder and its tests.
import { boardPaceSeconds, matchOption, normalizeSubject, toDisplaySubject } from '@ree/shared';
import { APP_URL } from '../../utils/shareText';
import { labelText, setLabel } from './setLabel';

// The server's limits (backend schemas/assignedExamSchemas.js): any size up to
// an objective reviewer of 1,000, any time up to a day.
export const MIN_ITEMS = 1;
export const MAX_ITEMS = 1000;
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

/** The message a group chat gets: what the set is, and a link that opens its Start screen. */
export const shareMessage = (exam, { practice = false } = {}) => `${labelText(setLabel(exam.title))} is ready on REE.ai: ${exam.itemCount} items${practice ? '' : `, ${examLength(exam.timeLimitSecs)}`}.\n${APP_URL}/exams?tab=assigned&start=${encodeURIComponent(exam.id)}`;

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

/** "Your place: #3 of 12 · Class average 64%", by first tries. The server sends it only once the learner has sat it and 3 have. */
export const classLine = (c) => (c ? [Number.isFinite(c.rank) ? `Your place: #${c.rank} of ${c.takers}` : null, `Class average ${c.average}%`, Number.isFinite(c.rank) ? null : `${c.takers} took it`].filter(Boolean).join(' · ') : null);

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

/** How many items are left in a set the learner has started, in any mode; 0 when none is answered, or every one. */
export const leftToPractise = (exam) => {
  const answered = exam?.practised?.answered || 0;
  return answered > 0 ? Math.max(0, exam.itemCount - answered) : 0;
};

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
 * Whether a checked pack is in already, from an earlier try: 'published' (there
 * is nothing left to do), 'draft' (its sets are in but learners can't see them
 * all), or null.
 */
export function alreadyIn(p) {
  const { questions: q, sets } = p;
  if (!sets.length || q.new > 0 || q.updated > 0 || q.tagged > 0 || !sets.every((s) => s.already)) return null;
  return sets.every((s) => s.already === 'published') ? 'published' : 'draft';
}

/** "145 of 149 items": a set's size in a pack's preview, and how many it lists when repeats are left out. */
export const packItems = (s) => `${s.listed ? `${s.items} of ${s.listed}` : s.items} items`;

/**
 * A pack's warnings, the same one said once for all its items: "Items 11, 27,
 * 46: an older bank question has this text …". Items left out of a set come
 * first: the rest are routine, and hid them (2026-12-17).
 */
export function groupWarnings(warnings) {
  const groups = new Map();
  for (const w of warnings || []) {
    const left = /^"(.+)": item (\S+) repeats an earlier item/.exec(w);
    const item = /^Item (\S+?): (.*)$/.exec(w);
    const [key, ref] = left ? [`left:${left[1]}`, left[2]] : item ? [item[2], item[1]] : [w, null];
    if (!groups.has(key)) groups.set(key, { left: !!left, text: left ? null : key, refs: [] });
    if (ref) groups.get(key).refs.push(ref);
  }
  return [...groups.values()].sort((a, b) => b.left - a.left).map(({ left, text, refs }) => {
    const items = `${refs.length === 1 ? 'Item' : 'Items'} ${refs.join(', ')}`;
    if (left) return `${items}: left out, because the set already has the same question with the same choices.`;
    return refs.length ? `${items}: ${text}` : text;
  });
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
