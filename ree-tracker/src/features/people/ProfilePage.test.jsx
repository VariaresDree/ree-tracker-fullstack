// Your profile page: try anything on, keep what you've earned.
import { existsSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { ART, BANNERS, FRAMES, startingBanner } from '@ree/shared/rewards';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me', displayName: 'Rey' } }) }));
const lists = {};
const setServer = vi.fn();
const reload = vi.fn();
vi.mock('../../hooks/useSyncedUserData', async () => {
  const { useState } = await import('react');
  return {
    useSyncedUserData: ({ cacheName }) => {
      const [value, setValue] = useState(lists[cacheName].value);
      return { status: lists[cacheName].status, value, reload: () => { reload(cacheName); setValue(lists[cacheName].value); }, trackWrite: (run) => run(), setServer: (next) => { setServer(next); setValue(next); } };
    },
  };
});
const updateUserProfile = vi.fn();
vi.mock('../../services/dbQueries', () => ({ updateUserProfile: (...a) => updateUserProfile(...a), apiRequest: vi.fn() }));
vi.mock('../../services/analyticsSync', () => ({ noteOwnAvatar: vi.fn() }));
const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../store/useStore', async () => {
  const { create } = await import('zustand');
  return { useStore: create((set) => ({ stats: { avatar: 'pic:owl' }, setStats: (stats) => set({ stats }) })) };
});
const { useStore } = await import('../../store/useStore');
const { default: ProfilePage } = await import('./ProfilePage');
await import('./PicturePicker'); // lazy: loaded here, not on a test's clock

const badge = (id, name, count, level, over = {}) => ({ id, name, group: 'skill', about: `About ${name}`, one: 'right answer', levels: [25, 150, 600, 2000], to: '/practice', count, level, earnedAt: null, isNew: false, ...over });
const CARD = { uid: 'me', displayName: 'Rey', avatar: 'pic:owl', bio: 'Hello', school: 'USC', examMonth: '2027-04', rank: 4, frame: null, banner: null, title: null, badges: [] };
const show = () => render(<MemoryRouter><ProfilePage /></MemoryRouter>);
const kind = (name) => fireEvent.click(screen.getByRole('radio', { name }));

beforeEach(() => {
  lists.myProfile = { value: CARD, status: 'ready' };
  lists.badges = { value: { levels: [], records: { run: 6, day: 40, mock: null }, badges: [badge('mathematics', 'Mathematics', 90, 1), badge('ee', 'EE', 18, 0), badge('esas', 'ESAS', 0, 0), badge('days-studied', 'Days studied', 12, 2), badge('days-in-a-row', 'Days in a row', 2, 0, { best: true, one: 'day', levels: [3, 7, 14, 30] }), badge('comeback', 'Comeback', 1, 1, { single: true, levels: [1] }), ...['mock-boards', 'battle-nights', 'topics-mastered', 'put-right', 'balanced-weeks', 'battles', 'answers', 'hard-ones', 'explorer', 'lessons', 'focus', 'battles-won', 'cards', 'triple-point', 'early-bird', 'road'].map((id) => badge(id, id, 0, 0))] }, status: 'ready' };
  setServer.mockReset(); updateUserProfile.mockReset(); toast.error.mockReset(); reload.mockReset();
  useStore.setState({ stats: { avatar: 'pic:owl' } });
});

describe('your profile page', () => {
  it('shows the card others see, and offers frames first', async () => {
    const { container } = show();
    expect(screen.getByRole('heading', { level: 1, name: 'Your profile' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Rey' })).toBeInTheDocument();
    expect(screen.getByText('Reviewee')).toBeInTheDocument();
    expect(screen.getByText('#4 overall')).toBeInTheDocument();
    expect(screen.getByText('Board exam in April 2027')).toBeInTheDocument();
    expect(container.querySelector(`img[src="/rewards/banners/${startingBanner('me')}.svg"]`)).not.toBeNull();
    const frames = screen.getByRole('group', { name: 'Frame' });
    expect(within(frames).getByRole('radio', { name: 'No frame' })).toBeChecked();
    // Yours first, then the six closest: the next level of each, the furthest along first.
    expect(within(frames).getByText('5 of 56 are yours.')).toBeInTheDocument();
    const names = () => within(frames).getAllByRole('radio').map((r) => r.getAttribute('aria-label'));
    expect(names().slice(0, 8)).toEqual(['No frame', 'Sampaguita', 'Brass', 'Chalk line', 'Mathematics, Copper', 'Electricity, Copper. Needs Copper in EE', 'Lantern, Copper. Needs Copper in Days in a row', 'Mathematics, Silver. Needs Silver in Mathematics']);
    expect(names()).toHaveLength(5 + 6);
    expect(names().filter((n) => n.startsWith('Mathematics'))).toHaveLength(2);
    expect(within(frames).getByText('7 more right answers')).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it('shows every one still to earn on request, and keeps the one tried on in sight after', () => {
    show();
    const frames = within(screen.getByRole('group', { name: 'Frame' }));
    fireEvent.click(frames.getByRole('button', { name: 'Show all 51 still to earn' }));
    expect(frames.getAllByRole('radio')).toHaveLength(FRAMES.length + 1);
    const far = 'Mathematics, Superconductor. Needs Superconductor in Mathematics';
    fireEvent.click(frames.getByRole('radio', { name: far }));
    fireEvent.click(frames.getByRole('button', { name: 'Show only the closest' }));
    expect(frames.getAllByRole('radio')).toHaveLength(5 + 6 + 1);
    expect(frames.getByRole('radio', { name: far })).toBeChecked();
  });

  it('saves everything picked in one go', async () => {
    updateUserProfile.mockResolvedValue({ user: {} });
    show();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Mathematics, Copper' }));
    kind('Banner');
    fireEvent.click(screen.getByRole('radio', { name: 'Waves' }));
    kind('Title');
    fireEvent.click(screen.getByRole('radio', { name: 'One of the regulars' }));
    kind('Picture');
    fireEvent.click(screen.getByRole('radio', { name: 'Alchemist' }));
    kind('Badges');
    fireEvent.click(screen.getByRole('checkbox', { name: /Days studied/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ avatar: 'art:chemistry', frame: 'mathematics-1', banner: 'waves', title: 'regular', shownBadges: ['days-studied'] }));
    await waitFor(() => expect(useStore.getState().stats.avatar).toBe('art:chemistry'));
    expect(setServer.mock.calls[0][0](CARD)).toMatchObject({ frame: 'mathematics-1', banner: 'waves', title: 'regular', badges: [{ id: 'days-studied', level: 2 }] });
    // Kept: nothing is waiting, and the keyboard is on the choices.
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Customize' })).toHaveFocus();
    expect(screen.getByText('One of the regulars')).toBeInTheDocument();
  });

  it('going back to what was saved leaves nothing to save', () => {
    lists.myProfile = { value: { ...CARD, banner: 'grid' }, status: 'ready' };
    show();
    kind('Banner');
    fireEvent.click(screen.getByRole('radio', { name: 'Waves' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Grid' }));
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('keeping your own photo in the picker sends nothing', async () => {
    lists.myProfile = { value: { ...CARD, avatar: `photo:${'ab'.repeat(16)}` }, status: 'ready' };
    show();
    kind('Picture');
    fireEvent.click(screen.getByRole('radio', { name: /Young eagle/ }));
    fireEvent.click(screen.getByRole('button', { name: /your own photo/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Use this picture' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(updateUserProfile).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('one the server says isn’t earned says so, and asks for the badges again', async () => {
    updateUserProfile.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }));
    show();
    fireEvent.click(screen.getByRole('radio', { name: 'Mathematics, Copper' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('You haven’t earned that yet.'));
    expect(reload).toHaveBeenCalledWith('badges');
  });

  it('one not earned can be tried on: it says what earns it, and waits', () => {
    const { container } = show();
    fireEvent.click(screen.getByRole('radio', { name: 'Electricity, Copper. Needs Copper in EE' }));
    expect(container.querySelector('img[src="/rewards/frames/electricity-1.svg"]')).not.toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Needs Copper in EE. 7 more right answers.');
    expect(screen.getByRole('link', { name: 'Earn it' })).toHaveAttribute('href', '/practice');
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('radio', { name: 'No frame' })).toBeChecked();
  });

  it('counts to the level asked for, not the next one', () => {
    show();
    kind('Banner');
    fireEvent.click(screen.getByRole('radio', { name: 'The observatory. Needs Silver in Mathematics' }));
    expect(screen.getByText('Needs Silver in Mathematics. 60 more right answers.')).toBeInTheDocument();
  });

  it('five badges at most on display', () => {
    lists.badges.value.badges.push(...['Placed', 'Pass mark', 'Good eye'].map((name) => badge(name.toLowerCase().replace(' ', '-'), name, 1, 1, { single: true, levels: [1] })));
    show();
    kind('Badges');
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((b) => b.getAttribute('aria-label'))).toEqual(['Mathematics, Copper', 'Days studied, Silver', 'Comeback', 'Placed', 'Pass mark', 'Good eye']);
    boxes.slice(0, 5).forEach((b) => fireEvent.click(b));
    expect(boxes.map((b) => b.disabled)).toEqual([false, false, false, false, false, true]);
    fireEvent.click(boxes[0]);
    expect(boxes[5].disabled).toBe(false);
  });

  it('a title sits on the plate its badge earns, and a free one on none', () => {
    show();
    kind('Title');
    fireEvent.click(screen.getByRole('button', { name: /^Show all/ }));
    const plate = (name) => screen.getByRole('radio', { name }).closest('label').querySelector('[data-plate]')?.dataset.plate;
    expect(['Reviewee', 'One of the regulars', 'Absolute zero. Needs Superconductor in ESAS', 'Back again', 'Summiteer. Needs stop 10 on the road'].map(plate)).toEqual([undefined, 'silver', 'superconductor', 'jade', 'road']);
  });

  it('a failed save keeps the picks', async () => {
    updateUserProfile.mockRejectedValue(new Error('[OFFLINE]'));
    show();
    fireEvent.click(screen.getByRole('radio', { name: 'Mathematics, Copper' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Reconnect to change your profile.'));
    expect(screen.getByRole('radio', { name: 'Mathematics, Copper' })).toBeChecked();
    expect(setServer).not.toHaveBeenCalled();
  });

  it('a badge the reviewer took back mid-try leaves the page standing', async () => {
    const all = lists.badges.value;
    lists.badges.value = { ...all, badges: [...all.badges, badge('given-champion', 'Night champion', 1, 1, { single: true, levels: [1] })] };
    show();
    kind('Title');
    fireEvent.click(screen.getByRole('radio', { name: 'Night champion' }));
    lists.badges.value = all;
    updateUserProfile.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Needs a badge your reviewer gives.'));
    expect(screen.getByRole('link', { name: 'Earn it' })).toHaveAttribute('href', '/progress?tab=achievements');
  });

  it('says so when it can’t load', () => {
    lists.badges = { value: null, status: 'error' };
    show();
    expect(screen.getByText('Couldn’t load your profile')).toBeInTheDocument();
  });
});

it('every piece on offer has its picture', () => {
  const files = [...FRAMES.map((x) => `frames/${x.id}`), ...BANNERS.map((x) => `banners/${x.id}`), ...ART.map((x) => `pictures/${x.id}`)];
  expect(files.filter((f) => !existsSync(`public/rewards/${f}.svg`))).toEqual([]);
});
