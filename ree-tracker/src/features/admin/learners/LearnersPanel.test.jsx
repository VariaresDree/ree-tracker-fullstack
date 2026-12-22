import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { axe } from 'vitest-axe';

vi.mock('../../../services/dbQueries', () => ({ apiRequest: vi.fn() }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
import { apiRequest } from '../../../services/dbQueries';
import LearnersPanel from './LearnersPanel';
import { classSplit, groupOf, lastLine, splitLine } from './learnerGroups';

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
const table = () => within(screen.getByRole('table'));

beforeEach(() => {
  vi.clearAllMocks();
  apiRequest.mockResolvedValue({ asOf: NOW, learners: LEARNERS });
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } });
});

describe('Admin › Learners', () => {
  it('opens on who has gone quiet, and shows the others by group', async () => {
    const { container } = render(<LearnersPanel />);
    await screen.findByRole('radio', { name: 'Quiet · 2' });
    expect(table().getByText('Ben')).toBeInTheDocument();
    expect(table().getByText('14 days ago')).toBeInTheDocument();
    expect(table().queryByText('Ana')).toBeNull();
    expect(screen.getByText(/New-exam alerts reach 1 of 4/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'New · 1' }));
    expect(table().getByText('Dan')).toBeInTheDocument();
    expect(table().getByText('Never')).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it('says how far the lessons are used, once the server sends it', async () => {
    apiRequest.mockResolvedValue({ asOf: NOW, learners: LEARNERS, lessons: { days: 30, learners: 1, subtopics: 6 } });
    render(<LearnersPanel />);
    expect(await screen.findByText('Lessons, last 30 days: 1 learner ticked 6 subtopics as read.')).toBeInTheDocument();
  });

  it('copies the names of the group shown', async () => {
    render(<LearnersPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Copy names' }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Ben\nCara'));
    expect(toast.success).toHaveBeenCalledWith('2 names copied.');
  });

  it('says when it can’t load, and tries again', async () => {
    apiRequest.mockRejectedValueOnce(new Error('Server asleep.'));
    render(<LearnersPanel />);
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
    expect(splitLine(LEARNERS[0])).toBe('96 · 2 · 2');
    expect(splitLine(LEARNERS[3])).toBe('—');
    expect(classSplit(LEARNERS)).toEqual({ Mathematics: 96, ESAS: 2, EE: 2 });
    expect(classSplit([LEARNERS[3]])).toBeNull();
  });
});
