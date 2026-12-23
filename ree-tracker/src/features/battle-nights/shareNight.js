// The invitation for the class group chat. The link is the night's own, not one
// battle's code, so a weekly night's message works every week.
import toast from 'react-hot-toast';
import { APP_URL, shareText } from '../../utils/shareText';
import { battleLabel } from '../exams/battleModes';
import { nightWhen } from './nightTime';

/** "Mixed · 20 questions · 30 min" */
export const nightSummary = ({ config, timeLimitSecs }) => `${battleLabel(config)} · ${config.count} questions · ${Math.round(timeLimitSecs / 60)} min`;

export const nightText = (night) => `Battle night on REE.ai\n${nightWhen(night.startsAt)}${night.weekly ? ', then every week' : ''}\n${nightSummary(night)}\n${APP_URL}/battle-night/${night.id}`;

export async function shareNight(night) {
  const done = await shareText({ title: 'Battle night', text: nightText(night) });
  if (done === 'copied') toast.success('Invitation copied. Paste it in your group chat.');
  if (done === 'failed') toast.error(`Couldn’t copy. The link is ${APP_URL}/battle-night/${night.id}`);
}
