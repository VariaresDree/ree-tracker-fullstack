// src/layouts/PhoneHeader.jsx
//
// The phone's top bar: brand (home), Leaderboard, the focus timer's launcher and the
// account menu. The five destinations are in the bottom bar; there is no
// hamburger drawer any more — everything a learner needs is one tap away.
//
// Beside the logo: "REE.ai" at the top of a page, the page's name once its own
// title has scrolled away, or the connection when something is wrong with it
// (a green dot sat here all day to say nothing was).
import { Link, useLocation } from 'react-router-dom';
import FocusLauncher from '../components/focus/FocusLauncher';
import ConnectionNotice from '../components/ConnectionNotice';
import useConnectionNotice from '../hooks/useConnectionNotice';
import useScrolledPast from '../hooks/useScrolledPast';
import { Logo, Wordmark } from '../components/ui';
import { Trophy } from '../components/ui/icons';
import AccountMenu from './AccountMenu';
import { activeNav } from './navModel';

// The page's title is above the fold until about here.
const TITLE_GONE_PX = 72;

// `hidden`: out of sight during a Practice session, but still mounted, since the
// connection notice keeps the saved questions fresh.
export default function PhoneHeader({ hidden = false }) {
  const { pathname } = useLocation();
  const connection = useConnectionNotice();
  const scrolled = useScrolledPast(TITLE_GONE_PX);
  const page = scrolled && !connection.notice ? activeNav(pathname)?.label : null;

  return (
    <header hidden={hidden} className="sticky top-0 z-[50] h-[var(--phone-header-h,auto)] bg-surface/95 backdrop-blur-md reduce-transparency:bg-surface reduce-transparency:backdrop-blur-none border-b border-border2 shadow-sm flex items-center justify-between gap-2 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-2 min-w-0">
        <Link to="/" className="shrink-0 inline-flex items-center gap-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11">
          <Logo decorative size={28} />
          {connection.notice || page
            ? <span className="sr-only">REE.ai</span>
            : <Wordmark full={false} className="text-lg" />}
        </Link>
        {/* The page's own heading says it to a screen reader. */}
        {page && <span aria-hidden="true" className="text-base font-semibold text-textMain truncate animate-in fade-in">{page}</span>}
        <ConnectionNotice status={connection} />
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <Link to="/leaderboard" aria-label="Leaderboard" className="touch-target inline-flex items-center justify-center text-muted hover:text-textMain">
          <Trophy size={20} aria-hidden="true" />
        </Link>
        {/* Opens the full-screen timer (/focus), with a dot while a block runs. */}
        <FocusLauncher variant="header" />
        <AccountMenu />
      </div>
    </header>
  );
}
