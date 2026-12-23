// A battle night in the phone's own calendar: it reminds everyone, with no
// permission to give and nothing to install. Google Calendar opens with the
// night filled in; an iPhone, iPad or Mac takes a calendar file.
import { APP_URL } from '../../utils/shareText';
import { nightSummary } from './shareNight';

const TITLE = 'Battle night on REE.ai';
const WEEKLY = 'RRULE:FREQ=WEEKLY';

/** 20261227T130000Z */
const stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
const times = (night) => {
  const start = Date.parse(night.startsAt);
  return [stamp(start), stamp(start + night.timeLimitSecs * 1000)];
};
const linkOf = (night) => `${APP_URL}/battle-night/${night.id}`;
const details = (night) => `${nightSummary(night)}\nThe lobby opens 10 minutes before, here: ${linkOf(night)}`;

export function googleCalendarUrl(night) {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: TITLE, dates: times(night).join('/'), details: details(night) });
  if (night.weekly) q.set('recur', WEEKLY);
  return `https://calendar.google.com/calendar/render?${q}`;
}

const escapeText = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
/** A line may hold 75 bytes; the rest goes on, after a space. */
function fold(line) {
  const size = (s) => new TextEncoder().encode(s).length;
  const out = [''];
  for (const char of line) {
    if (size(out[out.length - 1] + char) > 75) out.push(' ');
    out[out.length - 1] += char;
  }
  return out.join('\r\n');
}
const alarm = (before) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${TITLE}`, `TRIGGER:-${before}`, 'END:VALARM'];

/** The calendar file (RFC 5545). */
export function nightIcs(night, now = Date.now()) {
  const [start, end] = times(night);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//REE.ai//Battle night//EN',
    'BEGIN:VEVENT', `UID:battle-night-${night.id}@ree.ai`, `DTSTAMP:${stamp(now)}`, `DTSTART:${start}`, `DTEND:${end}`,
    ...(night.weekly ? [WEEKLY] : []),
    `SUMMARY:${TITLE}`, `DESCRIPTION:${escapeText(details(night))}`, `URL:${linkOf(night)}`,
    ...alarm('PT1H'), ...alarm('PT10M'),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}
