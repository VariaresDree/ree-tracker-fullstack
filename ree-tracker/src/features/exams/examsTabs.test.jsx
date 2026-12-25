// The Exams tabs split out of the 700-line Arena page: Battles, Gauntlet and
// Leaderboard render, keep their behavior, and head their sections with h2 under
// the hub's h1 (Arena's cards used h3).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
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
// The hook has its own tests (useDashboardStats.test.jsx).
let statsFailed;
const retryStats = vi.fn();
vi.mock('../../hooks/useDashboardStats', () => ({
  useDashboardStats: () => ({ activeStats: storeStats, loading: !storeStats && !statsFailed, unavailable: !storeStats && statsFailed, retry: retryStats }),
}));
const createMultiplayerBattle = vi.hoisted(() => vi.fn(async () => 'ABC123'));
vi.mock('../../services/dbQueries', () => ({
  createMultiplayerBattle,
  fetchMultiplayerBattle: vi.fn(),
  fetchActiveBattles: vi.fn(async () => ({ items: [], serverNow: Date.now() })),
}));
// Past battles has its own tests (BattleHistory.test.jsx).
vi.mock('./BattleHistory', () => ({ default: () => <section aria-label="Past battles" /> }));
vi.mock('./RematchInvites', () => ({ default: () => null }));
vi.mock('../battle-nights/NightsPanel', () => ({ default: () => null }));
const drawPrefs = vi.hoisted(() => ({ value: { drawMode: 'even', ownCounts: {} } }));
vi.mock('../board-simulator/useDrawPrefs', () => ({ useDrawPrefs: () => ({ prefs: drawPrefs.value, save: vi.fn() }) }));
vi.mock('../board-simulator/DrawPicker', () => ({ default: () => <p>How questions are picked</p> }));

const { default: BattlesTab } = await import('./BattlesTab');
const { default: GauntletTab } = await import('./GauntletTab');
const { battleLabel } = await import('./battleModes');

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
  statsFailed = false;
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
    expect(battleLabel({ mode: 'assigned', subject: 'EE', title: 'Algebra - Test (MATH) CG2024A' })).toBe('Assigned · Algebra · Test');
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

  it('says so when the stats can’t be loaded, with a way to try again', () => {
    storeStats = null;
    statsFailed = true;
    renderTab(<GauntletTab />);
    expect(screen.queryByText('Loading the Gauntlet…')).not.toBeInTheDocument();
    expect(screen.getByText("Couldn't load your progress")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retryStats).toHaveBeenCalledTimes(1);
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
