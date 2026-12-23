// Admin › Learners › Profiles: posted photos and reported profiles.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';

const apiRequest = vi.fn();
vi.mock('../../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
const { default: ProfilesPanel } = await import('./ProfilesPanel');

const PHOTO = `photo:${'a'.repeat(32)}`;
const items = [
  { uid: 'rude', displayName: 'Rude', avatar: null, bio: 'bad words', school: null, postedAt: null, reports: { words: 2, name: 1 }, count: 3 },
  { uid: 'both', displayName: 'Both', avatar: PHOTO, bio: 'also bad', school: null, postedAt: '2026-12-19T00:00:00Z', reports: { picture: 1, words: 1 }, count: 2 },
  { uid: 'new', displayName: 'New', avatar: PHOTO, bio: null, school: null, postedAt: '2026-12-20T00:00:00Z', reports: {}, count: 0 },
];
beforeEach(() => { apiRequest.mockReset(); apiRequest.mockImplementation(async (url, method) => (method ? { success: true } : { items })); });
const row = (name) => within(screen.getByText(name).closest('li'));

describe('ProfilesPanel', () => {
  it('says what was reported, and offers only what can be done', async () => {
    render(<ProfilesPanel />);
    await screen.findByText('Rude');
    expect(row('Rude').getByText('Reported 3 times: bio or school 2, name 1')).toBeInTheDocument();
    expect(row('Rude').getByText('bad words')).toBeInTheDocument();
    expect(row('Rude').queryByRole('button', { name: /Remove photo/ })).toBeNull();
    expect(row('New').queryByRole('button', { name: /Keep/ })).toBeNull();
    expect(row('New').getByText('Photo posted Dec 20, 2026')).toBeInTheDocument();
  });

  it('removes a photo after a second press, and the row goes', async () => {
    render(<ProfilesPanel />);
    await screen.findByText('New');
    fireEvent.click(row('New').getByRole('button', { name: 'Remove photo: New' }));
    expect(apiRequest).not.toHaveBeenCalledWith(expect.stringContaining('/photo/'), 'DELETE');
    fireEvent.click(row('New').getByRole('button', { name: 'Yes, remove it' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith(`/api/people/new/photo/${'a'.repeat(32)}`, 'DELETE'));
    await waitFor(() => expect(screen.queryByText('New')).toBeNull());
    expect(screen.getByText('Rude')).toBeInTheDocument();
  });

  it('removing a photo leaves a reported bio in the list', async () => {
    render(<ProfilesPanel />);
    await screen.findByText('Both');
    fireEvent.click(row('Both').getByRole('button', { name: 'Remove photo: Both' }));
    fireEvent.click(row('Both').getByRole('button', { name: 'Yes, remove it' }));
    expect(await screen.findByText('Reported once: bio or school 1')).toBeInTheDocument();
    expect(row('Both').getByText('also bad')).toBeInTheDocument();
    expect(row('Both').queryByRole('button', { name: /Remove photo/ })).toBeNull();
  });

  it('keeps a reported one, or clears its words', async () => {
    render(<ProfilesPanel />);
    await screen.findByText('Rude');
    fireEvent.click(row('Rude').getByRole('button', { name: 'Keep: Rude' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/people/rude/reports', 'DELETE'));
    await waitFor(() => expect(screen.queryByText('Rude')).toBeNull());
  });

  it('says so when there is nothing', async () => {
    apiRequest.mockResolvedValue({ items: [] });
    render(<ProfilesPanel />);
    expect(await screen.findByText('No photos posted, and nothing reported.')).toBeInTheDocument();
  });
});
