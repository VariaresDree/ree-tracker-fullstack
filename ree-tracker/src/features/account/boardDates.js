// The REE board's published dates, so a learner picks one instead of typing it
// (2026-12-24: 31 of 36 had no date, and 4 of the 5 dates set weren't a board day).
// Source: PRC Resolution No. 2270 s. 2026, https://www.prc.gov.ph/2027-schedule-examination
//
// shortcut: typed in by hand; add the next year's rows when PRC publishes them (about October).
// Days are Manila days, YYYY-MM-DD. `rme` is the Master Electrician exam that follows.
export const BOARD_DATES = [
  { date: '2027-04-26', last: '2027-04-27', rme: '2027-04-28', applyFrom: '2027-01-26', applyBy: '2027-03-29' },
  { date: '2027-09-03', last: '2027-09-04', rme: '2027-09-05', applyFrom: '2027-06-04', applyBy: '2027-08-04' },
];

const NEAR_DAYS = 31;
const at = (ymd) => Date.parse(`${ymd}T00:00:00Z`);

/** "Apr 26" */
export const shortDay = (ymd) => new Date(at(ymd)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "Apr 26–27, 2027" */
export const boardLabel = (b) => `${shortDay(b.date)}–${Number(b.last.slice(8))}, ${b.date.slice(0, 4)}`;

/** The sittings that haven't started yet, soonest first. */
export const upcomingBoards = (today) => BOARD_DATES.filter((b) => b.date > today);

/** What to know about applying for this sitting, or null once it has closed. */
export function applyLine(board, today) {
  if (!board || today > board.applyBy) return null;
  return today < board.applyFrom
    ? `PRC takes applications ${shortDay(board.applyFrom)} to ${shortDay(board.applyBy)}.`
    : `PRC takes applications until ${shortDay(board.applyBy)}.`;
}

/**
 * The board sitting a saved date most likely meant: within a month of it, and
 * not already one of its days. Null when the date is right, or near none.
 */
export function boardMeantBy(examDate, today) {
  if (!examDate) return null;
  const near = upcomingBoards(today).find((b) => Math.abs(at(b.date) - at(examDate)) <= NEAR_DAYS * 86400000);
  return near && ![near.date, near.last, near.rme].includes(examDate) ? near : null;
}
