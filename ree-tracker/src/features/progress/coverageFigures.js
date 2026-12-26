// What Progress › Topics › Question bank says, from the learner's counts
// (GET /api/analytics/deep/bank-coverage). Pure.
//
// The bank is so large (49,692 questions on 2026-12-27, when half the learners
// had answered 581 or fewer) that a share of it reads 1% whatever you do. So the
// bars run to the next step, 10, 25, 50 … questions, and the share is only said.
import { DEFAULT_SYLLABUS_WEIGHTS } from '@ree/shared';
import { boardShare } from './topicFigures';

/** Weeks the "new or repeats" line looks back over, this one included. */
export const RECENT_WEEKS = 4;
/** Weeks drawn (what the API sends). */
export const CHART_WEEKS = 8;
// Fewer answers than this say nothing about a habit.
const ENOUGH = 20;
const STEPS = [10, 25, 50, 100, 250, 500, 1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 25000, 30000, 40000, 50000];

/** The next number of questions to reach: { to, left, all }, or null once every one is answered. */
export function nextStep(seen, total) {
  if (seen >= total) return null;
  const step = STEPS.find((s) => s > seen);
  const to = step && step < total ? step : total;
  return { to, left: to - seen, all: to === total };
}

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

/** What to try first: few answers so far and many items on the board. Finished topics go last. */
export function byNeed(subject, topics) {
  const need = (t) => (t.seen >= t.total ? -1 : (boardShare(subject, t.topic) + 1) / (t.seen + 10));
  return [...topics].sort((a, b) => need(b) - need(a) || a.topic.localeCompare(b.topic));
}

/**
 * The subject furthest under its share of the board, by the questions answered:
 * { subject, share, board }, or null when none is 10 points under.
 * `seen`: { Mathematics, ESAS, EE } counts.
 */
export function behindBoard(seen) {
  const total = Object.values(seen).reduce((a, b) => a + b, 0);
  if (total < ENOUGH) return null;
  const gaps = Object.entries(DEFAULT_SYLLABUS_WEIGHTS).map(([subject, w]) => {
    const board = Math.round(w <= 1 ? w * 100 : w);
    const share = Math.round(((seen[subject] || 0) / total) * 100);
    return { subject, share, board };
  }).sort((a, b) => (b.board - b.share) - (a.board - a.share));
  return gaps[0].board - gaps[0].share >= 10 ? gaps[0] : null;
}

const dayMs = 86400000;
const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * dayMs).toISOString().slice(0, 10);

/** The last CHART_WEEKS weeks by their Monday, the empty ones too: [{ week, answered, fresh }]. `today`: a Manila day. */
export function weekColumns(weeks, today) {
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const had = new Map((weeks || []).map((w) => [w.week, w]));
  return Array.from({ length: CHART_WEEKS }, (_, i) => {
    const week = addDays(monday, (i - CHART_WEEKS + 1) * 7);
    return { week, answered: had.get(week)?.answered || 0, fresh: had.get(week)?.fresh || 0 };
  });
}

/** New questions, a mix, or going round the same ones: { fresh, answered, repeats, share, title, advice }. */
export function loopVerdict(weeks) {
  const answered = weeks.reduce((n, w) => n + w.answered, 0);
  const fresh = weeks.reduce((n, w) => n + w.fresh, 0);
  const share = answered ? Math.round((fresh / answered) * 100) : 0;
  const out = { answered, fresh, repeats: answered - fresh, share };
  if (answered < ENOUGH) return { ...out, title: 'Too few answers lately to tell', advice: 'Answer 20 or more and this shows whether they were new to you.' };
  if (share >= 60) return { ...out, title: 'Mostly new questions', advice: 'Keep taking the reviews that come due, so what you’ve covered stays.' };
  if (share >= 35) return { ...out, title: 'A mix of new questions and repeats', advice: 'A good balance: repeats make it stick, new ones widen what you’ve seen.' };
  return { ...out, title: 'Mostly questions you’ve seen before', advice: 'Repeats help you remember, but the board won’t ask only these. Add a set of new ones each day.' };
}

/** Where this pace leads by the exam, or null with no recent new answers or no exam ahead. */
export function paceLine({ seen, total }, freshRecent, days) {
  if (seen >= total || !freshRecent || days == null || days <= 0) return null;
  const perWeek = Math.max(1, Math.round(freshRecent / RECENT_WEEKS));
  const by = Math.min(total, seen + Math.round((perWeek * days) / 7));
  return `At about ${perWeek.toLocaleString()} new ones a week, you’ll have answered ${by >= total ? 'every one' : `about ${by.toLocaleString()}`} by your exam.`;
}
