// The whole-subject exam Today offers next (a weekly exam, then a refresher,
// then a preboard), so a posted paper gets found without opening Exams. Pure.
import { learnerSection } from './examMath';

const SECTIONS = ['weekly-exam', 'refresher', 'preboard'];
// A tie between subjects goes to the board's heavier one.
const SUBJECTS = ['EE', 'ESAS', 'Mathematics'];

/**
 * @param {Array} items  the learner's published sets (GET /api/assigned-exams)
 * @param {string|null} [prefer]  a subject to take it from when it has one left
 * @returns {object|null} the set: one closing soonest first; else from `prefer`,
 *   or the subject with the fewest of these taken; then in the reviewer's order
 */
export function nextExam(items, prefer = null) {
  const whole = (items || []).filter((e) => e.topicId == null && SECTIONS.includes(e.sectionId) && SUBJECTS.includes(e.subject));
  const left = whole.filter((e) => learnerSection(e) === 'todo');
  if (left.length === 0) return null;
  const closing = left.filter((e) => e.closesAt).sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt));
  if (closing.length > 0) return closing[0];
  const taken = (s) => whole.filter((e) => e.subject === s && e.mine).length;
  const subject = left.some((e) => e.subject === prefer)
    ? prefer
    : SUBJECTS.filter((s) => left.some((e) => e.subject === s)).sort((a, b) => taken(a) - taken(b))[0];
  return left
    .filter((e) => e.subject === subject)
    .sort((a, b) => SECTIONS.indexOf(a.sectionId) - SECTIONS.indexOf(b.sectionId)
      || (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
      || a.title.localeCompare(b.title, undefined, { numeric: true }))[0];
}
