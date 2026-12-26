import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';

const apiRequest = vi.fn(); const updateUserProfile = vi.fn();
vi.mock('../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a), updateUserProfile: (...a) => updateUserProfile(...a) }));
const keepSynced = vi.fn();
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
vi.mock('../../hooks/useSyncedUserData', () => ({ keepSynced: (...a) => keepSynced(...a) }));
vi.mock('../people/usePicture', () => ({ said: (_e, what) => `Couldn’t save your ${what}. Try again.` }));
const toast = Object.assign(vi.fn(), { error: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));
const { default: NewBadgeCard } = await import('./NewBadgeCard');
const { unlocks } = await import('../people/pieces');

const badge = (id, name, level, over = {}) => ({ id, name, about: `About ${name}`, level, isNew: true, ...over });
const answer = (badges) => apiRequest.mockImplementation(async (_url, method) => (method === 'POST' ? null : { badges }));
const show = () => render(<MemoryRouter><NewBadgeCard /></MemoryRouter>);
const seen = () => apiRequest.mock.calls.filter(([url]) => url === '/api/user/badges/seen').length;
beforeEach(() => { apiRequest.mockReset(); updateUserProfile.mockReset(); toast.error.mockReset(); });

describe('a new badge after a session', () => {
  it('says what it is and what it brings, and wears it in one tap', async () => {
    answer([badge('esas', 'ESAS', 1), badge('ee', 'EE', 2, { isNew: false })]);
    updateUserProfile.mockResolvedValue({});
    const { container } = show();
    const card = within(await screen.findByRole('region', { name: 'New badge' }));
    expect(card.getByText('ESAS, Copper')).toBeInTheDocument();
    expect(card.queryByText(/EE, Silver/)).toBeNull();
    expect(card.getByText('Unlocks the Chemistry frame.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('New badge: ESAS');
    expect(seen()).toBe(1);
    expect(keepSynced.mock.calls.at(-1)[2].badges.some((b) => b.isNew)).toBe(false); // Today won't say it again
    fireEvent.click(card.getByRole('button', { name: 'Use it now' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ frame: 'chemistry' }));
    expect(await card.findByRole('link', { name: /On your profile/ })).toHaveAttribute('href', '/profile');
    expect((await axe(container)).violations).toEqual([]);
  });

  it('a failed wear can be tried again', async () => {
    answer([badge('days-studied', 'Days studied', 1)]);
    updateUserProfile.mockRejectedValue(new Error('x'));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Use it now' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Use it now' })).toBeEnabled();
  });

  it('a picture is never swapped in from here: it would delete their own photo', async () => {
    answer([badge('put-right', 'Put right', 1)]);
    show();
    expect(await screen.findByRole('link', { name: 'Try it on' })).toHaveAttribute('href', '/profile');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('one that brings nothing says what it is for', async () => {
    answer([badge('newer', 'Newer than this app', 1, { single: true })]);
    show();
    expect(await screen.findByText('About Newer than this app.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('many at once are one line, and stay New for Achievements', async () => {
    answer(['ee', 'esas', 'battles', 'comeback'].map((id) => badge(id, id, 1)));
    show();
    expect(await screen.findByRole('link', { name: 'See them' })).toHaveAttribute('href', '/progress?tab=achievements');
    expect(screen.getByRole('heading', { name: '4 new badges' })).toBeInTheDocument();
    expect(keepSynced.mock.calls.at(-1)[2].badges.every((b) => b.isNew)).toBe(true);
    expect(seen()).toBe(0);
  });

  it.each([['nothing new', () => answer([badge('ee', 'EE', 1, { isNew: false })])], ['offline', () => apiRequest.mockRejectedValue(new Error('[OFFLINE]'))]])('%s shows nothing', async (_what, set) => {
    set();
    show();
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    expect(screen.queryByRole('region')).toBeNull();
    expect(seen()).toBe(0);
  });
});

it('a level brings its own piece, a frame first', () => {
  expect(unlocks({ id: 'mathematics', level: 2 })).toEqual({ change: { frame: 'mathematics-2' }, text: 'the Mathematics frame' });
  expect(unlocks({ id: 'days-studied', level: 1 })).toEqual({ change: { banner: 'terraces' }, text: 'the banner Morning on the terraces' });
  expect(unlocks({ id: 'put-right', level: 1 })).toEqual({ change: { avatar: 'art:fluid-mechanics' }, text: 'the picture Navigator' });
  expect(unlocks({ id: 'given-champion', level: 1 })).toEqual({ change: { title: 'night-champion' }, text: 'the title Night champion' });
  expect(unlocks({ id: 'road', level: 4 })).toEqual({ change: { banner: 'jeepney' }, text: 'the banner Last trip home' });
  expect(unlocks({ id: 'days-studied', level: 5 })).toBeNull();
  // Two levels in one go, the higher bringing nothing: the lower is still new.
  expect(unlocks({ id: 'days-studied', level: 5, newLevels: 2 })).toEqual({ change: { title: 'hundred-mornings' }, text: 'the title A hundred mornings' });
});
