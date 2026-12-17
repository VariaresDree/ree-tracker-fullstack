// src/features/today/todayActions.js
//
// The Today panel's shortlist — pure, so the ordering is a tested rule rather
// than JSX order. Each action carries either a review `preset` or a route `to`.

import { PRC_FORMAT_SUMMARY } from '../../config/examStandards';
import { toDisplaySubject, DEFAULT_SYLLABUS_WEIGHTS, SUBJECT_FLOOR, PLAN_CARRY_DAYS } from '@ree/shared';
import { adaptivePreset, drillPreset, dueReviewPreset, quickReviewPreset, todayLoopPreset } from '../active-recall/presets';
import { isTaskDone, taskLaunch } from '../profile/plannerTasks';
import { dailyCountsToday } from '../../services/analyticsSync';
import { NEW_LEARNER_MAX } from '../exams/startingPlan';
import { examLength, RESUME } from '../assigned-exams/examMath';
import { labelText, setLabel } from '../assigned-exams/setLabel';

const MAX_ACTIONS = 4;
const DEFAULT_TARGET = 50;
const DUE_SESSION_MAX = 30;
// The server asks for at most 30 reviews a day (@ree/shared reviewShare); the rest wait.
const laterLine = (n) => (n > 0 ? ` ${n} more wait for later days.` : '');

/**
 * Today's answers against the daily target, with the per-subject counts.
 * Counters saved on an earlier day (offline, or open past midnight) read 0.
 */
export function dailyProgress(stats, today) {
  const counts = dailyCountsToday(stats, today);
  const done = counts.dailyMath + counts.dailyESAS + counts.dailyEE;
  return { done, target: stats?.dailyTarget || DEFAULT_TARGET, counts };
}

/**
 * Readiness trend from the daily snapshots (newest first, as the API returns
 * them): chronological scores for a sparkline, and the change against the
 * snapshot closest to a week ago (or the oldest, if the history is younger).
 */
export function readinessTrend(snapshots, now = new Date()) {
  const points = [...(snapshots || [])]
    .filter((s) => Number.isFinite(Number(s?.score)))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  if (points.length < 2) return { scores: points.map((p) => Math.round(p.score)), delta: null };
  const weekAgo = now.getTime() - 7 * 86400000;
  const base = [...points].reverse().find((p) => new Date(p.createdAt).getTime() <= weekAgo) || points[0];
  const latest = points[points.length - 1];
  return { scores: points.map((p) => Math.round(p.score)), delta: Math.round(latest.score - base.score) };
}

// The exam date is the first of the board's two days, which have run in a row in
// PRC's 2026 schedules, so 0 is day one and -1 is day two. Which subjects fall on
// which day isn't assumed, because PRC changes it.
export const isBoardDay = (days) => days === 0 || days === -1;

/** Whole days until the exam date (YYYY-MM-DD), or null. */
export function daysToExam(examDate, now = new Date()) {
  if (!examDate) return null;
  const exam = new Date(`${examDate}T00:00:00+08:00`);
  if (Number.isNaN(exam.getTime())) return null;
  return Math.ceil((exam.getTime() - now.getTime()) / 86400000);
}

// A Manila day (YYYY-MM-DD) some days from another, and its weekday.
const shiftDay = (ymd, days) => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const weekdayOf = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });

/**
 * The study-plan task Today offers: today's open one (a Manila day,
 * YYYY-MM-DD), not yet done by hand or by answers, and one the app can start.
 * Free-text tasks have no session to launch, so they stay in the planner.
 * With none today, the newest drill or mock missed in the last PLAN_CARRY_DAYS
 * days, marked `carried` (2026-11-14: a missed task vanished from Today and
 * its answers stopped counting). The server counts it over the same days.
 */
export function pickPlanTask(tasks, today) {
  // A cards day is already Today's formula-cards action (and in the loop).
  const open = (tasks || []).filter((t) => t?.dueDate && t.kind !== 'cards' && !isTaskDone(t) && taskLaunch(t));
  const todays = open.find((t) => t.dueDate === today);
  if (todays) return todays;
  const oldest = shiftDay(today, -PLAN_CARRY_DAYS);
  const missed = open
    .filter((t) => (t.kind === 'drill' || t.kind === 'mock') && t.dueDate < today && t.dueDate >= oldest)
    .sort((x, y) => y.dueDate.localeCompare(x.dueDate))[0];
  return missed ? { ...missed, carried: true } : null;
}

// Under this many answers the shares say little; a set on the subject today is enough.
const BALANCE_MIN_ANSWERS = 100;
const BALANCE_SET = 20;
const DAILY_KEY = { Mathematics: 'dailyMath', ESAS: 'dailyESAS', EE: 'dailyEE' };

/**
 * The subject the learner has neglected most against the board's weights, from
 * every answer so far (`microTopics`): one with under half its share. Null with
 * none, or under BALANCE_MIN_ANSWERS answers. (2026-12-17: 97% of a month's
 * answers were Math, which is 25% of the board.)
 * @returns {{ subject: string, share: number, weight: number } | null} percents
 */
export function neglectedSubject(microTopics) {
  const counts = { Mathematics: 0, ESAS: 0, EE: 0 };
  for (const t of Object.values(microTopics || {})) if (t?.subject in counts) counts[t.subject] += t.attempts || 0;
  const total = counts.Mathematics + counts.ESAS + counts.EE;
  if (total < BALANCE_MIN_ANSWERS) return null;
  const [worst] = Object.keys(counts)
    .map((subject) => ({ subject, share: (counts[subject] / total) * 100, weight: Math.round(DEFAULT_SYLLABUS_WEIGHTS[subject] * 100) }))
    .sort((a, b) => a.share / a.weight - b.share / b.weight);
  return worst.share < worst.weight / 2 ? { ...worst, share: Math.round(worst.share) } : null;
}

const sameTopic = (a, b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/**
 * @param {object} input
 * @param {{items:Array, counts:{due:number, mistakes:number}, more?:number, cardsDue?:number}} [input.loop]
 *   today's loop (GET /api/user/today-loop)
 * @param {{due:number, overdue?:number}} [input.srs]
 * @param {{due:number}} [input.cards]   formula cards due for spaced review
 * @param {object|null} [input.planTask]  from pickPlanTask
 * @param {{recommendedActions?:Array}} [input.forecast]
 * @param {{done:number, target:number}} [input.daily]
 * @param {number|null} [input.examInDays]
 * @param {{mode:string, subject:string|null, reason:string}|null} [input.start]
 *   where the placement result says to start (features/exams/startingPlan)
 * @param {{mode:string, subject:string|null, reason:string, expected?:number, source?:'forecast'|'placement'}|null} [input.floor]
 *   the same rule on the forecast's projections (forecastPlan), or the
 *   placement's while the forecast is still an early estimate
 * @param {number} [input.answered]  questions answered so far
 * @param {{ rest?: boolean, preboard?: object|null }} [input.calendar]
 *   today on the learner's own calendar (Study plan › Key dates): a rest day,
 *   or a preboard. A preboard leads with logging its score; a rest day leads
 *   with saying so, its one button a secondary "Practise anyway".
 * @param {{ title: string|null, summary: string }|null} [input.unfinished]
 *   the timed sitting left on this device (savedSitting). Its clock keeps
 *   running, so it goes before everything but the calendar
 * @param {object|null} [input.exam]  the reviewer's whole-subject exam to sit next
 *   (assigned-exams/nextExam); it takes the mock's place
 * @param {{ subject, share, weight }|null} [input.neglected]  from neglectedSubject
 *
 * Order: today's loop (due reviews and open mistakes in one session; it
 * replaces the due-review action), due reviews (questions, then formula cards), today's plan task, a set on a
 * neglected subject, the forecast's top fix, today's target, a mock or the reviewer's next exam. A plan task replaces the action it duplicates: a drill on
 * the same topic as the fix, a review for the target, a mock for the mock.
 *
 * A new learner (under NEW_LEARNER_MAX answers) gets the placement plan's
 * start right after the loop: an adaptive set on the subject under the floor
 * (or across the board), the mock moved up, or the Gauntlet. With no
 * placement yet there's no mock: the placement prompt comes first, and a
 * timed board on day one contradicted the mode guide.
 *
 * After that the forecast takes over (the placement's reading until the
 * forecast is trusted): a subject under the 50% floor, which fails the board
 * on its own, gets an adaptive set on that subject right after the loop.
 * Nothing is added while every subject clears the floor.
 */
export function buildTodayActions({ loop, srs, cards, planTask, forecast, daily, examInDays, start = null, floor = null, answered = Infinity, calendar = null, offline = false, unfinished = null, exam = null, neglected = null } = {}) {
  const actions = [];

  const inLoop = loop?.items?.length || 0;
  if (inLoop > 0) {
    const { due = 0, mistakes = 0, cards: loopCards = 0 } = loop.counts || {};
    const parts = [
      due > 0 && `${due} due review${due === 1 ? '' : 's'}`,
      mistakes > 0 && `${mistakes} open mistake${mistakes === 1 ? '' : 's'}`,
      loopCards > 0 && `${loopCards} formula card${loopCards === 1 ? '' : 's'}`,
    ].filter(Boolean);
    const joined = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
    actions.push({
      key: 'loop',
      title: "Start today's loop",
      detail: `${joined}, mixed by board weight${loop.more > 0 ? ` (${loop.more} more wait for the next loop)` : ''}.${laterLine(loop.reviewsLater)}`,
      cta: 'Start',
      preset: todayLoopPreset(loop),
    });
  }

  // Today's loop comes from the server. With none loaded, the device's own set.
  if (offline && inLoop === 0) {
    actions.push({
      key: 'loop',
      title: 'Practise from this device',
      detail: 'You’re offline, so this is a mix from the questions saved here, not today’s loop. Your answers sync when you reconnect.',
      cta: 'Start',
      preset: todayLoopPreset(),
    });
  }

  if (srs?.due > 0 && inLoop === 0) {
    const n = srs.due;
    actions.push({
      key: 'srs',
      title: `Review ${n} due question${n === 1 ? '' : 's'}`,
      detail: (srs.overdue > 0
        ? `${srs.overdue} overdue — spaced review of what you missed or weren't sure of.`
        : "Spaced review of what you missed or weren't sure of.") + laterLine(srs.later),
      cta: 'Review',
      preset: dueReviewPreset(Math.min(n, DUE_SESSION_MAX)),
    });
  }

  // Cards the loop doesn't already hold (it takes up to eight).
  const cardsLeft = (cards?.due || 0) - (inLoop > 0 ? loop.counts?.cards || 0 : 0);
  if (cardsLeft > 0) {
    const n = cardsLeft;
    actions.push({
      key: 'cards',
      title: `Review ${n} formula card${n === 1 ? '' : 's'}`,
      detail: 'The formulas and constants you rated, back just before you’d forget them.',
      cta: 'Review cards',
      to: '/library?tab=formulas',
    });
  }

  const plan = planTask ? taskLaunch(planTask) : null;
  if (plan) {
    const p = planTask.progress;
    actions.push({
      key: 'plan',
      title: planTask.text,
      detail: planTask.carried
        ? `Carried over from ${weekdayOf(planTask.dueDate)}${p && p.count > 0 ? ` · ${Math.min(p.count, p.target)} of ${p.target} done` : ''}.`
        : p && p.count > 0
          ? `From your study plan · ${Math.min(p.count, p.target)} of ${p.target} done today.`
          : 'From your study plan for today.',
      cta: planTask.kind === 'mock' ? 'Set up' : 'Start',
      ...plan,
    });
  }

  // Once today's answers include a set on it, the nudge has done its job.
  const floorHere = answered >= NEW_LEARNER_MAX && floor?.reason === 'floor' && floor.subject === neglected?.subject;
  if (neglected && !floorHere && (daily?.counts?.[DAILY_KEY[neglected.subject]] ?? 0) < BALANCE_SET) {
    const name = toDisplaySubject(neglected.subject);
    actions.push({
      key: 'balance',
      title: `Give ${name} some time`,
      detail: `${name} is ${neglected.weight}% of the board but ${neglected.share < 1 ? 'under 1' : neglected.share}% of your answers. An adaptive set on ${name}, picked to match your level.`,
      cta: 'Start',
      preset: adaptivePreset({ subject: neglected.subject, count: BALANCE_SET }),
    });
  }

  const fix = (forecast?.recommendedActions || []).find((a) => a.type === 'BLIND_SPOT' || a.type === 'DRILL');
  const fixDuplicated = planTask?.kind === 'drill' && sameTopic(planTask.topic, fix?.payload?.topic);
  if (fix?.payload?.topic && !fixDuplicated) {
    const blind = fix.type === 'BLIND_SPOT';
    actions.push({
      key: 'fix',
      title: blind ? `Fix a blind spot: ${fix.payload.topic}` : `Drill ${fix.payload.topic}`,
      detail: fix.reason || 'Your costliest gap on the board, by mastery and syllabus weight.',
      cta: 'Drill',
      preset: drillPreset({
        topicId: fix.payload.topicId, topic: fix.payload.topic, subject: fix.payload.subject,
        mode: blind ? 'blind-spot' : undefined, count: fix.payload.count || 10,
      }),
    });
  }

  const remaining = (daily?.target || 0) - (daily?.done || 0);
  if (daily && remaining > 0 && planTask?.kind !== 'review') {
    actions.push({
      key: 'target',
      title: `${remaining} more to hit today’s target`,
      detail: 'A quick mixed set across all three subjects keeps the streak alive.',
      cta: 'Quick 20',
      preset: quickReviewPreset(20),
    });
  }

  if (planTask?.kind !== 'mock' && !isBoardDay(examInDays)) {
    actions.push(exam ? {
      key: 'mock',
      title: `Sit ${labelText(setLabel(exam.title))}`,
      detail: `${exam.itemCount} items in ${examLength(exam.timeLimitSecs)}, from your reviewer. Your first timed try sets your place, so keep the time free.`,
      cta: 'Open',
      to: `/exams?tab=assigned&start=${encodeURIComponent(exam.id)}`,
    } : {
      key: 'mock',
      title: 'Sit a timed mock board',
      detail: examInDays != null && examInDays >= 0
        ? `${examInDays === 1 ? '1 day' : `${examInDays} days`} to go — rehearse on the PRC clock (${PRC_FORMAT_SUMMARY}).`
        : `Rehearse on the PRC clock (${PRC_FORMAT_SUMMARY}).`,
      cta: 'Take a mock board',
      to: '/simulator',
    });
  }

  if (answered < NEW_LEARNER_MAX) followPlacement(actions, start);
  else liftFloor(actions, floor);
  if (unfinished) {
    actions.unshift({
      key: 'resume',
      title: `Finish ${unfinished.title ? labelText(setLabel(unfinished.title)) : 'your timed exam'}`,
      detail: `${unfinished.summary}. Its clock keeps running while you’re away.`,
      cta: 'Resume',
      to: '/simulator',
      state: RESUME,
    });
  }
  onTheCalendar(actions, calendar);
  // The target is only shown when it leads (its tile says the rest), so past
  // the cap it gives its place up to something that is.
  const shown = actions.length > MAX_ACTIONS ? actions.filter((a, i) => a.key !== 'target' || i === 0) : actions;
  return shown.slice(0, MAX_ACTIONS);
}

// Today on the learner's own calendar goes first: a preboard's score to log,
// or a rest day (said plainly, practice still one tap away).
function onTheCalendar(actions, calendar) {
  if (calendar?.preboard) {
    const pb = calendar.preboard;
    actions.unshift({
      key: 'preboard',
      title: `Log your ${pb.title} score`,
      detail: 'Once you’ve sat it, log it beside your mock boards, with the time you took and the topics to work on next.',
      cta: 'Log score',
      to: `/exams?tab=history&log=${encodeURIComponent(pb.id)}`,
    });
  } else if (calendar?.rest) {
    actions.unshift({
      key: 'rest',
      title: 'Rest day',
      detail: 'Nothing is planned today. Rest is part of the plan, so come back fresh tomorrow.',
      cta: 'Practise anyway',
      preset: quickReviewPreset(20),
      secondary: true,
    });
  }
}

function liftFloor(actions, floor) {
  if (floor?.reason !== 'floor' || !floor.subject) return;
  const name = toDisplaySubject(floor.subject);
  const at = actions[0]?.key === 'loop' ? 1 : 0;
  const projected = Number.isFinite(floor.expected) ? ` at ${Math.round(floor.expected)}%` : '';
  const said = floor.source === 'placement' ? `Your placement test put ${name}${projected}` : `Your forecast puts ${name}${projected}`;
  actions.splice(at, 0, {
    key: 'floor',
    title: `Lift ${name} above the ${SUBJECT_FLOOR}% floor`,
    detail: `${said}, and a subject under ${SUBJECT_FLOOR}% fails the board whatever the average. An adaptive set on ${name}.`,
    cta: 'Start',
    preset: adaptivePreset({ subject: floor.subject, count: 20 }),
  });
}

function followPlacement(actions, start) {
  const mockAt = actions.findIndex((a) => a.key === 'mock');
  const mock = mockAt >= 0 ? actions.splice(mockAt, 1)[0] : null;
  const at = actions[0]?.key === 'loop' ? 1 : 0;
  if (start?.mode === 'practice') {
    const name = start.subject ? toDisplaySubject(start.subject) : null;
    actions.splice(at, 0, {
      key: 'start',
      title: name ? `Practise ${name} first` : 'Build your base in Practice',
      detail: start.reason === 'floor'
        ? `${name} is under the ${SUBJECT_FLOOR}% subject floor. An adaptive set, picked to match your level.`
        : 'Your placement says learn the topics first. An adaptive set, picked to match your level.',
      cta: 'Start',
      preset: adaptivePreset({ subject: start.subject || 'All', count: 20 }),
    });
  } else if (start?.mode === 'mock' && mock) {
    actions.splice(at, 0, mock);
  } else if (start?.mode === 'gauntlet') {
    actions.splice(at, 0, {
      key: 'start',
      title: 'Climb the Gauntlet',
      detail: 'Your placement clears the pass mark. Push your level on its timed tiers.',
      cta: 'Open Gauntlet',
      to: '/exams?tab=gauntlet',
    });
    if (mock) actions.push(mock);
  } else if (actions.length === 0 && mock) {
    // Nothing else to do: still something on the list.
    actions.push(mock);
  }
}
