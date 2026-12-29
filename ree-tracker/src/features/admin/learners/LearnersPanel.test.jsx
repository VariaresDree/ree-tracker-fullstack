import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';

vi.mock('../../../services/dbQueries', () => ({ apiRequest: vi.fn() }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
import { apiRequest } from '../../../services/dbQueries';
vi.mock('../../people/ProfileCard', () => ({ default: ({ name, onClose }) => <div role="dialog" aria-label={name}><button type="button" onClick={onClose}>Close</button></div> }));
vi.mock('./ClassNote', () => ({ default: ({ week, onClose }) => <div role="dialog" aria-label="Class note">{week.answers}<button type="button" onClick={onClose}>Cancel</button></div> }));
import LearnersPanel from './LearnersPanel';
import { classSplit, groupOf, lastLine, rightOf, splitOf } from './learnerGroups';

const NOW = '2026-12-17T12:00:00.000Z';
const learner = (displayName, lastAnsweredAt, over = {}) => ({
  userId: displayName, displayName, lastAnsweredAt, answers: 100, right: 70, week: 0, subjects: { Mathematics: 96, ESAS: 2, EE: 2 }, exams: 0, notifications: false, ...over,
});
const LEARNERS = [
  learner('Ana', '2026-12-17T02:00:00Z', { week: 14, notifications: true }),
  learner('Ben', '2026-12-10T11:00:00Z'),
  learner('Cara', '2026-12-03T02:00:00Z', { exams: 2 }),
  learner('Dan', null, { answers: 0, right: 0, subjects: { Mathematics: 0, ESAS: 0, EE: 0 } }),
];
const show = (url = '/admin?tab=learners') => render(<MemoryRouter initialEntries={[url]}><LearnersPanel /></MemoryRouter>);
const names = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('button')[0].textContent);
const table = () => within(screen.getByRole('table'));

beforeEach(() => {
  vi.clearAllMocks();
  apiRequest.mockResolvedValue({ asOf: NOW, learners: LEARNERS });
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } });
});

describe('Admin › Learners', () => {
  it('opens on everyone, the latest first, and shows the others by group', async () => {
    const { container } = show();
    await screen.findByRole('radio', { name: 'All · 4' });
    expect(names()).toEqual(['Ana', 'Ben', 'Cara', 'Dan']);
    expect(screen.getByText(/New-exam alerts reach 1 of 4/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'New · 1' }));
    expect(names()).toEqual(['Dan']);
    expect(table().getByText('Never')).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it('writes the class note from the week it was sent', async () => {
    apiRequest.mockResolvedValue({ asOf: NOW, learners: LEARNERS, week: { learners: 1, answers: 14 } });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Write a class note' }));
    expect(await screen.findByRole('dialog', { name: 'Class note' })).toHaveTextContent('14');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Class note' })).toBeNull();
  });

  it('opens on who has gone quiet from Admin’s front page', async () => {
    show('/admin?tab=learners&show=quiet');
    expect(await screen.findByRole('radio', { name: 'Quiet · 2' })).toBeChecked();
    expect(names()).toEqual(['Ben', 'Cara']);
    expect(table().getByText('14 days ago')).toBeInTheDocument();
  });

  it('sorts from a list on a phone, the end worth looking at first', async () => {
    apiRequest.mockResolvedValue({ asOf: NOW, learners: [...LEARNERS, learner('Eli', '2026-12-16T02:00:00Z', { subjects: { Mathematics: 10, ESAS: 0, EE: 90 } })] });
    show();
    const sort = await screen.findByRole('combobox', { name: 'Sort by' });
    fireEvent.change(sort, { target: { value: 'ee' } });
    expect(names().slice(-2)).toEqual(['Eli', 'Dan']); // no answers: nothing to compare
    fireEvent.change(sort, { target: { value: 'exams' } });
    expect(names()[0]).toBe('Cara');
  });

  it('opens a learner’s profile from their name', async () => {
    show();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ben' }))[0]);
    expect(screen.getByRole('dialog', { name: 'Ben' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says how far the lessons are used, once the server sends it', async () => {
    apiRequest.mockResolvedValue({ asOf: NOW, learners: LEARNERS, lessons: { days: 30, learners: 1, subtopics: 6 } });
    show();
    expect(await screen.findByText('Lessons, last 30 days: 1 learner ticked 6 subtopics as read.')).toBeInTheDocument();
  });

  it('copies the names of the group shown', async () => {
    show('/admin?tab=learners&show=quiet');
    fireEvent.click(await screen.findByRole('button', { name: 'Copy names' }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Ben\nCara'));
    expect(toast.success).toHaveBeenCalledWith('2 names copied.');
  });

  it('says when it can’t load, and tries again', async () => {
    apiRequest.mockRejectedValueOnce(new Error('Server asleep.'));
    show();
    expect(await screen.findByText('Server asleep.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('radio', { name: 'All · 4' })).toBeInTheDocument();
  });
});

describe('learnerGroups', () => {
  const now = new Date(NOW).getTime();
  it('is quiet from seven whole days on', () => {
    expect(groupOf({ lastAnsweredAt: '2026-12-10T12:00:01Z' }, now)).toBe('active');
    expect(groupOf({ lastAnsweredAt: '2026-12-10T12:00:00Z' }, now)).toBe('quiet');
    expect(groupOf({ lastAnsweredAt: null }, now)).toBe('new');
    expect(lastLine({ lastAnsweredAt: '2026-12-16T11:00:00Z' }, now)).toBe('Yesterday');
  });
  it('splits answers across the three subjects', () => {
    expect(splitOf(LEARNERS[0])).toEqual({ Mathematics: 96, ESAS: 2, EE: 2 });
    expect(splitOf(LEARNERS[3])).toBeNull();
    expect([rightOf(LEARNERS[0]), rightOf(LEARNERS[3])]).toEqual([70, null]);
    expect(classSplit(LEARNERS)).toEqual({ Mathematics: 96, ESAS: 2, EE: 2 });
    expect(classSplit([LEARNERS[3]])).toBeNull();
  });
});
