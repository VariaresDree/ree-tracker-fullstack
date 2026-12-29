// src/utils/subjectBalance.js
//
// Which subject a learner has left behind, measured against the board's weights:
// what Today suggests next, and where Problem sets and Topics open. Every answer
// in the fortnight to 2026-12-29 was Math, a quarter of the board, and those lists
// opened on Math for everyone.
import { DEFAULT_SYLLABUS_WEIGHTS, toDisplaySubject } from '@ree/shared';

// Under this many answers the shares say little.
const BALANCE_MIN_ANSWERS = 100;
const BALANCE_MIN_WEEK = 20;
const SUBJECTS = ['Mathematics', 'ESAS', 'EE'];

// The subject with under half its share of the board; of two, the one missing
// the most of it (91% Math, 3% ESAS, 6% EE is short on EE, not ESAS).
function shortSubject(counts, atLeast) {
  const total = counts.Mathematics + counts.ESAS + counts.EE;
  if (total < atLeast) return null;
  const [worst] = SUBJECTS
    .map((subject) => ({ subject, share: (counts[subject] / total) * 100, weight: Math.round(DEFAULT_SYLLABUS_WEIGHTS[subject] * 100) }))
    .filter((s) => s.share < s.weight / 2)
    .sort((a, b) => (b.weight - b.share) - (a.weight - a.share));
  return worst ? { ...worst, share: Math.round(worst.share) } : null;
}

/**
 * The subject the learner has neglected most against the board's weights: in
 * their last week of study (`weekAnswers`, marked `week`), else over every
 * answer so far (`microTopics`). Null with none, or too few answers to say.
 * (2026-12-17: 97% of a month's answers were Math, which is 25% of the board.)
 * @returns {{ subject: string, share: number, weight: number, week?: true } | null} percents
 */
export function neglectedSubject(microTopics, weekAnswers) {
  const short = weekAnswers && shortSubject(weekAnswers, BALANCE_MIN_WEEK);
  if (short) return { ...short, week: true };
  const counts = { Mathematics: 0, ESAS: 0, EE: 0 };
  for (const t of Object.values(microTopics || {})) if (t?.subject in counts) counts[t.subject] += t.attempts || 0;
  return shortSubject(counts, BALANCE_MIN_ANSWERS);
}

// "EE is 45% of the board but 6% of your answers in your last week of study."
export const balanceLine = ({ subject, share, weight, week }) =>
  `${toDisplaySubject(subject)} is ${weight}% of the board but ${share < 1 ? 'under 1' : share}% of your answers${week ? ' in your last week of study' : ''}.`;

// The subject last picked on any of those lists. In memory, so it holds until the
// app is reopened: a learner working through Math isn't sent to EE on every visit.
let picked = null;
export const pickSubject = (subject) => { picked = subject; };

/** Where a list of subjects opens: { subject, picked } or neglectedSubject's answer, or null. */
export const startSubject = (stats) => (picked
  ? { subject: picked, picked: true }
  : neglectedSubject(stats?.microTopics, stats?.weekAnswers));
