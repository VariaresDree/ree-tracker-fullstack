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

/** The exams a learner can start now and hasn't taken (Today's line, the tab's badge). */
export const newExams = (items) => (items || []).filter((e) => !e.mine && (e.availability ?? 'open') === 'open');

// What kind of set an exam is (backend schemas/assignedExamSchemas.EXAM_KINDS),
// in the order the lists show them.
export const EXAM_KINDS = [
  { value: 'exam', label: 'Exam', plural: 'Exams' },
  { value: 'quiz', label: 'Quiz', plural: 'Quizzes' },
  { value: 'problem-set', label: 'Problem set', plural: 'Problem sets' },
  { value: 'practice-set', label: 'Practice set', plural: 'Practice sets' },
];
export const kindOf = (value) => EXAM_KINDS.find((k) => k.value === value) || EXAM_KINDS[0];

/** The kinds present in `items`, in list order, each with how many. */
export function kindCounts(items) {
  const n = {};
  for (const e of items || []) { const k = kindOf(e.kind).value; n[k] = (n[k] || 0) + 1; }
  return EXAM_KINDS.filter((k) => n[k.value]).map((k) => ({ ...k, count: n[k.value] }));
}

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


// Subjects and modules (2026-12-01): the server lists each exam's `topics`,
// [{ subject, topic, count, order }], biggest first (order: the topic's place
// in the syllabus). Both lists show subject tabs, then one card per module
// (the topic an exam is about) holding its sets.
const SUBJECT_ORDER = ['Mathematics', 'ESAS', 'EE', 'Mixed'];
const subjectLabel = (s) => (s === 'Mixed' ? 'Mixed' : toDisplaySubject(s));

/** The subject tab an exam sits under: its own subject, or Mixed. */
export function subjectOf(exam) {
  const s = exam.subject && exam.subject !== 'Mixed' ? normalizeSubject(exam.subject) : null;
  return SUBJECT_ORDER.includes(s) ? s : 'Mixed';
}

/** The subjects in `items`, in board order, each with how many exams. */
export function subjectTabs(items) {
  const n = {};
  for (const e of items || []) { const s = subjectOf(e); n[s] = (n[s] || 0) + 1; }
  return SUBJECT_ORDER.filter((s) => n[s]).map((value) => ({ value, label: subjectLabel(value), count: n[value] }));
}

// A module is the topic most of an exam's items share; below this share, Mixed topics.
const MODULE_SHARE = 0.7;
const LAST = Number.MAX_SAFE_INTEGER;
const MIXED = { key: 'mixed', name: 'Mixed topics', order: LAST };

// "Geometry & Complex - Test (MATH) CG2026A": the handout's name before the dash.
const TITLE_MODULE = /^(.+?)\s+[-–—]\s+\S/;

/**
 * The module an exam belongs to: { key, name, order }. Its topic when most
 * items share one; otherwise the handout named at the start of its title
 * ("Geometry & Complex - …" spans three topics but is one module), placed at
 * its biggest topic; otherwise Mixed topics.
 */
export function moduleOf(exam) {
  const topics = exam.topics || [];
  const total = topics.reduce((sum, t) => sum + t.count, 0);
  const top = topics[0];
  if (!top || !total) return MIXED;
  const own = { key: `${top.subject}|${top.topic}`, name: top.topic, order: top.order ?? LAST - 1 };
  if (top.count / total >= MODULE_SHARE) return own;
  const name = TITLE_MODULE.exec(String(exam.title ?? '').trim())?.[1].trim();
  if (!name) return MIXED;
  if (name.toLowerCase() === top.topic.toLowerCase()) return own;
  return { key: `set|${top.subject}|${name.toLowerCase()}`, name, order: own.order };
}

const kindRank = (e) => EXAM_KINDS.findIndex((k) => k.value === kindOf(e.kind).value);
// "Analytic Geometry 2 - Test (MATH)" and "… 2 - Practice Problems (MATH)" are one series.
const seriesOf = (title) => title.replace(/\b(test|exam|quiz|practice problems?|practice set|problem set)\b/gi, '').replace(/\s+/g, ' ').trim();

// A Topic Check covers the whole topic, so it comes after the handout's sets.
const checkLast = (e) => (/\btopic check\b/i.test(e.title) ? 1 : 0);

/**
 * The module of every exam, with a handout's sets kept together: sets whose
 * titles start with the same "<Name> - " are placed as one, by the topics of
 * all their items. Power Plant & Illumination's Practice Problems (61% Power
 * Plant on its own) then sits with its Test and Terms on Power Plant
 * Engineering instead of on a card of its own.
 */
export function modulesOf(exams) {
  const families = new Map();
  for (const e of exams || []) {
    const name = TITLE_MODULE.exec(String(e.title ?? '').trim())?.[1].trim().toLowerCase();
    if (!name) continue;
    const k = `${subjectOf(e)}|${name}`;
    if (!families.has(k)) families.set(k, []);
    families.get(k).push(e);
  }
  const placed = new Map();
  for (const sets of families.values()) {
    if (sets.length < 2) continue;
    const pooled = new Map();
    for (const e of sets) {
      for (const tp of e.topics || []) {
        const k = `${tp.subject}|${tp.topic}`;
        const was = pooled.get(k);
        pooled.set(k, was ? { ...was, count: was.count + tp.count } : { ...tp });
      }
    }
    const topics = [...pooled.values()].sort((x, y) => y.count - x.count);
    const m = moduleOf({ title: sets[0].title, topics });
    for (const e of sets) placed.set(e, m);
  }
  return (e) => placed.get(e) ?? moduleOf(e);
}

/**
 * Exams grouped by module, in syllabus order (a module sits at its earliest
 * set's place); inside, by series (1, 2, …), its test before its practice, and
 * the Topic Check last. `pool` is the whole list a filtered `exams` came from,
 * so a set keeps the card it has there.
 */
export function groupByModule(exams, pool = exams) {
  const map = new Map();
  const place = modulesOf(pool);
  for (const e of exams || []) {
    const m = place(e);
    if (!map.has(m.key)) map.set(m.key, { ...m, exams: [] });
    const g = map.get(m.key);
    g.order = Math.min(g.order, m.order);
    g.exams.push(e);
  }
  const groups = [...map.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  for (const g of groups) {
    g.exams.sort((a, b) => checkLast(a) - checkLast(b) || seriesOf(a.title).localeCompare(seriesOf(b.title), undefined, { numeric: true }) || kindRank(a) - kindRank(b));
  }
  return groups;
}

/**
 * Does an exam match a search? Every word must be in its title, its module's
 * name or a topic it covers, so "transformer" finds the Transformer sets under
 * whatever topic they sit, and "machinery test" a Machinery test.
 */
export function matchesSearch(exam, words) {
  const parts = String(words ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!parts.length) return true;
  const hay = [exam.title, moduleOf(exam).name, ...(exam.topics || []).map((t) => t.topic)].join('\n').toLowerCase();
  return parts.every((p) => hay.includes(p));
}

/** A list with more module cards than this opens with them folded to one line each. */
export const FOLD_ABOVE = 3;

/** "EE", "Math": the subject a module card's sets sit under, for a search across subjects. */
export const subjectName = (exam) => subjectLabel(subjectOf(exam));

/** "Trigonometry, Algebra and 2 more": what an exam covers, biggest share first. */
export function topicsLine(topics, max = 2) {
  const names = (topics || []).map((t) => t.topic);
  if (names.length <= max + 1) return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] || '');
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}


const SUBJECT_TAG = /\s*\((?:MATH|ESAS|EE)\)/gi;
/**
 * A set's title inside its module card: "Algebra - Test (MATH) CG2026A" under
 * Algebra reads "Test CG2026A". The card already names the module and the
 * tab the subject. Anything else stays as the reviewer wrote it.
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
