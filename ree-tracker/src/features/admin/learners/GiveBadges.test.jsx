import { it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const apiRequest = vi.fn();
vi.mock('../../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a) }));
const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('react-hot-toast', () => ({ default: toast }));
const { default: GiveBadges } = await import('./GiveBadges');
const ITEMS = [{ id: 'given-champion', name: 'Night champion', about: 'From your reviewer, for winning a battle night', held: true }, { id: 'given-top', name: 'Top of the class', about: 'From your reviewer, for leading the class', held: false }];
beforeEach(() => { apiRequest.mockReset(); toast.error.mockReset(); });

it('gives one and takes one back', async () => {
  apiRequest.mockImplementation(async (_u, method = 'GET') => (method === 'GET' ? { items: ITEMS } : { success: true }));
  render(<GiveBadges uid="ana" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Give Top of the class' }));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/people/ana/badges', 'POST', { badge: 'given-top' }));
  expect(await screen.findByRole('button', { name: 'Take back Top of the class' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Take back Night champion' }));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/people/ana/badges/given-champion', 'DELETE'));
  expect(await screen.findByRole('button', { name: 'Give Night champion' })).toBeInTheDocument();
});

it('a failure changes nothing on screen', async () => {
  apiRequest.mockResolvedValueOnce({ items: ITEMS }).mockRejectedValue(new Error('x'));
  render(<GiveBadges uid="ana" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Give Top of the class' }));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect(screen.getByRole('button', { name: 'Give Top of the class' })).toBeEnabled();
});
