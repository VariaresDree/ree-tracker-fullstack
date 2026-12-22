// src/features/profile/studyWeeks.js
//
// The study calendar's last twelve weeks: whole weeks from Sunday, this one
// last. Days are 'YYYY-MM-DD' (Manila, as activityCalendar keys them), counted
// in UTC from their parts so no timezone moves one.
const DAY_MS = 86_400_000;
const WEEKS = 12;

/** @returns {{ weeks: Array<Array<{ date: string, count: number } | null>>, studied: number, days: number }} null: a day still to come */
export function studyWeeks(activityCalendar, today) {
  const end = Date.parse(`${today}T00:00:00Z`);
  const start = end - (new Date(end).getUTCDay() + (WEEKS - 1) * 7) * DAY_MS;
  let studied = 0;
  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const at = start + (w * 7 + d) * DAY_MS;
    if (at > end) return null;
    const date = new Date(at).toISOString().slice(0, 10);
    const count = Number(activityCalendar?.[date]) || 0;
    if (count > 0) studied += 1;
    return { date, count };
  }));
  return { weeks, studied, days: Math.round((end - start) / DAY_MS) + 1 };
}
