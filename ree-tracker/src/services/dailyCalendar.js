// The daily practice reminder as an event in the learner's own calendar, for a phone or
// browser that can't take the push (Google's push service blocked, notifications off,
// Safari in a tab). It can't say what's due, as the push does; it's there every day at
// the hour picked, and stops on the exam date when there is one.
import { dayAfter, manilaDateOf } from '@ree/shared';
import { APP_URL } from '../utils/shareText';
import { stamp } from '../utils/calendar';

const MINUTES = 15;

/** @param {{ hour: number, examDate?: string|null, now?: number }} options hour: Manila, 0 to 23 */
export function dailyPracticeEvent({ hour, examDate = null, now = Date.now() }) {
  const at = (day) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00+08:00`);
  const today = manilaDateOf(now);
  const start = at(today) > now ? at(today) : at(dayAfter(today));
  const lastDay = examDate ? Date.parse(`${String(examDate).slice(0, 10)}T23:59:59+08:00`) : NaN;
  return {
    id: 'daily-practice',
    title: 'Practice on REE.ai',
    start,
    end: start + MINUTES * 60_000,
    details: `Do today’s set. Five questions count.\n${APP_URL}/`,
    url: `${APP_URL}/`,
    repeat: `FREQ=DAILY${lastDay > start ? `;UNTIL=${stamp(lastDay)}` : ''}`,
    alarms: ['PT0M'],
  };
}
