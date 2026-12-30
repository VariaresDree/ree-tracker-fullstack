// src/services/analyticsSync.js
// ONE source of truth for "pull the server's dashboard aggregate and reconcile
// it with the local optimistic stats". The Dashboard previously did this
// inline at render time and wrote almost nothing back to the store, so every
// other consumer (Profile's Consistency Matrix, Comparative milestones,
// Credentials readiness) read a never-hydrated local `stats` and silently
// diverged from what the Dashboard displayed. Now the fetch + normalization +
// merge live here, and the merged result is WRITTEN INTO the store — all
// surfaces read the same reconciled numbers.
import { dayBefore, effectiveStreak, lastStudyDay, manilaDateOf, todayManila } from '@ree/shared';
import { apiRequest } from './dbQueries';
import { useStore } from '../store/useStore';
import { clearedAnalytics } from './clearedAnalytics';
import { takeDashboardSeed, invalidateDashboardSeed } from './dashboardSeed';

/**
 * Pure: translate the backend microTopics shape (totalAttempts/correctHits/
 * totalTimeSecs, keyed by topic) into the client shape (attempts/correct/
 * totalTime(ms)), seeding a zeroed entry for every TOS subtopic so heatmap
 * tiles exist even before their first attempt.
 */
export function normalizeMicroTopics(rawMicroTopics = {}, safeTOS = {}) {
  const normalized = {};

  Object.keys(safeTOS).forEach((subject) => {
    (safeTOS[subject] || []).forEach((subtopic) => {
      normalized[subtopic] = {
        subject, subtopic, attempts: 0, correct: 0, totalTime: 0, timedAttempts: 0,
        mastery: null, masteryEffective: null, masteryN: 0, daysSincePractice: null,
      };
    });
  });

  Object.keys(rawMicroTopics).forEach((backendKey) => {
    const rawData = rawMicroTopics[backendKey];
    const actualSubtopicName = rawData.subtopic || backendKey.split('_').pop();
    if (actualSubtopicName) {
      normalized[actualSubtopicName] = {
        subject: rawData.subject || 'Unknown',
        subtopic: actualSubtopicName,
        attempts: rawData.totalAttempts || rawData.attempts || 0,
        correct: rawData.correctHits || rawData.correct || 0,
        // ms, matching the local optimistic microTopics shape.
        totalTime: (rawData.totalTimeSecs || 0) * 1000,
        // How many of those attempts had usable timing (rest excluded as corrupt).
        timedAttempts: rawData.timedAttempts || 0,
        // BKT P(mastery) 0..1 (null until first observation) + count.
        mastery: rawData.mastery ?? null,
        // The stored estimate decayed for the days since the topic was last
        // practised (server: engine/bkt.decayedMastery). Older payloads lack
        // it, so fall back to the stored value.
        masteryEffective: rawData.masteryEffective ?? rawData.mastery ?? null,
        masteryN: rawData.masteryN || 0,
        daysSincePractice: rawData.daysSincePractice ?? null,
      };
    }
  });

  return normalized;
}

// The newest Manila day these stats show answers on now lives in @ree/shared
// (calculateUpdatedStats and the dashboard route judge by it too); re-exported
// for the callers that import it from here.
export { lastStudyDay };

/**
 * Pure: the per-subject daily counters (dailyMath/ESAS/EE) as they stand on
 * `today`. They are saved with the rest of `stats` and only zeroed by the next
 * answer on this device (calculateUpdatedStats), so a new day used to open
 * with the last study day's counts shown as today's progress. They count only
 * while these stats show answers on `today` — answered here (lastActiveDate)
 * or synced from another device (the merged calendar) — and read 0 otherwise.
 */
export function dailyCountsToday(stats, today = todayManila()) {
  const answeredToday = stats?.lastActiveDate === today || (Number(stats?.activityCalendar?.[today]) || 0) > 0;
  const count = (v) => (answeredToday ? Number(v) || 0 : 0);
  return { dailyMath: count(stats?.dailyMath), dailyESAS: count(stats?.dailyESAS), dailyEE: count(stats?.dailyEE) };
}

const NONE = new Set();
/** The Manila days of the answers this device still has to send. */
export const unsentDays = () => new Set((useStore.getState().syncQueue || []).flatMap((a) => (a.createdAt ? [manilaDateOf(a.createdAt)] : [])));

/**
 * Pure: reconcile local optimistic stats with a NORMALIZED server payload.
 * Merge rules (unchanged from the Dashboard's historical behavior):
 *  - microTopics: per-topic, local wins only when it has MORE attempts
 *    (a fresh optimistic answer the server hasn't aggregated yet);
 *  - matrix: whichever side has the larger total;
 *  - activityCalendar: server base; a higher count here wins only for a day that
 *    can hold answers the server hasn't seen (today, yesterday, `unsent`).
 *    It used to win for any day, so a day the server corrects downward stayed
 *    wrong on this device for good (2026-12-30, items left blank);
 *  - counters (streak/daily/totals): max of both sides — but the streak and
 *    the daily counts enter the max only as they stand today (see below);
 *  - theta/thetaHistory: server is canonical when present.
 *
 * @param {object|null} savedStats   local store stats (optimistic)
 * @param {object|null} sqlData normalized dashboard payload (microTopics already client-shaped)
 * @param {string} [today]      Manila YYYY-MM-DD; defaults to now
 * @param {Set<string>} [unsent] the days of answers still in this device's queue (unsentDays)
 */
export function mergeServerIntoStats(savedStats, sqlData, today = todayManila(), unsent = NONE) {
  if (!savedStats && !sqlData) return null;
  if (!sqlData) return savedStats;

  // Analytics deleted, maybe on another device, since this one last looked. What it
  // saved counted answers that no longer exist, and the rules below would keep them
  // for good, taking "more here than there" for answers the server hasn't seen yet.
  const reset = sqlData.profile?.analyticsResetAt || null;
  const stats = reset && reset > (savedStats?.analyticsResetAt || '')
    ? { ...savedStats, ...clearedAnalytics(), analyticsResetAt: reset }
    : savedStats;

  const sqlMicroTopics = sqlData.microTopics || {};
  const mergedMicroTopics = { ...sqlMicroTopics };
  const localMicroTopics = stats?.microTopics || {};
  Object.entries(localMicroTopics).forEach(([topic, local]) => {
    const sql = sqlMicroTopics[topic];
    if (!sql || (local?.attempts || 0) > (sql.attempts || 0)) {
      mergedMicroTopics[topic] = { ...sql, ...local };
    }
  });

  const sqlMatrix = sqlData.matrix || { hc: 0, hw: 0, lc: 0, lw: 0 };
  const localMatrix = stats?.matrix || { hc: 0, hw: 0, lc: 0, lw: 0 };
  const sqlTotal = (sqlMatrix.hc || 0) + (sqlMatrix.hw || 0) + (sqlMatrix.lc || 0) + (sqlMatrix.lw || 0);
  const localTotal = (localMatrix.hc || 0) + (localMatrix.hw || 0) + (localMatrix.lc || 0) + (localMatrix.lw || 0);
  const matrix = localTotal > sqlTotal ? localMatrix : sqlMatrix;

  const todayStats = sqlData.dailyStats || sqlData.profile?.dailyStats || {};
  const pickMax = (...vals) => Math.max(...vals.map((v) => Number(v) || 0));
  // Both sides' daily counts are for one particular day. The server's are for
  // the day it built the payload on, and a payload kept from before midnight
  // (app left open) still holds yesterday's: they count only if its calendar
  // shows answers today. This device's saved counters go through the same rule.
  const serverAnsweredToday = (Number(sqlData.activityCalendar?.[today]) || 0) > 0;
  const serverDaily = (...vals) => (serverAnsweredToday ? pickMax(...vals) : 0);
  const localDaily = dailyCountsToday(stats, today);

  // Answered-questions tally: server is the single source of truth. The backend
  // returns EVERY day uncapped and increments QuestionAttempt + ActivityLog in
  // lockstep, so server `totalAnswered === Σ(server activityCalendar)`. We overlay
  // only the LOCAL optimistic EXCESS (attempts answered locally but not yet
  // aggregated server-side) uniformly onto BOTH the per-day calendar and the
  // total — so the invariant `totalAnswered === Σ(activityCalendar)` is preserved,
  // and the Dashboard KPI, the Consistency-Matrix total, and the heatmap-day sum
  // can never diverge again.
  const serverCalendar = sqlData.activityCalendar || {};
  const localCalendar = stats?.activityCalendar || {};
  const activityCalendar = { ...serverCalendar };
  let optimisticDelta = 0;
  for (const [day, raw] of Object.entries(localCalendar)) {
    if (day < dayBefore(today) && !unsent.has(day)) continue;
    const localCount = Number(raw) || 0;
    const serverCount = Number(serverCalendar[day]) || 0;
    if (localCount > serverCount) {
      activityCalendar[day] = localCount;
      optimisticDelta += localCount - serverCount;
    }
  }
  const totalAnswered = (Number(sqlData.profile?.totalAnswered) || 0) + optimisticDelta;

  return {
    ...stats,
    role: sqlData.profile?.role || stats?.role || 'USER',
    irt: { ...stats?.irt, theta: sqlData.profile?.thetaRating ?? stats?.irt?.theta ?? 0 },
    matrix,
    microTopics: mergedMicroTopics,
    // Server history is canonical whenever we have it — a LONGER stale local
    // array used to win and lag the chart behind the fresh KPI.
    thetaHistory: sqlData.thetaHistory?.length
      ? sqlData.thetaHistory
      : stats?.thetaHistory || [],
    activityCalendar,
    // Answers by subject in the last week of study (Today's short subject).
    weekAnswers: sqlData.weekAnswers || stats?.weekAnswers || null,
    dailyMath: pickMax(serverDaily(todayStats.Math, sqlData.profile?.dailyMath), localDaily.dailyMath),
    dailyESAS: pickMax(serverDaily(todayStats.ESAS, sqlData.profile?.dailyESAS), localDaily.dailyESAS),
    dailyEE: pickMax(serverDaily(todayStats.EE, sqlData.profile?.dailyEE), localDaily.dailyEE),
    // The server judges its streak on read (0 once a whole Manila day passes
    // unanswered). This device's copy is just as stale — persisted from the
    // last day it answered — and used to win the max and resurrect "3-day
    // streak" days after the run broke. It only counts while its own last
    // study day is today or yesterday (e.g. an answer the server hasn't seen).
    globalStreak: pickMax(sqlData.profile?.globalStreak, effectiveStreak(stats?.globalStreak, lastStudyDay(stats, today), today)),
    totalAnswered,
    totalCorrect: pickMax(
      stats?.totalCorrect,
      Object.values(mergedMicroTopics).reduce((s, t) => s + (t.correct || 0), 0),
    ),
    examDate: stats?.examDate || sqlData.profile?.examDate || null,
    dailyTarget: stats?.dailyTarget || sqlData.profile?.dailyTarget || 50,
    // Getting started, finished or skipped: the account's answer wins, so
    // another device's choice reaches this one. Undefined until a sync has
    // said either way, which keeps Today from showing the card too early.
    tourDoneAt: sqlData.profile && 'tourDoneAt' in sqlData.profile ? sqlData.profile.tourDoneAt : (stats?.tourDoneAt ?? null),
    // The learner's picture (sidebar, phone menu). The account's, so a change on
    // another device reaches this one.
    avatar: sqlData.profile && 'avatar' in sqlData.profile ? sqlData.profile.avatar : (stats?.avatar ?? null),
    photoRemoved: !!sqlData.profile?.photoRemoved, // an admin took their photo down (Today says so)
    // Reports an admin answered that the learner hasn't looked at (Today links
    // to Library › Notebook › Reports). The server's count, or none.
    reportsAnswered: Number(sqlData.profile?.reportsAnswered) || 0,
    ...mergeGauntlet(stats, sqlData.profile),
    cloudTimestamp: Date.now(),
  };
}

/**
 * The Gauntlet ladder, server and device together. It used to live on the
 * device only, so a second device or a sign-out lost it. Once the server tracks
 * the account's ladder its level is the level; until then (an account whose
 * ladder lived on one device) the higher of the two. The later lock wins — a
 * run left on this device locks before the server hears of it — and board
 * clears are kept from both.
 */
export function mergeGauntlet(stats, profile) {
  if (!profile || profile.gauntletLevel === undefined) return {};
  const localLevel = Number(stats?.gauntletLevel) || 1;
  const serverLevel = Number(profile.gauntletLevel) || 1;
  const localLock = Number(stats?.gauntletLockUntil) || 0;
  const serverLock = Number(profile.gauntletLockUntil) || 0;
  const lock = Math.max(localLock, serverLock);
  const clears = new Set([...(stats?.gauntletBoardClears || []), ...(profile.gauntletBoardClears || [])]);
  return {
    gauntletLevel: profile.gauntletServerTracked ? serverLevel : Math.max(localLevel, serverLevel),
    gauntletLockUntil: lock > 0 ? lock : null,
    gauntletBoardClears: [...clears].sort(),
  };
}

/**
 * Fetch the dashboard aggregate, reconcile, and HYDRATE the store — then
 * return the normalized payload (or null when the server has nothing).
 * Callers: useDashboardStats (Today, Progress), the app-wide sync lifecycle,
 * "Restore from cloud".
 */
// Last raw server payload, kept so a later TOS change can be re-applied
// WITHOUT another round-trip. Dashboard used to list `dynamicTOS` in its fetch
// effect's deps, so when AuthContext's TOS request resolved — always after the
// first dashboard fetch — the whole effect re-ran and re-fetched the aggregate
// and the readiness score. A mobile trace caught it: the dashboard endpoint hit
// three times and /api/readiness twice on one load. The TOS only affects how
// microTopics are BUCKETED for display; it is not new server data, so the fix
// is to re-normalize what we already have.
let lastRawDashboard = null;
// Whose payload it is. A sign-out and sign-in as someone else in the same tab
// must never show the previous account's numbers, even for a moment.
let lastRawUid = null;

// Today and Progress subscribe here (useSyncExternalStore) so a refresh from
// ANY caller — their own mount fetch, or the app-wide sync lifecycle after an
// offline batch lands — re-renders them. Dashboard used to refetch on its own
// sync tick as well, which doubled the request on every sync.
const listeners = new Set();
function remember(uid, raw) {
  lastRawDashboard = raw;
  lastRawUid = uid;
  listeners.forEach((l) => l());
}

/** Subscribe to "the dashboard payload changed". Returns the unsubscribe. */
export function subscribeDashboardStats(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Normalize a raw dashboard payload against the current TOS and hydrate. The stats
 * carry whose they are: Today and Progress show the saved ones before the server
 * answers, and a session that ended without a sign-out leaves the last account's here.
 */
function hydrateFromRaw(raw, uid) {
  const { dynamicTOS, stats, setStats, ownerUid } = useStore.getState();
  const normalized = {
    ...raw,
    microTopics: normalizeMicroTopics(raw.microTopics || {}, dynamicTOS || {}),
  };
  const owner = stats?.uid ?? ownerUid;
  const own = owner && owner !== uid ? {} : stats || {};
  setStats({ ...mergeServerIntoStats(own, normalized, undefined, unsentDays()), uid });
  return normalized;
}

export async function syncDashboardStats(uid) {
  if (!uid) return null;

  // AuthContext requested this same endpoint a moment ago to read profile.role.
  // If that request is on offer, join it rather than opening a second one —
  // whether it has come back yet or is still in flight. The slot is single-use,
  // uid-matched, age-bounded and dropped by any mutation
  // (services/dashboardSeed.js), so this can only ever replace the ONE
  // duplicate at boot, never a later refresh that genuinely needs the network.
  const seeded = takeDashboardSeed(uid);
  if (seeded) {
    try {
      const shared = await seeded;
      if (shared?.data) {
        const normalized = hydrateFromRaw(shared.data, uid);
        remember(uid, shared.data);
        return normalized;
      }
      // Empty response — fall through and ask for ourselves.
    } catch {
      // AuthContext's request failed. That is its problem to report; ours is
      // to still get the data, so drop through to our own fetch.
    }
  }

  const json = await apiRequest(`/api/analytics/dashboard/${uid}`);
  if (!json?.data) return null;
  const normalized = hydrateFromRaw(json.data, uid);
  remember(uid, json.data);
  return normalized;
}

/**
 * Re-bucket the LAST fetched payload against the current TOS and re-hydrate.
 * No network. Returns null before the first successful fetch (or when `uid`
 * is given and the payload is someone else's), so callers can simply skip.
 * This is what a TOS change should trigger — not a refetch.
 */
export function renormalizeDashboardStats(uid) {
  if (!lastRawDashboard || (uid && uid !== lastRawUid)) return null;
  return hydrateFromRaw(lastRawDashboard, lastRawUid);
}

/** The learner picked a picture: the kept payload gets it too, or re-hydrating from it would bring the old one back. */
export function noteOwnAvatar(avatar) {
  if (lastRawDashboard?.profile) lastRawDashboard = { ...lastRawDashboard, profile: { ...lastRawDashboard.profile, avatar, photoRemoved: false } };
}

// Memo for cachedDashboardStats: the same payload and TOS give the same
// object, so it can serve as a useSyncExternalStore snapshot.
let memo = { raw: null, tos: null, value: null };

/**
 * The last fetched payload for `uid`, normalized against `tos`, WITHOUT
 * touching the store — safe to call during render. Moving between Today and
 * Progress starts from this instead of a skeleton; the mount fetch refreshes it.
 */
export function cachedDashboardStats(uid, tos) {
  if (!lastRawDashboard || !uid || uid !== lastRawUid) return null;
  if (memo.raw !== lastRawDashboard || memo.tos !== tos) {
    memo = {
      raw: lastRawDashboard,
      tos,
      value: { ...lastRawDashboard, microTopics: normalizeMicroTopics(lastRawDashboard.microTopics || {}, tos || {}) },
    };
  }
  return memo.value;
}

/**
 * Forget the last dashboard payload (and the boot seed) and tell Today and
 * Progress. Called after "Delete all analytics", which left them painting the
 * deleted numbers until the next refetch.
 */
export function forgetDashboardStats() {
  lastRawDashboard = null;
  lastRawUid = null;
  memo = { raw: null, tos: null, value: null };
  invalidateDashboardSeed();
  listeners.forEach((l) => l());
}

/** Test seam: forget the cached payload between cases. */
export const __resetDashboardCache = forgetDashboardStats;
