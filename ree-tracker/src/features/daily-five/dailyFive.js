// Today's five on the server (backend routes/dailyFiveRoutes.js), and the messages for the
// group chat. The link always opens the current day's set.
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/dbQueries';
import { APP_URL, shareText } from '../../utils/shareText';
import { shortDay } from '../../utils/manilaDate';

/** { five }: { day, marks, done, average }, or null when there is no set. */
export const getFive = () => apiRequest('/api/user/daily-five');
/** { questions }: the ones left today, with their keys. */
export const getFiveQuestions = () => apiRequest('/api/user/daily-five/questions');

export const LINK = `${APP_URL}/daily-five`;

/** Before it's finished an invitation; after, the result: squares, so no answer is given away. */
export function fiveText({ day, marks, average }) {
  const size = marks.length;
  if (marks.includes(null)) return `Today’s five on REE.ai (${shortDay(day)}): the same ${size} questions for everyone, any time today.\n${LINK}`;
  return [
    `REE.ai, today’s five (${shortDay(day)}): ${marks.filter(Boolean).length} of ${size}`,
    marks.map((right) => (right ? '■' : '□')).join(''),
    ...(average != null ? [`Class average: ${average}`] : []),
    `Same ${size} questions, any time today:`,
    LINK,
  ].join('\n');
}

export async function shareFive(five) {
  const done = await shareText({ title: 'Today’s five', text: fiveText(five) });
  if (done === 'copied') toast.success('Copied. Paste it in your group chat.');
  if (done === 'failed') toast.error(`Couldn’t copy. The link is ${LINK}`);
}
