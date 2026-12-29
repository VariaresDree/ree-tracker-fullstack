// src/features/progress/habitFacts.js
//
// The figures behind Progress › Habits. Pure. Days are 'YYYY-MM-DD' in Manila,
// as the study calendar keys them, moved in UTC so no timezone shifts one.
import { boardPaceSeconds, normalizeSubject } from '@ree/shared';

const DAY_MS = 86_400_000;
const daysBefore = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * DAY_MS).toISOString().slice(0, 10);

/**
 * The last seven days, today last, and the seven before them.
 * @returns {{ days: Array<{ date: string, count: number }>, studied: number, answered: number, before: number, today: number, lastDay: string|null }}
 */
export function weekFacts(calendar, today) {
  const count = (day) => Number(calendar?.[day]) || 0;
  const days = Array.from({ length: 7 }, (_, i) => daysBefore(today, 6 - i)).map((date) => ({ date, count: count(date) }));
  return {
    days,
    studied: days.filter((d) => d.count > 0).length,
    answered: days.reduce((sum, d) => sum + d.count, 0),
    before: Array.from({ length: 7 }, (_, i) => count(daysBefore(today, 7 + i))).reduce((a, b) => a + b, 0),
    today: count(today),
    lastDay: Object.keys(calendar || {}).filter((d) => count(d) > 0 && d <= today).sort().at(-1) ?? null,
  };
}

// Fewer timed answers than this and an average is one slow question.
const MIN_TIMED = 5;

/** Seconds a question in each subject beside what the board allows, and the percent right, in board order. */
export function paceBySubject(microTopics) {
  const sums = new Map();
  for (const t of Object.values(microTopics || {})) {
    const subject = normalizeSubject(t.subject);
    const s = sums.get(subject) || { ms: 0, n: 0, answered: 0, right: 0 };
    s.ms += t.totalTime || 0;
    s.n += t.timedAttempts || 0;
    s.answered += t.attempts || 0;
    s.right += t.correct || 0;
    sums.set(subject, s);
  }
  return ['Mathematics', 'ESAS', 'EE'].flatMap((subject) => {
    const s = sums.get(subject);
    if (!(s?.n >= MIN_TIMED)) return [];
    return [{ subject, secs: Math.round(s.ms / s.n / 1000), pace: boardPaceSeconds(subject), accuracy: s.answered > 0 ? Math.round((s.right / s.answered) * 100) : null }];
  });
}

/** Too few answers for a time of day's accuracy to mean anything. */
export const MIN_BAND = 10;
export const QUICK_SECS = 15;
/** Answered in seconds and mostly wrong: guesses. Quick and right is someone who knows it. */
export const looksGuessed = (secs, accuracy) => secs != null && secs < QUICK_SECS && accuracy != null && accuracy < 50;
/** Times of day that were guesses: their accuracy says nothing about the hour. */
export const quickBands = (bands) => (bands || []).filter((b) => b.answers >= MIN_BAND && looksGuessed(b.avgSeconds, b.accuracy));

/** "Math", "Math and EE", "Math, ESAS and EE". */
export const listed = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
