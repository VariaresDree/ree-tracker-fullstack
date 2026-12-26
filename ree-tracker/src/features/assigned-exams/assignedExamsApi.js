// src/features/assigned-exams/assignedExamsApi.js
//
// Assigned exams on the server (backend routes/adminAssignedExamRoutes.js).
// A slow timeout, because Render's free tier can take most of a minute to wake.
import { apiRequest } from '../../services/dbQueries';
import { setNavCount } from '../../layouts/navCounts';
import { newExams } from './examMath';

const SLOW = 60_000;
const ADMIN = '/api/admin/assigned-exams';
const one = (id) => `${ADMIN}/${encodeURIComponent(id)}`;

/** { items, sections, syllabus }: the sets, and the sections and syllabus topics they sit in. */
export const listAdminExams = () => apiRequest(ADMIN, 'GET', null, { timeoutMs: SLOW });
/** { sections, syllabus } alone, for the builder's Section and Topic fields. */
export const getExamContext = () => apiRequest(`${ADMIN}/context`, 'GET', null, { timeoutMs: SLOW });
/**
 * Sets put in a new order (each one's place is its index) and, when given,
 * moved to a section and/or a topic (null: Unsorted, or the whole subject).
 * `keepOrder`: a move that leaves their places alone. Returns the saved sets.
 */
export const arrangeAdminExams = async ({ ids, sectionId, topicId, keepOrder }) => (
  await apiRequest(`${ADMIN}/arrange`, 'PATCH', { ids, sectionId, topicId, ...(keepOrder ? { keepOrder } : {}) }, { timeoutMs: SLOW })
).items;

// Sections (Admin › Assigned exams › Sections; backend routes/adminExamSectionRoutes.js).
const SECTIONS = '/api/admin/exam-sections';
const section = (id) => `${SECTIONS}/${encodeURIComponent(id)}`;
export const listExamSections = async () => (await apiRequest(SECTIONS, 'GET', null, { timeoutMs: SLOW })).items;
export const addExamSection = async ({ name, mode }) => (await apiRequest(SECTIONS, 'POST', { name, mode }, { timeoutMs: SLOW })).item;
export const saveExamSection = async (id, changes) => (await apiRequest(section(id), 'PATCH', changes, { timeoutMs: SLOW })).item;
export const orderExamSections = async (ids) => (await apiRequest(`${SECTIONS}/order`, 'PUT', { ids }, { timeoutMs: SLOW })).items;
/** `moveTo`: the section its sets go to first (needed when it holds any). */
export const deleteExamSection = (id, moveTo) => apiRequest(`${section(id)}${moveTo ? `?moveTo=${encodeURIComponent(moveTo)}` : ''}`, 'DELETE', null, { timeoutMs: SLOW });
export const getAdminExam = async (id) => (await apiRequest(one(id), 'GET', null, { timeoutMs: SLOW })).item;
/** `exam`: { title, description, questionIds, timeLimitSecs, status }. */
export const saveAdminExam = async (id, exam) => (
  await apiRequest(id ? one(id) : ADMIN, id ? 'PUT' : 'POST', exam, { timeoutMs: SLOW })
).item;
export const setAdminExamStatus = async (id, status) => (await apiRequest(one(id), 'PATCH', { status }, { timeoutMs: SLOW })).item;
export const setAdminExamLocked = async (id, locked) => (await apiRequest(one(id), 'PATCH', { locked }, { timeoutMs: SLOW })).item;
export const deleteAdminExam = (id) => apiRequest(one(id), 'DELETE', null, { timeoutMs: SLOW });
/**
 * A module pack (docs/module-packs.md): checked and previewed on a dry run,
 * written otherwise. { ok, problems, warnings, preview, created?, sets? }.
 * Two minutes: a few hundred questions and the sets go in one request.
 */
export const importModulePack = (pack, { dryRun }) => apiRequest(`${ADMIN}/import-pack`, 'POST', { ...pack, dryRun }, { timeoutMs: 120_000 });

// Learners (backend routes/assignedExamRoutes.js). The published list is shared
// by the Exams tab's badge and the Assigned tab, so a visit asks once: the
// request is kept for 30 s (a failure is dropped at once, to be asked again).
const LEARNER = '/api/assigned-exams';
const KEEP_MS = 30_000;
let listing = null;
/** { items, sections, syllabus, seenAt }: the published sets and where they sit (the Assigned tab). `seenAt`: the previous visit. */
export const listAssignedBoard = ({ fresh = false } = {}) => {
  if (fresh || !listing || Date.now() - listing.at > KEEP_MS) {
    const promise = apiRequest(LEARNER, 'GET', null, { timeoutMs: SLOW }).then((r) => {
      const board = { items: r.items, sections: r.sections || [], syllabus: r.syllabus || [], seenAt: r.seenAt ?? null };
      setNavCount('exams', newExams(board.items, badgeSeenAt(board)).length);
      return board;
    });
    listing = { at: Date.now(), promise };
    promise.catch(() => { if (listing?.promise === promise) listing = null; });
  }
  return listing.promise;
};
/** The published sets alone (the Exams tab's badge, Today's line, results). */
export const listAssignedExams = (opts) => listAssignedBoard(opts).then((r) => r.items);
/** Ask the server again next time: a sitting deleted from Past sittings changes the list. */
export function forgetAssignedExams() {
  listing = null;
}

// The time the server last stamped for this learner, so a cached list (kept 30 s)
// doesn't bring the badge back after Assigned was opened.
let markedAt = null;
/** Tell the server the learner has looked at Assigned; remembers the stamped time. */
export async function markAssignedSeen() {
  setNavCount('exams', 0);
  const r = await apiRequest(`${LEARNER}/seen`, 'POST', {}, { timeoutMs: SLOW });
  if (r?.seenAt) markedAt = r.seenAt;
}
/** What the badge and Today's link count from: the later of the list's seen time and the last stamp. */
export function badgeSeenAt(board) {
  const times = [board?.seenAt, markedAt].filter(Boolean);
  return times.length ? times.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a)) : null;
}
/** Sign-out: the next account on this tab must not inherit this one's list or seen stamp. */
export function resetAssignedExamsCache() {
  forgetAssignedExams();
  markedAt = null;
}
/** Test seam. */
export const __resetAssignedExamList = resetAssignedExamsCache;

/** An exam's questions, or some of them ({ from, to }, or { left }: that many not answered yet), in the shape the simulator runs (features/exams/review/retake.js). */
export const getAssignedExamRun = async (id, part = null) => {
  const run = await apiRequest(`${LEARNER}/${encodeURIComponent(id)}/questions${part ? `?${new URLSearchParams(part)}` : ''}`, 'GET', null, { timeoutMs: SLOW });
  return {
    ...run,
    questions: run.questions.map((q) => ({
      ...q, subtopic: q.subtopic || 'General', question: q.text, explanation: q.fixedExplanation || null,
    })),
  };
};

export const getAdminExamResults = (id) => apiRequest(`${one(id)}/results`, 'GET', null, { timeoutMs: SLOW });
/** Proofread: every item in the set's order, its problems, and first-try numbers. */
export const getAdminExamProof = (id) => apiRequest(`${one(id)}/proof`, 'GET', null, { timeoutMs: SLOW });
// The server saves them one by one and takes 50 a request; 25 finish well inside the timeout.
const STATUS_BATCH = 25;
/**
 * Sets published or taken back together. Returns the saved sets. Learners hear
 * once, with the last batch. A failure partway leaves the batches before it saved, and
 * asking again for all of them is safe.
 */
export const setAdminExamsStatus = async (ids, status, onSaved = undefined) => {
  const saved = [];
  for (let i = 0; i < ids.length; i += STATUS_BATCH) {
    const quiet = i + STATUS_BATCH < ids.length;
    saved.push(...(await apiRequest(ADMIN, 'PATCH', { ids: ids.slice(i, i + STATUS_BATCH), status, ...(quiet ? { quiet } : {}) }, { timeoutMs: SLOW })).items);
    onSaved?.(saved.length);
  }
  return saved;
};
