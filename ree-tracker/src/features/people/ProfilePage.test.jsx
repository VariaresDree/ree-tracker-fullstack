// Your profile page: try anything on, keep what you've earned.
import { existsSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { ART, BANNERS, FRAMES } from '@ree/shared/rewards';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me', displayName: 'Rey' } }) }));
const lists = {};
const setServer = vi.fn();
vi.mock('../../hooks/useSyncedUserData', () => ({ useSyncedUserData: ({ cacheName }) => ({ reload: vi.fn(), setServer, ...lists[cacheName] }) }));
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

const badge = (id, name, count, level, over = {}) => ({ id, name, group: 'skill', about: `About ${name}`, one: 'right answer', levels: [25, 150, 600, 2000], to: '/practice', count, level, earnedAt: null, isNew: false, ...over });
const CARD = { uid: 'me', displayName: 'Rey', avatar: 'pic:owl', bio: 'Hello', school: 'USC', examMonth: null, rank: 4, frame: null, banner: null, title: null, badges: [] };
const show = () => render(<MemoryRouter><ProfilePage /></MemoryRouter>);
const kind = (name) => fireEvent.click(screen.getByRole('radio', { name }));

beforeEach(() => {
  lists.myProfile = { value: CARD, status: 'ready' };
  lists.badges = { value: { levels: [], records: { run: 6, day: 40, mock: null }, badges: [badge('mathematics', 'Mathematics', 90, 1), badge('ee', 'EE', 18, 0), badge('esas', 'ESAS', 0, 0), badge('days-studied', 'Days studied', 12, 2), badge('days-in-a-row', 'Days in a row', 2, 0, { best: true, one: 'day', levels: [3, 7, 14, 30] }), badge('comeback', 'Comeback', 1, 1, { single: true, levels: [1] }), ...['mock-boards', 'battle-nights', 'topics-mastered', 'put-right', 'balanced-weeks', 'battles'].map((id) => badge(id, id, 0, 0))] }, status: 'ready' };
  setServer.mockReset(); updateUserProfile.mockReset(); toast.error.mockReset();
  useStore.setState({ stats: { avatar: 'pic:owl' } });
});

describe('your profile page', () => {
  it('shows the card others see, and offers frames first', async () => {
    const { container } = show();
    expect(screen.getByRole('heading', { level: 1, name: 'Your profile' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Rey' })).toBeInTheDocument();
    expect(screen.getByText('Reviewee')).toBeInTheDocument();
    expect(screen.getByText('#4 overall')).toBeInTheDocument();
    expect(container.querySelector('img[src="/rewards/banners/grid.svg"]')).not.toBeNull();
    const frames = screen.getByRole('group', { name: 'Frame' });
    expect(within(frames).getAllByRole('radio')).toHaveLength(FRAMES.length + 1);
    expect(within(frames).getByRole('radio', { name: 'No frame' })).toBeChecked();
    expect((await axe(container)).violations).toEqual([]);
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
  });

  it('one not earned can be tried on: it says what earns it, and waits', () => {
    const { container } = show();
    fireEvent.click(screen.getByRole('radio', { name: 'Electricity, Copper. Needs Copper in EE' }));
    expect(container.querySelector('img[src="/rewards/frames/electricity-1.svg"]')).not.toBeNull();
    const bar = within(screen.getByRole('status'));
    expect(bar.getByText('Needs Copper in EE. 7 more right answers.')).toBeInTheDocument();
    expect(bar.getByRole('link', { name: 'Earn it' })).toHaveAttribute('href', '/practice');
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

  it('three badges at most on display', () => {
    show();
    kind('Badges');
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((b) => b.getAttribute('aria-label'))).toEqual(['Mathematics, Copper', 'Days studied, Silver', 'Comeback']);
    boxes.forEach((b) => fireEvent.click(b));
    expect(boxes.every((b) => b.checked)).toBe(true);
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
