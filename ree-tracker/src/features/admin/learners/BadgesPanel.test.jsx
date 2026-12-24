import { it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

const apiRequest = vi.fn();
vi.mock('../../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a) }));
const { default: BadgesPanel } = await import('./BadgesPanel');
const badge = (id, name, reached, over = {}) => ({ id, name, about: `About ${name}`, single: false, given: false, needs: [25, 150, 600, 2000], reached, ...over });
const DATA = { learners: 36, holders: 9, levels: ['Copper', 'Silver', 'Gold', 'Superconductor'], badges: [badge('ee', 'EE', [0, 0, 0, 0]), badge('mathematics', 'Mathematics', [9, 4, 1, 0]), badge('comeback', 'Comeback', [1], { single: true, needs: [1] }), badge('given-top', 'Top of the class', [0], { single: true, given: true, needs: [1] })] };
beforeEach(() => apiRequest.mockReset());

it('leads with the badges nobody holds, and says how far the others got', async () => {
  apiRequest.mockResolvedValue(DATA);
  render(<BadgesPanel />);
  expect(await screen.findByText(/^9 of 36 learners hold at least one badge/)).toBeInTheDocument();
  expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Badges', 'Nobody yet', 'Held', 'Given by you']);
  const [nobody, held] = screen.getAllByRole('list').map((l) => within(l).getAllByRole('listitem').map((li) => li.textContent));
  expect(nobody).toEqual(['EEAbout EE. The first level asks for 250 learners']);
  expect(held).toEqual(['ComebackAbout Comeback1 learner', 'MathematicsAbout Mathematics9 learners4 reached Silver, 1 reached Gold']);
});

it('says so when it can’t load, and tries again', async () => {
  apiRequest.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(DATA);
  render(<BadgesPanel />);
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Nobody yet')).toBeInTheDocument();
});
