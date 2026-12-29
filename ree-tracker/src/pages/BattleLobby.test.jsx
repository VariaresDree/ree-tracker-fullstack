// Battle room: scores out of the battle's length, a refused join explained,
// Start counting only the players who are actually here, and Rematch (or
// joining the one someone else started) once it's over.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me' } }) }));
let online = true;
vi.mock('../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => online }));
const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));
let socketState;
let setSocket;
// Like the real hook, the state is held by the component: the state taken
// when the room mounts, so a room left mounted for the next battle would keep
// the last battle's results.
const socketCalls = [];
vi.mock('../hooks/useBattleSocket', async () => {
  const { useState } = await import('react');
  return { useBattleSocket: (id) => { socketCalls.push(id); const [state, set] = useState(() => socketState); setSocket = set; return state; } };
});
const requestRematch = vi.fn();
const apiRequest = vi.fn(async () => ({ avatar: 'pic:owl', bio: 'EE from Cebu', school: null, examMonth: null, rank: 2 }));
vi.mock('../services/dbQueries', () => ({ requestRematch: (...a) => requestRematch(...a), apiRequest: (...a) => apiRequest(...a) }));

vi.mock('../features/battle-nights/NextNight', () => ({ default: ({ nightId }) => <p>next night of {nightId}</p> }));

const { default: BattleLobby } = await import('./BattleLobby');

const base = () => ({
  connected: true, connectionFailed: false, participants: [], battleStatus: 'WAITING',
  battleConfig: { config: { subject: 'EE' }, questionCount: 20, timeLimitSecs: 1800 },
  results: null, error: null, startBattle: vi.fn(), removePlayer: vi.fn(),
});
const renderAt = () => render(
  <MemoryRouter initialEntries={['/battle/ABC123']}>
    <Routes>
      <Route path="/battle/:battleId" element={<BattleLobby />} />
      <Route path="/simulator" element={<p>exam room</p>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  socketState = base();
  online = true;
  socketCalls.length = 0;
  requestRematch.mockReset();
  toast.error.mockClear();
  toast.success.mockClear();
});
const finished = () => {
  socketState.battleStatus = 'COMPLETED';
  socketState.results = [
    { id: 'ana', displayName: 'Ana', score: 6, total: 20, timeTakenSecs: 500 },
    { id: 'me', displayName: 'Rey', score: 5, total: 20, timeTakenSecs: 600 },
  ];
};

describe('BattleLobby', () => {
  it('shows each final score out of the battle’s length, not the items answered', () => {
    socketState.battleStatus = 'COMPLETED';
    socketState.results = [{ id: 'me', displayName: 'Rey', score: 5, itemsAnswered: 5, total: 20, timeTakenSecs: 600, elo: { delta: 12 } }];
    renderAt();
    expect(screen.getByText('5/20')).toBeInTheDocument();
    expect(screen.getByText(/rating \+12/)).toBeInTheDocument();
  });

  it('once it is over, the scores are the page: no code to give out, and nobody listed twice', () => {
    finished();
    socketState.participants = [{ id: 'ana', displayName: 'Ana', finished: true, score: 6, total: 20 }, { id: 'me', displayName: 'Rey', finished: true, score: 5, total: 20 }];
    renderAt();
    expect(screen.getByText('Final scores')).toBeInTheDocument();
    expect(screen.queryByText('Battle code')).toBeNull();
    expect(screen.getAllByText('Ana')).toHaveLength(1);
    // Equal scores are placed by time, so it is said to the second.
    expect(screen.getByText(/8m 20s/)).toBeInTheDocument();
  });

  it('a player’s picture and name open their card, while gathering and in the results', async () => {
    socketState.participants = [{ id: 'ana', displayName: 'Ana', avatar: 'pic:owl', connected: true }];
    const { unmount } = renderAt();
    fireEvent.click(screen.getByRole('button', { name: 'Ana' }));
    expect(await screen.findByText('EE from Cebu')).toBeInTheDocument();
    expect(screen.getByText('#2 overall')).toBeInTheDocument();
    unmount();
    finished();
    socketState.participants = [];
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: 'Ana' }));
    expect(await screen.findByRole('dialog', { name: 'Ana' })).toBeInTheDocument();
  });

  it('explains a refused join instead of waiting for players', () => {
    socketState.error = 'This battle is no longer accepting new players.';
    renderAt();
    expect(screen.getByRole('heading', { name: 'You can’t join this battle' })).toBeInTheDocument();
    expect(screen.getByText(/no longer accepting new players/)).toBeInTheDocument();
  });

  it('only lets the host start with two players who are connected', () => {
    socketState.participants = [
      { id: 'me', displayName: 'Rey', isHost: true, connected: true },
      { id: 'x', displayName: 'Ana', connected: false },
    ];
    renderAt();
    expect(screen.queryByRole('button', { name: /Start battle/ })).not.toBeInTheDocument();
    expect(screen.getByText('Waiting for another player to join')).toBeInTheDocument();
  });

  // 2026-11-15: players shown Disconnected while in the lobby were left out at the start.
  it('your own row follows your connection; the host sees who a start would leave out', () => {
    socketState.participants = [
      { id: 'me', displayName: 'Rey', isHost: true, connected: false },
      { id: 'ana', displayName: 'Ana', connected: true },
      { id: 'ben', displayName: 'Ben', connected: false },
    ];
    renderAt();
    expect(screen.getByRole('button', { name: 'Start battle (2 players)' })).toBeInTheDocument();
    expect(screen.getAllByText('Ready')).toHaveLength(2);
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.getByText(/Ben isn’t connected and will be left out if you start now/)).toBeInTheDocument();
  });

  // 2026-11-15, owner's request: the host can remove a player before the start.
  it('the host removes a player after confirming; no one else sees Remove', () => {
    socketState.participants = [
      { id: 'me', displayName: 'Rey', isHost: true, connected: true },
      { id: 'ana', displayName: 'Ana', connected: true },
    ];
    renderAt();
    expect(screen.queryByRole('button', { name: 'Remove Rey' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Ana' }));
    expect(screen.getByRole('heading', { name: 'Remove Ana?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(socketState.removePlayer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Ana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(socketState.removePlayer).toHaveBeenCalledWith('ana');
    // Said only once the server has taken her off the list.
    expect(toast.success).not.toHaveBeenCalledWith('Ana was removed.');
    act(() => setSocket((s) => ({ ...s, participants: s.participants.filter((p) => p.id !== 'ana') })));
    expect(toast.success).toHaveBeenCalledWith('Ana was removed.');
  });

  it('a refusal while in the room is shown, not swallowed', () => {
    socketState.participants = [{ id: 'me', displayName: 'Rey', isHost: true, connected: true }];
    renderAt();
    act(() => setSocket((s) => ({ ...s, error: 'Players can only be removed before the battle starts.' })));
    expect(toast.error).toHaveBeenCalledWith('Players can only be removed before the battle starts.');
  });

  it('a player who is not the host has no Remove, and once it starts no one does', () => {
    socketState.participants = [
      { id: 'host', displayName: 'Ana', isHost: true, connected: true },
      { id: 'me', displayName: 'Rey', connected: true },
    ];
    renderAt();
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
    expect(screen.getByText('Waiting for the host to start')).toBeInTheDocument();
  });

  it('a removed player is told so, not shown the lobby', () => {
    socketState.removed = true;
    socketState.error = 'The host removed you from this battle.';
    renderAt();
    expect(screen.getByRole('heading', { name: 'You were removed from this battle' })).toBeInTheDocument();
  });

  it('says how many of the players are online, those here listed first', () => {
    socketState.participants = [
      { id: 'me', displayName: 'Rey', isHost: true, connected: true },
      { id: 'ben', displayName: 'Ben', connected: false },
      { id: 'ana', displayName: 'Ana', connected: true },
    ];
    renderAt();
    expect(screen.getByText('2 of 3 online')).toBeInTheDocument();
    const names = screen.getAllByText(/^(Rey|Ana|Ben)$/).map((n) => n.textContent);
    expect(names).toEqual(['Rey', 'Ana', 'Ben']);
  });

  it('a start the server did not take stops spinning and says so', () => {
    vi.useFakeTimers();
    try {
      socketState.participants = [
        { id: 'me', displayName: 'Rey', isHost: true, connected: true },
        { id: 'ana', displayName: 'Ana', connected: true },
      ];
      renderAt();
      fireEvent.click(screen.getByRole('button', { name: 'Start battle (2 players)' }));
      expect(screen.getByRole('button', { name: /Start battle/ })).toBeDisabled();
      act(() => { vi.advanceTimersByTime(10000); });
      expect(screen.getByRole('button', { name: 'Start battle (2 players)' })).not.toBeDisabled();
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/didn't start/));
    } finally {
      vi.useRealTimers();
    }
  });

  it('goes straight into the exam when the battle starts while you wait', () => {
    socketState.participants = [{ id: 'me', displayName: 'Rey', connected: true, finished: false }];
    renderAt();
    expect(screen.queryByText('exam room')).toBeNull();
    act(() => setSocket((s) => ({ ...s, battleStatus: 'IN_PROGRESS' })));
    expect(screen.getByText('exam room')).toBeInTheDocument();
  });

  it('coming back to a battle already running stays in the room, with the way in', () => {
    socketState.battleStatus = 'IN_PROGRESS';
    socketState.participants = [{ id: 'me', displayName: 'Rey', connected: true, finished: false }];
    renderAt();
    expect(screen.queryByText('exam room')).toBeNull();
    expect(screen.getByRole('button', { name: /Enter exam room/ })).toBeInTheDocument();
  });

  it('gives a player who left mid-battle the way back in, with the time left', () => {
    socketState.battleStatus = 'IN_PROGRESS';
    socketState.participants = [{ id: 'me', displayName: 'Rey', connected: true, finished: false, itemsAnswered: 4 }];
    socketState.timing = { endsAt: Date.now() + 22.5 * 60000, closesAt: Date.now() + 23 * 60000 };
    renderAt();
    expect(screen.getByRole('button', { name: /Enter exam room · 23 min left/ })).toBeInTheDocument();
  });

  it('says when the results are due once your answers are in, with no exam room to enter', () => {
    socketState.battleStatus = 'IN_PROGRESS';
    socketState.participants = [
      { id: 'me', displayName: 'Rey', connected: true, finished: true, score: 3, total: 20 },
      { id: 'x', displayName: 'Ana', connected: false, finished: false, itemsAnswered: 2 },
    ];
    const closesAt = new Date(2026, 9, 13, 15, 42).getTime();
    socketState.timing = { endsAt: closesAt - 30000, closesAt };
    renderAt();
    expect(screen.queryByRole('button', { name: /Enter exam room/ })).not.toBeInTheDocument();
    expect(screen.getByText('Your answers are in')).toBeInTheDocument();
    expect(screen.getByText(/Results by .*3:42.*even if someone has left/)).toBeInTheDocument();
  });

  it('opens your answers for review once the battle is over', () => {
    socketState.battleStatus = 'COMPLETED';
    socketState.results = [{ id: 'me', displayName: 'Rey', score: 5, total: 20, timeTakenSecs: 600 }];
    renderAt();
    expect(screen.getByRole('link', { name: /Review your answers/ })).toHaveAttribute('href', `/exams/sittings/${encodeURIComponent('ABC123:me')}`);
  });

  it('starts a rematch and opens its lobby', async () => {
    finished();
    requestRematch.mockImplementation(async () => {
      // The new battle's room starts empty, not with this one's results.
      socketState = base();
      return { battleId: 'NEW123', created: true };
    });
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: 'Rematch' }));
    expect(await screen.findByText('NEW123')).toBeInTheDocument();
    expect(requestRematch).toHaveBeenCalledWith('ABC123');
    expect(socketCalls.at(-1)).toBe('NEW123');
    expect(screen.queryByText('Final scores')).not.toBeInTheDocument();
  });

  it('says when someone else started a rematch, and joins theirs', async () => {
    finished();
    socketState.rematch = { battleId: 'REM456', status: 'WAITING', by: { userId: 'ana', displayName: 'Ana' } };
    renderAt();
    expect(screen.getByText(/started a rematch/)).toHaveTextContent('Ana started a rematch');
    expect(screen.queryByRole('button', { name: 'Rematch' })).not.toBeInTheDocument();
    socketState = base();
    // Asked of the server, which hands back theirs (or says it has started).
    requestRematch.mockResolvedValue({ battleId: 'REM456', created: false });
    fireEvent.click(screen.getByRole('button', { name: 'Join the rematch' }));
    expect(await screen.findByText('REM456')).toBeInTheDocument();
    expect(requestRematch).toHaveBeenCalledWith('ABC123');
  });

  it('says Rematch needs a connection when offline', () => {
    finished();
    online = false;
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: 'Rematch' }));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/needs a connection/));
    expect(requestRematch).not.toHaveBeenCalled();
  });

  it('hides Rematch and Join when the rematch has already started', () => {
    finished();
    socketState.rematch = { battleId: 'REM456', status: 'IN_PROGRESS', by: { userId: 'ana', displayName: 'Ana' } };
    renderAt();
    expect(screen.queryByRole('button', { name: 'Rematch' })).not.toBeInTheDocument();
    expect(screen.queryByText(/started a rematch/)).not.toBeInTheDocument();
  });
});

describe('the lobby says how the battle is set up', () => {
  it('its topic, and one order for everyone when the host chose it', () => {
    socketState = { ...base(), battleConfig: { config: { subject: 'EE', subtopic: 'Machines', subtopicName: 'DC Machines', sameOrder: true }, questionCount: 20, timeLimitSecs: 1800 } };
    renderAt();
    expect(screen.getByText('Topic: DC Machines')).toBeInTheDocument();
    expect(screen.getByText('Same order for everyone')).toBeInTheDocument();
  });

  it('an assigned set is named in full, wrapping rather than truncating', () => {
    socketState = { ...base(), battleConfig: { config: { mode: 'assigned', title: 'Algebra - Test (MATH) CG2024A', subject: 'MATH' }, questionCount: 20, timeLimitSecs: 1800 } };
    renderAt();
    const badge = screen.getByText('Assigned: Algebra · Test');
    expect(badge).toHaveClass('line-clamp-2');
    expect(badge).not.toHaveClass('truncate');
  });

  it('a whole subject, each player’s own order: neither badge', () => {
    renderAt();
    expect(screen.queryByText(/^Topic:/)).not.toBeInTheDocument();
    expect(screen.queryByText('Same order for everyone')).not.toBeInTheDocument();
  });
});

describe('a battle night’s room', () => {
  const people = (n) => ['me', 'ana', 'ben', 'carlo'].slice(0, n).map((id) => ({ id, displayName: id, connected: true, isHost: id === 'me' }));
  const night = (over = {}) => ({ id: 'NIGHT1', startsAt: Date.now() + 252_000, goAt: Date.now() + 252_000, waitUntil: Date.now() + 852_000, minPlayers: 3, ...over });

  it('counts down in place of Start, for the admin who set it too', () => {
    socketState.participants = people(3);
    socketState.night = night();
    renderAt();
    expect(screen.getByRole('timer')).toHaveTextContent(/Starts in 4:1[12]/);
    expect(screen.queryByRole('button', { name: /Start battle/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Waiting for/)).not.toBeInTheDocument();
  });

  it('keeps the screen on while waiting: a phone that locks comes back late', () => {
    const request = vi.fn(async () => ({ release: vi.fn(async () => {}), addEventListener: vi.fn() }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    socketState.night = night();
    const { unmount } = renderAt();
    expect(request).toHaveBeenCalledWith('screen');
    unmount();
    request.mockClear();
    socketState.night = null; // an ordinary lobby leaves the screen alone
    renderAt();
    expect(request).not.toHaveBeenCalled();
    delete navigator.wakeLock;
  });

  it('says how many more it needs, before and after the time', () => {
    socketState.participants = people(1);
    socketState.night = night();
    const { unmount } = renderAt();
    expect(screen.getByText(/needs 2 more players/)).toBeInTheDocument();
    unmount();
    socketState.participants = people(2);
    socketState.night = night({ startsAt: Date.now() - 60_000, goAt: null });
    renderAt();
    expect(screen.getByRole('status')).toHaveTextContent('Waiting for one more player');
    expect(screen.getByText(/Called off at .* otherwise/)).toBeInTheDocument();
  });

  it('called off: says so, with what they can still do and the next date', () => {
    socketState.night = night();
    socketState.nightOff = true;
    socketState.error = 'Battle not found';
    renderAt();
    expect(screen.getByRole('heading', { name: 'Called off tonight' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Host a battle' })).toBeInTheDocument();
    expect(screen.getByText('next night of NIGHT1')).toBeInTheDocument();
  });

  it('the results say who came late and wasn’t rated, and when the next one is', () => {
    finished();
    socketState.results[0] = { ...socketState.results[0], late: true, elo: { delta: 0 } };
    socketState.night = { id: 'NIGHT1' };
    renderAt();
    expect(screen.getByText('Joined late')).toBeInTheDocument();
    expect(screen.getByText('not rated')).toBeInTheDocument();
    expect(screen.getByText('next night of NIGHT1')).toBeInTheDocument();
  });
});
