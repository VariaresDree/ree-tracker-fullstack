// The week in a message for the class group chat, from GET /api/admin/learners (`week`) and the
// next battle night. Pure. Numbers, never names, and never how many didn't: it goes to everyone.
import { DEFAULT_SYLLABUS_WEIGHTS, toDisplaySubject } from '@ree/shared';
import { SHORT_MOCK_COUNT, shortMockSeconds } from '../../../config/examStandards';
import { APP_URL } from '../../../utils/shareText';
import { boardLabel, upcomingBoards } from '../../account/boardDates';
import { examLength } from '../../assigned-exams/examMath';
import { nightSummary } from '../../battle-nights/shareNight';
import { nightWhen } from '../../battle-nights/nightTime';
import { LINK as FIVE_LINK } from '../../daily-five/dailyFive';

const DAY = 24 * 60 * 60 * 1000;
const ENOUGH = 20; // answers, before the subjects are worth comparing
const WORTH_SAYING = 60; // percent right: a lower one only puts people off
const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** The subject furthest under its weight on the board, when it got less than half of it. */
function gapOf({ answers, subjects }) {
  if (answers < ENOUGH) return null;
  const all = Object.entries(DEFAULT_SYLLABUS_WEIGHTS).map(([subject, weight]) => ({ subject, weight, share: (subjects[subject] || 0) / answers }));
  const [most] = all.filter((s) => s.share < s.weight / 2).sort((a, b) => (b.weight - b.share) - (a.weight - a.share));
  return most ?? null;
}

/**
 * @param {{ week?: { learners: number, answers: number, right: number, subjects: object, before: { answers: number } }, night?: object, today: string }} input
 *   `night` the next battle night (battle-nights/nightsApi), `today` a Manila day
 */
export function classNote({ week, night, today }) {
  const done = [];
  if (week?.answers > 0) {
    const before = week.before?.answers || 0;
    const right = Math.round((week.right / week.answers) * 100);
    done.push(`${week.learners} of you answered ${count(week.answers, 'question')} in the last 7 days${right >= WORTH_SAYING ? `, ${right}% right` : ''}.${before > 0 && week.answers > before ? ` That’s up from ${before.toLocaleString('en-US')} the week before.` : ''}`);
    const gap = gapOf(week);
    const mock = `A short mock covers all three subjects, ${SHORT_MOCK_COUNT} questions in about ${examLength(shortMockSeconds(SHORT_MOCK_COUNT))}:\n${APP_URL}/exams`;
    if (gap) done.push('', `${toDisplaySubject(gap.subject)} is ${Math.round(gap.weight * 100)}% of the board and ${gap.share < 0.01 ? 'under 1' : Math.round(gap.share * 100)}% of those answers. ${mock}`);
    else if (week.answers >= ENOUGH) done.push('', `All three subjects got a fair share. ${mock}`);
  } else {
    done.push('A new week to start on. Five questions is enough for today.');
  }
  const [board] = upcomingBoards(today);
  const days = board && Math.round((Date.parse(board.date) - Date.parse(today)) / DAY);
  return [
    'REE.ai class note',
    ...done,
    '',
    `Today’s five, the same questions for everyone:\n${FIVE_LINK}`,
    ...(night ? ['', `Battle night, ${nightWhen(night.startsAt)}\n${nightSummary(night)}\n${APP_URL}/battle-night/${night.id}`] : []),
    ...(board ? ['', `${count(days, 'day')} to the board, ${boardLabel(board)}.`] : []),
  ].join('\n');
}
