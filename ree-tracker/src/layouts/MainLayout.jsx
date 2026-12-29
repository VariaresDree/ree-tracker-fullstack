// src/layouts/MainLayout.jsx
//
// The app shell: a sidebar from a tablet up (an icon rail on a tablet); on a
// phone, a top bar (rankings, timer, account menu) and a five-item bottom bar.
// Both read layouts/navModel.js.
// Each piece is rendered only at its own breakpoint (not hidden with CSS), so
// ConnectionNotice — and the offline-pack refresh it triggers — mounts once.
//
// Pages that switch between this and ExamLayout (Simulator, Gauntlet,
// placement test) render it themselves; the rest get it from App's AppShell.
import { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import FloatingPomodoro from '../components/FloatingPomodoro';
import useMediaQuery from '../hooks/useMediaQuery';
import { useAppearance } from '../hooks/useAppearance';
import { useOverlays } from '../store/overlays';
import { useBattleWait } from '../store/battleWait';
import { useAuth } from '../contexts/AuthContext';
import { lazy } from '../utils/lazyWithRetry';
import Sidebar from './Sidebar';
import PhoneHeader from './PhoneHeader';
import BottomBar from './BottomBar';
import { RAIL_QUERY } from './navModel';
import { applyUpdateIfSafe } from '../services/appUpdate';
import usePresenceHeartbeat from '../features/rankings/usePresenceHeartbeat';

const BattleReadyBar = lazy(() => import('../components/BattleReadyBar'));

export default function MainLayout({ children }) {
  // The theme and background (hooks/useAppearance; /focus uses it too).
  useAppearance();
  // Tells the server this learner is here (the Leaderboard's online dots).
  usePresenceHeartbeat();
  const location = useLocation();
  // A move to a calm screen is a safe moment to load a new version of the
  // app that has arrived (services/appUpdate); a no-op when there is none.
  useEffect(() => { applyUpdateIfSafe({ pathname: location.pathname }); }, [location.pathname]);
  const hasSidebar = useMediaQuery(RAIL_QUERY);
  // A phone's bars took a third of the screen from a Practice question: with them
  // up, a typical one showed one of its four choices.
  const barsAway = useOverlays((s) => s.sessionOpen) && !hasSidebar;

  // A battle they finished whose places they haven't seen. Its results screen and its room
  // say so themselves.
  const uid = useAuth()?.currentUser?.uid;
  const wait = useBattleWait((s) => s.wait);
  const waitingElsewhere = wait && wait.uid === uid && location.pathname !== '/simulator' && location.pathname !== `/battle/${wait.battleId}`;

  // A new page starts at its top — or at the section a link points to
  // (/account#offline). The router keeps the old scroll position otherwise.
  // Pages are lazy, so the section is often not there yet when this runs: it
  // waits for it to mount, 10 s at most (a sleeping server), and stays with it for
  // a moment as what's above fills in. Any other scrolling, or typing, ends that.
  //
  // On a change of page, focus moves to the page itself, so a keyboard or
  // screen-reader user starts at its heading instead of on the link that led
  // there (deep in the navigation). Not on first load, and not for a section
  // link within the same page.
  const lastPathRef = useRef(location.pathname);
  useEffect(() => {
    const pageChanged = lastPathRef.current !== location.pathname;
    lastPathRef.current = location.pathname;
    if (pageChanged) document.getElementById('main-content')?.focus?.({ preventScroll: true });

    const id = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
    if (!id) { window.scrollTo?.(0, 0); return undefined; }
    let leftAt = 0; // where that put the page
    const scrollToSection = () => {
      const target = document.getElementById(id);
      if (!target) return false;
      target.scrollIntoView?.({ block: 'start' });
      leftAt = window.scrollY;
      return true;
    };
    let found = scrollToSection();
    if (typeof MutationObserver === 'undefined') return undefined;
    let timer;
    const observer = new MutationObserver(() => {
      // Moved since by something else, a dragged scrollbar say: leave it where it was put.
      if (found && Math.abs(window.scrollY - leftAt) > 1) { stop(); return; }
      if (!scrollToSection() || found) return;
      found = true;
      clearTimeout(timer);
      timer = setTimeout(stop, 1500);
    });
    const stop = () => {
      observer.disconnect();
      clearTimeout(timer);
      for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.removeEventListener(type, stop);
    };
    observer.observe(document.getElementById('main-content') || document.body, { childList: true, subtree: true });
    for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(type, stop, { passive: true });
    timer = setTimeout(stop, found ? 1500 : 10_000);
    return stop;
  }, [location.pathname, location.hash]);

  // Offsets for sticky children, set by the layout that knows its chrome.
  // --phone-header-h IS the phone header's height (PhoneHeader sizes itself
  // from it), so --sticky-top can't drift from it; there is no top bar on
  // a tablet or desktop, where the sidebar is beside the page. --bottom-bar-h
  // clears the phone bottom bar and the home-indicator inset. A finished mock's review
  // toolbar used the exam banner's 2.25rem and slid under the phone header.
  const chromeOffsets = hasSidebar
    ? { '--sticky-top': '0.75rem', '--bottom-bar-h': '0px' }
    // The same as ExamLayout's: nothing above or below but the device's own insets.
    : barsAway ? { '--sticky-top': 'max(0.5rem, env(safe-area-inset-top))', '--bottom-bar-h': 'env(safe-area-inset-bottom, 0px)' } : {
        '--phone-header-h': 'calc(max(0.5rem, env(safe-area-inset-top)) + 3.4rem)',
        '--sticky-top': 'calc(var(--phone-header-h) + 0.25rem)',
        '--bottom-bar-h': 'calc(3.6rem + env(safe-area-inset-bottom))',
      };
  // The same offsets on <html>, for what renders outside this tree: toasts,
  // the floating notification offer and dialogs. Before paint, so nothing
  // lands under the chrome for a frame.
  const offsetsKey = JSON.stringify(chromeOffsets);
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    const entries = Object.entries(JSON.parse(offsetsKey));
    for (const [name, value] of entries) root.setProperty(name, value);
    return () => { for (const [name] of entries) root.removeProperty(name); };
  }, [offsetsKey]);

  return (
    <div className={`min-h-screen flex font-sans text-textMain relative ${hasSidebar ? 'flex-row' : 'flex-col'}`} style={chromeOffsets}>
      {/* First stop for a keyboard user: past the navigation, straight to the page. */}
      <a
        href="#main-content"
        // Focus only: as an address it would replace the section a page is open at (/account#offline).
        onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus?.(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-[var(--radius-default)] focus:bg-surface focus:text-textMain focus:border focus:border-[var(--accent)]"
      >
        Skip to main content
      </a>

      {hasSidebar ? <Sidebar /> : <PhoneHeader hidden={barsAway} />}

      {/* overflow-x-clip, not overflow-y-auto: <main> has no fixed height so it
          never scrolled itself (the window does), but overflow-y-auto still
          made it the scroll container of every `sticky` child, so none of
          them stuck. clip keeps sideways overflow contained without creating
          a scroll container. */}
      <main
        key={location.pathname}
        id="main-content"
        tabIndex={-1}
        className={`flex-1 w-full min-w-0 max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 pb-[calc(var(--bottom-bar-h)+2rem+var(--fab-space,0px))] overflow-x-clip relative page-fade-in outline-hidden ${barsAway ? 'pt-[max(0.5rem,env(safe-area-inset-top))]' : ''}`}
      >
        {children}
      </main>

      {/* Floating focus-timer pill — always mounted (owns the completion
          tick), renders only while running or pinned; a tap opens /focus.
          Absent from ExamLayout routes by construction, keeping the exam
          screens distraction-free; there PomodoroOwner keeps the block ending
          on time. /focus, outside this layout, owns the clock itself. */}
      <FloatingPomodoro />
      {waitingElsewhere && <Suspense fallback={null}><BattleReadyBar key={wait.battleId} battleId={wait.battleId} uid={uid} /></Suspense>}

      {!hasSidebar && !barsAway && <BottomBar />}
    </div>
  );
}
