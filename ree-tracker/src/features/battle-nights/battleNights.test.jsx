import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// Battle nights on screen: the card by phase, "I'm in", opening the lobby, the
// share link's page, and an admin's changes.

const api = { listNights: vi.fn(), getNight: vi.fn(), signUp: vi.fn(), enterNight: vi.fn(), lastQuestions: vi.fn(), saveNight: vi.fn(), removeNight: vi.fn() };
vi.mock('./nightsApi', () => Object.fromEntries(['listNights', 'getNight', 'signUp', 'enterNight', 'lastQuestions', 'saveNight', 'removeNight'].map((k) => [k, (...a) => api[k](...a)])));
let online = true;
vi.mock('../../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => online }));
vi.mock('../../hooks/useConnection', () => ({ useReconnectKey: () => 0 }));
let isAdmin = false;
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me' }, isAdmin }) }));
vi.mock('../../store/useStore', () => ({ useStore: (sel) => sel({ dynamicTOS: { EE: ['Machines'] } }) }));
vi.mock('../../services/dbQueries', () => ({ createMultiplayerBattle: vi.fn(), apiRequest: vi.fn(async () => ({ items: [] })) }));
vi.mock('../board-simulator/useDrawPrefs', () => ({ useDrawPrefs: () => ({ prefs: { drawMode: 'own', ownCounts: {} }, save: vi.fn() }) }));
vi.mock('../board-simulator/DrawPicker', () => ({ default: ({ prefs }) => <p>draw: {prefs.drawMode}</p> }));
const toast = Object.assign(vi.fn(), { loading: vi.fn(), success: vi.fn(), error: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));

const { default: TodayNight } = await import('./TodayNight');
const { default: NextNight } = await import('./NextNight');
const { default: NightsPanel } = await import('./NightsPanel');
const { default: BattleNight } = await import('../../pages/BattleNight');

const T = Date.parse('2026-12-27T21:00:00+08:00');
const MIN = 60_000;
const person = (displayName) => ({ id: displayName, displayName, avatar: null });
const night = (over = {}) => ({
  id: 'NIGHT1', phase: 'upcoming', startsAt: new Date(T).toISOString(), startedAt: null, endsAt: null, weekly: true, timeLimitSecs: 1800,
  config: { mode: 'blended', subject: 'Blended', count: 20, isPrcStandard: false }, goingCount: 2, going: [person('Ana'), person('Ben')], mine: false, ...over,
});
const at = (ms) => vi.setSystemTime(T + ms);
const answers = (n) => {
  api.listNights.mockImplementation(async () => ({ items: n ? [n] : [], serverNow: Date.now() }));
  api.getNight.mockImplementation(async () => ({ night: n, serverNow: Date.now() }));
};
let practiceState;
function ExamProbe() { return <p>exam {new URLSearchParams(useLocation().search).get('battleId')}</p>; }
function PracticeProbe() { practiceState = useLocation().state; return null; }
const show = (ui, path = '/') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={ui} />
      <Route path="/battle-night/:nightId" element={<BattleNight />} />
      <Route path="/battle/:id" element={<p>battle room</p>} />
      <Route path="/simulator" element={<ExamProbe />} />
      <Route path="/exams" element={<p>exams page</p>} />
      <Route path="/practice" element={<PracticeProbe />} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  at(-3 * 24 * 60 * MIN);
  online = true;
  isAdmin = false;
  Object.values(api).forEach((f) => f.mockReset());
  Object.values(toast).forEach((f) => f.mockReset?.());
});
afterEach(() => vi.useRealTimers());

describe('on Today', () => {
  it('says when, what and who, and takes “I’m in” there and back', async () => {
    answers(night());
    const onUrgent = vi.fn();
    show(<TodayNight onUrgent={onUrgent} />);
    expect(await screen.findByText('Sunday, 27 December, 9:00 PM')).toBeInTheDocument();
    expect(screen.getByText('Mixed · 20 questions · 30 min · every week')).toBeInTheDocument();
    expect(screen.getByText('in 3 days')).toBeInTheDocument();
    expect(screen.getByText(/Ana, Ben/)).toBeInTheDocument();
    expect(onUrgent).toHaveBeenLastCalledWith(false);

    api.signUp.mockResolvedValue({ night: night({ mine: true, goingCount: 3, going: [person('Ana'), person('Ben'), person('Rey')] }), serverNow: Date.now() });
    fireEvent.click(screen.getByRole('button', { name: 'I’m in' }));
    expect(api.signUp).toHaveBeenCalledWith('NIGHT1', true);
    expect(await screen.findByText(/Ana, Ben, Rey/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I’m in' })).toHaveAttribute('aria-pressed', 'true');
    api.signUp.mockResolvedValue({ night: night(), serverNow: Date.now() });
    fireEvent.click(screen.getByRole('button', { name: 'I’m in' }));
    expect(api.signUp).toHaveBeenLastCalledWith('NIGHT1', false);
    await waitFor(() => expect(screen.getByRole('button', { name: 'I’m in' })).toHaveAttribute('aria-pressed', 'false'));
  });

  it('opens the lobby by the clock, asks to go first, and joins it', async () => {
    at(-10 * MIN - 2000);
    answers(night());
    const onUrgent = vi.fn();
    show(<TodayNight onUrgent={onUrgent} />);
    await screen.findByText('Sunday, 27 December, 9:00 PM');
    expect(screen.queryByRole('button', { name: 'Join the lobby' })).not.toBeInTheDocument();
    await act(async () => {}); // the card's clock starts just after its words show
    act(() => { vi.advanceTimersByTime(3000); });
    // 9:59, or a little less where the test itself ran slowly.
    expect(screen.getByText(/^The lobby is open\. Starts in 9:5\d$/)).toBeInTheDocument();
    expect(onUrgent).toHaveBeenLastCalledWith(true);
    api.enterNight.mockResolvedValue({ battleId: 'ABC123' });
    fireEvent.click(screen.getByRole('button', { name: 'Join the lobby' }));
    expect(await screen.findByText('battle room')).toBeInTheDocument();
  });

  it('goes by the server’s clock when the device’s is wrong', async () => {
    at(-60 * MIN); // the device is 55 minutes slow
    api.listNights.mockResolvedValue({ items: [night()], serverNow: T - 5 * MIN });
    show(<TodayNight onUrgent={vi.fn()} />);
    expect(await screen.findByText('The lobby is open. Starts in 5:00')).toBeInTheDocument();
  });

  it('while it runs, says the time left and what joining late means', async () => {
    at(8 * MIN);
    answers(night({ phase: 'live', startedAt: new Date(T).toISOString(), endsAt: new Date(T + 30 * MIN).toISOString() }));
    show(<TodayNight onUrgent={vi.fn()} />);
    expect(await screen.findByText('Started 8 min ago, 22 min left')).toBeInTheDocument();
    expect(screen.getByText(/your rating stays the same/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join now' })).toBeInTheDocument();
  });

  // Someone whose app closed mid-battle was told "Just joining? … your rating stays the same", though theirs counts.
  it('someone already in it is told so, and goes straight back to the exam', async () => {
    at(8 * MIN);
    answers(night({ phase: 'live', startedAt: new Date(T).toISOString(), endsAt: new Date(T + 30 * MIN).toISOString(), part: 'playing' }));
    show(<TodayNight onUrgent={vi.fn()} />);
    expect(await screen.findByText(/You’re in this one/)).toBeInTheDocument();
    expect(screen.queryByText(/your rating stays the same/)).toBeNull();
    api.enterNight.mockResolvedValue({ battleId: 'ABC123' });
    fireEvent.click(screen.getByRole('button', { name: 'Go back in' }));
    expect(await screen.findByText('exam ABC123')).toBeInTheDocument();
  });

  it('someone who has submitted is sent to the room, for the places', async () => {
    at(8 * MIN);
    answers(night({ phase: 'live', startedAt: new Date(T).toISOString(), endsAt: new Date(T + 30 * MIN).toISOString(), part: 'done' }));
    show(<TodayNight onUrgent={vi.fn()} />);
    expect(await screen.findByText(/Your answers are in/)).toBeInTheDocument();
    api.enterNight.mockResolvedValue({ battleId: 'ABC123' });
    fireEvent.click(screen.getByRole('button', { name: 'See who’s left' }));
    expect(await screen.findByText('battle room')).toBeInTheDocument();
  });

  it('a refused lobby says why and reads the night again', async () => {
    at(-5 * MIN);
    answers(night());
    show(<TodayNight onUrgent={vi.fn()} />);
    api.enterNight.mockRejectedValue(new Error('This battle night is over.'));
    fireEvent.click(await screen.findByRole('button', { name: 'Join the lobby' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This battle night is over.'));
    expect(api.listNights).toHaveBeenCalledTimes(2);
  });

  it('shows nothing with no night, offline, or if the request fails', async () => {
    answers(null);
    const a = show(<TodayNight onUrgent={vi.fn()} />);
    await act(async () => {});
    expect(a.container).toBeEmptyDOMElement();
    a.unmount();
    api.listNights.mockRejectedValue(new Error('down'));
    const b = show(<TodayNight onUrgent={vi.fn()} />);
    await act(async () => {});
    expect(b.container).toBeEmptyDOMElement();
    b.unmount();
    api.listNights.mockClear();
    online = false;
    show(<TodayNight onUrgent={vi.fn()} />);
    expect(api.listNights).not.toHaveBeenCalled();
  });
});

describe('the link’s page', () => {
  it('shows the night with its rules, and says when it was removed', async () => {
    answers(night({ goingCount: 0, going: [] }));
    const { unmount } = show(null, '/battle-night/NIGHT1');
    expect(await screen.findByText('Sunday, 27 December, 9:00 PM')).toBeInTheDocument();
    expect(screen.getByText(/No one has signed up yet/)).toBeInTheDocument();
    expect(screen.getByText(/It needs three players/)).toBeInTheDocument();
    unmount();
    api.getNight.mockRejectedValue(Object.assign(new Error('No battle night'), { status: 404 }));
    show(null, '/battle-night/NIGHT1');
    expect(await screen.findByRole('heading', { name: 'No battle night here' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Battles' })).toHaveAttribute('href', '/exams?tab=battles');
  });
});

describe('after a battle night', () => {
  it('says when the next one is; a one-off has none', async () => {
    answers(night());
    const { unmount } = show(<NextNight nightId="NIGHT1" />);
    expect(await screen.findByText('Sunday, 27 December, 9:00 PM')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I’m in' })).toBeInTheDocument();
    unmount();
    answers(night({ phase: 'over', weekly: false }));
    const { container } = show(<NextNight nightId="NIGHT1" />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });
});

describe('after one', () => {
  const last = { at: new Date(T - 7 * 24 * 60 * MIN).toISOString(), count: 20, players: 12, average: 13, top: [{ displayName: 'Ana', score: 18 }, { displayName: 'Ben', score: 17 }, { displayName: 'Cy', score: 15 }], played: false, answered: 0 };

  it('whoever missed it sees how it went and answers the same questions', async () => {
    answers(night({ last }));
    const questions = [{ id: 'q1', text: 'One', options: ['A', 'B'], answer: 'A', subject: 'EE', subtopic: 'Machines' }];
    api.lastQuestions.mockResolvedValue({ questions });
    show(<TodayNight onUrgent={vi.fn()} />);
    expect(await screen.findByText('Missed Sunday’s battle?')).toBeInTheDocument();
    expect(screen.getByText('12 played, and the average was 13 of 20. Ana came first with 18.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Answer the same 20' }));
    await waitFor(() => expect(practiceState?.preset).toMatchObject({ items: expect.any(Array) }));
    expect(api.lastQuestions).toHaveBeenCalledWith('NIGHT1');
  });

  it.each([['played', { played: true }, null], ['answered them all since', { answered: 20 }, null], ['begun', { answered: 12 }, 'Sunday’s questions: 8 left']])('someone who has %s isn’t told they missed it', async (_what, over, says) => {
    answers(night({ last: { ...last, ...over } }));
    show(<TodayNight onUrgent={vi.fn()} />);
    await screen.findByText('Sunday, 27 December, 9:00 PM');
    expect(screen.queryByText(/Missed/)).toBeNull();
    if (says) expect(screen.getByText(says)).toBeInTheDocument();
    else expect(screen.queryByRole('button', { name: /Answer the same|Carry on/ })).toBeNull();
  });

  it('a player can post the results: the first three, the link and the next date', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    answers(night({ last: { ...last, played: true } }));
    show(<NextNight nightId="NIGHT1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Share the results' }));
    await act(async () => {});
    expect(toast.success).toHaveBeenCalledWith('Results copied. Paste it in your group chat.');
    expect(writeText.mock.calls[0][0]).toBe('Battle night results: 12 played\n1. Ana, 18 of 20\n2. Ben, 17 of 20\n3. Cy, 15 of 20\nMissed it? Answer the same 20 questions:\nhttps://ree-tracker.vercel.app/battle-night/NIGHT1\nNext one: Sunday, 27 December, 9:00 PM');
  });
});

describe('Exams › Battles', () => {
  it('a learner sees the nights and none of the admin’s buttons', async () => {
    answers(night());
    show(<NightsPanel isOnline />);
    await screen.findByText('Sunday, 27 December, 9:00 PM');
    for (const name of [/Set a battle night/, /Change/, /Remove/]) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });

  it('an admin sets one: next Sunday 9 PM, weekly, a mix of 20, unless changed', async () => {
    isAdmin = true;
    answers(null);
    show(<NightsPanel isOnline />);
    fireEvent.click(await screen.findByRole('button', { name: 'Set a battle night' }));
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-27');
    expect(screen.getByLabelText('Time (Manila)')).toHaveValue('21:00');
    expect(screen.getByRole('switch', { name: 'Every week' })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Mixed set/ })).toBeChecked();
    fireEvent.change(screen.getByLabelText('Time (Manila)'), { target: { value: '20:30' } });
    api.saveNight.mockResolvedValue({});
    fireEvent.click(screen.getByRole('button', { name: 'Set battle night' }));
    await waitFor(() => expect(api.saveNight).toHaveBeenCalledWith(null, {
      config: expect.objectContaining({ mode: 'blended', subject: 'Blended', count: 20, isPrcStandard: false }),
      timeLimitSecs: 1800, startsAt: '2026-12-27T12:30:00.000Z', weekly: true,
    }));
  });

  it('a time already past is refused before it is sent', async () => {
    isAdmin = true;
    answers(null);
    show(<NightsPanel isOnline />);
    fireEvent.click(await screen.findByRole('button', { name: 'Set a battle night' }));
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set battle night' }));
    expect(toast.error).toHaveBeenCalledWith('Pick a time that hasn’t passed.');
    expect(api.saveNight).not.toHaveBeenCalled();
  });

  it('changing one starts from its own settings, and keeps them', async () => {
    isAdmin = true;
    answers(night({ timeLimitSecs: 3600, config: { mode: 'subject', subject: 'ESAS', subtopic: 'Thermodynamics', count: 50, isPrcStandard: false, sameOrder: true } }));
    show(<NightsPanel isOnline />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    expect(screen.getByRole('radio', { name: 'Same for everyone' })).toBeChecked();
    api.saveNight.mockResolvedValue({});
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2027-01-03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.saveNight).toHaveBeenCalledWith('NIGHT1', {
      config: expect.objectContaining({ mode: 'subject', subject: 'ESAS', subtopic: 'Thermodynamics', count: 50, sameOrder: true }),
      timeLimitSecs: 3600, startsAt: '2027-01-03T13:00:00.000Z', weekly: true,
    }));
  });

  it('a mix keeps its own way of picking, not the admin’s last choice', async () => {
    isAdmin = true;
    answers(night({ config: { mode: 'blended', subject: 'Blended', count: 20, isPrcStandard: false, drawMode: 'board' } }));
    show(<NightsPanel isOnline />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    expect(screen.getByText('draw: board')).toBeInTheDocument();
  });

  it('removing asks first', async () => {
    isAdmin = true;
    answers(night());
    show(<NightsPanel isOnline />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(api.removeNight).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/and every week after it/);
    api.removeNight.mockResolvedValue(null);
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' }).at(-1));
    await waitFor(() => expect(api.removeNight).toHaveBeenCalledWith('NIGHT1'));
  });

  it('nothing can be changed while the lobby is open', async () => {
    isAdmin = true;
    at(-5 * MIN);
    answers(night());
    show(<NightsPanel isOnline />);
    await screen.findByRole('button', { name: 'Join the lobby' });
    expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
  });
});
