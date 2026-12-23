import { describe, it, expect } from 'vitest';
import { googleCalendarUrl, nightIcs } from './nightCalendar';

const night = {
  id: 'NIGHT1', startsAt: '2026-12-27T13:00:00.000Z', weekly: true, timeLimitSecs: 1800,
  config: { mode: 'blended', subject: 'Blended', count: 20, isPrcStandard: false },
};
const unfold = (ics) => ics.replace(/\r\n /g, '');

describe('a battle night in the phone’s own calendar', () => {
  it('Google Calendar: the start and end, every week, with the night’s link', () => {
    const url = new URL(googleCalendarUrl(night));
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    const q = url.searchParams;
    expect(q.get('action')).toBe('TEMPLATE');
    expect(q.get('text')).toBe('Battle night on REE.ai');
    expect(q.get('dates')).toBe('20261227T130000Z/20261227T133000Z');
    expect(q.get('recur')).toBe('RRULE:FREQ=WEEKLY');
    expect(q.get('details')).toMatch(/Mixed · 20 questions · 30 min/);
    expect(q.get('details')).toMatch(/\/battle-night\/NIGHT1/);
  });

  it('a one-off night doesn’t repeat', () => {
    expect(new URL(googleCalendarUrl({ ...night, weekly: false })).searchParams.has('recur')).toBe(false);
    expect(nightIcs({ ...night, weekly: false })).not.toMatch(/RRULE/);
  });

  it('a calendar file: valid lines, alarms an hour and ten minutes before', () => {
    const ics = nightIcs(night, Date.parse('2026-12-23T04:05:06Z'));
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    // Lines end in CRLF and hold at most 75 bytes (RFC 5545).
    for (const line of ics.split('\r\n')) {
      expect(line).not.toMatch(/\n/);
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    const lines = unfold(ics).split('\r\n');
    expect(lines).toEqual(expect.arrayContaining([
      'UID:battle-night-NIGHT1@ree.ai', 'DTSTAMP:20261223T040506Z', 'DTSTART:20261227T130000Z', 'DTEND:20261227T133000Z',
      'RRULE:FREQ=WEEKLY', 'TRIGGER:-PT1H', 'TRIGGER:-PT10M', 'SUMMARY:Battle night on REE.ai',
    ]));
    // Commas and line breaks are escaped in text.
    expect(lines.find((l) => l.startsWith('DESCRIPTION:'))).toMatch(/30 min\\nThe lobby opens 10 minutes before\\, here/);
  });
});
