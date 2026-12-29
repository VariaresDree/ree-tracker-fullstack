// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { todayManila, dayBefore } from '@ree/shared';
import { buildTodayActions, dailyProgress, daysSinceStudy, daysToExam, isBoardDay, pickPlanTask, readinessTrend } from './todayActions';
import { neglectedSubject } from '../../utils/subjectBalance';

// "What should I do next?" — one ordered shortlist assembled from the review
// queue, the forecast's prescription, today's target and the exam calendar.

const forecast = (actions) => ({ recommendedActions: actions });

describe('the board’s two days', () => {
  it('the exam date is day one, the next day is day two, and only after that has it passed', () => {
    expect(isBoardDay(1)).toBe(false);
    expect(isBoardDay(0)).toBe(true);
    expect(isBoardDay(-1)).toBe(true);
    expect(isBoardDay(-2)).toBe(false);
    expect(isBoardDay(null)).toBe(false);
  });

  it('no mock board is offered on either day', () => {
    const keys = (examInDays) => buildTodayActions({ examInDays }).map((a) => a.key);
    expect(keys(1)).toContain('mock');
    expect(keys(0)).not.toContain('mock');
    expect(keys(-1)).not.toContain('mock');
    expect(keys(-2)).toContain('mock');
  });
});

describe('buildTodayActions', () => {
  it('offline, with no loop loaded, it leads with a set from the device and says what it is', () => {
    const [first] = buildTodayActions({ offline: true, daily: { done: 0, target: 50 } });
    expect(first).toMatchObject({ key: 'loop', title: 'Practise from this device', preset: expect.objectContaining({ source: 'today-loop', items: null }) });
    expect(first.detail).toMatch(/not today’s loop/);
  });

  it('offline with a loop already loaded, it keeps that one', () => {
    const loop = { items: [{ id: 'a', text: 'x' }], counts: { due: 1 } };
    const actions = buildTodayActions({ offline: true, loop });
    expect(actions.filter((a) => a.key === 'loop')).toHaveLength(1);
    expect(actions[0].title).toBe("Start today's loop");
  });

  it('orders: due reviews, then the forecast\'s top fix, then today\'s target, then a mock', () => {
    const actions = buildTodayActions({
      srs: { due: 12, overdue: 3 },
      forecast: forecast([{ type: 'BLIND_SPOT', payload: { topic: 'Protection', subject: 'EE', topicId: 't' }, reason: 'r' }]),
      daily: { done: 10, target: 50 },
      examInDays: 40,
    });
    expect(actions.map((a) => a.key)).toEqual(['srs', 'fix', 'target', 'mock']);
    expect(actions[0].title).toBe('Review 12 due questions');
    expect(actions[1]).toMatchObject({ title: 'Fix a blind spot: Protection', preset: expect.objectContaining({ drillMode: 'blind-spot', drillTopicId: 't' }) });
    expect(actions[2].title).toBe('40 more to hit today’s target');
  });

  it('says how many reviews wait for later days, past today’s 30', () => {
    const [srsAction] = buildTodayActions({ srs: { due: 30, overdue: 30, later: 139 } });
    expect(srsAction.title).toBe('Review 30 due questions');
    expect(srsAction.detail).toMatch(/139 more wait for later days.$/);
    const [loopAction] = buildTodayActions({ loop: { items: [{ id: 'a' }], counts: { due: 1 }, more: 0, reviewsLater: 12 } });
    expect(loopAction.detail).toMatch(/12 more wait for later days.$/);
    const [plain] = buildTodayActions({ srs: { due: 4, overdue: 0, later: 0 } });
    expect(plain.detail).not.toMatch(/later days/);
  });

  it('a DRILL prescription becomes a targeted drill on that topic', () => {
    const [fix] = buildTodayActions({ forecast: forecast([{ type: 'DRILL', payload: { topic: 'Calculus', subject: 'Mathematics' } }]) });
    expect(fix).toMatchObject({ key: 'fix', title: 'Drill Calculus', preset: expect.objectContaining({ source: 'smart-drill', drillTopic: 'Calculus' }) });
  });

  it('leaves out what is already done, and caps the list at four', () => {
    const actions = buildTodayActions({ srs: { due: 0 }, forecast: forecast([]), daily: { done: 60, target: 50 }, examInDays: null });
    expect(actions.map((a) => a.key)).toEqual(['mock']);
  });

  it('suggests a short mock, and the full board in the last month', () => {
    const mock = (examInDays) => buildTodayActions({ examInDays }).find((a) => a.key === 'mock');
    expect(mock(118)).toMatchObject({ title: 'Sit a short mock', to: '/simulator?profile=short', detail: '118 days to go: 30 questions across all three subjects, in about 1 h 33 min.' });
    expect(mock(null).detail).toBe('30 questions across all three subjects, in about 1 h 33 min.');
    expect(mock(-5).to).toBe('/simulator?profile=short');
    expect(mock(31).to).toBe('/simulator?profile=short');
    expect(mock(30)).toMatchObject({ title: 'Sit a timed mock board', to: '/simulator?profile=prc_full' });
    expect(mock(30).detail).toMatch(/^30 days to go: rehearse on the PRC clock \(Math 5h/);
  });

  it('says "1 day to go", not "1 days"', () => {
    const mock = buildTodayActions({ examInDays: 1 }).find((a) => a.key === 'mock');
    expect(mock.detail).toMatch(/^1 day to go/);
    expect(buildTodayActions({ examInDays: 2 }).find((a) => a.key === 'mock').detail).toMatch(/^2 days to go/);
  });

  it('always has something to do', () => {
    expect(buildTodayActions({}).length).toBeGreaterThan(0);
  });
});

describe('new questions in the loop', () => {
  const fresh = (subject) => ({ id: subject, subject, loop: { reason: 'new' } });
  it('says how many and in which subjects, so a Math reviewer sees why EE is there', () => {
    const items = [{ id: 'a', subject: 'Mathematics', loop: { reason: 'due' } }, fresh('EE'), fresh('ESAS')];
    const [first] = buildTodayActions({ loop: { items, counts: { due: 7, mistakes: 12, cards: 0, new: 5 }, more: 0 } });
    expect(first.detail).toBe('7 due reviews, 12 open mistakes and 5 new questions in EE and ESAS, mixed by board weight.');
    const [one] = buildTodayActions({ loop: { items: [items[0], fresh('ESAS')], counts: { due: 7, new: 1 }, more: 0 } });
    expect(one.detail).toBe('7 due reviews and 1 new question in ESAS, mixed by board weight.');
  });
});

describe("formula cards and today's loop", () => {
  it("the loop names its cards, and the cards action covers only the ones it doesn't hold", () => {
    const loop = { items: [{ id: 'q1' }, { id: 'card:c1', kind: 'card' }], counts: { due: 1, mistakes: 0, cards: 1 } };
    const actions = buildTodayActions({ loop, cards: { due: 3 } });
    expect(actions[0].detail).toBe('1 due review and 1 formula card, mixed by board weight.');
    expect(actions.find((a) => a.key === 'cards').title).toBe('Review 2 formula cards');
    const all = buildTodayActions({ loop, cards: { due: 1 } });
    expect(all.some((a) => a.key === 'cards')).toBe(false);
  });

  it('three kinds read as a list', () => {
    const [first] = buildTodayActions({ loop: { items: [{ id: 'q1' }], counts: { due: 2, mistakes: 1, cards: 3 } } });
    expect(first.detail).toBe('2 due reviews, 1 open mistake and 3 formula cards, mixed by board weight.');
  });
});

describe('a new learner follows the placement plan', () => {
  const base = { daily: { done: 0, target: 50 }, examInDays: 90, answered: 4 };
  const loop = { items: [{ id: 'q1' }], counts: { due: 1, mistakes: 0 } };

  it('a subject under the floor: an adaptive set on it, right after the loop, and no mock', () => {
    const actions = buildTodayActions({ ...base, loop, start: { mode: 'practice', subject: 'ESAS', reason: 'floor' } });
    expect(actions.map((a) => a.key)).toEqual(['loop', 'start', 'target']);
    expect(actions[1]).toMatchObject({
      title: 'Practise ESAS first',
      detail: 'ESAS is under the 50% subject floor. An adaptive set, picked to match your level.',
      preset: expect.objectContaining({ source: 'adaptive', subject: 'ESAS', count: 20 }),
    });
  });

  it('a low average: an adaptive set across the board, first when there is no loop', () => {
    const [first] = buildTodayActions({ ...base, start: { mode: 'practice', subject: null, reason: 'average' } });
    expect(first).toMatchObject({ key: 'start', title: 'Build your base in Practice', preset: expect.objectContaining({ source: 'adaptive', subject: 'All' }) });
  });

  it('mock board: the mock moves up; Gauntlet: it leads, the mock stays last', () => {
    expect(buildTodayActions({ ...base, start: { mode: 'mock' } }).map((a) => a.key)).toEqual(['mock', 'target']);
    const g = buildTodayActions({ ...base, start: { mode: 'gauntlet' } });
    expect(g.map((a) => a.key)).toEqual(['start', 'target', 'mock']);
    expect(g[0]).toMatchObject({ title: 'Climb the Gauntlet', to: '/exams?tab=gauntlet' });
  });

  it('no placement yet: no timed board on day one, unless nothing else is left', () => {
    expect(buildTodayActions({ ...base, start: null }).map((a) => a.key)).toEqual(['target']);
    expect(buildTodayActions({ answered: 0, examInDays: 90 }).map((a) => a.key)).toEqual(['mock']);
  });

  it('an established learner is unaffected by the plan', () => {
    const actions = buildTodayActions({ ...base, answered: 200, start: { mode: 'practice', subject: 'ESAS', reason: 'floor' } });
    expect(actions.map((a) => a.key)).toEqual(['target', 'mock']);
  });
});

describe('an established learner follows the forecast on the subject floor', () => {
  const base = { daily: { done: 0, target: 50 }, examInDays: 90, answered: 200 };
  const loop = { items: [{ id: 'q1' }], counts: { due: 1, mistakes: 0 } };
  const floor = { mode: 'practice', subject: 'ESAS', reason: 'floor', expected: 46.4 };

  it('a subject projected under the floor: an adaptive set on it, right after the loop', () => {
    const actions = buildTodayActions({ ...base, loop, floor });
    expect(actions.map((a) => a.key)).toEqual(['loop', 'floor', 'target', 'mock']);
    expect(actions[1]).toMatchObject({
      title: 'Lift ESAS above the 50% floor',
      detail: 'Your forecast puts ESAS at 46%, and a subject under 50% fails the board whatever the average. An adaptive set on ESAS.',
      preset: expect.objectContaining({ source: 'adaptive', subject: 'ESAS', count: 20 }),
    });
  });

  it("says where the reading comes from: the placement test's, until the forecast is trusted", () => {
    const [, action] = buildTodayActions({ ...base, loop, floor: { ...floor, expected: 44, source: 'placement' } });
    expect(action.detail).toMatch(/^Your placement test put ESAS at 44%, and a subject under 50% fails the board/);
  });

  it('nothing is added while every subject clears the floor, or for a new learner (the placement plan leads)', () => {
    expect(buildTodayActions({ ...base, floor: { mode: 'gauntlet', subject: null, reason: 'average' } }).map((a) => a.key)).toEqual(['target', 'mock']);
    expect(buildTodayActions({ ...base, answered: 10, floor }).some((a) => a.key === 'floor')).toBe(false);
  });
});

describe('today’s study-plan task', () => {
  const drillTask = { id: 'd', kind: 'drill', topic: 'Protection', subject: 'EE', topicId: 't', targetCount: 15, dueDate: '2026-10-08', text: 'Drill Protection — 15 questions' };
  const blindSpot = forecast([{ type: 'BLIND_SPOT', payload: { topic: 'protection ', subject: 'EE', topicId: 't' } }]);

  it('comes right after due reviews', () => {
    const actions = buildTodayActions({
      srs: { due: 3 }, planTask: drillTask,
      forecast: forecast([{ type: 'DRILL', payload: { topic: 'Calculus', subject: 'Mathematics' } }]),
      daily: { done: 0, target: 50 },
    });
    expect(actions.map((a) => a.key)).toEqual(['srs', 'plan', 'fix', 'mock']);
    expect(actions[1]).toMatchObject({ title: 'Drill Protection — 15 questions', cta: 'Start', preset: expect.objectContaining({ drillTopic: 'Protection' }) });
  });

  it('replaces the action it duplicates: same-topic fix, the target, the mock', () => {
    const keys = (planTask) => buildTodayActions({ planTask, forecast: blindSpot, daily: { done: 0, target: 50 } }).map((a) => a.key);
    expect(keys(drillTask)).toEqual(['plan', 'target', 'mock']);
    expect(keys({ ...drillTask, kind: 'review', topic: null })).toEqual(['plan', 'fix', 'mock']);
    expect(keys({ ...drillTask, kind: 'mock', topic: null })).toEqual(['plan', 'fix', 'target']);
  });

  it('a mock task opens the simulator; progress shows in the detail', () => {
    const [plan] = buildTodayActions({ planTask: { kind: 'mock', text: 'Timed ESAS sitting', progress: { count: 0, target: 1 } } });
    expect(plan).toMatchObject({ key: 'plan', cta: 'Set up', to: '/simulator', detail: 'From your study plan for today.' });
    const [drill] = buildTodayActions({ planTask: { ...drillTask, progress: { count: 20, target: 15 } } });
    expect(drill.detail).toBe('From your study plan · 15 of 15 done today.');
  });

  it('pickPlanTask: today’s (Manila) open, launchable task only', () => {
    const today = '2026-10-08';
    expect(pickPlanTask([
      { ...drillTask, id: 'yesterday', dueDate: '2026-10-07' },
      { id: 'free', text: 'Read chapter 4', dueDate: today },
      { ...drillTask, id: 'ticked', completed: true },
      { ...drillTask, id: 'auto-done', progress: { done: true } },
      { ...drillTask, id: 'open' },
    ], today)).toMatchObject({ id: 'open' });
    expect(pickPlanTask([], today)).toBeNull();
    expect(pickPlanTask(null, today)).toBeNull();
  });

  it('pickPlanTask: with none today, the newest drill or mock missed in the last two days, marked carried', () => {
    const today = '2026-10-08';
    const tasks = [
      { ...drillTask, id: 'too-old', dueDate: '2026-10-05' },
      { ...drillTask, id: 'two-days', dueDate: '2026-10-06' },
      { ...drillTask, id: 'yesterday', dueDate: '2026-10-07' },
      { id: 'review', kind: 'review', targetCount: 20, text: 'Review 20', dueDate: '2026-10-07' },
      { ...drillTask, id: 'tomorrow', dueDate: '2026-10-09' },
    ];
    expect(pickPlanTask(tasks, today)).toMatchObject({ id: 'yesterday', carried: true });
    expect(pickPlanTask(tasks.filter((t) => t.id !== 'yesterday'), today)).toMatchObject({ id: 'two-days', carried: true });
    expect(pickPlanTask(tasks.filter((t) => !['yesterday', 'two-days'].includes(t.id)), today)).toBeNull();
    // Today's own task comes first, without the mark.
    const own = pickPlanTask([...tasks, { ...drillTask, id: 'open', dueDate: today }], today);
    expect(own).toMatchObject({ id: 'open' });
    expect(own.carried).toBeUndefined();
  });

  it('a carried task says which day it is from, and how far along it is', () => {
    const carried = { ...drillTask, dueDate: '2026-10-07', carried: true };
    const detailOf = (planTask) => buildTodayActions({ planTask }).find((x) => x.key === 'plan').detail;
    expect(detailOf(carried)).toBe('Carried over from Wednesday.');
    expect(detailOf({ ...carried, progress: { count: 4, target: 15, done: false } })).toBe('Carried over from Wednesday · 4 of 15 done.');
  });
});

describe('dailyProgress', () => {
  const TODAY = todayManila();
  const YESTERDAY = dayBefore(TODAY);

  it('sums today across subjects against the daily target', () => {
    expect(dailyProgress({ lastActiveDate: TODAY, dailyMath: 5, dailyESAS: 3, dailyEE: 12, dailyTarget: 50 }, TODAY))
      .toEqual({ done: 20, target: 50, counts: { dailyMath: 5, dailyESAS: 3, dailyEE: 12 } });
    expect(dailyProgress({})).toEqual({ done: 0, target: 50, counts: { dailyMath: 0, dailyESAS: 0, dailyEE: 0 } });
  });

  it('a new day starts at 0, before its first answer clears the saved counters', () => {
    // Saved on this device yesterday (offline, or open past midnight).
    const saved = { lastActiveDate: YESTERDAY, activityCalendar: { [YESTERDAY]: 20 }, dailyMath: 5, dailyESAS: 3, dailyEE: 12, dailyTarget: 40 };
    expect(dailyProgress(saved, TODAY)).toEqual({ done: 0, target: 40, counts: { dailyMath: 0, dailyESAS: 0, dailyEE: 0 } });
  });
});

describe('daysToExam', () => {
  it('counts whole days, null without a date', () => {
    const now = new Date('2026-10-02T04:00:00Z');
    expect(daysToExam('2026-10-12', now)).toBe(10);
    expect(daysToExam(null, now)).toBeNull();
  });
});

describe('readinessTrend', () => {
  const now = new Date('2026-10-20T00:00:00Z');
  const at = (iso, score) => ({ createdAt: iso, score });

  it('orders the snapshots and compares with the one closest to a week ago', () => {
    const t = readinessTrend([
      at('2026-10-19T00:00:00Z', 60),
      at('2026-10-15T00:00:00Z', 55),
      at('2026-10-12T00:00:00Z', 52),
      at('2026-10-05T00:00:00Z', 40),
    ], now);
    expect(t.scores).toEqual([40, 52, 55, 60]);
    expect(t.delta).toBe(8); // 60 vs 52 on the 12th — the latest at least a week old
  });

  it('a young history compares with its oldest point; one point has no trend', () => {
    expect(readinessTrend([at('2026-10-19T00:00:00Z', 60), at('2026-10-17T00:00:00Z', 57)], now).delta).toBe(3);
    expect(readinessTrend([at('2026-10-19T00:00:00Z', 60)], now)).toEqual({ scores: [60], delta: null });
    expect(readinessTrend(null, now)).toEqual({ scores: [], delta: null });
  });
});

describe('today on the learner’s calendar (key dates and rest days)', () => {
  const daily = { done: 0, target: 50 };

  it('a preboard day leads with logging its score', () => {
    const actions = buildTodayActions({ daily, calendar: { rest: false, preboard: { id: 'kd 1', title: 'RC Preboard 2' } } });
    expect(actions[0]).toMatchObject({ key: 'preboard', title: 'Log your RC Preboard 2 score', cta: 'Log score', to: '/exams?tab=history&log=kd%201' });
  });

  it('a rest day leads with saying so, its button a secondary "Practise anyway"', () => {
    const actions = buildTodayActions({ daily, calendar: { rest: true, preboard: null } });
    expect(actions[0]).toMatchObject({ key: 'rest', title: 'Rest day', cta: 'Practise anyway', secondary: true });
    expect(actions[0].preset).toBeTruthy();
    expect(actions.length).toBeLessThanOrEqual(4);
  });

  it('a preboard on a rest day is still the preboard; no calendar changes nothing', () => {
    expect(buildTodayActions({ daily, calendar: { rest: true, preboard: { id: 'k', title: 'PB' } } })[0].key).toBe('preboard');
    expect(buildTodayActions({ daily })).toEqual(buildTodayActions({ daily, calendar: { rest: false, preboard: null } }));
  });
});

describe('the reviewer’s next exam, and one left unfinished', () => {
  const exam = { id: 'e 1', title: 'EE Weekly Exam 1 (EE) CG2024A', itemCount: 99, timeLimitSecs: 21600 };

  it('takes the mock’s place, and opens its Start sheet', () => {
    const actions = buildTodayActions({ daily: { done: 10, target: 50 }, exam });
    expect(actions.map((a) => a.key)).toEqual(['target', 'mock']);
    expect(actions[1]).toMatchObject({ title: 'Sit EE Weekly Exam 1', to: '/exams?tab=assigned&start=e%201', cta: 'Open' });
    expect(actions[1].detail).toMatch(/^99 items in 6 h, from your reviewer/);
    expect(buildTodayActions({ exam, examInDays: 0 }).some((a) => a.key === 'mock')).toBe(false);
  });

  it('an unfinished one leads, since its clock is running', () => {
    const loop = { items: [{ id: 'q1' }], counts: { due: 1 } };
    const [first, second] = buildTodayActions({ loop, unfinished: { title: exam.title, summary: '12 of 99 answered · 3h 20m left' } });
    expect(first).toMatchObject({ key: 'resume', title: 'Finish EE Weekly Exam 1', to: '/simulator', state: { resumeDraft: true } });
    expect(second.key).toBe('loop');
    expect(buildTodayActions({ unfinished: { title: null, summary: 's' } })[0].title).toBe('Finish your timed exam');
  });

  it('past four, the target gives its place to one that shows', () => {
    const keys = buildTodayActions({
      srs: { due: 3 }, cards: { due: 2 }, daily: { done: 0, target: 50 }, exam,
      forecast: forecast([{ type: 'DRILL', payload: { topic: 'Calculus', subject: 'Mathematics' } }]),
    }).map((a) => a.key);
    expect(keys).toEqual(['srs', 'cards', 'fix', 'mock']);
  });
});

describe('a neglected subject', () => {
  const topics = (math, esas, ee) => ({ a: { subject: 'Mathematics', attempts: math }, b: { subject: 'ESAS', attempts: esas }, c: { subject: 'EE', attempts: ee } });

  it('is the one furthest under its board share, once there are enough answers', () => {
    expect(neglectedSubject(topics(970, 20, 10))).toEqual({ subject: 'EE', share: 1, weight: 45 });
    expect(neglectedSubject(topics(250, 300, 450))).toBeNull();
    expect(neglectedSubject(topics(200, 40, 260))).toEqual({ subject: 'ESAS', share: 8, weight: 30 });
    expect(neglectedSubject(topics(60, 0, 0))).toBeNull();
    expect(neglectedSubject(undefined)).toBeNull();
  });

  it('gets an adaptive set until today’s answers include one, and not on top of the floor’s', () => {
    const neglected = { subject: 'EE', share: 0, weight: 45 };
    const [, action] = buildTodayActions({ srs: { due: 1 }, neglected });
    expect(action).toMatchObject({ key: 'balance', title: 'Give EE some time', preset: expect.objectContaining({ source: 'adaptive', subject: 'EE', count: 20 }) });
    expect(action.detail).toMatch(/^EE is 45% of the board but under 1% of your answers\./);
    const done = buildTodayActions({ neglected, daily: { done: 20, target: 50, counts: { dailyMath: 0, dailyESAS: 0, dailyEE: 20 } } });
    expect(done.some((a) => a.key === 'balance')).toBe(false);
    const floored = buildTodayActions({ neglected, answered: 200, floor: { mode: 'practice', subject: 'EE', reason: 'floor', expected: 40 } });
    expect(floored.map((a) => a.key)).toEqual(['floor', 'mock']);
  });
});

describe('the short subject, by the last week of study', () => {
  const week = (Mathematics, ESAS, EE) => ({ Mathematics, ESAS, EE });
  const balanced = { a: { subject: 'Mathematics', attempts: 250 }, b: { subject: 'ESAS', attempts: 300 }, c: { subject: 'EE', attempts: 450 } };

  it('is the one missing the most of the board, not the lowest ratio', () => {
    expect(neglectedSubject(balanced, week(91, 3, 6))).toEqual({ subject: 'EE', share: 6, weight: 45, week: true });
    expect(neglectedSubject(balanced, week(50, 5, 45))).toEqual({ subject: 'ESAS', share: 5, weight: 30, week: true });
  });

  it('needs 20 answers in the week', () => {
    expect(neglectedSubject(balanced, week(20, 0, 0))).toMatchObject({ subject: 'EE', week: true });
    expect(neglectedSubject(balanced, week(19, 0, 0))).toBeNull();
  });

  it('a week near the board’s weights, or none sent (an older server), leaves the all-time rule', () => {
    const mostlyMath = { a: { subject: 'Mathematics', attempts: 970 }, b: { subject: 'ESAS', attempts: 20 }, c: { subject: 'EE', attempts: 10 } };
    for (const w of [week(25, 30, 45), undefined, null]) {
      expect(neglectedSubject(balanced, w)).toBeNull();
      expect(neglectedSubject(mostlyMath, w)).toEqual({ subject: 'EE', share: 1, weight: 45 });
    }
  });

  const neglected = { subject: 'EE', share: 6, weight: 45, week: true };
  const loop = { items: [{ id: 'q1' }], counts: { due: 1, mistakes: 0 } };
  const keys = (input) => buildTodayActions({ loop, neglected, answered: 200, ...input }).map((a) => a.key);

  it('leads, ahead of today’s loop, and says why in one line', () => {
    const [first, second] = buildTodayActions({ loop, neglected, answered: 200 });
    expect(first).toMatchObject({ key: 'balance', title: 'Give EE some time', preset: { source: 'adaptive', subject: 'EE', count: 20 } });
    expect(first.detail).toBe('EE is 45% of the board but 6% of your answers in your last week of study. An adaptive set on EE, picked to match your level.');
    expect(second.key).toBe('loop');
  });

  it('gives the lead back once today’s answers include 20 on it', () => {
    const daily = (dailyEE) => ({ done: dailyEE, target: 50, counts: { dailyMath: 0, dailyESAS: 0, dailyEE } });
    expect(keys({ daily: daily(19) })[0]).toBe('balance');
    expect(keys({ daily: daily(20) })).not.toContain('balance');
    expect(keys({ daily: daily(20) })[0]).toBe('loop');
  });

  it('is offered once when the forecast’s floor is the same subject; another subject’s floor follows', () => {
    const floor = (subject) => ({ mode: 'practice', subject, reason: 'floor', expected: 40 });
    expect(keys({ floor: floor('EE') }).slice(0, 2)).toEqual(['balance', 'loop']);
    expect(keys({ floor: floor('EE') })).not.toContain('floor');
    expect(keys({ floor: floor('ESAS') }).slice(0, 3)).toEqual(['balance', 'loop', 'floor']);
  });

  it('a running exam, a rest day and the new learner’s placement start still go first', () => {
    expect(keys({ unfinished: { title: null, summary: '3 of 100 answered' } })[0]).toBe('resume');
    expect(keys({ calendar: { rest: true, preboard: null } })[0]).toBe('rest');
    expect(keys({ answered: 25 })).not.toContain('balance');
  });
});

describe('back after a gap: an easy start', () => {
  it('counts the days since the last day with answers, never from an app open', () => {
    const today = '2026-12-23';
    expect(daysSinceStudy({ activityCalendar: { '2026-12-01': 4, '2026-12-16': 9 }, lastActive: '2026-12-23T01:00:00Z' }, today)).toBe(7);
    expect(daysSinceStudy({ activityCalendar: { '2026-12-17': 9 } }, today)).toBe(6);
    expect(daysSinceStudy({ activityCalendar: { '2026-12-01': 9 }, lastActiveDate: today }, today)).toBe(0);
    expect(daysSinceStudy({ activityCalendar: {} }, today)).toBeNull();
    expect(daysSinceStudy(null, today)).toBeNull();
  });

  const neglected = { subject: 'EE', share: 6, weight: 45, week: true };
  const loop = { items: [{ id: 'q1' }], counts: { due: 1, mistakes: 0 } };
  const planTask = { id: 'p1', kind: 'drill', topic: 'Protection', subject: 'EE', topicId: 't', targetCount: 15, dueDate: '2026-12-23', text: 'Drill Protection' };
  const back = (input) => buildTodayActions({ daysAway: 7, answered: 200, ...input });

  it('starts at exactly seven days; six, or never having answered, changes nothing', () => {
    expect(back({ loop })[0].key).toBe('easy');
    for (const daysAway of [6, 0, null, undefined]) expect(buildTodayActions({ loop, answered: 200, daysAway })[0].key).toBe('loop');
  });

  it('leads with five questions on the short subject, saying why', () => {
    const [first, second] = back({ loop, neglected });
    expect(first).toMatchObject({ title: 'Five quick questions on EE', cta: 'Start', preset: { source: 'adaptive', subject: 'EE', count: 5 } });
    expect(first.detail).toBe('EE is 45% of the board but 6% of your answers in your last week of study.');
    expect(second.key).toBe('loop');
  });

  it('with no short subject, it is a mixed set', () => {
    expect(back({ loop })[0]).toMatchObject({ title: 'Five quick questions', detail: 'A short mix from across the board exam.', preset: { source: 'library', subject: 'All', count: 5 } });
  });

  it.each([
    ['reviews and the plan', { srs: { due: 12 }, planTask }, 'Also waiting: 12 reviews and your next plan task, Drill Protection.'],
    ['one review', { srs: { due: 1 } }, 'Also waiting: 1 review.'],
    ['the plan only', { srs: { due: 0 }, planTask }, 'Also waiting: your next plan task, Drill Protection.'],
    ['nothing', {}, null],
  ])('says what is waiting: %s', (_, input, line) => {
    expect(back(input)[0].waiting).toBe(line);
  });

  it('never mentions the gap or a streak', () => {
    const [first] = back({ loop, neglected, srs: { due: 12, overdue: 12 }, planTask, daysAway: 40 });
    expect(`${first.title} ${first.detail} ${first.waiting}`).not.toMatch(/streak|overdue|days|away|missed|gap|40/i);
  });

  it('does not offer the same subject again lower down', () => {
    const floor = { mode: 'practice', subject: 'EE', reason: 'floor', expected: 40 };
    expect(back({ loop, neglected, floor }).map((a) => a.key)).toEqual(['easy', 'loop', 'mock']);
    expect(back({ loop, neglected, floor: { ...floor, subject: 'ESAS' } }).map((a) => a.key)).toContain('floor');
  });

  it('a running exam and a preboard to log still go first; a rest day does not', () => {
    expect(back({ unfinished: { title: null, summary: '3 of 100 answered' } }).slice(0, 2).map((a) => a.key)).toEqual(['resume', 'easy']);
    expect(back({ calendar: { rest: true, preboard: { id: 'k', title: 'Preboard 1' } } }).slice(0, 2).map((a) => a.key)).toEqual(['preboard', 'easy']);
    const rest = back({ calendar: { rest: true, preboard: null } }).map((a) => a.key);
    expect(rest[0]).toBe('easy');
    expect(rest).not.toContain('rest');
  });
});
