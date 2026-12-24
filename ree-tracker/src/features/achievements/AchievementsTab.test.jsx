import { describe, it, expect, vi, beforeEach } from 'vitest';
import { existsSync } from 'node:fs';
import { render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';

const family = (id, group, name, count, level, over = {}) => ({ id, group, name, about: `About ${name}`, one: 'day', levels: [3, 10, 30, 100], to: '/practice', count, level, earnedAt: level ? '2026-12-20T04:00:00.000Z' : null, isNew: false, ...over });
const DATA = () => ({
  levels: ['Copper', 'Silver', 'Gold', 'Superconductor'], records: { run: 5, day: 42, mock: null },
  badges: [family('ee', 'skill', 'EE', 0, 0), family('days-studied', 'habit', 'Days studied', 9, 1, { isNew: true }), { ...family('placed', 'exams', 'Placed', 1, 1), levels: [1], single: true }, family('battles', 'together', 'Battles', 200, 4)],
});
let value; let status;
const reload = vi.fn();
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
vi.mock('../../hooks/useSyncedUserData', () => ({ useSyncedUserData: () => ({ value, status, reload }) }));
const apiRequest = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../services/dbQueries', () => ({ apiRequest }));
vi.mock('../profile/CredentialsTab', () => ({ default: () => <p>certificate</p> }));
const { default: AchievementsTab } = await import('./AchievementsTab');
const show = () => render(<MemoryRouter><AchievementsTab /></MemoryRouter>);

beforeEach(() => { value = DATA(); status = 'ready'; apiRequest.mockClear(); });

describe('Progress › Achievements', () => {
  it('leads with what is closest, then every badge with where it stands', async () => {
    const { container } = show();
    const next = within(screen.getByRole('region', { name: 'Next up' }));
    expect(next.getAllByRole('link').map((a) => a.textContent)).toEqual(['Days studied, Silver1 more day', 'EE, Copper3 more days']);
    const all = within(screen.getByRole('region', { name: 'Your badges' }));
    expect(all.getByText(/^3 of 4 earned/)).toBeInTheDocument();
    expect(all.getByText('9 of 10 for Silver')).toBeInTheDocument();
    expect(all.getByText('Superconductor')).toBeInTheDocument();
    expect(all.getByText('Not yet')).toBeInTheDocument();
    expect(all.getAllByText(/Dec 20, 2026/)).toHaveLength(3);
    expect(screen.getByText('certificate')).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });

  it('marks what is new, and says once that it was seen', async () => {
    const { rerender } = show();
    expect(screen.getAllByText('New')).toHaveLength(1);
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/user/badges/seen', 'POST'));
    value = DATA();
    rerender(<MemoryRouter><AchievementsTab /></MemoryRouter>);
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('a copy kept on the device clears nothing on the server', () => {
    status = 'offline';
    show();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('says so when it can’t load, and that nothing is lost', () => {
    value = null; status = 'error';
    show();
    expect(screen.getByText('Nothing you’ve earned is lost.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('the pictures', () => {
  it('every badge the server knows has one for each level', async () => {
    const { BADGES } = await import('../../../../ree-tracker-backend/src/services/badges.js');
    const missing = BADGES.flatMap((b) => b.levels.map((_, i) => `public/rewards/badges/${b.id}-${i + 1}.svg`)).filter((f) => !existsSync(f));
    expect(missing).toEqual([]);
  });
});
