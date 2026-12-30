// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { todayManila, dayBefore } from '@ree/shared';
import { normalizeMicroTopics, mergeServerIntoStats, lastStudyDay, dailyCountsToday, mergeGauntlet } from './analyticsSync';

const TODAY = todayManila();
const YESTERDAY = dayBefore(TODAY);
const THREE_DAYS_AGO = dayBefore(dayBefore(YESTERDAY));

describe('normalizeMicroTopics', () => {
  const tos = { EE: ['AC Electric Circuits'], Mathematics: ['Algebra'] };

  it('seeds a zeroed entry for every TOS subtopic (heatmap tiles exist pre-attempt)', () => {
    const out = normalizeMicroTopics({}, tos);
    expect(out['AC Electric Circuits']).toMatchObject({ subject: 'EE', attempts: 0, correct: 0, mastery: null });
    expect(out['Algebra']).toMatchObject({ subject: 'Mathematics', attempts: 0 });
  });

  it('translates backend field names (totalAttempts/correctHits/totalTimeSecs) to client shape', () => {
    const out = normalizeMicroTopics({
      'AC Electric Circuits': { subject: 'EE', subtopic: 'AC Electric Circuits', totalAttempts: 10, correctHits: 7, totalTimeSecs: 120, timedAttempts: 8, mastery: 0.6, masteryN: 10 },
    }, tos);
    expect(out['AC Electric Circuits']).toMatchObject({
      attempts: 10, correct: 7, totalTime: 120000, timedAttempts: 8, mastery: 0.6, masteryN: 10,
    });
  });
});

describe('Getting started on the account', () => {
  const TODAY = '2026-11-04';
  const AT = '2026-11-04T15:00:00.000Z';
  const sql = (profile) => ({ profile: { totalAnswered: 0, ...profile }, microTopics: {}, activityCalendar: {} });

  it('the account’s answer wins, both ways', () => {
    expect(mergeServerIntoStats({ tourDoneAt: null }, sql({ tourDoneAt: AT }), TODAY).tourDoneAt).toBe(AT);
    expect(mergeServerIntoStats({ tourDoneAt: AT }, sql({ tourDoneAt: null }), TODAY).tourDoneAt).toBeNull();
  });

  it('answered reports are the server’s count, or none', () => {
    expect(mergeServerIntoStats({}, sql({ reportsAnswered: 2 }), TODAY).reportsAnswered).toBe(2);
    expect(mergeServerIntoStats({ reportsAnswered: 2 }, sql({}), TODAY).reportsAnswered).toBe(0);
  });

  it('an older server that never says keeps the device’s, or null', () => {
    expect(mergeServerIntoStats({ tourDoneAt: AT }, sql({}), TODAY).tourDoneAt).toBe(AT);
    expect(mergeServerIntoStats({}, sql({}), TODAY).tourDoneAt).toBeNull();
  });

  it('the account’s picture wins, a removed one included; a server without it leaves this device’s', () => {
    expect(mergeServerIntoStats({ avatar: 'pic:cat' }, sql({ avatar: 'pic:owl' }), TODAY).avatar).toBe('pic:owl');
    expect(mergeServerIntoStats({ avatar: 'pic:cat' }, sql({ avatar: null }), TODAY).avatar).toBeNull();
    expect(mergeServerIntoStats({ avatar: 'pic:cat' }, sql({}), TODAY).avatar).toBe('pic:cat');
  });
});

describe('analytics deleted on another device', () => {
  const TODAY = '2026-11-04';
  const AT = '2026-11-04T15:00:00.000Z';
  // This device saved 42 answers. The server now has none.
  const saved = {
    microTopics: { Algebra: { attempts: 22, correct: 20 } },
    matrix: { hc: 30, hw: 2, lc: 5, lw: 5 },
    activityCalendar: { [TODAY]: 42 },
    dailyMath: 22, dailyESAS: 3, dailyEE: 17,
    totalAnswered: 42, totalCorrect: 30, globalStreak: 1, lastActiveDate: TODAY,
    examDate: '2027-04-01', dailyTarget: 50, gauntletLevel: 3,
  };
  const empty = (reset) => ({ profile: { totalAnswered: 0, globalStreak: 0, analyticsResetAt: reset }, microTopics: {}, activityCalendar: {} });

  it('drops what this device saved from before', () => {
    const out = mergeServerIntoStats(saved, empty(AT), TODAY);
    expect(out.totalAnswered).toBe(0);
    expect(out.totalCorrect).toBe(0);
    expect(out.globalStreak).toBe(0);
    expect(out.activityCalendar).toEqual({});
    expect(out.microTopics).toEqual({});
    expect([out.dailyMath, out.dailyESAS, out.dailyEE]).toEqual([0, 0, 0]);
    expect(dailyCountsToday(out, TODAY)).toEqual({ dailyMath: 0, dailyESAS: 0, dailyEE: 0 });
    expect(out.matrix).toEqual({ hc: 0, hw: 0, lc: 0, lw: 0 });
  });

  it('keeps settings, and remembers the reset', () => {
    const out = mergeServerIntoStats(saved, empty(AT), TODAY);
    expect(out).toMatchObject({ examDate: '2027-04-01', dailyTarget: 50, gauntletLevel: 3, analyticsResetAt: AT });
  });

  it('answers made after a reset this device knows of are kept', () => {
    const after = { ...saved, analyticsResetAt: AT };
    const out = mergeServerIntoStats(after, empty(AT), TODAY);
    expect(out.totalAnswered).toBe(42);
    expect(out.microTopics.Algebra.attempts).toBe(22);
  });

  it('an older copy of the dashboard can’t clear it again', () => {
    const after = { ...saved, analyticsResetAt: AT };
    const out = mergeServerIntoStats(after, empty('2026-11-01T00:00:00.000Z'), TODAY);
    expect(out.totalAnswered).toBe(42);
  });

  it('with no reset on record, nothing changes', () => {
    expect(mergeServerIntoStats(saved, empty(null), TODAY).totalAnswered).toBe(42);
    expect(mergeServerIntoStats(saved, { profile: { totalAnswered: 0 }, microTopics: {} }, TODAY).totalAnswered).toBe(42);
  });

  it('a device with nothing saved yet takes the reset without trouble', () => {
    expect(mergeServerIntoStats(null, empty(AT), TODAY)).toMatchObject({ totalAnswered: 0, analyticsResetAt: AT });
  });
});

describe('mergeServerIntoStats', () => {
  it('returns null with no data, and passthrough when only one side exists', () => {
    expect(mergeServerIntoStats(null, null)).toBeNull();
    expect(mergeServerIntoStats({ a: 1 }, null)).toEqual({ a: 1 });
  });

  it('keeps the local microTopic only when it has MORE attempts (fresh optimistic answer)', () => {
    const stats = { microTopics: { Algebra: { attempts: 5, correct: 4 } } };
    const sql = { microTopics: { Algebra: { attempts: 3, correct: 2 } } };
    const out = mergeServerIntoStats(stats, sql);
    expect(out.microTopics.Algebra.attempts).toBe(5); // local wins (more attempts)

    const out2 = mergeServerIntoStats({ microTopics: { Algebra: { attempts: 1 } } }, { microTopics: { Algebra: { attempts: 9, correct: 8 } } });
    expect(out2.microTopics.Algebra.attempts).toBe(9); // server wins
  });

  it('picks the matrix with the larger total', () => {
    const localBig = { matrix: { hc: 5, hw: 1, lc: 0, lw: 0 } };
    const sqlSmall = { matrix: { hc: 1, hw: 0, lc: 0, lw: 0 } };
    expect(mergeServerIntoStats(localBig, sqlSmall).matrix).toEqual(localBig.matrix);
    expect(mergeServerIntoStats({ matrix: { hc: 1 } }, { matrix: { hc: 4, hw: 2 } }).matrix).toEqual({ hc: 4, hw: 2 });
  });

  it('overlays local activityCalendar onto the server calendar (server base)', () => {
    const out = mergeServerIntoStats(
      { activityCalendar: { '2026-07-11': 12 } },
      { activityCalendar: { '2026-07-10': 30, '2026-07-11': 5 } },
      '2026-07-11',
    );
    // local (today's optimistic key) overlays; server-only days preserved.
    expect(out.activityCalendar).toEqual({ '2026-07-10': 30, '2026-07-11': 12 });
  });

  it('a past day the server counts lower takes the server’s, unless its answers are still to be sent', () => {
    const here = { activityCalendar: { '2026-07-05': 300, '2026-07-11': 12 } };
    const server = { activityCalendar: { '2026-07-05': 40, '2026-07-11': 12 }, profile: { totalAnswered: 52 } };
    const out = mergeServerIntoStats(here, server, '2026-07-11');
    expect(out.activityCalendar['2026-07-05']).toBe(40);
    expect(out.totalAnswered).toBe(52);
    const offline = mergeServerIntoStats(here, server, '2026-07-11', new Set(['2026-07-05']));
    expect(offline.activityCalendar['2026-07-05']).toBe(300);
  });

  it('takes server theta/streak as canonical, and totalAnswered server-authoritative', () => {
    const out = mergeServerIntoStats(
      { irt: { theta: 0.1 }, globalStreak: 2, totalAnswered: 40 },
      { profile: { thetaRating: 1.4, globalStreak: 5, totalAnswered: 30 }, thetaHistory: [{ date: '2026-07-10', theta: 1.4 }] },
    );
    expect(out.irt.theta).toBe(1.4);
    expect(out.globalStreak).toBe(5);        // max(2, 5)
    // Server-authoritative: with NO local optimistic calendar excess, the stale
    // local totalAnswered (40) no longer sticks — the server value (30) wins.
    // (This is the fix: the old max() kept local inflation forever.)
    expect(out.totalAnswered).toBe(30);
    expect(out.thetaHistory).toHaveLength(1);
  });

  it('server wins the calendar when local is NOT ahead (no sticky over-count)', () => {
    const out = mergeServerIntoStats(
      { activityCalendar: { '2026-07-11': 3 }, totalAnswered: 99 },
      { activityCalendar: { '2026-07-11': 8 }, profile: { totalAnswered: 20 } },
    );
    // local(3) < server(8) → server value stands; no optimistic delta.
    expect(out.activityCalendar).toEqual({ '2026-07-11': 8 });
    expect(out.totalAnswered).toBe(20);
  });

  it('INVARIANT: totalAnswered === Σ(activityCalendar) after merge, with optimistic overlay', () => {
    const out = mergeServerIntoStats(
      // local is one day ahead by 7 (un-synced optimistic answers today)
      { activityCalendar: { '2026-07-10': 30, '2026-07-11': 12 } },
      { activityCalendar: { '2026-07-10': 30, '2026-07-11': 5 }, profile: { totalAnswered: 35 } },
      '2026-07-11',
    );
    const calendarSum = Object.values(out.activityCalendar).reduce((s, n) => s + n, 0);
    expect(out.totalAnswered).toBe(42);       // server 35 + optimistic delta 7
    expect(calendarSum).toBe(out.totalAnswered); // the guaranteed invariant
  });
});

describe('lastStudyDay', () => {
  it('is the newest calendar day with answers, or the optimistic lastActiveDate', () => {
    expect(lastStudyDay({ activityCalendar: { '2026-10-01': 4, '2026-10-05': 2, '2026-10-06': 0 } })).toBe('2026-10-05');
    expect(lastStudyDay({ activityCalendar: { '2026-10-05': 2 }, lastActiveDate: '2026-10-07' })).toBe('2026-10-07');
    expect(lastStudyDay({})).toBeNull();
    expect(lastStudyDay(null)).toBeNull();
  });
});

// The stored streak is only rewritten when answers are recorded, so it outlives
// a missed day. The server now judges it on read; the merge must not let the
// device's own copy (persisted, equally stale) win the max() and bring it back.
describe('mergeServerIntoStats — streak', () => {
  it('does not resurrect a stale local streak over the server value', () => {
    // Live report: last answers three days ago, "3-day streak" still shown.
    const out = mergeServerIntoStats(
      { globalStreak: 3, lastActiveDate: THREE_DAYS_AGO, activityCalendar: { [THREE_DAYS_AGO]: 3 } },
      { profile: { globalStreak: 0 }, activityCalendar: { [THREE_DAYS_AGO]: 3 } },
    );
    expect(out.globalStreak).toBe(0);
  });

  it('keeps a local optimistic streak the server has not counted yet', () => {
    // Answered offline today after the gap: calculateUpdatedStats reset it to 1.
    const out = mergeServerIntoStats(
      { globalStreak: 1, lastActiveDate: TODAY, activityCalendar: { [THREE_DAYS_AGO]: 3, [TODAY]: 2 } },
      { profile: { globalStreak: 0 }, activityCalendar: { [THREE_DAYS_AGO]: 3 } },
    );
    expect(out.globalStreak).toBe(1);
  });

  it('judges the streak on the same day as everything else in the merge', () => {
    const out = mergeServerIntoStats(
      { globalStreak: 4, lastActiveDate: '2026-01-01', activityCalendar: { '2026-01-01': 6 } },
      { profile: { globalStreak: 0 }, activityCalendar: {} },
      '2026-01-02',
    );
    expect(out.globalStreak).toBe(4);
  });

  it('keeps a local streak still alive from yesterday', () => {
    const out = mergeServerIntoStats(
      { globalStreak: 4, lastActiveDate: YESTERDAY, activityCalendar: { [YESTERDAY]: 6 } },
      { profile: { globalStreak: 0 }, activityCalendar: {} },
    );
    expect(out.globalStreak).toBe(4);
  });
});

// The per-subject daily counters are saved with the rest of `stats` and only
// zeroed by the next answer on this device (calculateUpdatedStats), so a new
// day used to open with the last study day's counts still in them, shown as
// today's progress until the first answer.
const NO_COUNTS = { dailyMath: 0, dailyESAS: 0, dailyEE: 0 };

describe('dailyCountsToday', () => {
  it('reads the counters while these stats show answers today', () => {
    expect(dailyCountsToday({ lastActiveDate: TODAY, dailyMath: 4, dailyESAS: 2, dailyEE: 6 }, TODAY))
      .toEqual({ dailyMath: 4, dailyESAS: 2, dailyEE: 6 });
  });

  it('reads 0 once the day they were counted on has passed', () => {
    const yesterdays = { lastActiveDate: YESTERDAY, activityCalendar: { [YESTERDAY]: 12 }, dailyMath: 4, dailyESAS: 2, dailyEE: 6 };
    expect(dailyCountsToday(yesterdays, TODAY)).toEqual(NO_COUNTS);
    // No evidence of a study day at all reads 0 too.
    expect(dailyCountsToday({ dailyMath: 4 }, TODAY)).toEqual(NO_COUNTS);
    expect(dailyCountsToday(null, TODAY)).toEqual(NO_COUNTS);
  });

  it('keeps counts a sync brought in from another device', () => {
    // This device last answered yesterday, but the merged calendar shows
    // today's answers from the phone: the counters are today's.
    const synced = { lastActiveDate: YESTERDAY, activityCalendar: { [YESTERDAY]: 30, [TODAY]: 9 }, dailyMath: 5, dailyESAS: 0, dailyEE: 4 };
    expect(dailyCountsToday(synced, TODAY)).toEqual({ dailyMath: 5, dailyESAS: 0, dailyEE: 4 });
  });

  it('judges against the Manila day by default', () => {
    expect(dailyCountsToday({ lastActiveDate: TODAY, dailyMath: 3 })).toEqual({ ...NO_COUNTS, dailyMath: 3 });
  });
});

describe('mergeServerIntoStats — daily counts', () => {
  const daily = (s) => [s.dailyMath, s.dailyESAS, s.dailyEE];

  it('does not carry the last study day’s counts into a new day', () => {
    // 30 answered yesterday; nothing yet today, here or anywhere else.
    const out = mergeServerIntoStats(
      { lastActiveDate: YESTERDAY, activityCalendar: { [YESTERDAY]: 30 }, dailyMath: 10, dailyESAS: 8, dailyEE: 12 },
      { profile: { dailyMath: 0, dailyESAS: 0, dailyEE: 0 }, activityCalendar: { [YESTERDAY]: 30 } },
    );
    expect(daily(out)).toEqual([0, 0, 0]);
  });

  it('takes today’s server counts over this device’s stale ones', () => {
    const out = mergeServerIntoStats(
      { lastActiveDate: YESTERDAY, activityCalendar: { [YESTERDAY]: 30 }, dailyMath: 10, dailyESAS: 8, dailyEE: 12 },
      { profile: { dailyMath: 3, dailyESAS: 0, dailyEE: 2 }, activityCalendar: { [YESTERDAY]: 30, [TODAY]: 5 } },
    );
    expect(daily(out)).toEqual([3, 0, 2]);
    // ...and the merged stats still read as today's on screen.
    expect(dailyCountsToday(out, TODAY)).toEqual({ dailyMath: 3, dailyESAS: 0, dailyEE: 2 });
  });

  it('keeps today’s answers on this device that the server has not counted yet', () => {
    const out = mergeServerIntoStats(
      { lastActiveDate: TODAY, activityCalendar: { [TODAY]: 6 }, dailyMath: 4, dailyESAS: 0, dailyEE: 2 },
      { profile: { dailyMath: 1, dailyESAS: 0, dailyEE: 0 }, activityCalendar: { [TODAY]: 1 } },
    );
    expect(daily(out)).toEqual([4, 0, 2]);
  });

  it('ignores a payload’s daily counts from an earlier day (fetched before midnight)', () => {
    // The app stayed open past midnight: the last payload is yesterday's, and
    // its daily rollup counted yesterday. One answer since midnight here.
    const out = mergeServerIntoStats(
      { lastActiveDate: TODAY, activityCalendar: { [YESTERDAY]: 20, [TODAY]: 1 }, dailyMath: 1, dailyESAS: 0, dailyEE: 0 },
      { profile: { dailyMath: 12, dailyESAS: 3, dailyEE: 5 }, activityCalendar: { [YESTERDAY]: 20 } },
    );
    expect(daily(out)).toEqual([1, 0, 0]);
  });
});

describe('mergeGauntlet — the ladder, server and device', () => {
  const now = Date.now();

  it('a server that tracks the ladder sets the level, even below the device', () => {
    expect(mergeGauntlet({ gauntletLevel: 4 }, { gauntletLevel: 2, gauntletServerTracked: true }).gauntletLevel).toBe(2);
  });

  it('until the server tracks it, the higher level is kept, so a device-only ladder survives', () => {
    expect(mergeGauntlet({ gauntletLevel: 4 }, { gauntletLevel: 1, gauntletServerTracked: false }).gauntletLevel).toBe(4);
    expect(mergeGauntlet({ gauntletLevel: 1 }, { gauntletLevel: 3, gauntletServerTracked: false }).gauntletLevel).toBe(3);
  });

  it('the later lock wins — a run left here locks before the server hears of it', () => {
    const local = now + 12 * 3600e3;
    const server = now + 2 * 3600e3;
    expect(mergeGauntlet({ gauntletLockUntil: local }, { gauntletLevel: 1, gauntletLockUntil: server, gauntletServerTracked: true }).gauntletLockUntil).toBe(local);
    expect(mergeGauntlet({ gauntletLockUntil: null }, { gauntletLevel: 1, gauntletLockUntil: server, gauntletServerTracked: true }).gauntletLockUntil).toBe(server);
    expect(mergeGauntlet({}, { gauntletLevel: 1, gauntletLockUntil: null }).gauntletLockUntil).toBeNull();
  });

  it('board clears from both are kept', () => {
    expect(mergeGauntlet({ gauntletBoardClears: ['EE'] }, { gauntletLevel: 5, gauntletBoardClears: ['Mathematics', 'EE'] }).gauntletBoardClears)
      .toEqual(['EE', 'Mathematics']);
  });

  it('an older server with no ladder fields leaves the device copy alone', () => {
    expect(mergeGauntlet({ gauntletLevel: 3 }, { totalAnswered: 10 })).toEqual({});
    const merged = mergeServerIntoStats({ gauntletLevel: 3, gauntletLockUntil: now + 1000 }, { profile: { totalAnswered: 0 } });
    expect(merged.gauntletLevel).toBe(3);
    expect(merged.gauntletLockUntil).toBe(now + 1000);
  });

  it('runs inside mergeServerIntoStats', () => {
    const merged = mergeServerIntoStats({ gauntletLevel: 1 }, { profile: { gauntletLevel: 4, gauntletServerTracked: true, gauntletBoardClears: [] } });
    expect(merged.gauntletLevel).toBe(4);
  });
});

describe('mergeServerIntoStats — the last week of study by subject', () => {
  const week = { Mathematics: 91, ESAS: 3, EE: 6 };

  it('takes the server’s, and keeps the last one from a server that sends none', () => {
    expect(mergeServerIntoStats({}, { weekAnswers: week }, TODAY).weekAnswers).toEqual(week);
    expect(mergeServerIntoStats({ weekAnswers: week }, {}, TODAY).weekAnswers).toEqual(week);
    expect(mergeServerIntoStats({}, {}, TODAY).weekAnswers).toBeNull();
  });

  it('goes with the rest when analytics were deleted', () => {
    const reset = { profile: { analyticsResetAt: '2026-11-01T00:00:00.000Z' } };
    expect(mergeServerIntoStats({ weekAnswers: week }, reset, TODAY).weekAnswers).toBeNull();
  });
});
