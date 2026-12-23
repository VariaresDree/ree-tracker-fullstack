// Who is studying, who has gone quiet and who never started, from
// GET /api/admin/learners. Pure.
const DAY = 24 * 60 * 60 * 1000;
export const QUIET_DAYS = 7;

/** Whole days since their last answer; null for none. */
export const daysQuiet = (l, now) => (l.lastAnsweredAt ? Math.max(0, Math.floor((now - new Date(l.lastAnsweredAt).getTime()) / DAY)) : null);

export function groupOf(l, now) {
  const days = daysQuiet(l, now);
  if (days === null) return 'new';
  return days < QUIET_DAYS ? 'active' : 'quiet';
}

/** "Today", "Yesterday", "12 days ago", "Never". */
export function lastLine(l, now) {
  const days = daysQuiet(l, now);
  if (days === null) return 'Never';
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}

/** One learner's answers by subject, as shares in percent; null for none. */
export const splitOf = (l) => classSplit([l]);

/** Right answers of all, in percent; null for none. */
export const rightOf = (l) => (l.answers ? Math.round((l.right / l.answers) * 100) : null);

/** The class's answers by subject, as shares: { Mathematics, ESAS, EE } in percent; null for none. */
export function classSplit(learners) {
  const sum = { Mathematics: 0, ESAS: 0, EE: 0 };
  for (const l of learners) for (const s of Object.keys(sum)) sum[s] += l.subjects[s];
  const all = sum.Mathematics + sum.ESAS + sum.EE;
  return all ? Object.fromEntries(Object.entries(sum).map(([s, x]) => [s, Math.round((x / all) * 100)])) : null;
}
