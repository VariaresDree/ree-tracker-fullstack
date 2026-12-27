// The Today panel: the lead action ("Up next", the hero), the readiness index
// (with the breakdown the API always returned but nothing rendered), the PRC
// pass probability, today's target split by subject, and the rest of the
// ordered actions ("Also today", today's plan task included), each of which
// launches the right session.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { todayManila, dayBefore } from '@ree/shared';

let forecast;
let srs;
vi.mock('../../hooks/useForecast', () => ({ useForecast: () => forecast }));
vi.mock('../../hooks/useSrsSummary', () => ({ useSrsSummary: () => ({ summary: srs }) }));
let cardSummary = null;
vi.mock('../../hooks/useCardReviewSummary', () => ({ useCardReviewSummary: () => cardSummary }));
let loopData = null;
vi.mock('../../hooks/useTodayLoop', () => ({ useTodayLoop: () => loopData }));
vi.mock('../exams/RematchInvites', () => ({ default: () => null }));
let nightMounts = 0;
let nightOn = null; // null: no battle night; else whether its lobby is open
vi.mock('../battle-nights/TodayNight', async () => {
  const { useEffect } = await import('react');
  return { default: function Night({ onUrgent }) { useEffect(() => { nightMounts += 1; }, []); useEffect(() => { onUrgent(!!nightOn); }, [onUrgent]); return nightOn == null ? null : <p>battle-night</p>; } };
});
vi.mock('../daily-five/TodayFive', () => ({ default: () => <p>todays-five</p> }));
vi.mock('../achievements/EarnedCard', () => ({ default: () => <p>earned-card</p> }));
vi.mock('../../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => true }));
vi.mock('../diagnostic/PlacementPrompt', () => ({ default: () => <div>placement-prompt</div> }));
let placement;
vi.mock('../diagnostic/usePlacement', () => ({ usePlacement: () => placement, NEW_LEARNER_MAX: 30 }));
// The learner's calendar (Study plan › Key dates): none unless a test sets one.
let planCalendar = { items: [], prefs: { restWeekdays: [], reviewMode: 'self' } };
vi.mock('../onboarding/FirstRunCard', () => ({ default: ({ show }) => (show ? <div>first-run-card</div> : null) }));
let historyItems = [];
const fetchHistory = vi.fn(() => Promise.resolve({ items: historyItems }));
let plannerItems = [];
vi.mock('../../services/dbQueries', () => ({
  fetchReadinessHistory: () => fetchHistory(),
  fetchPlannerTasks: () => Promise.resolve({ items: plannerItems }),
}));
let assignedItems = [];
vi.mock('../assigned-exams/assignedExamsApi', () => ({ listAssignedBoard: () => Promise.resolve({ items: assignedItems }) }));
vi.mock('../../utils/manilaDate', () => ({ todayManila: () => '2026-10-08' }));

const { default: TodayPanel } = await import('./TodayPanel');

// The shortlist as the learner reads it: the "Up next" hero, then the
// "Also today" rows. The hero waits until every source that can lead has
// answered, so this waits for it.
async function actionRows() {
  const lead = (await screen.findByText('Up next')).closest('section');
  const also = screen.queryByRole('region', { name: 'Also today' });
  return [lead.textContent, ...(also ? within(also).getAllByRole('listitem').map((li) => li.textContent) : [])];
}

let lastState;
function ReviewProbe() {
  lastState = useLocation().state;
  return <div>review-page</div>;
}

const renderPanel = (props) => render(
  <MemoryRouter>
    <Routes>
      <Route path="/" element={<TodayPanel uid="u1" calendar={planCalendar} answered={500} {...props} />} />
      <Route path="/practice" element={<ReviewProbe />} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  // The first-run tour has its own test below; the others start after it.
  localStorage.setItem('ree_tour_seen:u1', '1');
  lastState = null;
  placement = { status: { status: 'completed' }, result: null, plan: null, dismissed: false, dismiss: vi.fn(), isNew: false, settled: true };
  plannerItems = [];
  assignedItems = [];
  nightOn = null;
  srs = { due: 6, overdue: 0 };
  forecast = {
    loading: false,
    snapshot: {
      passProbability: 0.31,
      subjectForecasts: { projectedGWA: { mean: 68.2 }, conditionalProbability: 0.12 },
      recommendedActions: [{ type: 'BLIND_SPOT', payload: { topic: 'Protection', subject: 'EE', topicId: 't' }, reason: '5 confident misses.' }],
    },
  };
});

const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('TodayPanel', () => {
  it('a new account gets one thing to do, and no made-up numbers', async () => {
    localStorage.removeItem('ree_tour_seen:u1');
    placement = { ...placement, status: { status: 'not_started' }, isNew: true };
    renderPanel({ readiness: null, stats: { dailyTarget: 50, tourDoneAt: null }, answered: 0 });
    expect(await screen.findByRole('heading', { name: 'Answer your first five questions' })).toBeInTheDocument();
    expect(screen.queryByText('placement-prompt')).not.toBeInTheDocument();
    expect(screen.queryByText('first-run-card')).not.toBeInTheDocument();
    expect(screen.queryByText('Up next')).not.toBeInTheDocument();
    // The forecast's starting guess isn't this learner's chance of passing.
    expect(screen.queryByText('Pass probability')).not.toBeInTheDocument();
    expect(screen.queryByText('Readiness index')).not.toBeInTheDocument();
    // Skipped: what to do next takes its place.
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('heading', { name: 'Answer your first five questions' })).not.toBeInTheDocument();
    expect(await screen.findByText('Up next')).toBeInTheDocument();
    expect(localStorage.getItem('ree_tour_seen:u1')).toBe('1');
  });

  it('past 30 answers, Getting started is gone, set up or not', async () => {
    localStorage.removeItem('ree_tour_seen:u1');
    renderPanel({ readiness: null, stats: { dailyTarget: 50, tourDoneAt: null }, answered: 480 });
    await screen.findByText('Up next');
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('heading', { name: 'Getting started' })).not.toBeInTheDocument();
  });

  it('someone who has answered a few but never set up sees it, ticked as far as they got', async () => {
    localStorage.removeItem('ree_tour_seen:u1');
    renderPanel({ readiness: null, stats: { dailyTarget: 50, tourDoneAt: null }, answered: 12 });
    expect(await screen.findByRole('heading', { name: 'Getting started' })).toBeInTheDocument();
    // Underway, so what to do next leads and the rest of the set-up follows.
    const lead = await screen.findByText('Up next');
    expect(lead.compareDocumentPosition(screen.getByRole('heading', { name: 'Getting started' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Placed (the default here) and practised.
    expect(screen.getByText(/^2 of 3 done/)).toBeInTheDocument();
    // Twelve answers can't say much: how far to a forecast, not a number.
    expect(screen.getByText('18 more answers to your readiness and chance of passing.')).toBeInTheDocument();
    expect(screen.queryByText('Pass probability')).not.toBeInTheDocument();
  });

  it('keeps a date being typed when the first answers arrive from another device', async () => {
    localStorage.removeItem('ree_tour_seen:u1');
    const page = (answered) => (
      <MemoryRouter><TodayPanel uid="u1" calendar={planCalendar} readiness={null} stats={{ dailyTarget: 50, tourDoneAt: null }} answered={answered} /></MemoryRouter>
    );
    const { rerender } = render(page(3));
    fireEvent.change(await screen.findByLabelText('Board exam date'), { target: { value: '2027-04-10' } });
    rerender(page(12));
    expect(screen.getByLabelText('Board exam date')).toHaveValue('2027-04-10');
  });

  it.each([
    ['before a sync has said either way', { dailyTarget: 50 }],
    ['once skipped on the account, on any device', { dailyTarget: 50, tourDoneAt: '2026-11-11T00:00:00.000Z' }],
  ])('stays away %s', async (_, stats) => {
    localStorage.removeItem('ree_tour_seen:u1');
    renderPanel({ readiness: null, stats, answered: 0 });
    await screen.findByText('Up next');
    expect(screen.queryByRole('heading', { name: 'Getting started' })).not.toBeInTheDocument();
  });

  it('leaves once all four are done', async () => {
    localStorage.removeItem('ree_tour_seen:u1');
    plannerItems = [{ id: 'p1', kind: 'drill', topic: 'Protection', subject: 'EE', topicId: 't', targetCount: 15, dueDate: '2026-10-08', text: 'Drill Protection — 15 questions', progress: { count: 4, target: 15, done: false } }];
    renderPanel({ readiness: null, stats: { dailyTarget: 50, tourDoneAt: null, examDate: '2027-04-10' }, answered: 5 });
    expect(await screen.findByText('Drill Protection — 15 questions')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Getting started' })).not.toBeInTheDocument();
  });

  it('on saved numbers, shows the tiles but holds what to do next until the server answers', async () => {
    localStorage.removeItem('ree_tour_seen:u1');
    const page = (fresh) => (
      <MemoryRouter><TodayPanel uid="u1" calendar={planCalendar} readiness={null} fresh={fresh} stats={{ dailyTarget: 50, tourDoneAt: null, reportsAnswered: 1 }} answered={12} /></MemoryRouter>
    );
    const { rerender } = render(page(false));
    expect(screen.getByText('Today’s target')).toBeInTheDocument();
    await screen.findByText(/^18 more answers/);
    await new Promise((res) => setTimeout(res, 0)); // the forecast is in
    expect(screen.getByLabelText('Finding your next step')).toBeInTheDocument();
    expect(screen.queryByText('Up next')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Getting started' })).toBeNull();
    expect(screen.queryByText(/question you reported/)).toBeNull();

    rerender(page(true));
    expect(await screen.findByText('Up next')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Getting started' })).toBeInTheDocument();
    expect(screen.getByText(/question you reported/)).toBeInTheDocument();
  });

  // The server saves today's score as it answers the readiness request.
  it('asks for the readiness trend after today’s score, so the line ends on it', () => {
    fetchHistory.mockClear();
    const page = (settled) => <MemoryRouter><TodayPanel uid="u1" calendar={planCalendar} readiness={null} readinessSettled={settled} stats={{ dailyTarget: 50 }} answered={500} /></MemoryRouter>;
    const { rerender } = render(page(false));
    expect(fetchHistory).not.toHaveBeenCalled();
    rerender(page(true));
    expect(fetchHistory).toHaveBeenCalledTimes(1);
  });

  it('draws the readiness trend from the daily snapshots', async () => {
    const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
    historyItems = [
      { score: 54, createdAt: day(0) },
      { score: 50, createdAt: day(3) },
      { score: 47, createdAt: day(8) },
    ];
    renderPanel({ readinessSettled: true, readiness: { score: 54, breakdown: {} }, stats: {} });
    expect(await screen.findByText('+7 this week')).toBeInTheDocument();
    historyItems = [];
  });

  it('shows the readiness index with its breakdown, the pass probability and today’s target', () => {
    renderPanel({
      readiness: { score: 54, breakdown: { topicCoverage: 61, accuracyRate: 58, thetaNormalized: 52, consistency: 40, blindSpotRatio: 25 } },
      stats: { lastActiveDate: todayManila(), dailyMath: 4, dailyESAS: 2, dailyEE: 6, dailyTarget: 40 },
    });
    for (const name of ['Today’s target', 'How you stand']) expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    const stand = within(screen.getByRole('region', { name: 'How you stand' }));
    for (const name of ['Readiness index', 'Pass probability']) expect(stand.getByRole('heading', { level: 3, name })).toBeInTheDocument();
    expect(stand.getByRole('link', { name: 'See Progress' })).toHaveAttribute('href', '/progress');
    expect(screen.getByText('54')).toBeInTheDocument();
    expect(screen.getByText('Topics practised').nextSibling).toHaveTextContent('61%');
    // All five terms: a quarter of the topics under 40%, so 75% above it.
    expect(screen.getByText('Topics above 40%').nextSibling).toHaveTextContent('75%');
    expect(screen.getByText('31')).toBeInTheDocument();
    expect(screen.getByText(/Projected average 68.2%/)).toBeInTheDocument();
    expect(screen.getByText(/12% risk of a subject under the floor/)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    // 40 a day by the PRC weights: Mathematics 10, ESAS 12, EE 18.
    expect(screen.getByRole('progressbar', { name: 'ESAS: 2 of 12' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'EE: 6 of 18' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change your daily target' })).toHaveAttribute('href', '/account#exam-plan');
    expect(screen.getByRole('link', { name: 'See Progress' })).toHaveAttribute('href', '/progress');
    expect(screen.getByRole('link', { name: 'See Progress' }).className).toMatch(/pointer-coarse:min-h-11/);
  });

  it('a new day’s target starts at 0, not at the last study day’s counts', () => {
    // Saved yesterday and not yet cleared: the first answer today does that.
    const yesterday = dayBefore(todayManila());
    renderPanel({
      readiness: null,
      stats: { lastActiveDate: yesterday, activityCalendar: { [yesterday]: 12 }, dailyMath: 4, dailyESAS: 2, dailyEE: 6, dailyTarget: 40 },
    });
    expect(screen.getByRole('progressbar', { name: 'Mathematics: 0 of 10' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'ESAS: 0 of 12' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'EE: 0 of 18' })).toBeInTheDocument();
    expect(screen.getByText('40 more to hit today’s target')).toBeInTheDocument();
  });

  // Today passes the day it judged on (useManilaDay), so a screen left open
  // overnight shows the new day's target, not the render clock's guess.
  it('judges today’s target on the day it is given', () => {
    const stats = { lastActiveDate: '2026-10-08', activityCalendar: { '2026-10-08': 12 }, dailyMath: 4, dailyESAS: 2, dailyEE: 6, dailyTarget: 40 };
    const { unmount } = renderPanel({ readiness: null, stats, today: '2026-10-08' });
    expect(screen.getByRole('progressbar', { name: 'Mathematics: 4 of 10' })).toBeInTheDocument();
    unmount();
    renderPanel({ readiness: null, stats, today: '2026-10-09' });
    expect(screen.getByRole('progressbar', { name: 'Mathematics: 0 of 10' })).toBeInTheDocument();
    expect(screen.getByText('40 more to hit today’s target')).toBeInTheDocument();
  });

  it('a readiness index still loading shows a skeleton, never a stand-in number', () => {
    renderPanel({ readiness: null, stats: {} });
    expect(screen.queryByText('/100')).not.toBeInTheDocument();
  });

  it('leads with one action, lists the rest, and launches the right session', async () => {
    renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
    const items = await actionRows();
    expect(items[0]).toMatch(/Up next/);
    expect(items[0]).toMatch(/Review 6 due questions/);
    expect(items[1]).toMatch(/Fix a blind spot: Protection/);
    // The lead has the one primary button; the rest are secondary.
    expect(screen.getByRole('button', { name: 'Review' }).className).toMatch(/--btn-ink/);
    // The target tile already says how many are left, so it isn't listed too.
    expect(items.some((t) => /more to hit today’s target/.test(t))).toBe(false);
    expect(screen.getByText('50 more to hit today’s target')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Drill' })[0]);
    expect(screen.getByText('review-page')).toBeInTheDocument();
    expect(lastState.preset).toMatchObject({ source: 'smart-drill', drillMode: 'blind-spot', drillTopicId: 't' });
  });

  it('lists formula cards due for review after the due questions, opening the formula cards', async () => {
    cardSummary = { due: 3, total: 10, nextDueAt: null };
    try {
      renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
      const items = await actionRows();
      expect(items[0]).toMatch(/Review 6 due questions/);
      expect(items[1]).toMatch(/Review 3 formula cards/);
      expect(screen.getByRole('link', { name: 'Review cards' })).toHaveAttribute('href', '/library?tab=formulas');
    } finally {
      cardSummary = null;
    }
  });

  it("leads with today's loop in place of the due-review action, starting it with the loaded set", async () => {
    const items = [{ id: 'e1', subject: 'EE', text: 'e1', answer: 'A', loop: { reason: 'due' } }, { id: 'm1', subject: 'Mathematics', text: 'm1', answer: 'A', loop: { reason: 'mistake' } }];
    loopData = { items, counts: { due: 1, mistakes: 1 }, more: 0, cardsDue: 2 };
    try {
      renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
      const rows = await actionRows();
      expect(rows[0]).toMatch(/Start today's loop/);
      expect(rows[0]).toMatch(/1 due review and 1 open mistake, mixed by board weight/);
      expect(rows.some((t) => /Review 6 due questions/.test(t))).toBe(false);
      fireEvent.click(screen.getAllByRole('button', { name: 'Start' })[0]);
      expect(lastState.preset).toMatchObject({ source: 'today-loop', count: 2, cardsDue: 2 });
      expect(lastState.preset.items.map((q) => q.id)).toEqual(['e1', 'm1']);
    } finally {
      loopData = null;
    }
  });

  it('puts today’s study-plan task after due reviews, in place of the same-topic fix', async () => {
    plannerItems = [
      { id: 'old', kind: 'drill', topic: 'Calculus', dueDate: '2026-10-07', text: 'Drill Calculus — 15 questions' },
      { id: 'p1', kind: 'drill', topic: 'Protection', subject: 'EE', topicId: 't', targetCount: 15, dueDate: '2026-10-08', text: 'Drill Protection — 15 questions', progress: { count: 4, target: 15, done: false } },
    ];
    renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
    expect(await screen.findByText('Drill Protection — 15 questions')).toBeInTheDocument();
    const items = await actionRows();
    expect(items[0]).toMatch(/Review 6 due questions/);
    expect(items[1]).toMatch(/4 of 15 done today/);
    expect(items.some((t) => /Fix a blind spot/.test(t))).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(lastState.preset).toMatchObject({ source: 'smart-drill', drillTopic: 'Protection', count: 15 });
  });

  it('an established learner with a settled forecast: a subject projected under the floor leads after the loop', async () => {
    forecast = {
      loading: false,
      snapshot: {
        ...forecast.snapshot,
        weakTopics: [{ topic: 'Chemistry', subject: 'ESAS' }],
        subjectForecasts: { projectedGWA: { mean: 66 }, subjects: { Mathematics: { expected: 70 }, ESAS: { expected: 47 }, EE: { expected: 74 } } },
      },
    };
    renderPanel({ readiness: { score: 61, breakdown: {} }, stats: { dailyTarget: 50 } });
    const rows = await actionRows();
    expect(rows[0]).toMatch(/Lift ESAS above the 50% floor/);
    expect(rows[0]).toMatch(/puts ESAS at 47%/);
    // An early forecast (no weak topic found yet) isn't trusted for it.
    cleanup();
    forecast = { loading: false, snapshot: { ...forecast.snapshot, weakTopics: [] } };
    renderPanel({ readiness: { score: 61, breakdown: {} }, stats: { dailyTarget: 50 } });
    await actionRows();
    expect(screen.queryByText(/above the 50% floor/)).not.toBeInTheDocument();
  });

  it('between 30 and 99 answers (the forecast still early), the placement test\u2019s floor stands', async () => {
    placement = { ...placement, plan: { mode: 'practice', subject: 'ESAS', reason: 'floor', expected: 44 } };
    forecast = {
      loading: false,
      snapshot: { ...forecast.snapshot, subjectForecasts: { projectedGWA: { mean: 66 }, subjects: { ESAS: { expected: 70 } } } },
    };
    renderPanel({ readiness: { score: 52, breakdown: {} }, stats: { dailyTarget: 50 }, answered: 60 });
    const rows = await actionRows();
    expect(rows[0]).toMatch(/Lift ESAS above the 50% floor/);
    expect(rows[0]).toMatch(/Your placement test put ESAS at 44%/);
    // From 30 answers the numbers show, and say they are early until 100.
    expect(screen.getAllByText('Early estimate')).toHaveLength(2);
  });

  it('a new learner: the placement plan leads the actions, the forecast waits, and the exam plan is asked for', async () => {
    placement = { ...placement, plan: { mode: 'practice', subject: 'ESAS', reason: 'floor' }, isNew: true };
    renderPanel({ readiness: { score: 41, breakdown: {} }, stats: { dailyTarget: 50 }, answered: 6 });
    const rows = await actionRows();
    // the plan's start leads (only today's loop would go before it)
    expect(rows[0]).toMatch(/Practise ESAS first/);
    expect(rows[1]).toMatch(/Review 6 due questions/);
    expect(rows.some((t) => /mock board/i.test(t))).toBe(false);
    expect(screen.getByText('24 more answers to your readiness and chance of passing.')).toBeInTheDocument();
    expect(screen.getByText('first-run-card')).toBeInTheDocument();
  });

  it('shows the first-run card only once the placement prompt is out of the way, and never with an exam date', () => {
    placement = { ...placement, status: { status: 'none' }, isNew: true };
    const first = renderPanel({ readiness: null, stats: { dailyTarget: 50 }, answered: 0 });
    expect(screen.queryByText('first-run-card')).not.toBeInTheDocument();
    first.unmount();
    placement = { ...placement, dismissed: true };
    const second = renderPanel({ readiness: null, stats: { dailyTarget: 50 }, answered: 0 });
    expect(screen.getByText('first-run-card')).toBeInTheDocument();
    second.unmount();
    renderPanel({ readiness: null, stats: { dailyTarget: 50, examDate: '2027-04-10' }, answered: 0 });
    expect(screen.queryByText('first-run-card')).not.toBeInTheDocument();
  });

  it('holds the lead until every source that can claim it has answered, then shows it', async () => {
    loopData = undefined; // today's loop still loading
    try {
      const { rerender } = renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
      await Promise.resolve();
      expect(screen.getByLabelText('Finding your next step')).toBeInTheDocument();
      expect(screen.queryByText('Up next')).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Also today' })).not.toBeInTheDocument();
      loopData = null; // answered: no loop today
      rerender(
        <MemoryRouter>
          <Routes><Route path="/" element={<TodayPanel uid="u1" calendar={planCalendar} answered={500} readiness={null} stats={{ dailyTarget: 50 }} />} /></Routes>
        </MemoryRouter>,
      );
      expect((await actionRows())[0]).toMatch(/Review 6 due questions/);
    } finally {
      loopData = null;
    }
  });

  // 2026-11-13: the Start button was the last thing to appear, up to 3.5 s late.
  it('shows the loop as the lead as soon as it is known, without waiting on the other sources', async () => {
    loopData = { items: [{ id: 'a' }, { id: 'b' }], counts: { due: 2, mistakes: 0 }, more: 0 };
    const slow = srs;
    srs = undefined;
    forecast = { ...forecast, loading: true };
    try {
      renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
      expect(await screen.findByText('Up next')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: "Start today's loop" })).toBeInTheDocument();
      expect(screen.queryByLabelText('Finding your next step')).not.toBeInTheDocument();
    } finally {
      loopData = null;
      srs = slow;
    }
  });

  it('the readiness breakdown folds under "What’s in this score"', () => {
    renderPanel({
      readiness: { score: 54, breakdown: { topicCoverage: 61, accuracyRate: 58, thetaNormalized: 52, consistency: 40, blindSpotRatio: 25 } },
      stats: { dailyTarget: 40 },
    });
    const details = screen.getByText('What’s in this score').closest('details');
    expect(details).not.toHaveAttribute('open');
    expect(within(details).getByText('Topics practised')).toBeInTheDocument();
  });

  it('the Also today rows have a light action each, so the hero’s Start is the one button', async () => {
    renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
    await actionRows();
    const also = screen.getByRole('region', { name: 'Also today' });
    const drill = within(also).getAllByRole('button', { name: 'Drill' })[0];
    expect(drill.className).toMatch(/underline-offset-2/);
    expect(drill.className).not.toMatch(/--btn-ink/);
  });

  it('does not wait on a slow source for good', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    loopData = undefined;
    try {
      renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
      expect(screen.getByLabelText('Finding your next step')).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(2000);
      expect((await actionRows())[0]).toMatch(/Review 6 due questions/);
    } finally {
      vi.useRealTimers();
      loopData = null;
    }
  });

  it('holds the first-run card until the placement status is known, so it never flashes before the prompt', () => {
    placement = { ...placement, status: null, isNew: true, settled: false };
    renderPanel({ readiness: null, stats: { dailyTarget: 50 }, answered: 0 });
    expect(screen.queryByText('first-run-card')).not.toBeInTheDocument();
  });
});

describe('date and plan nudges', () => {
  it('asks for an exam date past the first 30 answers too, in one tap under what to do next', async () => {
    placement = { ...placement, isNew: false };
    renderPanel({ readiness: null, stats: { dailyTarget: 50 }, answered: 400 });
    const lead = await screen.findByText('Up next');
    const card = screen.getByRole('region', { name: 'Check your exam date' });
    expect(after(lead, card)).toBe(true);
    expect(card).toHaveTextContent('When is your board exam?');
    expect(screen.queryByText('first-run-card')).not.toBeInTheDocument();
  });

  it('a plan counts as made with no task today (a rest day, or today’s done)', async () => {
    localStorage.removeItem('ree_tour_seen:u1');
    // A plan, but nothing due today: Getting started still sees it as made.
    plannerItems = [{ id: 'p1', kind: 'drill', topic: 'Protection', subject: 'EE', dueDate: '2026-10-20', text: 'Drill Protection' }];
    renderPanel({ readiness: null, stats: { dailyTarget: 50, tourDoneAt: null, examDate: '2027-04-10' }, answered: 5 });
    await screen.findByText('Up next');
    // Placed, dated, planned and practised: nothing left, so no card.
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('heading', { name: 'Getting started' })).not.toBeInTheDocument();
  });
});

describe('an exam on Today', () => {
  it('offers the reviewer’s next whole-subject exam, from the neglected subject', async () => {
    const set = (id, subject) => ({ id, title: `${subject} Weekly Exam 1 (${subject}) CG2024A`, subject, sectionId: 'weekly-exam', topicId: null, itemCount: 99, timeLimitSecs: 21600, availability: 'open', mine: null });
    assignedItems = [set('m1', 'Mathematics'), set('e1', 'EE')];
    renderPanel({ readiness: null, stats: { dailyTarget: 50, microTopics: { a: { subject: 'Mathematics', attempts: 300 }, b: { subject: 'ESAS', attempts: 100 }, c: { subject: 'EE', attempts: 4 } } } });
    const rows = (await actionRows()).join('|');
    expect(rows).toMatch(/Give EE some time/);
    expect(rows).toMatch(/Sit EE Weekly Exam 1/);
    expect(screen.getByRole('link', { name: /Open/ })).toHaveAttribute('href', '/exams?tab=assigned&start=e1');
  });
});

describe('a report answered', () => {
  it('says how many and links to Your reports; none, nothing', async () => {
    const { unmount } = renderPanel({ readiness: null, stats: { dailyTarget: 50, examDate: '2027-04-10', reportsAnswered: 2 } });
    const link = await screen.findByRole('link', { name: /2 questions you reported were answered/ });
    expect(link).toHaveAttribute('href', '/library?tab=notebook&view=reports');
    unmount();
    renderPanel({ readiness: null, stats: { dailyTarget: 50, examDate: '2027-04-10', reportsAnswered: 1 } });
    expect(await screen.findByRole('link', { name: /A question you reported was answered/ })).toBeInTheDocument();
  });

  it('none answered, no line', async () => {
    renderPanel({ readiness: null, stats: { dailyTarget: 50, examDate: '2027-04-10', reportsAnswered: 0 } });
    await screen.findByText('Up next');
    expect(screen.queryByText(/you reported/)).not.toBeInTheDocument();
  });
});

describe('back after a week or more', () => {
  const away = { dailyTarget: 50, activityCalendar: { '2026-10-01': 40 }, weekAnswers: { Mathematics: 91, ESAS: 3, EE: 6 } };

  it('one tap starts five questions; what is waiting is under the button', async () => {
    renderPanel({ readiness: null, stats: away, today: '2026-10-08' });
    const [lead] = await actionRows();
    expect(lead).toMatch(/Five quick questions on EE/);
    expect(await screen.findByText('Also waiting: 6 reviews.')).toBeInTheDocument();
    expect(screen.queryByText('todays-five')).toBeNull(); // five questions already lead
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(lastState.preset).toMatchObject({ source: 'adaptive', subject: 'EE', count: 5 });
  });

  it('goes above the exam date card', async () => {
    renderPanel({ readiness: null, stats: away, today: '2026-10-08' });
    const lead = await screen.findByText('Up next');
    expect(after(lead, screen.getByRole('region', { name: 'Check your exam date' }))).toBe(true);
  });

  it('shows without waiting for the reviews, the loop or the forecast', async () => {
    loopData = undefined;
    cardSummary = undefined;
    forecast = { loading: true, snapshot: null };
    try {
      renderPanel({ readiness: null, stats: away, today: '2026-10-08' });
      expect(screen.getByText('Five quick questions on EE')).toBeInTheDocument();
    } finally {
      loopData = null;
      cardSummary = null;
    }
  });

  it('is back to normal after an answer today', async () => {
    renderPanel({ readiness: null, stats: { ...away, weekAnswers: null, lastActiveDate: '2026-10-08' }, today: '2026-10-08' });
    const [lead] = await actionRows();
    expect(lead).toMatch(/Review 6 due questions/);
  });
});


describe('an exam date that isn’t a board day', () => {
  it('asks under what to do next, so Start stays on a small phone’s screen', async () => {
    renderPanel({ readiness: null, stats: { dailyTarget: 50, examDate: '2027-04-24' } });
    const lead = await screen.findByText('Up next');
    expect(after(lead, screen.getByRole('region', { name: 'Check your exam date' }))).toBe(true);
  });

  it('waits for the server’s own date', async () => {
    renderPanel({ readiness: null, fresh: false, stats: { dailyTarget: 50, examDate: '2027-04-24' } });
    expect(screen.queryByRole('region', { name: 'Check your exam date' })).toBeNull();
  });
});

describe('a battle night on Today', () => {
  it('sits under what to do next, and goes above it once its lobby is open', async () => {
    nightOn = false;
    const { unmount } = renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
    const lead = await screen.findByText('Up next');
    expect(after(lead, await screen.findByText('battle-night'))).toBe(true);
    unmount();
    nightOn = true;
    nightMounts = 0;
    renderPanel({ readiness: null, stats: { dailyTarget: 50 } });
    const lead2 = await screen.findByText('Up next');
    await waitFor(() => expect(after(screen.getByText('battle-night'), lead2)).toBe(true));
    expect(nightMounts).toBe(1); // moved, not started again: it would report "not open" and go back
  });
});

describe('the order of the page', () => {
  it('is the day’s work, the class, how you stand, then badges', async () => {
    nightOn = false;
    renderPanel({ readiness: { score: 54 }, stats: { lastActiveDate: todayManila(), dailyMath: 4, dailyTarget: 40, activityCalendar: { '2026-10-07': 9 } }, today: '2026-10-08', links: <a href="/x">page-link</a> });
    await screen.findByText('earned-card');
    await screen.findByText('todays-five');
    const at = ['Up next', 'Today’s target', 'Also today', 'page-link', 'todays-five', 'battle-night', 'How you stand', 'earned-card'].map((t) => screen.getByText(t));
    at.slice(1).forEach((el, i) => expect(after(at[i], el), `${at[i].textContent} before ${el.textContent}`).toBe(true));
  });

  it('back after a gap, the target waits under the list: “0 of 50” isn’t beside five easy questions', async () => {
    renderPanel({ readiness: null, stats: { dailyTarget: 50, activityCalendar: { '2026-09-20': 40 }, weekAnswers: { Mathematics: 91, ESAS: 3, EE: 6 } }, today: '2026-10-08' });
    expect(after(await screen.findByText('Also today'), screen.getByText('Today’s target'))).toBe(true);
  });
});

describe('Today’s five', () => {
  it('comes after what to do next, and never before a first answer', async () => {
    renderPanel();
    const card = await screen.findByText('todays-five');
    expect(screen.getByText('Up next').compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    renderPanel({ answered: 0 });
    await screen.findByText('Up next');
    expect(screen.queryByText('todays-five')).toBeNull();
  });
});

describe('badges earned and not seen', () => {
  it('come after what to do next, and never before a first answer', async () => {
    renderPanel();
    const card = await screen.findByText('earned-card');
    expect(screen.getByText('Up next').compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    renderPanel({ answered: 0 });
    await screen.findByText('Up next');
    expect(screen.queryByText('earned-card')).toBeNull();
  });
});
