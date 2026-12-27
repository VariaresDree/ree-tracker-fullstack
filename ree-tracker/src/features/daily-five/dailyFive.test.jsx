import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// Today's five on screen: the way in, carrying on, how it went without giving an answer
// away, and the page the group chat's link opens.

const request = vi.fn();
vi.mock('../../services/dbQueries', () => ({ apiRequest: (...a) => request(...a) }));
let online = true;
vi.mock('../../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => online }));
vi.mock('../../hooks/useConnection', () => ({ useReconnectKey: () => 0 }));
const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('react-hot-toast', () => ({ default: toast }));
const { default: TodayFive } = await import('./TodayFive');
const { default: DailyFive } = await import('../../pages/DailyFive');
const { fiveText } = await import('./dailyFive');

const LINK = 'https://ree-tracker.vercel.app/daily-five';
const five = (over = {}) => ({ day: '2026-12-28', marks: [null, null, null, null, null], done: 0, average: null, ...over });
const questions = [{ id: 'q1', text: 'One', options: ['A', 'B'], answer: 'A' }];
let practice;
function Practice() { practice = useLocation().state; return null; }
const show = (ui, answer) => {
  request.mockImplementation(async (path) => (path.endsWith('/questions') ? { questions } : { five: answer }));
  return render(<MemoryRouter><Routes><Route path="/" element={ui} /><Route path="/practice" element={<Practice />} /></Routes></MemoryRouter>);
};
beforeEach(() => { online = true; practice = undefined; request.mockReset(); toast.success.mockReset(); toast.error.mockReset(); });

describe('Today’s five', () => {
  it('starts the class’s questions in Practice, in their order', async () => {
    show(<TodayFive />, five({ done: 4 }));
    expect(await screen.findByText('4 finished so far today.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Answer all five' }));
    await waitFor(() => expect(practice?.preset).toMatchObject({ source: 'items', items: questions, keepOrder: true, daily: true }));
  });

  it('left part-way, says what’s left and which were right', async () => {
    show(<TodayFive />, five({ marks: [true, false, null, null, null] }));
    expect(await screen.findByText('Three left')).toBeInTheDocument();
    expect(screen.getByText(/Question 1: right/)).toBeInTheDocument();
    expect(screen.getByText(/Question 2: wrong/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carry on' })).toBeInTheDocument();
  });

  it('finished, says the score, and the class average only when the server gives one', async () => {
    const { unmount } = show(<TodayFive />, five({ marks: [true, true, false, true, true], done: 6, average: 3.2 }));
    expect(await screen.findByText('You got 4 of 5')).toBeInTheDocument();
    expect(screen.getByText('Class average: 3.2, from 6 so far.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Answer|Carry/ })).toBeNull();
    unmount();
    show(<TodayFive />, five({ marks: [true, true, true, true, true], done: 1 }));
    expect(await screen.findByText('You’re the first to finish today.')).toBeInTheDocument();
  });

  it('shows nothing with no set, offline, or at a session’s end with some left', async () => {
    const a = show(<TodayFive />, null);
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(a.container).toBeEmptyDOMElement();
    a.unmount();
    const b = show(<TodayFive finished />, five({ marks: [true, null, null, null, null] }));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(b.container).toBeEmptyDOMElement();
    b.unmount();
    online = false;
    const c = show(<TodayFive />, five());
    expect(c.container).toBeEmptyDOMElement();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('says why the questions can’t open, and lets them try again', async () => {
    show(<TodayFive />, five());
    const start = await screen.findByRole('button', { name: 'Answer all five' });
    request.mockRejectedValue(new Error('You’re in a battle with some of these questions. Finish it first.'));
    fireEvent.click(start);
    await waitFor(() => expect(start).toBeEnabled());
    expect(toast.error).toHaveBeenCalledWith('You’re in a battle with some of these questions. Finish it first.');
  });
});

describe('the message', () => {
  it('invites before, and after shows squares that give no answer away', () => {
    expect(fiveText(five())).toBe(`Today’s five on REE.ai (Dec 28): the same 5 questions for everyone, any time today.\n${LINK}`);
    expect(fiveText(five({ marks: [true, true, false, true, true], done: 6, average: 3.2 }))).toBe(`REE.ai, today’s five (Dec 28): 4 of 5\n■■□■■\nClass average: 3.2\nSame 5 questions, any time today:\n${LINK}`);
    expect(fiveText(five({ marks: [true, true, true, true, true], done: 1 }))).not.toContain('average');
  });
});

describe('its page', () => {
  it('has the card and how it works', async () => {
    show(<DailyFive />, five());
    expect(await screen.findByText('Be the first to finish today.')).toBeInTheDocument();
    expect(screen.getByText(/A new set opens at midnight/)).toBeInTheDocument();
  });

  it('says so when it can’t load, or there is none', async () => {
    request.mockRejectedValueOnce(new Error('down'));
    const { unmount } = render(<MemoryRouter><DailyFive /></MemoryRouter>);
    expect(await screen.findByText('Couldn’t load today’s five')).toBeInTheDocument();
    unmount();
    show(<DailyFive />, null);
    expect(await screen.findByText('No set today')).toBeInTheDocument();
  });
});
