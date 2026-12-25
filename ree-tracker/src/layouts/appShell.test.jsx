// The app shell (2026-10 reorganization): five destinations — Today,
// Practice, Exams, Progress, Library — in a phone bottom bar and a sidebar from
// a tablet up, both from layouts/navModel.js. The phone's hamburger drawer is gone;
// Account, Admin and Log out sit behind the avatar.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MainLayout from './MainLayout';
import { freshPomodoro } from '../utils/pomodoroLogic';
import { CloudOff } from '../components/ui/icons';
import { clearNavCounts, setNavCount } from './navCounts';
import { useOverlays } from '../store/overlays';

vi.mock('../components/FloatingPomodoro', () => ({ default: () => null }));
const connection = { state: 'Online', notice: null };
vi.mock('../hooks/useConnectionNotice', () => ({ default: () => connection }));
const pack = vi.fn();
vi.mock('../hooks/useOfflinePack', () => ({ useOfflinePack: () => pack() }));
const auth = { currentUser: { displayName: 'Rey', email: 'rey@example.com' }, isAdmin: false, roleResolved: true, logout: vi.fn() };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
const storeState = { syncQueue: [], pendingWrites: [], resetStore: vi.fn(), flushQueueToCloud: vi.fn(), pomodoro: freshPomodoro() };
vi.mock('../store/useStore', () => ({ useStore: (sel) => sel(storeState) }));
vi.mock('../store/slices', async () => {
    const { create } = await import('zustand');
    const useUI = create((set) => ({
        isSidebarCollapsed: false,
        theme: 'dark',
        toggleSidebarCollapse: () => set((s) => ({ isSidebarCollapsed: !s.isSidebarCollapsed })),
    }));
    return { useUISlice: () => useUI() };
});

const originalMatchMedia = window.matchMedia;
const desktop = () => {
    window.matchMedia = (q) => ({ ...originalMatchMedia(q), matches: q.includes('min-width: 600px') || q.includes('min-width: 1024px') });
};
const tablet = () => {
    window.matchMedia = (q) => ({ ...originalMatchMedia(q), matches: q.includes('min-width: 600px') });
};
beforeEach(() => { connection.state = 'Online'; connection.notice = null; pack.mockClear(); clearNavCounts(); auth.isAdmin = false; storeState.syncQueue = []; storeState.pendingWrites = []; });
afterEach(() => { window.matchMedia = originalMatchMedia; });

const at = (path) => render(<MemoryRouter initialEntries={[path]}><MainLayout><p>page</p></MainLayout></MemoryRouter>);
const primaryNav = () => screen.getByRole('navigation', { name: 'Primary' });

describe('phone shell', () => {
    it('keyboard focus brings a hidden bar back', () => {
        const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(); return 1; });
        Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 3000 });
        at('/');
        window.scrollY = 600;
        act(() => { window.dispatchEvent(new Event('scroll')); });
        expect(primaryNav().className).toContain('translate-y-full');
        act(() => { within(primaryNav()).getByRole('link', { name: 'Today' }).focus(); });
        expect(primaryNav().className).not.toContain('translate-y-full');
        window.scrollY = 0;
        raf.mockRestore();
    });

    it('a bottom bar with exactly the five destinations, and no drawer', () => {
        at('/');
        const links = within(primaryNav()).getAllByRole('link');
        expect(links.map((l) => l.textContent)).toEqual(['Today', 'Practice', 'Exams', 'Progress', 'Library']);
        expect(links).toHaveLength(5);
        expect(screen.queryByRole('button', { name: /navigation menu/i })).toBeNull();
    });

    it('both bars make room for a running Practice session, and come back after it', () => {
        at('/practice');
        act(() => useOverlays.getState().setSessionOpen(true));
        expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull();
        expect(screen.queryByRole('banner')).toBeNull();
        expect(document.documentElement.style.getPropertyValue('--phone-header-h')).toBe('');
        // Still mounted, once: the connection notice in it keeps the saved questions fresh.
        expect(pack.mock.calls.length).toBeGreaterThan(0);
        act(() => useOverlays.getState().setSessionOpen(false));
        expect(primaryNav()).toBeInTheDocument();
        expect(screen.getByRole('banner')).toBeInTheDocument();
    });

    it('a sidebar stays during a session: it takes no height from the question', () => {
        desktop();
        at('/practice');
        act(() => useOverlays.getState().setSessionOpen(true));
        expect(primaryNav()).toBeInTheDocument();
        act(() => useOverlays.getState().setSessionOpen(false));
    });

    it('the phone header has a Leaderboard link, since the bar keeps five', () => {
        at('/');
        const link = within(screen.getByRole('banner')).getByRole('link', { name: 'Leaderboard' });
        expect(link).toHaveAttribute('href', '/leaderboard');
        expect(link.className).toContain('touch-target');
    });

    it.each([
        ['/', 'Today'],
        ['/practice', 'Practice'],
        ['/simulator', 'Exams'],
        ['/battle/ABC', 'Exams'],
        ['/library', 'Library'],
    ])('on %s the bar marks %s as the current page', (path, label) => {
        at(path);
        const current = within(primaryNav()).getAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page');
        expect(current.map((l) => l.textContent)).toEqual([label]);
    });

    it('the wordmark link home is touch-sized', () => {
        at('/');
        expect(screen.getByRole('link', { name: 'REE.ai' }).className).toMatch(/pointer-coarse:min-h-11/);
    });

    it('the account menu opens with focus inside and closes on Escape', () => {
        at('/');
        const avatar = screen.getByRole('button', { name: 'Account menu' });
        fireEvent.click(avatar);
        expect(avatar).toHaveAttribute('aria-expanded', 'true');
        expect(document.activeElement).toHaveTextContent('Your profile');
        expect(screen.queryByRole('link', { name: /admin/i })).toBeNull();

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(avatar).toHaveAttribute('aria-expanded', 'false');
        expect(document.activeElement).toBe(avatar);
    });

    it('an admin also gets Admin in the account menu', () => {
        auth.isAdmin = true;
        at('/');
        fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
        expect(screen.getByRole('link', { name: /admin/i })).toHaveAttribute('href', '/admin');
    });

    it('logging out warns when answers have not synced yet', async () => {
        storeState.syncQueue = [{}, {}, {}];
        at('/');
        fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
        fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
        expect(await screen.findByRole('dialog')).toHaveTextContent('3 answers haven’t synced yet');
    });

    // Queued writes that aren't answers (an outside score saved offline, a
    // finished session) are counted, but not called answers.
    it('logging out names queued changes that aren’t answers for what they are', async () => {
        storeState.syncQueue = [{}];
        storeState.pendingWrites = [{}, {}];
        at('/');
        fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
        fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
        expect(await screen.findByRole('dialog')).toHaveTextContent('1 answer and 2 other changes haven’t synced yet');
    });

    it('says nothing about the connection while all is well, and still keeps the saved questions fresh', () => {
        at('/');
        const bar = within(screen.getByRole('banner'));
        expect(bar.queryByRole('link', { name: /offline and sync/i })).toBeNull();
        // Leaderboard, the timer and the account menu.
        expect(bar.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/', '/leaderboard', '/focus']);
        expect(pack).toHaveBeenCalledTimes(1);
    });

    it('when something is wrong, says it in words, in the wordmark\u2019s place', () => {
        connection.state = 'Offline';
        connection.notice = { label: 'Offline · 3 waiting', short: 'Offline', tone: 'amber', icon: CloudOff };
        at('/');
        const bar = within(screen.getByRole('banner'));
        expect(bar.getByRole('link', { name: /Offline · 3 waiting/ })).toHaveAttribute('href', '/account#offline');
        expect(bar.getByText('REE.ai')).toHaveClass('sr-only');
        expect(bar.getByRole('link', { name: 'REE.ai' })).toHaveAttribute('href', '/');
    });

    it('names the page once its title has scrolled away', () => {
        const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(); return 1; });
        at('/progress');
        const bar = within(screen.getByRole('banner'));
        expect(bar.queryByText('Progress')).toBeNull();
        window.scrollY = 400;
        act(() => { window.dispatchEvent(new Event('scroll')); });
        // The page's own heading is what a screen reader has.
        expect(bar.getByText('Progress')).toHaveAttribute('aria-hidden', 'true');
        window.scrollY = 0;
        act(() => { window.dispatchEvent(new Event('scroll')); });
        expect(bar.queryByText('Progress')).toBeNull();
        raf.mockRestore();
    });

    // The header's timer dialog is gone: the timer is full screen (/focus).
    it('the header links to the full-screen focus timer', () => {
        at('/account');
        expect(screen.getByRole('link', { name: 'Focus timer' })).toHaveAttribute('href', '/focus');
        expect(screen.queryByRole('button', { name: 'Focus timer' })).toBeNull();
    });
});

describe('desktop shell', () => {
    it('a sidebar with the destinations, Leaderboard among them, and no bottom bar', () => {
        desktop();
        at('/progress');
        const links = within(primaryNav()).getAllByRole('link');
        expect(links).toHaveLength(6);
        expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/practice', '/exams', '/progress', '/leaderboard', '/library']);
        expect(within(primaryNav()).getByRole('link', { current: 'page' })).toHaveTextContent('Progress');
        expect(screen.getAllByRole('navigation', { name: 'Primary' })).toHaveLength(1);
    });

    it('no status card while all is well; a notice when something is wrong', () => {
        desktop();
        const { unmount } = at('/');
        expect(screen.queryByRole('link', { name: /offline and sync/i })).toBeNull();
        unmount();
        connection.notice = { label: '2 didn\u2019t sync', short: 'Not sent', tone: 'danger', icon: CloudOff };
        at('/');
        expect(screen.getByRole('link', { name: /2 didn.t sync/ })).toHaveAttribute('href', '/account#offline');
    });

    it('shows the reviews due and the new sets, once a screen has loaded them', () => {
        desktop();
        at('/');
        expect(within(primaryNav()).getByRole('link', { name: /^Practice/ })).not.toHaveTextContent('reviews due');
        act(() => { setNavCount('practice', 12); setNavCount('exams', 134); });
        expect(within(primaryNav()).getByRole('link', { name: /^Practice.*12 reviews due/ })).toBeInTheDocument();
        const exams = within(primaryNav()).getByRole('link', { name: /^Exams.*134 new sets/ });
        expect(exams).toHaveTextContent('99+');
        fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
        expect(within(primaryNav()).getByRole('link', { name: /12 reviews due/ })).toHaveTextContent('9+');
        fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    });

    it('the sidebar links to the full-screen focus timer, expanded and collapsed', () => {
        desktop();
        at('/');
        // The row is named by what it shows (WCAG 2.5.3): "Focus timer 25:00".
        const row = screen.getByRole('link', { name: /^Focus timer\s*25:00$/ });
        expect(row).toHaveAttribute('href', '/focus');
        fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
        const collapsed = screen.getByRole('link', { name: 'Focus timer' });
        expect(collapsed).toHaveAttribute('href', '/focus');
        expect(collapsed).not.toHaveTextContent('25:00');
        fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    });

    it('the sidebar has Log out, which asks first', async () => {
        desktop();
        at('/');
        fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
        expect(await screen.findByRole('dialog')).toBeInTheDocument();
        expect(auth.logout).not.toHaveBeenCalled();
    });

    it('the avatar falls back to the email initial', () => {
        desktop();
        const saved = auth.currentUser;
        auth.currentUser = { displayName: '', email: 'zed@example.com' };
        at('/');
        expect(screen.getByRole('link', { name: /Reviewer/ })).toHaveTextContent('Z');
        auth.currentUser = saved;
    });

    it('admins get an Admin link in the sidebar; learners do not', () => {
        desktop();
        at('/');
        expect(within(primaryNav()).queryByRole('link', { name: /admin/i })).toBeNull();
    });

    it('an admin sees it', () => {
        desktop();
        auth.isAdmin = true;
        at('/');
        expect(within(primaryNav()).getByRole('link', { name: /admin/i })).toHaveAttribute('href', '/admin');
    });
});

describe('tablet shell', () => {
    it('a phone held sideways stays a phone: wide, but no height for a rail', () => {
        window.matchMedia = (q) => ({ ...originalMatchMedia(q), matches: q === '(min-width: 600px)' });
        at('/');
        expect(primaryNav().closest('aside')).toBeNull();
        expect(screen.getByRole('button', { name: 'Account menu' })).toBeInTheDocument();
    });

    it('the navigation sits beside the page: an icon rail, and no top or bottom bar to pass under', () => {
        tablet();
        const { container } = at('/progress');
        expect(screen.getAllByRole('navigation', { name: 'Primary' })).toHaveLength(1);
        expect(within(primaryNav()).getByRole('link', { current: 'page' })).toHaveTextContent('Progress');
        expect(primaryNav().closest('aside').className).toContain('w-20');
        expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();
        expect(container.firstChild.style.getPropertyValue('--bottom-bar-h')).toBe('0px');
    });

    it('stays a rail: there is no room for the full sidebar, so no button offers it', () => {
        tablet();
        at('/');
        expect(screen.queryByRole('button', { name: /sidebar/i })).toBeNull();
    });

    it('fits the height the browser really gives it, so Account stays in reach under an address bar', () => {
        tablet();
        at('/');
        expect(primaryNav().closest('aside').className).toContain('h-dvh');
    });
});

describe('sticky offsets', () => {
    // Sticky children (a mock's review toolbar, Practice's Start button) read
    // these from whichever layout they're in.
    it('on a phone, clear the header and the bottom bar, safe areas included', () => {
        const { container } = at('/');
        const root = container.firstChild;
        // The header sizes itself from --phone-header-h; sticky children sit below it.
        expect(root.style.getPropertyValue('--phone-header-h')).toContain('safe-area-inset-top');
        expect(root.style.getPropertyValue('--sticky-top')).toBe('calc(var(--phone-header-h) + 0.25rem)');
        expect(screen.getAllByRole('banner')[0].className).toContain('h-[var(--phone-header-h,auto)]');
        expect(root.style.getPropertyValue('--bottom-bar-h')).toContain('safe-area-inset-bottom');
    });

    it('on desktop there is no header or bottom bar to clear', () => {
        desktop();
        const { container } = at('/');
        expect(container.firstChild.style.getPropertyValue('--sticky-top')).toBe('0.75rem');
        expect(container.firstChild.style.getPropertyValue('--bottom-bar-h')).toBe('0px');
    });

    it('are on <html> too, for toasts, the notification offer and dialogs, and leave with the layout', () => {
        const { container, unmount } = at('/');
        const html = document.documentElement.style;
        expect(html.getPropertyValue('--bottom-bar-h')).toBe(container.firstChild.style.getPropertyValue('--bottom-bar-h'));
        expect(html.getPropertyValue('--phone-header-h')).toContain('safe-area-inset-top');
        unmount();
        expect(html.getPropertyValue('--bottom-bar-h')).toBe('');
    });

    it('the phone header sits above page toolbars, so its account menu opens over them', () => {
        at('/');
        const header = screen.getAllByRole('banner')[0];
        expect(header.className).toContain('z-[50]');
    });

    it('the page ends clear of the floating timer while it shows', () => {
        at('/');
        expect(document.getElementById('main-content').className).toContain('var(--fab-space,0px)');
    });

    it('the page ends clear of the bottom bar, from the one padding that follows its height', () => {
        at('/');
        expect(document.getElementById('main-content').className).toContain('pb-[calc(var(--bottom-bar-h)+2rem');
    });
});
