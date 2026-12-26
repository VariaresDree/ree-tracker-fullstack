import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { startingBanner } from '@ree/shared/rewards';

const api = { fetchOverall: vi.fn(), fetchPeriod: vi.fn() };
vi.mock('./rankingsApi', () => ({ fetchOverall: (...a) => api.fetchOverall(...a), fetchPeriod: (...a) => api.fetchPeriod(...a) }));
const apiRequest = vi.fn();
vi.mock('../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a) }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me' } }) }));

const { default: OverallTab } = await import('./OverallTab');
const { default: PeriodTab } = await import('./PeriodTab');
const { default: StandingCard } = await import('./StandingCard');
const { RankRow } = await import('./RankRow');
const { default: useOwnRowPin } = await import('./useOwnRowPin');

const subj = { Mathematics: 70, ESAS: 66, EE: 61 };
const item = (rank, uid, over = {}) => ({ rank, uid, displayName: `Name ${uid}`, score: 90 - rank, subjects: subj, change: null, presence: null, ...over });
const overallReply = (over = {}) => ({
  items: [item(1, 'a', { change: 2 }), item(2, 'b', { change: -1 }), item(3, 'c'), item(4, 'me', { subjects: { Mathematics: 'few', ESAS: 60, EE: 50 } }), item(5, 'd')],
  nextCursor: null, me: { rank: 4, of: 23, topPercent: 30, gapToNext: 3, change: 2, score: 58, provisional: false, needed: 0 },
  provisional: [], presence: { online: 1, today: 2 }, ...over,
});
const ui = (el) => render(<MemoryRouter>{el}</MemoryRouter>);
const li = (name) => screen.getByText(name).closest('li');

beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); apiRequest.mockReset(); apiRequest.mockResolvedValue({ avatar: null, bio: null, school: null, examMonth: null, rank: null }); });

describe('OverallTab', () => {
  it('puts the top three on the podium, read in order, and the rest in rows from 4', async () => {
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab />);
    const podium = await screen.findByRole('list', { name: 'Top three' });
    expect(within(podium).getAllByRole('listitem').map((l) => l.dataset.podium)).toEqual(['1', '2', '3']);
    expect(within(podium).getByText('Name a').closest('li')).toHaveTextContent('89');
    const rest = screen.getByRole('list', { name: '4th place and below' });
    expect(rest).toHaveAttribute('start', '4');
    expect(within(rest).getAllByRole('listitem').map((l) => l.textContent)).toEqual([expect.stringMatching(/^4.*Name me.*86/), expect.stringMatching(/^5.*Name d.*85/)]);
  });

  it('works with fewer than three ranked', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [item(1, 'a')] }));
    ui(<OverallTab />);
    expect(within(await screen.findByRole('list', { name: 'Top three' })).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByRole('list', { name: '4th place and below' })).toBeNull();
  });

  it('change arrows read up or down since last week', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ me: null }));
    ui(<OverallTab />);
    await screen.findByText('Name a');
    expect(within(li('Name a')).getByText('up 2 since last week')).toBeInTheDocument();
    expect(within(li('Name b')).getByText('down 1 since last week')).toBeInTheDocument();
  });

  it('a tap on a podium place or a row opens that learner’s numbers', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [item(1, 'a', { streak: 12, activeDays: 14, answered: 1820, accuracy: 71 }), item(2, 'b'), item(3, 'c'), item(4, 'me', { subjects: { Mathematics: 'few', ESAS: 60, EE: 50 } })] }));
    ui(<OverallTab />);
    await screen.findByText('Name a');
    await userEvent.click(within(li('Name a')).getByRole('button'));
    let sheet = screen.getByRole('dialog', { name: 'Name a' });
    expect(sheet).toHaveTextContent('#1 · 89 score');
    expect(sheet).toHaveTextContent('EE61');
    for (const t of ['Streak12 days', 'Active days14', 'Answers1,820', 'Accuracy71%']) expect(sheet).toHaveTextContent(t);
    await userEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    await userEvent.click(within(li('Name me')).getByRole('button'));
    sheet = screen.getByRole('dialog', { name: 'Name me (you)' });
    expect(sheet).toHaveTextContent('MathToo few answers yet');
    expect(sheet).toHaveTextContent('StreakNone now');
  });

  it('rows show the streak, grey with a legend when not yet extended today', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [
      item(4, 'a', { streak: 12, studiedToday: true }),
      item(5, 'b', { streak: 5, studiedToday: false }),
      item(6, 'c', { streak: 0, studiedToday: false }),
      item(7, 'd', { streak: 3 }),
    ] }));
    ui(<OverallTab />);
    await screen.findByText('Name a');
    expect(within(li('Name a')).getByText(/12-day streak/).style.color).toContain('--color-reeAmber-text');
    expect(within(li('Name b')).getByText(/5-day streak/)).toHaveClass('text-muted2');
    expect(within(li('Name b')).getByText(', no answers yet today')).toHaveClass('sr-only');
    expect(screen.getByText(/A grey flame means no answers yet today/)).toBeInTheDocument();
    // No streak, no line; no word from the server is not a no.
    expect(li('Name c').querySelector('[data-streak]')).toBeNull();
    expect(within(li('Name d')).getByText(/3-day streak/)).not.toHaveClass('text-muted2');
  });

  it('no grey flame, no legend', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [item(1, 'a', { streak: 4, studiedToday: true })] }));
    ui(<OverallTab />);
    await screen.findByText('Name a');
    expect(screen.queryByText(/A grey flame/)).toBeNull();
  });

  it('offline, it says so and offers Retry', async () => {
    api.fetchOverall.mockRejectedValueOnce(new Error('[OFFLINE]')).mockResolvedValueOnce(overallReply());
    ui(<OverallTab />);
    expect(await screen.findByText("You're offline. Reconnect to see the leaderboard.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Name a')).toBeInTheDocument();
  });

  it('Show more loads the next page with the cursor', async () => {
    api.fetchOverall.mockResolvedValueOnce(overallReply({ nextCursor: 'c1' }))
      .mockResolvedValueOnce({ items: [item(6, 'e')], nextCursor: null, presence: { online: 1, today: 2 } });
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
    expect(await screen.findByText('Leaderboard updated')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Name a')).toBeInTheDocument();
    expect(screen.queryByText('Leaderboard updated')).toBeNull();
    expect(api.fetchOverall).toHaveBeenLastCalledWith(null);
  });

  it('a stale first reply without provisional or presence keys is tolerated', async () => {
    api.fetchOverall.mockResolvedValue({ stale: true, items: [], me: null, nextCursor: null });
    ui(<OverallTab onPresence={vi.fn()} />);
    expect(await screen.findByText('Leaderboard updated')).toBeInTheDocument();
  });

  it('learners with no place yet are listed with how far they are, and open their card', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ provisional: [{ uid: 'p', displayName: 'Pat', items: 64, needed: 36, presence: null }] }));
    ui(<OverallTab />);
    expect(await screen.findByRole('heading', { name: 'Not ranked yet' })).toBeInTheDocument();
    expect(li('Pat')).toHaveTextContent('64 of 100');
    apiRequest.mockResolvedValue({ avatar: null, bio: 'New here', school: null, examMonth: null, rank: null });
    await userEvent.click(within(li('Pat')).getByRole('button'));
    const card = within(screen.getByRole('dialog', { name: 'Pat' }));
    expect(await card.findByText('New here')).toBeInTheDocument();
    expect(card.getByText('No overall place yet')).toBeInTheDocument();
  });

  it('shows pictures and what they wear on the podium, in the rows, and in the card a tap opens', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [item(1, 'a', { avatar: 'pic:owl', banner: 'waves' }), item(4, 'd', { avatar: 'pic:cat', frame: 'laurel-2', banner: 'terraces', title: 'mender', badges: [{ id: 'ee', level: 2 }, { id: 'esas', level: 1 }, { id: 'placed', level: 1 }, { id: 'road', level: 2 }] }), item(5, 'old', { badge: { id: 'ee', level: 1 } })] }));
    ui(<OverallTab />);
    await screen.findByText('Name a');
    const drawn = (name) => [...li(name).querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(drawn('Name a')).toEqual(['/rewards/banners/waves.svg', '/avatars/owl.svg']);
    expect(drawn('Name d')).toEqual(['/avatars/cat.svg', '/rewards/frames/laurel-2.svg', '/rewards/banners/terraces.svg', '/rewards/medals/ee-2.svg', '/rewards/medals/esas-1.svg', '/rewards/medals/placed-1.svg']); // three at most in a row
    expect(li('Name d')).toHaveTextContent('Mender of mistakes');
    // A server from before 2026-12-25 sends one badge; someone who never picked a banner has a starting one.
    expect(drawn('Name old')).toEqual([`/rewards/banners/${startingBanner('old')}.svg`, '/rewards/medals/ee-1.svg']);
    apiRequest.mockResolvedValue({ avatar: 'pic:cat', bio: 'Hi all', school: null, examMonth: null, rank: 4 });
    await userEvent.click(within(li('Name d')).getByRole('button'));
    const card = within(screen.getByRole('dialog', { name: 'Name d' }));
    expect(await card.findByText('Hi all')).toBeInTheDocument();
    expect(card.getByText('#4')).toBeInTheDocument(); // the list's own figures stay
  });

  it('your own place is marked, on the podium or in a row', async () => {
    api.fetchOverall.mockResolvedValueOnce(overallReply()).mockResolvedValueOnce(overallReply({ items: [item(1, 'me')] }));
    const { unmount } = ui(<OverallTab />);
    await screen.findByText('Name a');
    expect(li('Name me')).toHaveAttribute('data-me', 'true');
    expect(li('Name a')).not.toHaveAttribute('data-me');
    unmount();
    ui(<OverallTab />);
    await screen.findByText('Name me');
    expect(li('Name me')).toHaveAttribute('data-podium', '1');
    expect(within(li('Name me')).getByText('You')).toBeInTheDocument();
  });

  it('your standing wears your banner, even when your row isn’t on the page', async () => {
    api.fetchOverall.mockResolvedValue(overallReply({ items: [item(1, 'a')], me: { ...overallReply().me, banner: 'breakwater', frame: 'parol-1' } }));
    const { container } = ui(<OverallTab />);
    await screen.findByText('Name a');
    const drawn = [...container.querySelector('[aria-label="Your standing"]').querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(drawn).toEqual(['/rewards/frames/parol-1.svg', '/rewards/banners/breakwater.svg']);
  });

  it('reports presence and shows your standing', async () => {
    const onPresence = vi.fn();
    api.fetchOverall.mockResolvedValue(overallReply());
    ui(<OverallTab onPresence={onPresence} />);
    expect(await screen.findByText('#4 of 23 · Top 30%')).toBeInTheDocument();
    expect(screen.getByText('Score 58 · 3 behind #3')).toBeInTheDocument();
    expect(onPresence).toHaveBeenCalledWith({ online: 1, today: 2 });
  });
});

describe('PeriodTab', () => {
  const ann = { rank: 1, uid: 'a', displayName: 'Ann', right: 98, answers: 120, accuracy: 82, days: 4, presence: null };

  it('ranks by questions got right, with the rest in the sheet', async () => {
    api.fetchPeriod.mockResolvedValue({ items: [ann, { ...ann, rank: 4, uid: 'b', displayName: 'Bo', right: 40, days: 1 }], me: { rank: 5, of: 15, right: 38, answers: 60, gapToNext: 2 }, presence: { online: 0, today: 1 } });
    ui(<PeriodTab period="week" />);
    expect((await screen.findByText('Ann')).closest('li')).toHaveTextContent('98right');
    expect(li('Bo')).toHaveTextContent('82% accuracy · 1 day');
    expect(screen.getByText('#5 of 15 this week')).toBeInTheDocument();
    expect(screen.getByText('38 questions right · 2 behind #4')).toBeInTheDocument();
    await userEvent.click(within(li('Ann')).getByRole('button'));
    const sheet = screen.getByRole('dialog', { name: 'Ann' });
    for (const t of ['Questions right98', 'Answers120', 'Accuracy82%', 'Days studied4']) expect(sheet).toHaveTextContent(t);
  });

  it('an empty day invites you to take first place', async () => {
    api.fetchPeriod.mockResolvedValue({ items: [], me: { rank: null, of: 0, right: 0, answers: 0, gapToNext: null } });
    ui(<PeriodTab period="today" />);
    expect(await screen.findByText('No one is on today’s list yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Practise now' })).toBeInTheDocument();
  });

  it('offline says so', async () => {
    api.fetchPeriod.mockRejectedValueOnce(new Error('[OFFLINE]'));
    ui(<PeriodTab period="week" />);
    expect(await screen.findByText("You're offline. Reconnect to see the leaderboard.")).toBeInTheDocument();
  });
});

describe('StandingCard', () => {
  it('follows the tab', () => {
    const { rerender } = render(<StandingCard tab="today" standing={{ rank: 1, of: 6, right: 1, gapToNext: null }} />);
    expect(screen.getByText('#1 of 6 today')).toBeInTheDocument();
    expect(screen.getByText('1 question right')).toBeInTheDocument();
    rerender(<StandingCard tab="week" standing={{ rank: null, of: 15, right: 0, gapToNext: null }} />);
    expect(screen.getByText('Not on the list this week yet')).toBeInTheDocument();
    rerender(<StandingCard tab="overall" standing={{ rank: null, provisional: true, needed: 36, score: 40 }} />);
    expect(screen.getByText('Not ranked yet · 64 of 100 questions')).toBeInTheDocument();
    expect(screen.getByText('Answer 36 more to get a rank')).toBeInTheDocument();
    rerender(<StandingCard tab="overall" standing={{ rank: null, provisional: true, needed: 0 }} />);
    expect(screen.getByText('Answer a question to rejoin the leaderboard')).toBeInTheDocument();
    rerender(<StandingCard tab="overall" standing={null} />);
    expect(screen.queryByText('Your standing')).toBeNull();
  });

  it('shows the Overall change line', () => {
    render(<StandingCard tab="overall" standing={{ rank: 7, of: 23, topPercent: 30, gapToNext: 3, change: 2, score: 58 }} />);
    expect(screen.getByText('up 2 since last week')).toBeInTheDocument();
  });
});

describe('Today\u2019s list', () => {
  it('leaves out "Active today", since everyone on it is, and keeps "Online"', async () => {
    const row = { rank: 4, uid: 'a', displayName: 'Ann', right: 9, answers: 12, accuracy: 75, days: 1, presence: 'today' };
    api.fetchPeriod.mockResolvedValue({ items: [row, { ...row, rank: 5, uid: 'b', displayName: 'Bo', presence: 'online' }], me: null, presence: { online: 1, today: 2 } });
    ui(<PeriodTab period="today" onPresence={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /Bo.*Online/ })).toBeInTheDocument();
    expect(screen.queryByText('Active today')).toBeNull();
  });
});

describe('RankRow', () => {
  it('says who is online in words, before the row\u2019s details', () => {
    render(<ul><RankRow rank={5} name="Ann" main="50" presence="online" detail="82% accuracy" /><RankRow rank={6} name="Bo" main="40" presence="today" /><RankRow rank={7} name="Cy" main="30" presence={null} /></ul>);
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Online, 82% accuracy');
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Active today');
    expect(screen.getAllByRole('listitem')[2]).not.toHaveTextContent(/online|active/i);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  // The words come before the banner in the row, so they can't run onto it.
  it('writes nothing on the banner, and shows the keyboard which row it is on', () => {
    render(<ul><RankRow uid="u" rank={4} name="Ann" main="50" banner="waves" title="mender" detail="82% accuracy" onOpen={vi.fn()} /></ul>);
    const banner = document.querySelector('img[src="/rewards/banners/waves.svg"]').parentElement;
    expect(screen.getByText('Mender of mistakes').compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(banner.className).not.toMatch(/absolute/);
    expect(screen.getByRole('listitem').className).toMatch(/has-focus-visible:outline-2/);
  });

  it('the pinned copy of your row is hidden from screen readers and holds no button', () => {
    const { container } = render(<ul><RankRow uid="me" rank={9} name="Me" main="30" me pinned onOpen={vi.fn()} /></ul>);
    expect(container.querySelector('li')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('button')).toBeNull();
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
