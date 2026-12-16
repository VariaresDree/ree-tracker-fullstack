import { examLength, PASS, triesLine } from './examMath';

// What a learner's row says about a set, as data: the status pills beside its
// name and the small facts under it. SetRow draws them.

// The pill for a set a learner can't start now.
const SHUT = { locked: { tone: 'amber', label: 'Locked' }, upcoming: { tone: 'velocity', label: 'Not open yet' }, closed: { tone: 'neutral', label: 'Closed' } };

/**
 * The status pills, at most two, in a fixed order: progress (best try,
 * In progress, Up next, New) then the shut state (Locked, Not open yet, Closed).
 * A shut set has no Up next or New.
 */
export function rowPills(exam, { resuming, next, fresh }) {
  const shut = SHUT[exam.availability];
  const pills = [];
  if (exam.mine) pills.push({ tone: exam.mine.best >= PASS ? 'success' : 'amber', label: triesLine(exam.mine) });
  else if (resuming && !shut) pills.push({ tone: 'velocity', label: 'In progress' });
  else if (!shut && (next || fresh)) pills.push({ tone: 'velocity', label: next ? 'Up next' : 'New' });
  if (shut) pills.push(shut);
  return pills;
}

/** The facts line: where it sits (when the card doesn't say), its size, and its time. */
export function rowChips(exam, { place, practice }) {
  return [
    ...(place ? [place] : []),
    `${exam.itemCount} items`,
    practice ? 'untimed' : `${examLength(exam.timeLimitSecs)} timed`,
  ];
}
