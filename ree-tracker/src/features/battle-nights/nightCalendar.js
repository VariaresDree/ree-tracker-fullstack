// A battle night in the phone's own calendar (utils/calendar).
import { APP_URL } from '../../utils/shareText';
import { calendarFile, googleCalendarUrl as googleUrl } from '../../utils/calendar';
import { nightSummary } from './shareNight';

/** The night as a calendar event. */
export function nightEvent(night) {
  const start = Date.parse(night.startsAt);
  const url = `${APP_URL}/battle-night/${night.id}`;
  return {
    id: `battle-night-${night.id}`,
    title: 'Battle night on REE.ai',
    start,
    end: start + night.timeLimitSecs * 1000,
    details: `${nightSummary(night)}\nThe lobby opens 10 minutes before, here: ${url}`,
    url,
    repeat: night.weekly ? 'FREQ=WEEKLY' : undefined,
    alarms: ['PT1H', 'PT10M'],
  };
}

export const googleCalendarUrl = (night) => googleUrl(nightEvent(night));
export const nightIcs = (night, now) => calendarFile(nightEvent(night), now);
