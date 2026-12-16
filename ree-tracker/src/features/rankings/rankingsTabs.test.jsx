import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const api = { fetchOverall: vi.fn(), fetchWeek: vi.fn(), fetchExamPicker: vi.fn(), fetchExamRanking: vi.fn() };
vi.mock('./rankingsApi', () => ({
  fetchOverall: (...a) => api.fetchOverall(...a),
  fetchWeek: (...a) => api.fetchWeek(...a),
  fetchExamPicker: (...a) => api.fetchExamPicker(...a),
  fetchExamRanking: (...a) => api.fetchExamRanking(...a),
}));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me' } }) }));

const { default: OverallTab } = await import('./OverallTab');
const { default: WeekTab } = await import('./WeekTab');
const { default: ExamsTab } = await import('./ExamsTab');
const { default: StandingCard } = await import('./StandingCard');
const { default: HowRankingsWork } = await import('./HowRankingsWork');
const { RankRow } = await import('./RankRow');
const { default: useOwnRowPin } = await import('./useOwnRowPin');

const subj = { Mathematics: 70, ESAS: 66, EE: 61 };
const item = (rank, uid, over = {}) => ({ rank, uid, displayName: `Name ${uid}`, score: 90 - rank, subjects: subj, change: null, presence: null, ...over });
const overallReply = (over = {}) => ({
  items: [item(1, 'a', { change: 2 }), item(2, 'b', { change: -1 }), item(3, 'me'), item(4, 'd', { subjects: { Mathematics: 'few', ESAS: 60, EE: 50 } })],
  nextCursor: null, me: { rank: 3, of: 23, topPercent: 30, gapToNext: 3, change: 2, score: 58, provisional: false, needed: 0 },
  provisional: [], presence: { online: 1, today: 2 }, ...over,
});
const ui = (el) => render(<MemoryRouter>{el}</MemoryRouter>);

beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); });

describe('OverallTab', () => {
  it('shows rank, name, score and subject line', async () => {
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab />);
    const row = (await screen.findByText('Name a')).closest('li');
    expect(row).toHaveTextContent('1');
    expect(row).toHaveTextContent('89');
    expect(row).toHaveTextContent('EE 61 · ESAS 66 · Math 70');
  });

  it('top three get medal colours', async () => {
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab />);
    await screen.findByText('Name a');
    const medals = document.querySelectorAll('[data-medal]');
    expect([...medals].map((m) => m.dataset.medal)).toEqual(['1', '2', '3']);
    expect(medals[0].style.color).toContain('--rank-gold');
    expect(medals[2].style.color).toContain('--rank-bronze');
  });

  it('change arrows read up/down since last week', async () => {
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab />);
    const a = (await screen.findByText('Name a')).closest('li');
    expect(within(a).getByText('up 2 since last week')).toBeInTheDocument();
    expect(screen.getByText('down 1 since last week')).toBeInTheDocument();
  });

  it('a thin subject reads few answers', async () => {
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab />);
    expect(await screen.findByText(/Math: few answers/)).toBeInTheDocument();
  });

  it('the detail line wraps on a phone instead of cutting off the last subject', async () => {
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab />);
    const line = await screen.findByText(/Math: few answers/);
    expect(line).toHaveAttribute('data-detail');
    expect(line).not.toHaveClass('truncate');
    expect(line).toHaveClass('break-words');
  });

  it('rows show the streak, grey with a legend when not yet extended today', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [
      item(1, 'a', { streak: 12, studiedToday: true }),
      item(2, 'b', { streak: 5, studiedToday: false }),
      item(3, 'c', { streak: 0, studiedToday: false }),
      item(4, 'd', { streak: 3 }),
    ] }));
    ui(<OverallTab />);
    const a = (await screen.findByText('Name a')).closest('li');
    const hot = within(a).getByText(/12-day streak/);
    expect(hot.style.color).toContain('--color-reeAmber-text');
    const b = screen.getByText('Name b').closest('li');
    const resting = within(b).getByText(/5-day streak/);
    expect(resting).toHaveClass('text-muted');
    expect(within(b).getByText(', no answers yet today')).toHaveClass('sr-only');
    expect(screen.getByText(/A grey flame means no answers yet today/)).toBeInTheDocument();
    // No streak, no line; no word from the server is not a no.
    expect(screen.getByText('Name c').closest('li').querySelector('[data-streak]')).toBeNull();
    expect(within(screen.getByText('Name d').closest('li')).getByText(/3-day streak/)).not.toHaveClass('text-muted');
  });

  it('no grey flame, no legend', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [item(1, 'a', { streak: 4, studiedToday: true })] }));
    ui(<OverallTab />);
    await screen.findByText('Name a');
    expect(screen.queryByText(/A grey flame/)).toBeNull();
  });

  it('a Details button per row shows active days, answered and accuracy', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [item(1, 'a', { activeDays: 14, answered: 820, accuracy: 71 })] }));
    ui(<OverallTab />);
    const row = (await screen.findByText('Name a')).closest('li');
    const btn = within(row).getByRole('button', { name: 'Details for Name a' });
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    expect(btn).toHaveClass('min-h-11', 'min-w-11');
    expect(within(row).getByText('Active days 14 · Answered 820 · Accuracy 71%')).not.toBeVisible();
    await userEvent.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(within(row).getByText('Active days 14 · Answered 820 · Accuracy 71%')).toBeVisible();
    expect(document.getElementById(btn.getAttribute('aria-controls'))).toHaveTextContent('Answered 820');
    expect(row.tagName).toBe('LI');
  });

  it('offline, it says so and offers Retry', async () => {
    api.fetchOverall.mockRejectedValueOnce(new Error('[OFFLINE]')).mockResolvedValueOnce(overallReply());
    ui(<OverallTab />);
    expect(await screen.findByText("You're offline. Reconnect to see the rankings.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Name a')).toBeInTheDocument();
  });

  it('Show more loads the next page with the cursor', async () => {
    api.fetchOverall.mockResolvedValueOnce(overallReply({ nextCursor: 'c1' }))
      .mockResolvedValueOnce({ items: [item(5, 'e')], nextCursor: null, presence: { online: 1, today: 2 } });
    ui(<OverallTab />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Name e')).toBeInTheDocument();
    expect(api.fetchOverall).toHaveBeenLastCalledWith('c1');
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('a stale page offers Refresh', async () => {
    api.fetchOverall.mockResolvedValueOnce(overallReply({ nextCursor: 'c1' }))
      .mockResolvedValueOnce({ stale: true, items: [], me: null, nextCursor: null })
      .mockResolvedValueOnce(overallReply());
    ui(<OverallTab />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Rankings updated')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Name a')).toBeInTheDocument();
    expect(screen.queryByText('Rankings updated')).toBeNull();
    expect(api.fetchOverall).toHaveBeenLastCalledWith(null);
  });

  it('a stale first reply without provisional or presence keys is tolerated', async () => {
    api.fetchOverall.mockResolvedValue({ stale: true, items: [], me: null, nextCursor: null });
    ui(<OverallTab onPresence={vi.fn()} />);
    expect(await screen.findByText('Rankings updated')).toBeInTheDocument();
  });

  it('provisional learners are listed with what they need', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ provisional: [{ uid: 'p', displayName: 'Pat', items: 64, needed: 36, presence: null }] }));
    ui(<OverallTab />);
    expect(await screen.findByText('Provisional (not ranked yet)')).toBeInTheDocument();
    const pat = screen.getByText('Pat').closest('li');
    expect(pat).toHaveTextContent('64 of 100 questions');
  });

  it('your own row is highlighted', async () => {
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab />);
    await screen.findByText('Name a');
    expect(screen.getByText('Name me').closest('li')).toHaveAttribute('data-me', 'true');
    expect(screen.getByText('Name a').closest('li')).not.toHaveAttribute('data-me');
  });

  it('reports presence and shows a Retry on error', async () => {
    const onPresence = vi.fn();
    api.fetchOverall.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(overallReply());
    ui(<OverallTab onPresence={onPresence} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Name a')).toBeInTheDocument();
    expect(onPresence).toHaveBeenCalledWith({ online: 1, today: 2 });
  });

  it('the standing card shows the Overall standing', async () => {
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab />);
    expect(await screen.findByText('#3 of 23 · Top 30%')).toBeInTheDocument();
    expect(screen.getByText('Score 58 · 3 behind #2')).toBeInTheDocument();
  });
});

describe('WeekTab', () => {
  it('shows answers, accuracy and days', async () => {
    api.fetchWeek.mockResolvedValue({
      items: [{ rank: 1, uid: 'a', displayName: 'Ann', answers: 120, accuracy: 82, days: 4, presence: null }],
      me: { rank: 3, of: 15, answers: 120, gapToNext: 2 }, presence: { online: 0, today: 1 },
    });
    ui(<WeekTab />);
    const row = (await screen.findByText('Ann')).closest('li');
    expect(row).toHaveTextContent('120 answers');
    expect(row).toHaveTextContent('82% right · 4 days');
    expect(row.textContent).not.toMatch(/[▲▼]/);
    expect(screen.getByText('#3 of 15 this week · 120 answers')).toBeInTheDocument();
  });

  it('one answer reads singular, and offline says so', async () => {
    api.fetchWeek.mockResolvedValueOnce({ items: [{ rank: 1, uid: 'a', displayName: 'Ann', answers: 1, accuracy: 100, days: 1, presence: null }], me: null });
    const { unmount } = ui(<WeekTab />);
    const one = (await screen.findByText('Ann')).closest('li');
    expect(one).toHaveTextContent(/1 answer$/);
    unmount();
    api.fetchWeek.mockRejectedValueOnce(new Error('[OFFLINE]'));
    ui(<WeekTab />);
    expect(await screen.findByText("You're offline. Reconnect to see the rankings.")).toBeInTheDocument();
  });

  it('says so when you have no answers this week', async () => {
    api.fetchWeek.mockResolvedValue({ items: [], me: { rank: null, of: 15, answers: 0, gapToNext: null } });
    ui(<WeekTab />);
    expect(await screen.findAllByText('No answers yet this week')).not.toHaveLength(0);
  });
});

const picker = { items: [
  { id: 'h', title: 'Hidden - Test (EE) CG2026A', sectionName: 'S', takers: 5, visible: false, closed: false },
  { id: 'v1', title: 'Algebra - Test (MATH) CG2026A', sectionName: 'S', takers: 9, visible: true, closed: false },
  { id: 'v2', title: 'Older - Test (MATH) CG2026B', sectionName: 'S', takers: 4, visible: true, closed: false },
] };

describe('ExamsTab', () => {
  it('picker defaults to the newest visible set', async () => {
    api.fetchExamPicker.mockResolvedValue(picker);
    api.fetchExamRanking.mockResolvedValue({ exam: { id: 'v1', title: 'x' }, stats: { takers: 1, average: 1, median: 1, top: 1 }, items: [], me: null });
    ui(<ExamsTab />);
    const select = await screen.findByRole('combobox');
    expect(select).toHaveValue('v1');
    expect(api.fetchExamRanking).toHaveBeenCalledWith('v1');
    // A short suffix, so the label isn't cut off at 375 px.
    expect(within(select).getByRole('option', { name: /Hidden.* · not taken yet$/ })).toBeInTheDocument();
  });

  it('a hidden set says Sit it to see the ranking and shows no names', async () => {
    api.fetchExamPicker.mockResolvedValue(picker);
    api.fetchExamRanking.mockImplementation(async (id) => (id === 'h' ? { hidden: true } : { exam: {}, stats: null, items: [{ rank: 1, uid: 'z', displayName: 'Zed', score: 90, timeSecs: 60, presence: null }], me: null }));
    ui(<ExamsTab />);
    await screen.findByText('Zed');
    await userEvent.selectOptions(screen.getByRole('combobox'), 'h');
    expect(await screen.findByText('Sit it to see the ranking.')).toBeInTheDocument();
    expect(screen.getByText('Your first timed try counts.')).toBeInTheDocument();
    expect(screen.queryByText('Zed')).toBeNull();
  });

  it('exam rows show score and time, the header line the stats, the card your standing', async () => {
    api.fetchExamPicker.mockResolvedValue(picker);
    api.fetchExamRanking.mockResolvedValue({
      exam: { id: 'v1', title: 'x' }, stats: { takers: 12, average: 64, median: 66, top: 92 },
      items: [{ rank: 1, uid: 'z', displayName: 'Zed', score: 78, timeSecs: 4320, presence: null }],
      me: { rank: 4, of: 12, score: 78, timeSecs: 4320 },
    });
    ui(<ExamsTab />);
    const row = (await screen.findByText('Zed')).closest('li');
    expect(row).toHaveTextContent('78%');
    expect(row).toHaveTextContent('1 h 12 min');
    expect(screen.getByText('12 took it · average 64% · median 66% · top 92%')).toBeInTheDocument();
    expect(screen.getByText('#4 of 12 · 78%')).toBeInTheDocument();
  });

  it('an unknown time reads as a dash', async () => {
    api.fetchExamPicker.mockResolvedValue(picker);
    api.fetchExamRanking.mockResolvedValue({
      exam: { id: 'v1', title: 'x' }, stats: null, me: null,
      items: [{ rank: 1, uid: 'z', displayName: 'Zed', score: 78, timeSecs: null, presence: null }, { rank: 2, uid: 'y', displayName: 'Yan', score: 70, timeSecs: 0, presence: null }],
    });
    ui(<ExamsTab />);
    expect((await screen.findByText('Zed')).closest('li')).toHaveTextContent('Zed—');
    expect(screen.getByText('Yan').closest('li')).toHaveTextContent('Yan—');
  });
});

describe('StandingCard', () => {
  it('follows the tab', () => {
    const { rerender } = render(<StandingCard tab="week" standing={{ rank: 3, of: 15, answers: 120 }} />);
    expect(screen.getByText('#3 of 15 this week · 120 answers')).toBeInTheDocument();
    rerender(<StandingCard tab="exams" standing={{ rank: 4, of: 12, score: 78 }} />);
    expect(screen.getByText('#4 of 12 · 78%')).toBeInTheDocument();
    rerender(<StandingCard tab="overall" standing={{ rank: null, provisional: true, needed: 36, score: 40 }} />);
    expect(screen.getByText('Not ranked yet · 64 of 100 questions')).toBeInTheDocument();
    expect(screen.getByText('Answer 36 more to get a rank')).toBeInTheDocument();
    rerender(<StandingCard tab="overall" standing={{ rank: null, provisional: true, needed: 0 }} />);
    expect(screen.getByText('Answer a question to rejoin the rankings')).toBeInTheDocument();
    rerender(<StandingCard tab="overall" standing={null} />);
    expect(screen.queryByText('Your standing')).toBeNull();
  });

  it('shows the Overall change line', () => {
    render(<StandingCard tab="overall" standing={{ rank: 7, of: 23, topPercent: 30, gapToNext: 3, change: 2, score: 58 }} />);
    expect(screen.getByText('up 2 since last week')).toBeInTheDocument();
  });
});

describe('RankRow', () => {
  it('the online dot has screen-reader text', () => {
    render(<ul><RankRow rank={5} name="Ann" main="50" presence="online" /><RankRow rank={6} name="Bo" main="40" presence="today" /><RankRow rank={7} name="Cy" main="30" presence={null} /></ul>);
    expect(screen.getByText('online')).toHaveClass('sr-only');
    expect(screen.getByText('active today')).toHaveClass('sr-only');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
});

describe('useOwnRowPin', () => {
  let fire;
  beforeEach(() => {
    globalThis.IntersectionObserver = class {
      constructor(cb) { fire = cb; }
      observe() {}
      disconnect() {}
    };
  });

  function Probe() {
    const [ref, pinned] = useOwnRowPin();
    return <div ref={ref} data-testid="own" data-pinned={pinned ? 'yes' : 'no'} />;
  }

  it('pins only while your row is below the screen, not after scrolling past it', () => {
    render(<Probe />);
    const own = screen.getByTestId('own');
    act(() => fire([{ isIntersecting: false, boundingClientRect: { top: 900, bottom: 950 } }]));
    expect(own).toHaveAttribute('data-pinned', 'yes');
    act(() => fire([{ isIntersecting: true, boundingClientRect: { top: 300, bottom: 350 } }]));
    expect(own).toHaveAttribute('data-pinned', 'no');
    act(() => fire([{ isIntersecting: false, boundingClientRect: { top: -200, bottom: -150 } }]));
    expect(own).toHaveAttribute('data-pinned', 'no');
  });
});

describe('HowRankingsWork', () => {
  it('opens and closes', async () => {
    render(<HowRankingsWork />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'How rankings work' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('EE 45%, ESAS 30%, Math 25%');
    expect(screen.getByRole('dialog')).toHaveTextContent('Each subject score on a row is that careful estimate too');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
