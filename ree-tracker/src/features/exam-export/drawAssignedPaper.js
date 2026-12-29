// src/features/exam-export/drawAssignedPaper.js
//
// An assigned exam (Exams › Assigned) as a printed set: the reviewer's questions in
// the reviewer's order, or one part of a long exam, with the exam's own title and time.
// Each set shows the choices in its own order, as the timed sitting does, so
// two sets of one exam (SET A, SET B) can go to people sitting side by side.
import { newSittingKey, normalizeSubject } from '@ree/shared';
import { labelText, setLabel } from '../assigned-exams/setLabel';
import { SUBJECT_CODE } from './paperFormat';
import { EMPTY_MESSAGE, ExportError, SECTION_TITLE, finishDraw, paperItem, printable } from './drawExamPaper';

/** What a printed set of `exam` keeps, so another set of it can be made. `part`: { from, to, timeLimitSecs } (assigned-exams/parts). */
export const assignedPrintConfig = (exam, part = null) => ({
  mode: 'assigned',
  assignedExamId: exam.id,
  subject: normalizeSubject(exam.subject),
  timeLimitMins: Math.round((part || exam).timeLimitSecs / 60),
  ...(part ? { from: part.from, to: part.to } : {}),
});

const defaultFetchRun = (id, part) => import('../assigned-exams/assignedExamsApi').then((m) => m.getAssignedExamRun(id, part));

/** "Algebra · Test · CG2024A, items 1–50": two review centers' sets can share a name. */
function paperTitle(title, part) {
  const label = setLabel(title);
  return [labelText(label), label.series].filter(Boolean).join(' · ') + (part ? `, items ${part.from}–${part.to}` : '');
}

/** The letter after another set's (SET B after SET A, round to A after D); SET A for the first. */
const nextLabel = (after) => `SET ${'ABCD'[(['SET A', 'SET B', 'SET C', 'SET D'].indexOf(after) + 1) % 4]}`;

/**
 * @param {object} config  assignedPrintConfig's
 * @param {{ after?: string, sittingKey?: string, now?: Date, fetchRun?: Function }} [deps]
 *   after: the label of the set this one goes beside. (A mock's letter comes from its
 *   questions, which would give every set of one exam the same one.)
 * @returns {Promise<object>} an ExamDraw (drawExamPaper)
 */
export async function drawAssignedPaper(config, { after = null, sittingKey = newSittingKey(), now = new Date(), fetchRun = defaultFetchRun } = {}) {
  // A set saved by an older server lost which exam it was.
  if (!config.assignedExamId) throw new ExportError('Open the exam in Exams › Assigned and print it from there.', 'assigned');
  const part = config.from && config.to ? { from: config.from, to: config.to } : null;
  const run = await fetchRun(config.assignedExamId, part);
  const questions = (run.questions || []).filter(printable);
  if (!questions.length) throw new ExportError(EMPTY_MESSAGE, 'empty');

  const subject = SECTION_TITLE[config.subject] ? config.subject : normalizeSubject(questions[0].subject);
  const requested = part ? part.to - part.from + 1 : run.questions.length;
  const section = { subject, title: SECTION_TITLE[subject] };
  const plan = {
    kind: 'subject',
    profile: 'custom',
    code: SUBJECT_CODE[subject],
    title: paperTitle(run.title, part),
    topic: null,
    sections: [{ ...section, count: questions.length, subtopic: 'All' }],
    totalCount: questions.length,
    timeAllotmentMins: config.timeLimitMins || Math.round(run.timeLimitSecs / 60),
  };
  const draw = finishDraw({
    plan,
    sittingKey,
    now,
    sections: [{ ...section, from: 1, to: questions.length, requested, drawn: questions.length }],
    items: questions.map((q, i) => {
      const own = normalizeSubject(q.subject);
      return paperItem(q, i + 1, SECTION_TITLE[own] ? own : subject, sittingKey);
    }),
    warnings: { shortfall: questions.length < requested ? [{ subject, requested, drawn: questions.length }] : [], focusFallback: false },
  });
  return { ...draw, setLabel: nextLabel(after) };
}
