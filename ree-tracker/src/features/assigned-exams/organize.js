// How the assigned-exam lists are laid out (2026-12-11), shared by
// Exams › Assigned and Admin › Assigned exams. Pure; no React.
//
// Every set stores where it sits (backend examPlacement.js): its section
// (Preboard, Weekly Exam, Refresher, Test or Evaluation, Practice Problems,
// Quizzes, Topic Check, and any the admin adds) and its syllabus topic, or
// none for a set that covers the whole subject (a preboard). The server sends
// the sections in the admin's order and the active syllabus with the sets.
//
// Two views of a subject:
//   - By topic (the default): a "Whole subject" card first, then one card per
//     syllabus topic in syllabus order; inside, the sets grouped by section.
//   - By section: one card per section in the admin's order; inside, the sets
//     grouped by topic, in syllabus order.
// Inside a group, sets go by their stored place (sortOrder; Arrange), then by
// series ("… 1", "… 2") and title.
import { CANONICAL_SUBJECTS, mainSubject, normalizeSubject, toDisplaySubject } from '@ree/shared';
import { learnerSection } from './examMath';
import { setLabel } from './setLabel';
import { centerOf, codeOf } from './source';

export const WHOLE = 'whole';
export const UNSORTED = 'unsorted';
const LAST = Number.MAX_SAFE_INTEGER;

/**
 * The subject tab a set sits under, always one of the board's three: the
 * server's word, or, for a list kept on the device from when a set could be
 * "Mixed", the subject most of its questions have.
 */
export function subjectOf(exam) {
  return mainSubject([exam]) || mainSubject(exam.topics) || CANONICAL_SUBJECTS[0];
}

/** "EE", "Math": a set's subject as a tab names it. */
export const subjectName = (exam) => toDisplaySubject(subjectOf(exam));

/** The subjects in `items`, in board order, each with how many sets. */
export function subjectTabs(items) {
  const n = {};
  for (const e of items || []) { const s = subjectOf(e); n[s] = (n[s] || 0) + 1; }
  return CANONICAL_SUBJECTS.filter((s) => n[s]).map((value) => ({ value, label: toDisplaySubject(value), count: n[value] }));
}

const unsorted = { id: UNSORTED, name: 'Unsorted', mode: 'timed', sortOrder: LAST };
const wholeSubject = (subject) => ({ id: null, key: `${WHOLE}:${subject}`, name: 'Whole subject', subject, sortOrder: -1 });

/** Lookups for a list's sections and syllabus. */
export function placeIndex({ sections = [], syllabus = [] } = {}) {
  const sectionById = new Map(sections.map((s, i) => [s.id, { ...s, rank: i }]));
  const topicById = new Map(syllabus.map((t) => [t.id, t]));
  return {
    sections,
    syllabus,
    /** A set's section, or Unsorted. */
    sectionOf: (exam) => sectionById.get(exam.sectionId) || { ...unsorted, rank: LAST },
    /** A set's topic, or its subject's Whole subject (also for a topic no longer in the syllabus). */
    topicOf: (exam) => topicById.get(exam.topicId) || wholeSubject(subjectOf(exam)),
  };
}

// "Analytic Geometry 2 - Test" and "… 2 - Practice Problems" are one series.
const seriesOf = (title) => String(title ?? '').replace(/\b(test|exam|quiz|practice problems?|practice set|problem set|terms)\b/gi, '').replace(/\s+/g, ' ').trim();
/** Inside a group: the admin's place, then series, then title. */
export const bySetOrder = (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  || seriesOf(a.title).localeCompare(seriesOf(b.title), undefined, { numeric: true })
  || String(a.title).localeCompare(String(b.title), undefined, { numeric: true });

const subjectRank = (s) => { const i = CANONICAL_SUBJECTS.indexOf(s); return i < 0 ? LAST : i; };
const topicKey = (t) => t.key || `topic:${t.id}`;

function groupInto(exams, keyOf, metaOf) {
  const map = new Map();
  for (const e of exams) {
    const k = keyOf(e);
    if (!map.has(k)) map.set(k, { ...metaOf(e), exams: [] });
    map.get(k).exams.push(e);
  }
  return [...map.values()];
}

/**
 * By topic: [{ key, kind: 'whole'|'topic', topic, name, subject, exams, groups }],
 * Whole subject first (one per subject), then topics in syllabus order; each
 * block's `groups` are its sets by section, in section order. `exams` is the
 * block's sets in the order shown.
 */
export function byTopic(exams, context) {
  const ix = placeIndex(context);
  const blocks = groupInto(exams || [], (e) => topicKey(ix.topicOf(e)), (e) => {
    const t = ix.topicOf(e);
    const whole = t.id == null;
    return { key: topicKey(t), kind: whole ? WHOLE : 'topic', topic: whole ? null : t, name: t.name, subject: whole ? t.subject : normalizeSubject(t.subject) };
  });
  blocks.sort((a, b) => subjectRank(a.subject) - subjectRank(b.subject)
    || (a.kind === WHOLE ? -1 : a.topic.sortOrder ?? LAST) - (b.kind === WHOLE ? -1 : b.topic.sortOrder ?? LAST)
    || a.name.localeCompare(b.name));
  for (const b of blocks) {
    b.groups = groupInto(b.exams, (e) => ix.sectionOf(e).id, (e) => {
      const s = ix.sectionOf(e);
      return { key: `${b.key}|${s.id}`, name: s.name, section: s, rank: s.rank };
    }).sort((x, y) => x.rank - y.rank);
    for (const g of b.groups) g.exams.sort(bySetOrder);
    b.exams = b.groups.flatMap((g) => g.exams);
  }
  return blocks;
}

/**
 * By section: [{ key, kind: 'section', section, name, exams, groups }], in
 * the admin's section order (Unsorted last); each block's `groups` are its
 * sets by topic (Whole subject first), in syllabus order. When a section
 * holds sets of several subjects, each whole-subject group reads "Whole Math",
 * "Whole EE".
 */
export function bySection(exams, context) {
  const ix = placeIndex(context);
  const blocks = groupInto(exams || [], (e) => ix.sectionOf(e).id, (e) => {
    const s = ix.sectionOf(e);
    return { key: `section:${s.id}`, kind: 'section', section: s, name: s.name, rank: s.rank };
  }).sort((a, b) => a.rank - b.rank);
  for (const b of blocks) {
    const topics = byTopic(b.exams, context);
    // A search can bring several subjects into one section; their whole-subject
    // groups would all read "Whole subject", so each names its subject.
    const manySubjects = new Set(topics.map((t) => t.subject)).size > 1;
    b.groups = topics.map((t) => ({
      key: `${b.key}|${t.key}`, name: manySubjects && t.kind === WHOLE ? `Whole ${toDisplaySubject(t.subject)}` : t.name,
      topic: t.topic, subject: t.subject, exams: t.exams.slice().sort(bySetOrder),
    }));
    b.exams = b.groups.flatMap((g) => g.exams);
  }
  return blocks;
}

/** The syllabus topics of `subject` that hold none of `exams` (the admin's "No sets yet"). */
export function emptyTopics(exams, subject, syllabus) {
  const used = new Set((exams || []).map((e) => e.topicId).filter(Boolean));
  return (syllabus || []).filter((t) => normalizeSubject(t.subject) === subject && !used.has(t.id))
    .sort((a, b) => (a.sortOrder ?? LAST) - (b.sortOrder ?? LAST));
}

/**
 * Does a set match a search? Every word must be in its title, its review center, its section,
 * its topic or a topic its items cover: "fault" finds Fault Analysis under
 * Power System Analysis, "preboard ee" the EE preboards.
 */
export function matchesSearch(exam, words, context) {
  const parts = String(words ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!parts.length) return true;
  const ix = context?.sectionOf ? context : placeIndex(context);
  const hay = [
    exam.title, centerOf(codeOf(exam.title)) || '', ix.sectionOf(exam).name, ix.topicOf(exam).name, subjectName(exam),
    ...(exam.topics || []).map((t) => t.topic),
  ].join('\n').toLowerCase();
  return parts.every((p) => hay.includes(p));
}

/** A set starts as untimed practice when its section says so (or, unplaced, its kind). */
export const startsAsPractice = (exam, section) => (section && section.id !== UNSORTED ? section.mode === 'practice' : exam.kind === 'practice-set');

const numberOf = (part) => /(\d+)$/.exec(part || '')?.[1] ?? null;

/**
 * The set to take next in a card: the first one left in the order shown. A
 * test waits for its own practice problems (same name and review center, and
 * the same number when the test has one: Test 1, Practice Problems 1).
 */
export function nextSet(exams, sectionOf) {
  const left = (exams || []).filter((e) => learnerSection(e) === 'todo');
  const first = left[0];
  if (!first || startsAsPractice(first, sectionOf(first))) return first;
  const { name, series, part } = setLabel(first.title);
  const n = numberOf(part);
  return left.find((e) => {
    if (!startsAsPractice(e, sectionOf(e))) return false;
    const l = setLabel(e.title);
    return l.name === name && l.series === series && (!n || numberOf(l.part) === n);
  }) || first;
}

/** A card's element id, from its key. */
export const cardId = (key) => `card-${String(key).replace(/[^a-z0-9]+/gi, '-')}`;

/** A list with more cards than this opens with them folded to one line each. */
export const FOLD_ABOVE = 3;

/** The subject's topics, for a Topic field: Whole subject (null) first. No subject yet (a new set with nothing picked): every subject's, named. */
export function topicChoices(subject, syllabus) {
  const own = (syllabus || []).filter((t) => !subject || normalizeSubject(t.subject) === subject)
    .sort((a, b) => subjectRank(normalizeSubject(a.subject)) - subjectRank(normalizeSubject(b.subject)) || (a.sortOrder ?? LAST) - (b.sortOrder ?? LAST));
  return [{ value: '', label: 'Whole subject' }, ...own.map((t) => ({ value: t.id, label: subject ? t.name : `${t.name} (${toDisplaySubject(t.subject)})` }))];
}
