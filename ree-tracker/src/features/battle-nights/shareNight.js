// The invitation for the class group chat. The link is the night's own, not one
// battle's code, so a weekly night's message works every week.
import toast from 'react-hot-toast';
import { APP_URL, shareText } from '../../utils/shareText';
import { battleLabel } from '../exams/battleModes';
import { nightWhen, phaseAt } from './nightTime';

/** "Mixed · 20 questions · 30 min" */
export const nightSummary = ({ config, timeLimitSecs }) => `${battleLabel(config)} · ${config.count} questions · ${Math.round(timeLimitSecs / 60)} min`;

export const nightText = (night) => `Battle night on REE.ai\n${nightWhen(night.startsAt)}${night.weekly ? ', then every week' : ''}\n${nightSummary(night)}\n${APP_URL}/battle-night/${night.id}`;

/** The results, for the same chat: the first three only, and what whoever missed it can do. */
export function resultsText(night, now) {
  const { last } = night;
  return [
    `Battle night results: ${last.players} played`,
    ...last.top.map((t, i) => `${i + 1}. ${t.displayName}, ${t.score} of ${last.count}`),
    `Missed it? Answer the same ${last.count} questions:`,
    `${APP_URL}/battle-night/${night.id}`,
    ...(phaseAt(night, now) === 'upcoming' ? [`Next one: ${nightWhen(night.startsAt)}`] : []),
  ].join('\n');
}

export const shareResults = (night, now) => send(night, 'Battle night results', resultsText(night, now), 'Results');
export const shareNight = (night) => send(night, 'Battle night', nightText(night), 'Invitation');

async function send(night, title, text, what) {
  const done = await shareText({ title, text });
  if (done === 'copied') toast.success(`${what} copied. Paste it in your group chat.`);
  if (done === 'failed') toast.error(`Couldn’t copy. The link is ${APP_URL}/battle-night/${night.id}`);
}
