// Settings: a list of short pages, addressed by the section links the rest of the app
// already uses, and nothing typed in one is lost by looking at another.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { expectNoSkippedLevels } from '../test/headings';

const auth = { currentUser: { uid: 'u1', email: 'rey@example.com', displayName: 'Rey' }, isAdmin: false, updateDisplayName: vi.fn() };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
const saveExamConfig = vi.fn(() => Promise.resolve({ queued: false }));
let storeState = { stats: null, theme: 'light', setTheme: vi.fn(), saveExamConfig };
const listeners = new Set();
vi.mock('../store/useStore', async () => {
  const { useSyncExternalStore } = await import('react');
  const useStore = (sel) => sel(useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => storeState));
  return { useStore };
});
vi.mock('../services/analyticsSync', () => ({ syncDashboardStats: vi.fn(() => Promise.resolve()) }));
vi.mock('../features/profile/ThemingArchitecture', () => ({ default: () => <p>theme stub</p> }));
vi.mock('../features/account/NotificationSettings', () => ({ default: () => <p>notifications stub</p> }));
vi.mock('../features/people/ProfileForm', () => ({ default: () => <p>profile stub</p> }));
vi.mock('../features/account/PrivacySettings', () => ({ default: () => <p>privacy stub</p> }));
vi.mock('../features/account/OfflineSyncSettings', () => ({ default: () => <p>offline stub</p> }));
vi.mock('../features/account/DataSettings', () => ({ default: () => <p>data stub</p> }));
vi.mock('../features/backup/BackupSettings', () => ({ default: () => <p>backup stub</p> }));
vi.mock('../features/account/SecuritySettings', () => ({ default: () => <p>security stub</p> }));
vi.mock('../features/account/ExamPlanForm', () => ({
  default: function PlanStub({ onDirtyChange }) {
    const [v, setV] = useState('');
    return <input aria-label="plan" value={v} onChange={(e) => { setV(e.target.value); onDirtyChange(true); }} />;
  },
}));

const { default: Account } = await import('./Account');

const setStats = (stats) => act(() => { storeState = { ...storeState, stats }; listeners.forEach((l) => l()); });
const Where = () => { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search + l.hash}</p>; };
const at = (url = '/account') => render(
  <MemoryRouter initialEntries={[url]}>
    <Where />
    <Routes>
      <Route path="/account" element={<Account />} />
      <Route path="*" element={<p>elsewhere</p>} />
    </Routes>
  </MemoryRouter>,
);
const Leave = () => { const go = useNavigate(); return <button type="button" onClick={() => go(-1)}>back</button>; };
const list = () => screen.getByRole('navigation', { name: 'Settings' });
const row = (name) => within(list()).getByRole('link', { name: new RegExp(`^${name}\\b`) });
const where = () => screen.getByTestId('where').textContent;

// A desktop, unless a test makes it a phone.
let wide = true;
const realMatch = window.matchMedia;
afterEach(() => { window.matchMedia = realMatch; });

beforeEach(() => {
  wide = true;
  window.matchMedia = (query) => ({ matches: wide && query.includes('1024'), media: query, addEventListener() {}, removeEventListener() {} });
  storeState = { ...storeState, stats: null }; auth.isAdmin = false; localStorage.clear(); });

describe('Settings', () => {
  it('lists six pages, each with a word on what it holds', () => {
    setStats({ examDate: '2099-04-01' });
    at();
    const rows = within(list()).getAllByRole('link').filter((a) => a.getAttribute('href').startsWith('/account#')).map((a) => a.textContent);
    expect(rows.map((r) => r.match(/^(You|Look|Alerts and privacy|Offline and storage|Your data|Sign-in)\b/)?.[1])).toEqual(['You', 'Look', 'Alerts and privacy', 'Offline and storage', 'Your data', 'Sign-in']);
    expect(row('You')).toHaveTextContent(/days to your exam/);
    expect(row('Look')).toHaveTextContent('Light');
    expect(row('You')).toHaveAttribute('aria-current', 'page');
    expect(row('Sign-in')).toHaveTextContent('rey@example.com');
  });

  it('a phone shows the list alone, then the page alone, then the list again with the keyboard where it was', () => {
    wide = false;
    at();
    // Nothing is open yet, so nothing is loaded for it or called the current page.
    expect(screen.queryByText('profile stub')).toBeNull();
    expect(row('You')).not.toHaveAttribute('aria-current');
    fireEvent.click(row('Look'));
    expect(where()).toBe('/account#appearance');
    expect(screen.queryByRole('navigation', { name: 'Settings' })).toBeNull();
    expect(screen.getByText('theme stub')).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'All settings' }));
    expect(where()).toBe('/account');
    expect(screen.getByText('theme stub')).not.toBeVisible();
    expect(document.activeElement).toBe(row('Look'));
  });

  it('on a phone, going in and out of pages leaves one step back out of Settings', () => {
    wide = false;
    render(
      <MemoryRouter initialEntries={['/before', '/account']}>
        <Where /><Leave />
        <Routes><Route path="/account" element={<Account />} /><Route path="*" element={<p>elsewhere</p>} /></Routes>
      </MemoryRouter>,
    );
    for (const name of ['Look', 'Sign-in']) {
      fireEvent.click(row(name));
      fireEvent.click(screen.getByRole('link', { name: 'All settings' }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(where()).toBe('/before');
  });

  it('opened from elsewhere, All settings is the list, not wherever that was', () => {
    wide = false;
    at('/account#offline');
    fireEvent.click(screen.getByRole('link', { name: 'All settings' }));
    expect(where()).toBe('/account');
    expect(row('You')).toBeInTheDocument();
  });

  it.each([
    ['#profile', 'profile stub', 'You'], ['#exam-plan', 'profile stub', 'You'], ['#appearance', 'theme stub', 'Look'],
    ['#notifications', 'notifications stub', 'Alerts and privacy'], ['#privacy', 'privacy stub', 'Alerts and privacy'],
    ['#offline', 'offline stub', 'Offline and storage'], ['#data', 'data stub', 'Your data'], ['#security', 'security stub', 'Sign-in'], ['#about', 'security stub', 'Sign-in'],
  ])('an old link to %s opens its page, with that section there', (hash, text, page) => {
    const { container } = at(`/account${hash}`);
    expect(screen.getByText(text)).toBeVisible();
    expect(row(page)).toHaveAttribute('aria-current', 'page');
    expect(container.querySelector(hash)).not.toBeNull();
    expectNoSkippedLevels(container);
  });

  it.each([
    ['#achievements', '/progress?tab=overview#achievements'], ['#reports', '/library?tab=notebook&view=reports'], ['#placement', '/diagnostic'],
  ])('what moved out is still found from its old link: %s', (hash, to) => {
    at(`/account${hash}`);
    expect(where()).toBe(to);
  });

  it('says where those went', () => {
    at();
    expect(within(list()).getByRole('link', { name: 'Achievements' })).toHaveAttribute('href', '/progress?tab=overview#achievements');
    expect(within(list()).getByRole('link', { name: 'Your reports' })).toHaveAttribute('href', '/library?tab=notebook&view=reports');
    expect(within(list()).getByRole('link', { name: 'Placement test' })).toHaveAttribute('href', '/diagnostic');
  });

  it('the admin tools are there for an admin only', () => {
    const { unmount } = at();
    expect(screen.queryByRole('link', { name: /^Admin/ })).toBeNull();
    unmount();
    auth.isAdmin = true;
    at();
    expect(row('Admin')).toHaveAttribute('href', '/admin');
  });

  it('opening a page puts the keyboard on it', () => {
    at();
    fireEvent.click(row('Your data'));
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Settings: Your data' }));
  });

  it('what’s typed on one page is there after a look at another, and stats arriving don’t wipe it', () => {
    at('/account#exam-plan');
    fireEvent.change(screen.getByLabelText('plan'), { target: { value: '75' } });
    fireEvent.click(row('Look'));
    expect(screen.getByLabelText('plan')).not.toBeVisible();
    setStats({ examDate: '2027-04-01', dailyTarget: 60 });
    fireEvent.click(row('You'));
    expect(screen.getByLabelText('plan')).toHaveValue('75');
  });

  it('brings Getting started back once it was skipped, on the account and this device', async () => {
    const { unmount } = at('/account#about');
    expect(screen.queryByRole('button', { name: 'Show Getting started again' })).not.toBeInTheDocument();
    unmount();
    localStorage.setItem('ree_tour_seen:u1', '1');
    setStats({ tourDoneAt: '2026-11-11T00:00:00.000Z' });
    at('/account#about');
    fireEvent.click(screen.getByRole('button', { name: 'Show Getting started again' }));
    await waitFor(() => expect(where()).toBe('/'));
    expect(saveExamConfig).toHaveBeenCalledWith({ tourDone: false });
    expect(localStorage.getItem('ree_tour_seen:u1')).toBeNull();
  });
});
