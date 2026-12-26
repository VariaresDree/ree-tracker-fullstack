// What Progress › Topics › Question bank says, from the learner's counts
// (GET /api/analytics/deep/bank-coverage). Pure.

/** Weeks the "new or repeats" line looks back over, this one included. */
export const RECENT_WEEKS = 4;
// Fewer answers than this say nothing about a habit.
const ENOUGH = 20;

/** 4.03 → "4%", 0.6 → "0.6%", 0.02 → "under 0.1%"; never "100%" with some left. */
export function percentText(seen, total) {
  if (!total || !seen) return '0%';
  if (seen >= total) return '100%';
  const p = (seen / total) * 100;
  if (p < 0.1) return 'under 0.1%';
  return p < 10 ? `${Math.floor(p * 10) / 10}%` : `${Math.floor(p)}%`;
}

/** { total, seen, right, left } over these topics. */
export function sumTopics(topics) {
  const s = { total: 0, seen: 0, right: 0 };
  for (const t of topics || []) { s.total += t.total; s.seen += t.seen; s.right += t.right; }
  return { ...s, left: s.total - s.seen };
}

/** A subject's topics, the ones with the largest share left first. */
export const byLeastCovered = (topics) => [...topics].sort((a, b) => a.seen / a.total - b.seen / b.total || b.total - a.total);

const dayMs = 86400000;
/** The rows of the last RECENT_WEEKS weeks, by their Monday. `today`: a Manila day. */
export function recentWeeks(weeks, today) {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - RECENT_WEEKS * 7 * dayMs).toISOString().slice(0, 10);
  return (weeks || []).filter((w) => w.week > from);
}

/** New questions, a mix, or going round the same ones: { fresh, answered, repeats, share, title, advice }. */
export function loopVerdict(weeks) {
  const answered = weeks.reduce((n, w) => n + w.answered, 0);
  const fresh = weeks.reduce((n, w) => n + w.fresh, 0);
  const share = answered ? Math.round((fresh / answered) * 100) : 0;
  const out = { answered, fresh, repeats: answered - fresh, share };
  if (answered < ENOUGH) return { ...out, title: 'Too few answers lately to tell', advice: 'Answer 20 or more and this shows whether they were new to you.' };
  if (share >= 60) return { ...out, title: 'Mostly new questions', advice: 'You’re moving through the bank. Keep taking the reviews that come due, so what you’ve covered stays.' };
  if (share >= 35) return { ...out, title: 'A mix of new questions and repeats', advice: 'A good balance: repeats make it stick, new ones widen what you’ve seen.' };
  return { ...out, title: 'Mostly questions you’ve seen before', advice: 'Repeats help you remember, but the board won’t ask only these. Add a set of new ones each day.' };
}

/** Where this pace leads by the exam, or null with no recent new answers or no exam ahead. */
export function paceLine({ seen, total }, freshRecent, days) {
  if (seen >= total || !freshRecent) return null;
  const perWeek = Math.max(1, Math.round(freshRecent / RECENT_WEEKS));
  const n = (v) => v.toLocaleString();
  if (days == null || days <= 0) return `At about ${n(perWeek)} new questions a week, you’ve ${n(total - seen)} to go.`;
  const by = Math.min(total, seen + Math.round((perWeek * days) / 7));
  return `At about ${n(perWeek)} new questions a week, you’ll have answered ${by >= total ? 'all of them' : `about ${n(by)} (${percentText(by, total)})`} by your exam.`;
}
