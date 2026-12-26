import { describe, it, expect, vi, beforeEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';

const family = (id, group, name, count, level, over = {}) => ({ id, group, name, about: `About ${name}`, one: 'day', levels: [3, 10, 30, 100], to: '/practice', count, level, earnedAt: level ? '2026-12-20T04:00:00.000Z' : null, isNew: false, ...over });
const DATA = () => ({
  levels: ['Copper', 'Silver', 'Gold', 'Superconductor'], records: { run: 5, day: 42, mock: null },
  badges: [{ ...family('road', 'road', 'The road', 6, 3), levels: [1, 3, 6, 10, 15, 22, 30, 40, 52, 66], one: 'badge level' }, family('ee', 'skill', 'EE', 0, 0), family('days-studied', 'habit', 'Days studied', 9, 1, { isNew: true }), { ...family('placed', 'exams', 'Placed', 1, 1), levels: [1], single: true }, family('battles', 'together', 'Battles', 200, 4)],
});
let value; let status;
const reload = vi.fn();
const setServer = vi.fn();
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1', displayName: 'Rey' } }) }));
vi.mock('../../store/useStore', () => ({ useStore: (pick) => pick({ stats: { avatar: 'pic:owl' } }) }));
vi.mock('../../hooks/useSyncedUserData', () => ({ useSyncedUserData: () => ({ value, status, reload, setServer }) }));
const apiRequest = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../services/dbQueries', () => ({ apiRequest }));
vi.mock('../profile/CredentialsTab', () => ({ default: () => <p>certificate</p> }));
const { default: AchievementsTab } = await import('./AchievementsTab');
const show = () => render(<MemoryRouter><AchievementsTab /></MemoryRouter>);

beforeEach(() => { value = DATA(); status = 'ready'; apiRequest.mockClear(); setServer.mockReset(); });

describe('Progress › Achievements', () => {
  it('leads with what is closest, then every badge with where it stands', async () => {
    const { container } = show();
    const next = within(screen.getByRole('region', { name: 'Next up' }));
    expect(next.getAllByRole('link').map((a) => a.textContent)).toEqual(['Days studied, Silver1 more dayBrings the title One of the regulars', 'EE, Copper3 more daysBrings the Electricity frame']);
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
    // The kept copy forgets the mark, for the next visit; this one goes on showing it.
    await waitFor(() => expect(setServer).toHaveBeenCalledTimes(1));
    value = setServer.mock.calls[0][0](value);
    expect(value.badges.some((b) => b.isNew)).toBe(false);
    rerender(<MemoryRouter><AchievementsTab /></MemoryRouter>);
    expect(screen.getAllByText('New')).toHaveLength(1);
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('a copy kept on the device clears nothing on the server', () => {
    status = 'offline';
    show();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('the road shows where you are, and a stop says what it asks and brings', async () => {
    show();
    const road = within(screen.getByRole('region', { name: 'The road' }));
    expect(road.getByText(/You’ve taken 6\./)).toHaveTextContent('4 more to The market.');
    const stops = road.getAllByRole('button', { name: /^Stop/ });
    expect(stops).toHaveLength(10);
    expect(stops[3]).toHaveAttribute('aria-pressed', 'true'); // the next one, open
    expect(road.getByText('At 10 badge levels: 4 more.')).toBeInTheDocument();
    expect(road.getByText('Banner Last trip home')).toBeInTheDocument();
    fireEvent.click(road.getByRole('button', { name: 'Stop 2, The rice fields. Reached' }));
    expect(road.getByText('Picture Maya')).toBeInTheDocument();
    expect(road.getByRole('link', { name: 'Wear it' })).toHaveAttribute('href', '/profile');
  });

  it('a badge opens to its levels, what each brings, and the way there', async () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: /Days studied/ }));
    const sheet = within(screen.getByRole('dialog', { name: 'Days studied' }));
    expect(sheet.getAllByRole('listitem').filter((li) => li.closest('ol')).map((li) => li.querySelector('p')?.textContent).filter(Boolean)).toEqual(['Copper', 'Silver', 'Gold', 'Superconductor']);
    expect(sheet.getByText('9 of 10. 1 more day for Silver.')).toBeInTheDocument();
    expect(sheet.getByText('Dec 20, 2026')).toBeInTheDocument();
    expect(sheet.getByText('Banner Morning on the terraces')).toBeInTheDocument();
    expect(sheet.getByRole('link', { name: 'Go and do it' })).toHaveAttribute('href', '/practice');
    expect((await axe(document.body)).violations.filter((v) => v.id !== 'region')).toEqual([]);
    fireEvent.click(sheet.getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a server from before the road leaves it out', () => {
    value.badges = value.badges.filter((b) => b.id !== 'road');
    show();
    expect(screen.queryByRole('region', { name: 'The road' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Your badges' })).toBeInTheDocument();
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
    const missing = BADGES.flatMap((b) => b.levels.map((_, i) => `public/rewards/medals/${b.id}-${i + 1}.svg`)).filter((f) => !existsSync(f));
    expect(missing).toEqual([]);
  });

  // Answered with the app's page instead, a phone would keep that as the picture for a month.
  it('a missing one is a 404, not the app’s page', () => {
    const { rewrites } = JSON.parse(readFileSync('../vercel.json', 'utf8'));
    const toApp = new RegExp(`^${rewrites.find((r) => r.destination === '/index.html').source}$`);
    expect(toApp.test('/rewards/medals/none-1.svg')).toBe(false);
    expect(toApp.test('/progress')).toBe(true);
  });
});
