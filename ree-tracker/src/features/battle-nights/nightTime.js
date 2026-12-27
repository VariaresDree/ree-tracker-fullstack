// When a battle night is, in words. Always Manila time, wherever the device is:
// the class agrees on one clock.
import { LOBBY_OPENS_MS, NIGHT_WAIT_MS } from '@ree/shared/battleNights';
import { formatClock } from '../../utils/time';
import { manilaDateOf } from '@ree/shared';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ms = (t) => (typeof t === 'number' ? t : Date.parse(t));
const plain = (s) => s.replace(/\u202f/g, ' '); // some browsers put a narrow space before PM

/** "9:00 PM" */
export const nightClock = (t) => plain(new Date(ms(t)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }));

/** "Sunday, 27 December, 9:00 PM" */
export function nightWhen(t) {
  const part = (o) => new Date(ms(t)).toLocaleDateString('en-US', { ...o, timeZone: 'Asia/Manila' });
  return `${part({ weekday: 'long' })}, ${part({ day: 'numeric' })} ${part({ month: 'long' })}, ${nightClock(t)}`;
}

/** "Sunday" */
export const nightDay = (t) => new Date(ms(t)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'Asia/Manila' });

/** "12 played, and the average was 13 of 20. Ana came first with 18." */
export const lastSummary = ({ players, average, count, top }) => `${players} played, and the average was ${average} of ${count}. ${top[0].displayName} came first with ${top[0].score}.`;

/** Where a night stands at `now`: the server's answer, carried on by the clock. */
export function phaseAt(night, now) {
  if (night.phase === 'over') return 'over';
  if (night.phase === 'live') return now < ms(night.endsAt) ? 'live' : 'over';
  const start = ms(night.startsAt);
  if (now < start - LOBBY_OPENS_MS) return 'upcoming';
  return now <= start + NIGHT_WAIT_MS ? 'open' : 'over';
}

/** "in 3 days", "tomorrow", "in 2 h 10 min", "in 12 min" */
export function untilText(t, now) {
  const left = ms(t) - now;
  if (left >= DAY) {
    const days = Math.round((Date.parse(manilaDateOf(ms(t))) - Date.parse(manilaDateOf(now))) / DAY);
    return days <= 1 ? 'tomorrow' : `in ${days} days`;
  }
  const mins = Math.max(1, Math.ceil(left / 60_000));
  const h = Math.floor(mins / 60);
  if (h === 0) return `in ${mins} min`;
  return mins % 60 ? `in ${h} h ${mins % 60} min` : `in ${h} h`;
}

/** The line under the date once the lobby is open; null before. */
export function nowText(night, now) {
  const phase = phaseAt(night, now);
  const start = ms(night.startsAt);
  if (phase === 'open' && now < start) return `The lobby is open. Starts in ${formatClock((start - now) / 1000)}`;
  if (phase === 'open') return `Waiting for enough players. Called off at ${nightClock(start + NIGHT_WAIT_MS)} if fewer than three come.`;
  if (phase === 'live') {
    const ago = Math.floor((now - ms(night.startedAt)) / 60_000);
    return `${ago < 1 ? 'Just started' : `Started ${ago} min ago`}, ${Math.ceil((ms(night.endsAt) - now) / 60_000)} min left`;
  }
  return null;
}

/** "Ana, Ben, Carlo and 3 more" */
export function goingNames(people, shown = 3) {
  const names = people.slice(0, shown).map((p) => p.displayName);
  const more = people.length - names.length;
  return more > 0 ? `${names.join(', ')} and ${more} more` : names.join(', ');
}

/** An instant as the form's two fields, Manila time: { date: '2026-12-27', time: '21:00' }. */
export const toFields = (t) => {
  const manila = new Date(ms(t) + 8 * HOUR).toISOString();
  return { date: manila.slice(0, 10), time: manila.slice(11, 16) };
};
/** The two fields back to an instant (ISO), or null while either is empty. */
export const fromFields = ({ date, time }) => (date && time ? new Date(`${date}T${time}:00+08:00`).toISOString() : null);
