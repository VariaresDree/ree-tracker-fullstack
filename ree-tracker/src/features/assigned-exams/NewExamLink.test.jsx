import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const listAssignedBoard = vi.hoisted(() => vi.fn());
vi.mock('./assignedExamsApi', () => ({ listAssignedBoard, badgeSeenAt: (board) => board.seenAt }));

const { default: NewExamLink } = await import('./NewExamLink');

const set = (over = {}) => ({
  id: 'x1', title: 'Algebra - Test (MATH) CG2024A', availability: 'open', mine: null, itemCount: 10,
  publishedAt: '2026-12-12T00:00:00Z', ...over,
});
const renderLink = () => render(<MemoryRouter><NewExamLink /></MemoryRouter>);

describe('NewExamLink', () => {
  beforeEach(() => listAssignedBoard.mockReset());

  it('shows nothing once the list has been seen', async () => {
    listAssignedBoard.mockResolvedValue({ items: [set(), set({ id: 'x2' })], seenAt: '2026-12-20T00:00:00Z' });
    const { container } = renderLink();
    await waitFor(() => expect(listAssignedBoard).toHaveBeenCalled());
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  it('names the one new set', async () => {
    listAssignedBoard.mockResolvedValue({
      items: [set(), set({ id: 'x2', publishedAt: '2026-12-01T00:00:00Z' })], seenAt: '2026-12-10T00:00:00Z',
    });
    renderLink();
    const link = await screen.findByRole('link', { name: 'New exam: Algebra · Test' });
    expect(link).toHaveAttribute('href', '/exams?tab=assigned');
    expect(screen.getByText('New exam: Algebra · Test')).toHaveClass('line-clamp-2');
  });

  it('counts several new sets', async () => {
    listAssignedBoard.mockResolvedValue({ items: [set(), set({ id: 'x2' })], seenAt: '2026-12-10T00:00:00Z' });
    renderLink();
    expect(await screen.findByText('2 new exams from your reviewer')).toBeInTheDocument();
  });
});
