// The Exams tabs split out of the 700-line Arena page: Battles, Gauntlet and
// Rankings render, keep their behavior, and head their sections with h2 under
// the hub's h1 (Arena's cards used h3).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), loading: vi.fn() });
  return { default: toast };
});
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me' } }) }));
let online = true;
vi.mock('../../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => online }));
let manilaDay = '2026-11-14';
vi.mock('../../hooks/useManilaDay', () => ({ useManilaDay: () => manilaDay }));
let storeStats;
const TOS = { EE: ['Electromagnetism', 'Electric Circuits 2', 'Machines'], Mathematics: ['Calculus 1'] };
// The Topics field opens a checklist (2026-11-17); returns the open panel.
const openTopics = () => {
  const f = screen.getByRole('button', { name: /^Topics/ });
  if (f.getAttribute('aria-expanded') !== 'true') fireEvent.click(f);
  return screen.getByRole('group', { name: 'Topics' });
};
vi.mock('../../store/useStore', () => ({ useStore: (sel) => sel({ stats: storeStats, dynamicTOS: TOS }) }));
const createMultiplayerBattle = vi.hoisted(() => vi.fn(async () => 'ABC123'));
vi.mock('../../services/dbQueries', () => ({
  createMultiplayerBattle,
  fetchMultiplayerBattle: vi.fn(),
  fetchActiveBattles: vi.fn(async () => ({ items: [], serverNow: Date.now() })),
  fetchPaginatedLeaderboard: vi.fn(),
  fetchLeaderboardMe: vi.fn(),
}));
// Past battles has its own tests (BattleHistory.test.jsx).
vi.mock('./BattleHistory', () => ({ default: () => <section aria-label="Past battles" /> }));
vi.mock('./RematchInvites', () => ({ default: () => null }));
const drawPrefs = vi.hoisted(() => ({ value: { drawMode: 'even', ownCounts: {} } }));
vi.mock('../board-simulator/useDrawPrefs', () => ({ useDrawPrefs: () => ({ prefs: drawPrefs.value, save: vi.fn() }) }));
vi.mock('../board-simulator/DrawPicker', () => ({ default: () => <p>How questions are picked</p> }));

const { fetchPaginatedLeaderboard, fetchLeaderboardMe } = await import('../../services/dbQueries');
const { default: BattlesTab } = await import('./BattlesTab');
const { default: GauntletTab } = await import('./GauntletTab');
const { default: RankingsTab } = await import('./RankingsTab');
const { default: toast } = await import('react-hot-toast');
const { battleLabel } = await import('./battleModes');

// IntersectionObserver drives the rankings' infinite scroll; jsdom lacks it.
// Instances are kept so a test can scroll the list's last row into view.
const observers = [];
globalThis.IntersectionObserver = class {
  constructor(cb) { this.cb = cb; observers.push(this); }
  observe() {}
  disconnect() { this.gone = true; }
};
const scrollToEnd = async () => {
  const live = observers.filter((o) => !o.gone).pop();
  await act(async () => { await live.cb([{ isIntersecting: true }]); });
};

let path;
function PathProbe() {
  path = useLocation().pathname;
  return null;
}
const tabTree = (ui) => (
  <MemoryRouter initialEntries={['/exams']}>
    <Routes><Route path="*" element={<>{ui}<PathProbe /></>} /></Routes>
  </MemoryRouter>
);
const renderTab = (ui) => render(tabTree(ui));

beforeEach(() => {
  vi.clearAllMocks();
  online = true;
  storeStats = { gauntletLevel: 2, totalAnswered: 600 };
});

describe('BattlesTab', () => {
  it('joins by a 6-character code and hosts in the mock-board formats', () => {
    renderTab(<BattlesTab />);
    expect(screen.getByRole('heading', { level: 2, name: 'Join a battle' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Host a battle' })).toBeInTheDocument();
    const join = screen.getByRole('button', { name: 'Join battle' });
    expect(join).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Battle code'), { target: { value: 'abc123' } });
    expect(join).toBeEnabled();
    expect(screen.getByRole('region', { name: 'Past battles' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Host a battle/ }));
    const formats = within(screen.getByRole('radiogroup', { name: 'Battle format' })).getAllByRole('radio');
    expect(formats.map((r) => r.textContent.trim())).toEqual(
      expect.arrayContaining([expect.stringMatching(/Custom mock/), expect.stringMatching(/One subject/), expect.stringMatching(/Mixed paper/)]),
    );
  });
});

describe('hosting a battle', () => {
  const host = async () => {
    renderTab(<BattlesTab />);
    fireEvent.click(screen.getByRole('button', { name: /Host a battle/ }));
    expect(screen.getByText('How questions are picked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create lobby' }));
    await vi.waitFor(() => expect(createMultiplayerBattle).toHaveBeenCalled());
    return createMultiplayerBattle.mock.calls.at(-1)[0];
  };

  it('sends the host’s draw choice with the spec', async () => {
    drawPrefs.value = { drawMode: 'board', ownCounts: {} };
    const config = await host();
    expect(config.drawMode).toBe('board');
    expect(config.ownCounts).toBeUndefined();
  });

  it('their own counts go along only when they’re the choice', async () => {
    drawPrefs.value = { drawMode: 'own', ownCounts: { EE: { Machines: 5 } } };
    expect((await host()).ownCounts).toEqual({ EE: { Machines: 5 } });
  });

  it('with all topics, no topic is sent', async () => {
    drawPrefs.value = { drawMode: 'even', ownCounts: {} };
    expect((await host()).subtopic).toBeUndefined();
  });

  it('a custom battle on one topic sends it, without a draw choice', async () => {
    drawPrefs.value = { drawMode: 'own', ownCounts: { EE: { Machines: 5 } } };
    renderTab(<BattlesTab />);
    fireEvent.click(screen.getByRole('button', { name: /Host a battle/ }));
    const picker = openTopics();
    expect(within(picker).getAllByRole('checkbox').map((o) => o.closest('label').textContent)).toEqual(['All topics', 'Electromagnetism', 'Electric Circuits 2', 'Machines']);
    fireEvent.click(within(picker).getByRole('checkbox', { name: 'Electric Circuits 2' }));
    // One topic leaves nothing to pick by.
    expect(screen.queryByText('How questions are picked')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create lobby' }));
    await vi.waitFor(() => expect(createMultiplayerBattle).toHaveBeenCalled());
    const config = createMultiplayerBattle.mock.calls.at(-1)[0];
    expect(config).toMatchObject({ mode: 'subject', subject: 'EE', subtopic: 'Electric Circuits 2', count: 20 });
    expect(config.drawMode).toBeUndefined();
    expect(config.ownCounts).toBeUndefined();
    expect(config.topics).toBeUndefined();
  });

  // 2026-11-16: a battle on any set of a subject's topics.
  it('a custom battle on several topics sends them all, in the syllabus order', async () => {
    drawPrefs.value = { drawMode: 'board', ownCounts: {} };
    renderTab(<BattlesTab />);
    fireEvent.click(screen.getByRole('button', { name: /Host a battle/ }));
    const picker = openTopics();
    fireEvent.click(within(picker).getByRole('checkbox', { name: 'Machines' }));
    fireEvent.click(within(picker).getByRole('checkbox', { name: 'Electromagnetism' }));
    expect(screen.getByRole('button', { name: /^Topics Electromagnetism and Machines/ })).toHaveTextContent('2 of 3');
    expect(screen.queryByText('How questions are picked')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create lobby' }));
    await vi.waitFor(() => expect(createMultiplayerBattle).toHaveBeenCalled());
    const config = createMultiplayerBattle.mock.calls.at(-1)[0];
    expect(config).toMatchObject({ mode: 'subject', subject: 'EE', subtopic: 'All', topics: ['Electromagnetism', 'Machines'] });
    expect(config.drawMode).toBeUndefined();
  });

  it('a new subject starts on all of its topics, and a PRC paper has no topic', () => {
    renderTab(<BattlesTab />);
    fireEvent.click(screen.getByRole('button', { name: /Host a battle/ }));
    fireEvent.click(within(openTopics()).getByRole('checkbox', { name: 'Electromagnetism' }));
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Mathematics' } });
    // A new subject: all of its topics, and the checklist closed.
    expect(screen.getByRole('button', { name: /^Topics All topics/ })).toHaveAttribute('aria-expanded', 'false');
    const picker = openTopics();
    expect(within(picker).getByRole('checkbox', { name: 'All topics' })).toBeChecked();
    expect(within(picker).getAllByRole('checkbox').map((o) => o.closest('label').textContent)).toEqual(['All topics', 'Calculus 1']);
    fireEvent.click(screen.getByRole('radio', { name: /One subject/ }));
    expect(screen.queryByRole('button', { name: /^Topics/ })).not.toBeInTheDocument();
    expect(screen.getByText('How questions are picked')).toBeInTheDocument();
  });
});

describe('battleLabel', () => {
  it('names the topic of a one-topic battle', () => {
    expect(battleLabel({ mode: 'subject', subject: 'EE', subtopic: 'Electric Circuits 2' })).toBe('EE · Electric Circuits 2');
    expect(battleLabel({ mode: 'subject', subject: 'EE', subtopic: 'All' })).toBe('EE');
    expect(battleLabel({ mode: 'subject', subject: 'EE' })).toBe('EE');
    expect(battleLabel({ mode: 'blended', subject: 'Blended' })).toBe('Full mock');
    expect(battleLabel(null)).toBe('Battle');
    expect(battleLabel({ mode: 'assigned', subject: 'EE', title: 'Algebra - Test (MATH) CG2026A' })).toBe('Assigned · Algebra · Test');
    expect(battleLabel({ mode: 'assigned' })).toBe('Assigned exam');
    expect(battleLabel({ mode: 'subject', subject: 'Mathematics', subtopic: 'All', topics: ['Algebra', 'Complex Numbers', 'Trigonometry'] })).toBe('Mathematics · Algebra and 2 more');
  });
});

describe('GauntletTab', () => {
  it('shows the ladder: cleared below your level, open at it once you have answered enough', () => {
    renderTab(<GauntletTab />);
    expect(screen.getByRole('heading', { level: 2, name: /The Gauntlet/ })).toBeInTheDocument();
    expect(screen.getByText('Cleared')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start tier 2 exam' }));
    expect(path).toBe('/gauntlet/2');
  });

  it('shows every tier and board at once, with nothing to open', () => {
    renderTab(<GauntletTab />);
    for (const name of [/Tier 1: Warm-up/, /Tier 2: Stretch/, /Tier 3: Full length/, /Tier 4: Pressure round/, 'Mathematics', 'ESAS', 'EE']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(document.querySelector('details')).toBeNull();
    expect(screen.getByText(/They open once all four tiers are cleared/)).toBeInTheDocument();
    // Locked boards offer nothing to press.
    expect(screen.getAllByLabelText('Locked')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /board/ })).not.toBeInTheDocument();
  });

  it('highlights the tier to reach, and shows how close each locked tier is', () => {
    renderTab(<GauntletTab />);
    expect(screen.getByText('You’re here').closest('li')).toHaveTextContent('Tier 2: Stretch');
    expect(screen.getByRole('progressbar', { name: 'Tier 3 opens at 1000 answered: 600 so far' })).toHaveAttribute('aria-valuenow', '600');
    expect(screen.getByText('600 / 1,000 answered')).toBeInTheDocument();
    expect(screen.getByText('600 / 2,000 answered')).toBeInTheDocument();
  });

  it('the current tier still short of answers shows its bar and no Start', () => {
    storeStats = { gauntletLevel: 1, totalAnswered: 50 };
    renderTab(<GauntletTab />);
    expect(screen.getByText('You’re here').closest('li')).toHaveTextContent('50 / 200 answered');
    expect(screen.queryByRole('button', { name: /Start tier/ })).not.toBeInTheDocument();
  });

  it('a later tier with enough answers asks for the tier before it', () => {
    storeStats = { gauntletLevel: 1, totalAnswered: 600 };
    renderTab(<GauntletTab />);
    expect(screen.getByRole('button', { name: 'Start tier 1 exam' })).toBeInTheDocument();
    expect(screen.getByText('Clear tier 1 first')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start tier 2 exam' })).not.toBeInTheDocument();
  });

  it('a failed run locks open tiers with a countdown', () => {
    storeStats = { ...storeStats, gauntletLockUntil: Date.now() + 3600 * 1000 };
    renderTab(<GauntletTab />);
    expect(screen.queryByRole('button', { name: 'Start tier 2 exam' })).not.toBeInTheDocument();
    expect(screen.getByText(/Locked — 0h 59m|Locked — 1h 0m/)).toBeInTheDocument();
  });
});

describe('GauntletTab — offline', () => {
  afterEach(() => { online = true; });

  it('a blended tier needs a connection: its Start is off, and it says why', () => {
    online = false;
    storeStats = { gauntletLevel: 1, totalAnswered: 500 };
    renderTab(<GauntletTab />);
    expect(screen.getByRole('button', { name: 'Start tier 1 exam' })).toBeDisabled();
    expect(screen.getByText('Needs a connection: this tier’s questions come from the server.')).toBeInTheDocument();
  });

  it('a subject board can still start offline', () => {
    online = false;
    storeStats = { gauntletLevel: 5, totalAnswered: 5000 };
    renderTab(<GauntletTab />);
    expect(screen.getByRole('button', { name: 'Start the EE board' })).toBeEnabled();
  });

  it('online, nothing changes', () => {
    storeStats = { gauntletLevel: 1, totalAnswered: 500 };
    renderTab(<GauntletTab />);
    expect(screen.getByRole('button', { name: 'Start tier 1 exam' })).toBeEnabled();
    expect(screen.queryByText(/Needs a connection/)).toBeNull();
  });
});

describe('GauntletTab — loading and cleared boards', () => {
  it('waits for the stats instead of showing level 1 with every tier locked', () => {
    storeStats = null;
    renderTab(<GauntletTab />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading the Gauntlet');
    expect(screen.queryByText('Level 1')).not.toBeInTheDocument();
  });

  it('a cleared subject board says so and can be taken again', () => {
    storeStats = { gauntletLevel: 5, totalAnswered: 9000, gauntletBoardClears: ['Mathematics'] };
    renderTab(<GauntletTab />);
    fireEvent.click(screen.getByRole('button', { name: 'Take again: Mathematics board' }));
    expect(path).toBe('/gauntlet/5');
    // One primary button: the first board still to clear.
    expect(screen.getByRole('button', { name: 'Start the ESAS board' }).className).toMatch(/--btn-ink/);
    expect(screen.getByRole('button', { name: 'Start the EE board' }).className).not.toMatch(/--btn-ink/);
  });
});

describe('RankingsTab', () => {
  const agent = (uid, theta, extra = {}) => ({ uid, displayName: uid.toUpperCase(), thetaRating: theta, streak: 1, ...extra });

  it('numbers rows by the server’s rank, and your rank agrees with the list', async () => {
    fetchPaginatedLeaderboard.mockResolvedValue({ agents: [agent('a', 0.9, { rank: 1 }), agent('me', 0.5, { rank: 2 }), agent('c', 0.1, { rank: 3 })], nextCursor: null, me: null, stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: 3, total: 3 }); // a stale snapshot
    renderTab(<RankingsTab />);
    expect(await screen.findByText('ME')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Your rank' })).toBeInTheDocument();
    expect(screen.getByText('#2')).toBeInTheDocument();
    const rows = screen.getAllByRole('button', { expanded: false }).map((b) => b.textContent);
    expect(rows[0]).toMatch(/^1A/);
    expect(rows[1]).toMatch(/^2ME/);
  });

  it('a new Manila day loads the list and your rank again (a screen left open kept yesterday’s streaks)', async () => {
    fetchPaginatedLeaderboard
      .mockResolvedValueOnce({ agents: [agent('a', 0.9, { streak: 3 })], nextCursor: null, me: null, stale: false })
      .mockResolvedValueOnce({ agents: [agent('a', 0.9, { streak: 0 })], nextCursor: null, me: null, stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: 1, total: 1 });
    const view = renderTab(<RankingsTab />);
    expect(await screen.findByText('A')).toBeInTheDocument();
    expect(fetchPaginatedLeaderboard).toHaveBeenCalledTimes(1);

    manilaDay = '2026-11-15';
    view.rerender(tabTree(<RankingsTab />));
    await vi.waitFor(() => expect(fetchPaginatedLeaderboard).toHaveBeenCalledTimes(2));
    expect(fetchLeaderboardMe).toHaveBeenCalledTimes(2);
  });

  it('greys the flame of a streak not yet extended today, and says what that means', async () => {
    fetchPaginatedLeaderboard.mockResolvedValue({
      agents: [
        agent('a', 0.9, { rank: 1, streak: 5, studiedToday: true }),
        agent('b', 0.5, { rank: 2, streak: 3, studiedToday: false }),
        agent('c', 0.1, { rank: 3, streak: 0, studiedToday: false }), // no streak to lose
      ],
      nextCursor: null, me: null, stale: false,
    });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 3 });
    renderTab(<RankingsTab />);
    await screen.findByText('B');
    // In words for a screen reader, on the one row it applies to.
    const notes = screen.getAllByText(', no answers yet today');
    expect(notes).toHaveLength(1);
    expect(notes[0].closest('button').textContent).toMatch(/^2B/);
    expect(screen.getByText('A grey flame means no answers yet today. That streak ends at midnight unless they answer.')).toBeInTheDocument();
  });

  it('when every streak is extended, or the server doesn’t say, nothing is greyed or explained', async () => {
    fetchPaginatedLeaderboard.mockResolvedValue({ agents: [agent('a', 0.9, { streak: 5, studiedToday: true }), agent('b', 0.5, { streak: 3 })], nextCursor: null, me: null, stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 2 });
    renderTab(<RankingsTab />);
    await screen.findByText('B');
    expect(screen.queryByText(', no answers yet today')).toBeNull();
    expect(screen.queryByText(/A grey flame/)).toBeNull();
  });

  it('a failed load says so with Try again, not "No rankings yet"', async () => {
    fetchPaginatedLeaderboard.mockRejectedValueOnce(new Error('500')).mockResolvedValueOnce({ agents: [agent('a', 0.9)], nextCursor: null, me: null, stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: 1, total: 1 });
    renderTab(<RankingsTab />);
    expect(await screen.findByText("Couldn't load the rankings")).toBeInTheDocument();
    expect(screen.queryByText('No rankings yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('A')).toBeInTheDocument();
  });

  it('back online after a failed load, it asks again and shows that, not the old error', async () => {
    let answer;
    fetchPaginatedLeaderboard.mockRejectedValueOnce(new Error('[OFFLINE]'))
      .mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    fetchLeaderboardMe.mockResolvedValue({ rank: 1, total: 1 });
    const view = renderTab(<RankingsTab />);
    expect(await screen.findByText("Couldn't load the rankings")).toBeInTheDocument();
    online = false;
    view.rerender(tabTree(<RankingsTab />));
    online = true;
    view.rerender(tabTree(<RankingsTab />));
    expect(screen.getByText('Loading rankings…')).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load the rankings")).not.toBeInTheDocument();
    answer({ agents: [agent('a', 0.9)], nextCursor: null, me: null, stale: false });
    expect(await screen.findByText('A')).toBeInTheDocument();
  });

  it('your own row from me leads the list with its rank', async () => {
    fetchPaginatedLeaderboard.mockResolvedValue({
      agents: [agent('a', 0.9, { rank: 1 }), agent('b', 0.4, { rank: 2 })],
      me: agent('me', -0.8, { offBoard: true, rank: 27 }),
      nextCursor: null, stale: false,
    });
    fetchLeaderboardMe.mockResolvedValue({ rank: 27, total: 30 });
    renderTab(<RankingsTab />);
    await screen.findByText('ME');
    const rows = screen.getAllByRole('button', { expanded: false }).map((b) => b.textContent);
    expect(rows[0]).toMatch(/^27ME/);
    expect(rows[1]).toMatch(/^1A/);
  });

  it('a "you are here" row with no rank yet reads a dash, not #1', async () => {
    fetchPaginatedLeaderboard.mockResolvedValue({
      agents: [agent('a', 0.9, { rank: 1 })],
      me: agent('me', -0.5, { offBoard: true, rank: null }),
      nextCursor: null, stale: false,
    });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 60 });
    renderTab(<RankingsTab />);
    await screen.findByText('ME');
    const rows = screen.getAllByRole('button', { expanded: false }).map((b) => b.textContent);
    expect(rows[0]).toMatch(/^—ME/);
  });

  const ranked = (n, from = 1) => Array.from({ length: n }, (_, i) => agent(`u${from + i}`, 1 - (from + i) / 100, { rank: from + i, displayName: `User ${from + i}` }));

  it('exactly 20 ranked users load one page and end', async () => {
    fetchPaginatedLeaderboard.mockResolvedValue({ agents: ranked(20), me: null, nextCursor: null, stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 20 });
    renderTab(<RankingsTab />);
    await screen.findByText('User 20');
    await scrollToEnd();
    expect(fetchPaginatedLeaderboard).toHaveBeenCalledTimes(1);
    expect(screen.getByText('End of list')).toBeInTheDocument();
  });

  it('21 users fetch page two with the server’s cursor', async () => {
    fetchPaginatedLeaderboard
      .mockResolvedValueOnce({ agents: ranked(20), me: null, nextCursor: 'c1', stale: false })
      .mockResolvedValueOnce({ agents: ranked(1, 21), me: null, nextCursor: null, stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 21 });
    renderTab(<RankingsTab />);
    await screen.findByText('User 20');
    await scrollToEnd();
    expect(fetchPaginatedLeaderboard).toHaveBeenLastCalledWith(20, 'c1');
    expect(await screen.findAllByText('User 21')).toHaveLength(1);
  });

  it('a repeated uid on page two shows once', async () => {
    fetchPaginatedLeaderboard
      .mockResolvedValueOnce({ agents: [agent('ana', 0.9, { rank: 1, displayName: 'Ana R.' })], me: null, nextCursor: 'c1', stale: false })
      .mockResolvedValueOnce({ agents: [agent('ana', 0.9, { rank: 1, displayName: 'Ana R.' }), agent('bo', 0.8, { rank: 2, displayName: 'Bo' })], me: null, nextCursor: null, stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 2 });
    renderTab(<RankingsTab />);
    await screen.findByText('Ana R.');
    await scrollToEnd();
    await screen.findByText('Bo');
    expect(screen.getAllByText('Ana R.')).toHaveLength(1);
  });

  it('rows show the server’s rank', async () => {
    fetchPaginatedLeaderboard.mockResolvedValue({
      agents: [agent('a', 0.9, { rank: 7 }), agent('b', 0.8, { rank: 8 })], me: null, nextCursor: null, stale: false,
    });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 20 });
    renderTab(<RankingsTab />);
    await screen.findByText('A');
    const rows = screen.getAllByRole('button', { expanded: false }).map((b) => b.textContent);
    expect(rows[0]).toMatch(/^7A/);
    expect(rows[1]).toMatch(/^8B/);
  });

  it('a failed page two keeps the rows and the cursor', async () => {
    const failedReply = { agents: [], me: null, nextCursor: null, stale: false, failed: true };
    fetchPaginatedLeaderboard
      .mockResolvedValueOnce({ agents: ranked(20), me: null, nextCursor: 'c1', stale: false })
      .mockResolvedValueOnce(failedReply)
      .mockResolvedValueOnce({ agents: ranked(1, 21), me: null, nextCursor: null, stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 21 });
    renderTab(<RankingsTab />);
    await screen.findByText('User 20');
    await scrollToEnd();
    expect(toast.error).toHaveBeenCalledWith("Couldn't load more of the rankings.");
    expect(screen.getByText('User 20')).toBeInTheDocument();
    expect(screen.queryByText('End of list')).toBeNull();
    await scrollToEnd();
    expect(fetchPaginatedLeaderboard).toHaveBeenNthCalledWith(2, 20, 'c1');
    expect(fetchPaginatedLeaderboard).toHaveBeenNthCalledWith(3, 20, 'c1');
    expect(await screen.findByText('User 21')).toBeInTheDocument();
  });

  it('a failed first load shows the error, not "No rankings yet"', async () => {
    fetchPaginatedLeaderboard.mockResolvedValueOnce({ agents: [], me: null, nextCursor: null, stale: false, failed: true });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 0 });
    renderTab(<RankingsTab />);
    expect(await screen.findByText("Couldn't load the rankings")).toBeInTheDocument();
    expect(screen.queryByText('No rankings yet')).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('a stale reply keeps the rows and offers Refresh', async () => {
    fetchPaginatedLeaderboard
      .mockResolvedValueOnce({ agents: ranked(20), me: null, nextCursor: 'c1', stale: false })
      .mockResolvedValueOnce({ agents: [], me: null, nextCursor: null, stale: true })
      .mockResolvedValueOnce({ agents: ranked(20), me: null, nextCursor: 'c2', stale: false });
    fetchLeaderboardMe.mockResolvedValue({ rank: null, total: 40 });
    renderTab(<RankingsTab />);
    await screen.findByText('User 20');
    await scrollToEnd();
    expect(await screen.findByText('Rankings updated')).toBeInTheDocument();
    expect(screen.getByText('User 1')).toBeInTheDocument();
    expect(screen.queryByText('End of list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await vi.waitFor(() => expect(fetchPaginatedLeaderboard).toHaveBeenLastCalledWith(20, null));
    await vi.waitFor(() => expect(screen.queryByText('Rankings updated')).toBeNull());
  });
});
