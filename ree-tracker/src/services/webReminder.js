// Turning the daily reminder on in a browser, from a tap: Account ›
// Notifications and the offer after a session both do it here. Asks for
// notifications, registers this browser, and saves the hour on the server.
import { serverRemindsAt } from '@ree/shared';
import { reportError } from './appHealth';
import { saveReminderHour } from './reminderPrefs';
import { enableWebPush, isPushServiceError, webFailureText } from './webPush';

const DEFAULT_HOUR = 19;

/** 24h hour → "7:00 PM". */
export const formatHour = (h) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? 'AM' : 'PM'}`;

const REFUSED = {
  blocked: 'Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.',
  unsupported: 'This browser can’t show reminders. Try Chrome or Edge.',
};

/**
 * @param {number} wantedHour  kept when it is one the server sends at, else 7 PM
 * @returns {Promise<{ ok: boolean, hour?: number, message: string, refused?: boolean, pushHelp?: boolean }>}
 *   `refused`: the browser or the learner said no (nothing to retry now);
 *   `pushHelp`: Chrome couldn't reach its push service
 */
export async function turnOnWebReminder(wantedHour) {
  const hour = serverRemindsAt(wantedHour) ? wantedHour : DEFAULT_HOUR;
  try {
    const { ok, reason } = await enableWebPush();
    if (!ok) return { ok: false, refused: true, message: REFUSED[reason] || REFUSED.unsupported };
  } catch (err) {
    // Admin › App health shows what really failed.
    reportError(err instanceof Error ? err : new Error(String(err)));
    return { ok: false, pushHelp: isPushServiceError(err), message: webFailureText(err) };
  }
  await saveReminderHour(hour);
  return { ok: true, hour, message: `Daily reminder set for ${formatHour(hour)}. It says what’s due that day.` };
}
