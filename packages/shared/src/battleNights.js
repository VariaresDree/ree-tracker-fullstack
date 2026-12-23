// Battle nights: a battle set for a date and time (Manila), weekly or once.
// The API and the app read the same dates and limits from here. Only lazy
// screens need it, so the app imports it by path (@ree/shared/battleNights).
//
// A weekly night's dates are worked out, not stored: Manila has no clock
// changes, so each one is the first start plus whole weeks.

'use strict';

const MINUTE_MS = 60_000;
const WEEK_MS = 7 * 24 * 60 * MINUTE_MS;
// The lobby opens this long before the start.
const LOBBY_OPENS_MS = 10 * MINUTE_MS;
// With too few players at the start, it waits this long for more, then is called off.
const NIGHT_WAIT_MS = 10 * MINUTE_MS;
const NIGHT_MIN_PLAYERS = 3;
// The push to those who are in goes out this long before the start: the job runs
// hourly, and a window a little wider than that catches every start even when a
// sleeping server answers a run a few minutes late.
const NIGHT_REMINDER_SOONEST_MS = 10 * MINUTE_MS;
const NIGHT_REMINDER_LATEST_MS = 75 * MINUTE_MS;
// Past the last moment it could end: the battle's own grace, and a late start's seconds.
const SLACK_MS = 2 * MINUTE_MS;

const toMs = (t) => (t instanceof Date ? t.getTime() : typeof t === 'number' ? t : Date.parse(t));

/** The start (epoch ms) of the night on now or next; null when a one-off one is over. */
function nightStart({ startsAt, weekly, timeLimitSecs }, now = Date.now()) {
    const first = toMs(startsAt);
    const over = first + NIGHT_WAIT_MS + timeLimitSecs * 1000 + SLACK_MS;
    if (now < over) return first;
    return weekly ? first + (Math.floor((now - over) / WEEK_MS) + 1) * WEEK_MS : null;
}

/** The start after `start`, or null for a one-off night. */
const followingStart = ({ weekly }, start) => (weekly ? start + WEEK_MS : null);

// 1970-01-04, a Sunday, at 9 PM in Manila.
const A_SUNDAY_9PM = Date.parse('1970-01-04T21:00:00+08:00');
/** The next Sunday at 9 PM, Manila: when the class's biggest battles were. */
const usualStart = (now = Date.now()) => A_SUNDAY_9PM + (Math.floor((now - A_SUNDAY_9PM) / WEEK_MS) + 1) * WEEK_MS;

module.exports = { WEEK_MS, LOBBY_OPENS_MS, NIGHT_WAIT_MS, NIGHT_MIN_PLAYERS, NIGHT_REMINDER_SOONEST_MS, NIGHT_REMINDER_LATEST_MS, nightStart, followingStart, usualStart };
