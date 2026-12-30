import { describe, it, expect } from 'vitest';
import { calendarFile, googleCalendarUrl } from '../utils/calendar';
import { dailyPracticeEvent } from './dailyCalendar';

// 10 March 2027, 2:00 PM in Manila.
const NOW = Date.parse('2027-03-10T06:00:00Z');
const iso = (t) => new Date(t).toISOString();

describe('the daily reminder in the learner’s own calendar', () => {
  it('starts at the next time that hour comes round in Manila', () => {
    expect(iso(dailyPracticeEvent({ hour: 19, now: NOW }).start)).toBe('2027-03-10T11:00:00.000Z');
    expect(iso(dailyPracticeEvent({ hour: 6, now: NOW }).start)).toBe('2027-03-10T22:00:00.000Z'); // 6 AM on the 11th
    // 1 AM in Manila is still the day before in UTC.
    const early = Date.parse('2027-03-10T17:00:00Z');
    expect(iso(dailyPracticeEvent({ hour: 19, now: early }).start)).toBe('2027-03-11T11:00:00.000Z');
  });

  it('comes every day, up to the exam when there is one ahead', () => {
    expect(dailyPracticeEvent({ hour: 19, now: NOW }).repeat).toBe('FREQ=DAILY');
    expect(dailyPracticeEvent({ hour: 19, now: NOW, examDate: '2027-04-20' }).repeat).toBe('FREQ=DAILY;UNTIL=20270420T155959Z');
    expect(dailyPracticeEvent({ hour: 19, now: NOW, examDate: '2026-09-01' }).repeat).toBe('FREQ=DAILY');
  });

  it('opens Google Calendar filled in, or gives a file that rings on time', () => {
    const event = dailyPracticeEvent({ hour: 19, now: NOW });
    const q = new URL(googleCalendarUrl(event)).searchParams;
    expect(q.get('dates')).toBe('20270310T110000Z/20270310T111500Z');
    expect(q.get('recur')).toBe('RRULE:FREQ=DAILY');
    const lines = calendarFile(event, NOW).split('\r\n');
    expect(lines).toEqual(expect.arrayContaining(['UID:daily-practice@ree.ai', 'RRULE:FREQ=DAILY', 'TRIGGER:-PT0M']));
  });
});
