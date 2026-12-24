import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { axe } from 'vitest-axe';

const SUMMARY = { handouts: { total: 240, newest: [
  { id: 'm9', name: 'Fault currents', type: 'pdf', createdAt: '2026-12-22T00:00:00.000Z' }, { id: 'm8', name: 'NGCP site', type: 'link', url: 'https://x.test/', createdAt: '2026-12-21T00:00:00.000Z' }, { id: 'm1', name: 'Old', type: 'pdf', createdAt: '2026-11-01T00:00:00.000Z' },
] }, lessons: { read: 12, total: 214 }, cardsDue: 8, notes: 3, bookmarks: 18 };
let summary = SUMMARY;
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'ana' } }) }));
vi.mock('../../hooks/useSyncedUserData', () => ({ useSyncedUserData: () => ({ value: summary, status: 'ready' }) }));
let places = { topics: {}, last: null };
vi.mock('../lessons/lessonPlaces', async (original) => ({ ...(await original()), useLessonPlaces: () => ({ places }) }));
vi.mock('../my-files/filesStore', () => ({ useMyFiles: () => ({ files: [{ id: 'x' }], loaded: true }) }));
vi.mock('../quiz-launcher/quizStore', () => ({ listQuizzes: async () => [{ id: 'q' }, { id: 'r' }] }));
vi.mock('./LibraryResults', () => ({ default: ({ query }) => <p>results for {query}</p> }));

const { default: LibraryHome } = await import('./LibraryHome');
const { __resetHandoutsSeen } = await import('../materials/handoutsSeen');
let search;
const Where = () => { search = useLocation().search; return null; };
const show = (url = '/library') => render(<MemoryRouter initialEntries={[url]}><LibraryHome /><Where /></MemoryRouter>);

beforeEach(() => { localStorage.clear(); __resetHandoutsSeen(); summary = SUMMARY; places = { topics: {}, last: null }; });

describe('Library front page', () => {
  it('shows all eight sections in three groups, each with its fact', async () => {
    const { container } = show();
    expect(await screen.findByRole('link', { name: 'Quizzes 2 on this device' })).toHaveAttribute('href', '/library?tab=quizzes');
    const tabs = (name) => within(screen.getByRole('region', { name })).getAllByRole('link').map((a) => a.getAttribute('href').split('tab=')[1]);
    expect(tabs('Read')).toEqual(['handouts', 'lessons']);
    expect(tabs('Look up')).toEqual(['formulas', 'conversion']);
    expect(tabs('Yours')).toEqual(['files', 'quizzes', 'notebook', 'bookmarks']);
    expect(screen.getByRole('link', { name: 'Formula cards 8 due for review' })).toBeInTheDocument();
    // A first visit: nothing to carry on with, and nothing called new.
    expect(screen.queryByRole('region', { name: 'Carry on' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'New handouts' })).toBeNull();
    expect((await axe(container)).violations).toEqual([]);
  });

  it('offers the lesson and handout left, and what came since', async () => {
    localStorage.setItem('ree.handouts.seen.ana', '2026-12-10T00:00:00.000Z');
    localStorage.setItem('ree.handouts.last.ana', JSON.stringify({ id: 'm1', name: 'Old' }));
    places = { topics: {}, last: { subject: 'EE', topic: 'Electric Circuits 1', id: 's1', name: 'Nodal analysis' } };
    show();
    const on = within(await screen.findByRole('region', { name: 'Carry on' }));
    expect(on.getByRole('link', { name: /^Nodal analysis/ })).toHaveAttribute('href', '/library?tab=lessons&subject=EE&topic=Electric+Circuits+1&at=s1');
    expect(on.getByRole('link', { name: /^Old/ })).toHaveAttribute('href', '/library?tab=handouts&material=m1');
    const fresh = within(screen.getByRole('region', { name: 'New handouts' }));
    expect(fresh.getByRole('link', { name: 'Fault currents Added December 22' })).toHaveAttribute('href', '/library?tab=handouts&material=m9');
    expect(fresh.getByRole('link', { name: /^NGCP site/ })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Handouts 240 files, 2 new' })).toBeInTheDocument();
  });

  it('keeps every letter as it’s typed, before the address has caught up', async () => {
    show();
    const box = screen.getByRole('searchbox', { name: 'Search the Library' });
    fireEvent.change(box, { target: { value: 'pow' } });
    expect(box).toHaveValue('pow');
    expect(search).toBe('');
    fireEvent.change(box, { target: { value: 'power' } });
    await waitFor(() => expect(search).toBe('?q=power'));
    expect(box).toHaveValue('power');
  });

  it('opens on a search in the address, as Back does', async () => {
    show('/library?q=ohm');
    expect(await screen.findByText('results for ohm')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('ohm');
  });

  it('puts the search in the address, so Back returns to what was found', async () => {
    show();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search the Library' }), { target: { value: 'power factor' } });
    expect(await screen.findByText('results for power factor')).toBeInTheDocument();
    await waitFor(() => expect(search).toBe('?q=power+factor'));
    expect(screen.queryByRole('region', { name: 'Read' })).toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    expect(await screen.findByRole('region', { name: 'Read' })).toBeInTheDocument();
    await waitFor(() => expect(search).toBe(''));
  });

  it('still opens every section when the summary can’t be read', async () => {
    summary = null;
    show();
    expect(await screen.findByRole('link', { name: 'Handouts Files your reviewer shares' })).toBeInTheDocument();
  });
});
