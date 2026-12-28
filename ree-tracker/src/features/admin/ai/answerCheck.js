// The second model's answer check (services/geminiApi verifyQuestions), as the
// generator and the review queue keep it.

/** It worked the question out, whatever it found. */
export const wasChecked = (check) => !!check && check.status !== 'unchecked';

/** What the reviewer should know: null when it agrees, or never ran. */
export function noteForCheck(check) {
  if (!wasChecked(check) || check.status === 'agrees') return null;
  const who = check.model ? ` (${check.model})` : '';
  if (check.status !== 'disagrees') return `AI answer check${who}: ${check.issue}`;
  const own = check.value ? ` It worked out ${check.value}.` : '';
  const found = check.choice ? `picked ${check.choice}` : 'found no right choice';
  return `AI answer check${who} ${found}; the key may be wrong.${own}${check.issue ? ` ${check.issue}` : ''}`.slice(0, 1000);
}

/** A waiting calculation nobody has checked. It stays out of Accept all (reviewService.isBulkEligible). */
export const needsAnswerCheck = (q) => !!q && !q.legacy && q.type === 'calculation' && !q.answerCheckedAt && !q.reviewNote?.trim();
