// Today's card for badges already earned: who sees it, what it offers, and when it goes.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';

const badge = (id, level, isNew = true) => ({ id, name: id, level, isNew, levels: [1, 2, 3, 4], count: level });
let start;
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1', displayName: 'Rey' } }) }));
vi.mock('../../store/useStore', () => ({ useStore: (pick) => pick({ stats: { avatar: 'pic:owl' } }) }));
vi.mock('../../hooks/useSyncedUserData', async () => {
  const { useState } = await import('react');
  return { useSyncedUserData: () => { const [value, setServer] = useState(start); return { value, setServer }; } };
});
const apiRequest = vi.fn(); const updateUserProfile = vi.fn();
vi.mock('../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a), updateUserProfile: (...a) => updateUserProfile(...a) }));
vi.mock('../people/usePicture', () => ({ said: () => 'Couldn’t save your profile. Try again.' }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
const { default: EarnedCard } = await import('./EarnedCard');
const { suggestedLook } = await import('../people/pieces');
const show = () => render(<MemoryRouter><EarnedCard /></MemoryRouter>);
const NONE = { frame: null, banner: null, title: null };

beforeEach(() => {
  start = { wearing: NONE, badges: [badge('road', 1), badge('ee', 2), badge('days-studied', 1), badge('esas', 1, false)] };
  apiRequest.mockReset().mockImplementation(async (_url, method) => (method === 'POST' ? null : start));
  updateUserProfile.mockReset().mockResolvedValue({}); toast.error.mockReset();
});

describe('EarnedCard', () => {
  it('says how many, shows the look, and puts it on in one tap', async () => {
    const { container } = show();
    expect(screen.getByRole('heading', { name: 'You’ve earned 2 badges' })).toBeInTheDocument();
    expect(container.querySelector('img[src="/rewards/frames/electricity-2.svg"]')).not.toBeNull();
    expect((await axe(container)).violations).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Wear this look' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ frame: 'electricity-2', banner: 'storm-towers', title: 'circuit-solver' }));
    expect(await screen.findByText('It’s on your profile, and others see it.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change it' })).toHaveAttribute('href', '/profile');
    expect(container.querySelector('img[src="/rewards/frames/electricity-2.svg"]')).not.toBeNull();
  });

  it('never replaces a pick, even one made on another device since', async () => {
    show();
    apiRequest.mockResolvedValue({ ...start, wearing: { frame: 'brass', banner: 'waves', title: null } });
    fireEvent.click(screen.getByRole('button', { name: 'Wear this look' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ title: 'circuit-solver' }));
  });

  it('closing it says they were seen', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(apiRequest).toHaveBeenCalledWith('/api/user/badges/seen', 'POST');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('a failed save can be tried again', async () => {
    updateUserProfile.mockRejectedValue(new Error('x'));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Wear this look' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Wear this look' })).toBeEnabled();
  });

  it.each([['nothing new', () => { start.badges = [badge('ee', 2, false)]; }], ['only the road', () => { start.badges = [badge('road', 2)]; }], ['not loaded', () => { start = null; }]])('%s: no card', (_what, set) => {
    set(); show();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('an older server offers no look', () => {
    delete start.wearing; show();
    expect(screen.queryByRole('button', { name: 'Wear this look' })).toBeNull();
    expect(screen.getByRole('link', { name: 'See your badges' })).toBeInTheDocument();
  });
});

it('the look is the hardest won of each kind, for empty places only', () => {
  expect(suggestedLook([badge('ee', 3), badge('road', 3), badge('comeback', 1)], NONE)).toEqual({ frame: 'electricity-3', banner: 'spillway', title: 'over-the-bridge' });
  expect(suggestedLook([badge('ee', 3)], { frame: 'chalk', banner: 'grid', title: 'coffee' })).toEqual({});
  expect(suggestedLook([], NONE)).toEqual({});
});
