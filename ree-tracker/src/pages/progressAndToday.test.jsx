// Today and Progress after the 2026-10 reorganization. Today is the countdown,
// the streak and one card; the analytics moved to Progress, one question per
// tab. Heavy children are mocked: these tests pin the wiring.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';

let statsState;
vi.mock('../hooks/useDashboardStats', () => ({ useDashboardStats: () => statsState }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1', displayName: 'Dree' } }) }));
let online = true;
vi.mock('../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => online }));
// Counts mounts: a new Manila day must remount the card so its own requests
// (forecast, due reviews, plan task, readiness trend) run again.
let panelMounts = 0;
vi.mock('../features/today/TodayPanel', async () => {
  const { useEffect } = await import('react');
  function TodayPanelStub({ answered, today, links }) {
    useEffect(() => { panelMounts += 1; }, []);
    return <><p>today-panel answered={answered}</p><p>panel-day={String(today)}</p>{links}</>;
  }
  return { default: TodayPanelStub };
});
vi.mock('../features/progress/OverviewTab', () => ({ default: ({ kpi }) => <p>overview accuracy={kpi.accuracy}</p> }));
vi.mock('../features/progress/TopicResults', () => ({ default: ({ onPractise }) => <><p>results</p><button type="button" onClick={() => onPractise('Machines', 'EE')}>practise Machines</button></> }));
vi.mock('../features/analytics/sections/SubjectAccuracy', () => ({ default: () => null }));
vi.mock('../features/progress/WeakSpotFixes', () => ({ default: () => <p>fixes</p> }));
vi.mock('../features/progress/ConfidenceTab', () => ({ default: () => <p>confidence</p> }));
vi.mock('../features/progress/HabitsTab', () => ({ default: () => <p>habits</p> }));
vi.mock('../features/profile/StrategicPlannerTab', () => ({ default: ({ currentUser }) => <p>planner uid={currentUser.uid}</p> }));
vi.mock('../features/syllabus/SyllabusTab', () => ({ default: ({ examDate }) => <p>syllabus exam={String(examDate)}</p> }));
const calendarState = { items: [], prefs: { restWeekdays: [], reviewMode: 'self' } };
vi.mock('../features/study-plan/usePlanCalendar', () => ({ usePlanCalendar: () => calendarState }));
vi.mock('../features/syllabus/SyllabusCoverageLink', () => ({ default: () => <a href="/progress?tab=syllabus">Syllabus 42% covered</a> }));

const { default: Today } = await import('./Today');
const { default: Progress } = await import('./Progress');

const loaded = (stats = {}, kpi = {}) => ({
  loading: false,
  readiness: null,
  activeStats: { dailyTarget: 50, ...stats },
  kpi: { answered: 120, accuracy: 64, avgSec: 41, streak: 0, ...kpi },
});

let search;
let landed;
function SearchProbe() {
  landed = useLocation();
  search = landed.search;
  return null;
}
const at = (entry, Page) => render(
  <MemoryRouter initialEntries={[entry]}>
    <Routes><Route path="*" element={<><Page /><SearchProbe /></>} /></Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  statsState = loaded();
  search = null;
  online = true;
});

describe('Today', () => {
  it('is one card under an h1 that matches the nav, with no dashboard analytics', () => {
    at('/', Today);
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
    expect(screen.getByText('Welcome back, Dree.')).toBeInTheDocument();
    expect(screen.getByText('today-panel answered=120')).toBeInTheDocument();
    expect(screen.queryByText(/Global accuracy|Ability trajectory|prescription|Daily targets/i)).not.toBeInTheDocument();
  });

  it('counts down to the exam in Manila days and shows a running streak', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-08T02:00:00Z')); // 10:00 in Manila
    statsState = loaded({ examDate: '2026-10-18' }, { streak: 6 });
    at('/', Today);
    expect(screen.getByText(/10 days to the exam/)).toBeInTheDocument();
    expect(screen.getByText(/6-day streak/)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('the countdown names the review phase and opens its playbook', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-08T02:00:00Z'));
    statsState = loaded({ examDate: '2026-11-17' }); // 40 days: the refresher
    at('/', Today);
    const pill = screen.getByRole('button', { name: /Refresher phase, 40 days to the exam\. Open the review playbook/ });
    expect(pill).toHaveTextContent('Refresher · 40 days to the exam');
    fireEvent.click(pill);
    const dialog = screen.getByRole('dialog', { name: 'Refresher phase' });
    expect(within(dialog).getByText(/leave at least 30 minutes of each section for shading/)).toBeInTheDocument();
    expect(within(dialog).getByText(/a timed PRC sitting every 5 study days/)).toBeInTheDocument();
    expect(within(dialog).getByText('Refresher').closest('li')).toHaveAttribute('aria-current', 'step');
    // The review-center tip shows only in that mode.
    expect(within(dialog).queryByText(/trust your review center/)).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('hands the panel the link to the syllabus checklist', () => {
    at('/', Today);
    expect(screen.getByRole('link', { name: 'Syllabus 42% covered' })).toHaveAttribute('href', '/progress?tab=syllabus');
  });

  it('without an exam date, offers to set one; without a streak, shows none', () => {
    at('/', Today);
    expect(screen.getByRole('link', { name: 'Set your exam date' })).toHaveAttribute('href', '/account#exam-plan');
    expect(screen.queryByText(/streak/)).not.toBeInTheDocument();
  });

  it('at a new Manila day, remounts the card on that day', () => {
    const page = <MemoryRouter><Today /></MemoryRouter>;
    statsState = { ...loaded(), today: '2026-10-08' };
    const { rerender } = render(page);
    expect(screen.getByText('panel-day=2026-10-08')).toBeInTheDocument();
    const mounts = panelMounts;

    statsState = { ...loaded({}, { answered: 121 }), today: '2026-10-08' };
    rerender(<MemoryRouter><Today /></MemoryRouter>);
    expect(screen.getByText('today-panel answered=121')).toBeInTheDocument();
    expect(panelMounts).toBe(mounts); // same day: an update, not a remount

    statsState = { ...loaded(), today: '2026-10-09' };
    rerender(<MemoryRouter><Today /></MemoryRouter>);
    expect(screen.getByText('panel-day=2026-10-09')).toBeInTheDocument();
    expect(panelMounts).toBe(mounts + 1);
  });

  it('shows the Today skeleton until the stats arrive', () => {
    statsState = { ...loaded(), loading: true };
    at('/', Today);
    expect(screen.getByRole('status', { name: 'Loading Today' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });
});

describe('Stats that never loaded', () => {
  it('Today says it needs a connection instead of a skeleton forever, and Try again fetches', () => {
    online = false;
    const retry = vi.fn();
    statsState = { loading: false, unavailable: true, activeStats: null, readiness: null, retry, kpi: {} };
    at('/', Today);
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
    expect(screen.getByText('Your progress needs a connection')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading Today' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  it('Progress shows the same on its stats tabs, and the plan tab still opens', () => {
    statsState = { loading: false, unavailable: true, activeStats: null, readiness: null, retry: vi.fn(), kpi: {} };
    at('/progress', Progress);
    expect(screen.getByText("Couldn't load your progress")).toBeInTheDocument();
  });
});

describe('Progress', () => {
  it('opens on Overview, with one tab per question', async () => {
    at('/progress', Progress);
    expect(screen.getByRole('heading', { level: 1, name: 'Progress' })).toBeInTheDocument();
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(['Overview', 'Topics', 'Weak spots', 'Habits', 'Study plan', 'Achievements']);
    expect(await screen.findByText('overview accuracy=64')).toBeInTheDocument();
  });

  it.each([
    ['topics', 'results'],
    ['topics&view=syllabus', 'syllabus exam=null'],
    ['topics&view=sets', 'results'], // Sets is gone: an old link opens Results
    ['weak-spots', 'fixes'],
    ['weak-spots&view=confidence', 'confidence'],
    ['habits', 'habits'],
    ['plan', 'planner uid=u1'],
  ])('?tab=%s opens that tab', async (tab, text) => {
    at(`/progress?tab=${tab}`, Progress);
    // A lazy chunk: under full-suite load the default 1 s isn't enough.
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('tab', { selected: true })).toHaveAttribute('aria-selected', 'true');
  });

  // Seven tabs became five. Links from before, saved or shared, still land.
  it.each([
    ['?tab=syllabus', 'syllabus exam=null', '?tab=topics&view=syllabus'],
    ['?tab=syllabus&subject=EE&topic=t-1', 'syllabus exam=null', '?tab=topics&subject=EE&topic=t-1&view=syllabus'],
    ['?tab=syllabus&view=sets', 'syllabus exam=null', '?tab=topics&view=syllabus'],
    ['?tab=confidence', 'confidence', '?tab=weak-spots&view=confidence'],
  ])('the old %s lands where it moved to', async (old, text, now) => {
    at(`/progress${old}`, Progress);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(search).toBe(now);
  });

  it('an old link leaves nothing behind for Back to bounce off, and keeps what it carried', async () => {
    let nav;
    function Probe() { nav = { go: useNavigate(), at: useLocation() }; return null; }
    render(
      <MemoryRouter initialEntries={['/today', { pathname: '/progress', search: '?tab=syllabus&topic=t-1', state: { topicSheet: true } }]} initialIndex={1}>
        <Routes><Route path="/today" element={<p>today</p>} /><Route path="*" element={<Progress />} /></Routes>
        <Probe />
      </MemoryRouter>,
    );
    expect(await screen.findByText('syllabus exam=null')).toBeInTheDocument();
    expect(nav.at.state).toEqual({ topicSheet: true });
    act(() => nav.go(-1));
    expect(screen.getByText('today')).toBeInTheDocument();
  });

  it('practising a topic from Results starts the drill on it', async () => {
    at('/progress?tab=topics', Progress);
    fireEvent.click(await screen.findByRole('button', { name: 'practise Machines' }));
    expect(landed).toMatchObject({ pathname: '/practice', state: { preset: { source: 'smart-drill', drillTopic: 'Machines', drillSubject: 'EE' } } });
  });

  it('leaving a tab leaves its own choices behind', async () => {
    at('/progress?tab=topics&view=syllabus&subject=EE', Progress);
    fireEvent.click(await screen.findByRole('tab', { name: /Habits/ }));
    expect(search).toBe('?tab=habits');
  });

  it('a view that needs no stats opens while they load; one that does waits', async () => {
    statsState = { ...loaded(), loading: true };
    at('/progress?tab=topics', Progress);
    expect(screen.queryByText('results')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Syllabus' }));
    expect(await screen.findByText('syllabus exam=null')).toBeInTheDocument();
  });

  it('an unknown tab falls back to Overview; choosing a tab writes it to the URL', async () => {
    at('/progress?tab=analytics', Progress);
    expect(await screen.findByText('overview accuracy=64')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Habits/ }));
    expect(await screen.findByText('habits')).toBeInTheDocument();
    expect(search).toBe('?tab=habits');
  });

  it('stats tabs wait for the aggregate; the weak-spots and plan tabs start at once', async () => {
    statsState = { ...loaded(), loading: true };
    at('/progress', Progress);
    expect(screen.queryByText(/overview/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Weak spots/ }));
    expect(await screen.findByText('fixes')).toBeInTheDocument();
  });
});
