// An event for the phone's own calendar, which reminds anyone: no permission to give,
// nothing to install, and it works where Google's push service can't be reached. Google
// Calendar opens with the event filled in; an iPhone, iPad or Mac takes a calendar file.
//
// An event: { id, title, start, end (ms), details, url, repeat?: 'FREQ=DAILY…', alarms?: ['PT1H'] }.

/** These open a calendar file in their own Calendar; elsewhere Google's opens. */
export const takesFile = () => /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent);

/** 20261227T130000Z */
export const stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');

export function googleCalendarUrl({ title, start, end, details, repeat }) {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${stamp(start)}/${stamp(end)}`, details });
  if (repeat) q.set('recur', `RRULE:${repeat}`);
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

/** The calendar file (RFC 5545). */
export function calendarFile({ id, title, start, end, details, url, repeat, alarms = [] }, now = Date.now()) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//REE.ai//Reminders//EN',
    'BEGIN:VEVENT', `UID:${id}@ree.ai`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    ...(repeat ? [`RRULE:${repeat}`] : []),
    `SUMMARY:${escapeText(title)}`, `DESCRIPTION:${escapeText(details)}`, `URL:${url}`,
    ...alarms.flatMap((before) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(title)}`, `TRIGGER:-${before}`, 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}
