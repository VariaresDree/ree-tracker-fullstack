// src/layouts/Sidebar.jsx
//
// Tablet and desktop navigation: the five destinations (layouts/navModel.js),
// the Admin link for admins, the focus timer, a connection notice when
// something is wrong, and the Account card. Always an icon rail on a tablet; collapsible to one on desktop.
import { Suspense, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import FocusLauncher from '../components/focus/FocusLauncher';
import ConnectionNotice from '../components/ConnectionNotice';
import useConnectionNotice from '../hooks/useConnectionNotice';
import { useAuth } from '../contexts/AuthContext';
import { useUISlice } from '../store/slices';
import { useStore } from '../store/useStore';
import { cn, Logo } from '../components/ui';
import { LogOut, PanelLeftClose, PanelLeftOpen, Settings2 } from '../components/ui/icons';
import Avatar from '../components/Avatar';
import useMediaQuery from '../hooks/useMediaQuery';
import { PRIMARY_NAV, ADMIN_NAV, FULL_SIDEBAR_QUERY, activeNavId } from './navModel';
import { useNavCount } from './navCounts';
import { lazy } from '../utils/lazyWithRetry';

// Only when asked for: it holds no one up, and the boot download is at its budget.
const LogoutConfirm = lazy(() => import('../components/LogoutConfirm'));

// The current page: an accent tint, the accent edge, and a soft glow (an
// inner hairline and a faint outer bloom in the accent). The glow is a
// shadow, so forced colours drop it and keep the edge.
const ACTIVE = 'bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] border-l-[var(--accent)] text-[var(--accent-text)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_28%,transparent),0_0_18px_-6px_color-mix(in_srgb,var(--accent)_55%,transparent)]';
const IDLE = 'border-l-transparent text-textMain hover:bg-surface2';

// Reviews due, new sets: said in full to a screen reader, capped on screen (at 9
// on the rail, where a longer one would cover the icon).
function Count({ n, names, cap = 99, className }) {
  if (!names || n < 1) return null;
  return (
    <span className={cn('min-w-5 h-5 px-1.5 rounded-full inline-flex items-center justify-center bg-[color-mix(in_srgb,var(--accent)_88%,black)] text-[var(--on-accent)] text-micro font-semibold tabular-nums', className)}>
      <span aria-hidden="true">{n > cap ? `${cap}+` : n}</span>
      <span className="sr-only">, {n} {names[n === 1 ? 0 : 1]}</span>
    </span>
  );
}

function NavItem({ item, active, collapsed }) {
  const Icon = item.icon;
  const n = useNavCount(item.id);
  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={cn('group relative flex items-center rounded-[var(--radius-default)] border-l-2 transition-colors', collapsed ? 'flex-col gap-1 px-0.5 py-2' : 'p-3', active ? ACTIVE : IDLE)}
    >
      <Icon size={20} strokeWidth={1.75} aria-hidden="true" className={cn('shrink-0', active ? 'opacity-100' : 'opacity-70 group-hover:opacity-100')} />
      {collapsed ? (
        // Named, as on the phone's bar: this is how a tablet gets around, and
        // five bare icons make a learner guess.
        <>
          <span className="text-micro font-medium">{item.label}</span>
          <Count n={n} names={item.counts} cap={9} className="absolute -top-0.5 -right-0.5" />
        </>
      ) : (
        <>
        <span className="flex flex-col min-w-0 ml-3 animate-in fade-in">
          <span className="text-sm font-semibold tracking-tight truncate">{item.label}</span>
          {item.desc && (
            <span className={cn('text-micro mt-0.5 truncate', active ? 'text-[color-mix(in_srgb,var(--accent-text)_75%,var(--text-muted2))]' : 'text-muted2')}>
              {item.desc}
            </span>
          )}
        </span>
        <Count n={n} names={item.counts} className="ml-auto shrink-0" />
        </>
      )}
    </Link>
  );
}

export default function Sidebar() {
  const { isSidebarCollapsed, toggleSidebarCollapse } = useUISlice();
  const roomForFull = useMediaQuery(FULL_SIDEBAR_QUERY);
  const collapsed = isSidebarCollapsed || !roomForFull;
  const { currentUser, isAdmin } = useAuth();
  const { pathname } = useLocation();
  const active = activeNavId(pathname);
  const connection = useConnectionNotice();
  const avatar = useStore((s) => s.stats?.avatar);
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const name = currentUser?.displayName || 'Reviewer';
  // Log out was only in the phone header's menu; on a desktop it took a trip
  // to Settings › Sign-in.
  const [confirmingLogout, setConfirmingLogout] = useState(false);

  return (
    // The width snaps; the labels fade in. Animating `width` re-laid out the
    // whole page on every frame for 300ms. Glass, like the page's cards: the
    // theme's glow and pattern carry on behind it (solid wherever the cards
    // are; index.css › GLASS SURFACES).
    <aside className={cn('sticky top-0 h-dvh shrink-0 surface-glass border-r border-border2 flex flex-col pl-[env(safe-area-inset-left)]', collapsed ? 'w-20' : 'w-72')}>
      <div className={cn('flex border-b border-border2 items-center bg-surface2/30 shrink-0', collapsed ? 'p-5 [@media(max-height:700px)]:p-1.5 flex-col justify-center gap-3' : 'p-5 justify-between gap-3')}>
        {collapsed ? (
          <Link to="/" aria-label="REE.ai home" className="inline-flex touch-target items-center justify-center">
            <Logo decorative size={34} />
          </Link>
        ) : (
          <Link to="/" className="min-w-0">
            <Logo variant="lockup" size={36} wordmarkClassName="text-xl" />
          </Link>
        )}
        {roomForFull && <button
          type="button"
          onClick={() => toggleSidebarCollapse()}
          className="p-1.5 bg-surface2 hover:bg-surface3 border border-border2 rounded-lg cursor-pointer text-muted hover:text-textMain transition-colors touch-target inline-flex items-center justify-center"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <CollapseIcon size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>}
      </div>

      {/* The focus timer is full screen now (/focus); this opens it, and
          shows the time left while a block runs. */}
      <div className={cn('px-3 py-2 border-b border-border2 shrink-0 flex', collapsed && 'justify-center')}>
        <FocusLauncher variant={collapsed ? 'icon' : 'row'} />
      </div>

      <nav aria-label="Primary" className={cn('flex-1 overflow-y-auto py-3 flex flex-col gap-1 custom-scrollbar min-h-0', collapsed ? 'px-1' : 'px-3')}>
        {PRIMARY_NAV.map((item) => (
          <NavItem key={item.id} item={item} active={active === item.id} collapsed={collapsed} />
        ))}
        {isAdmin && (
          <>
            <div className="my-2 border-t border-border2" />
            <NavItem item={{ ...ADMIN_NAV, desc: 'What needs you, content, class' }} active={active === 'admin'} collapsed={collapsed} />
          </>
        )}
      </nav>

      {/* Nothing here while all is well; the panel is in Settings › Offline and storage. */}
      <div className={cn('shrink-0 flex justify-center', connection.notice && 'border-t border-border2 px-3 py-2')}>
        <ConnectionNotice status={connection} rail={collapsed} />
      </div>

      <div className={cn('border-t border-border2 bg-surface2/10 shrink-0 flex gap-2', collapsed ? 'p-4 [@media(max-height:700px)]:p-1.5 flex-col items-center' : 'p-4 items-center')}>
        <Link
          to="/profile"
          aria-current={active === 'profile' ? 'page' : undefined}
          title={collapsed ? 'Your profile' : undefined}
          className={cn(
            // The shape and inset per mode, not both at once: cn() doesn't
            // merge, so the collapsed `rounded-full p-0` lost to the shared
            // radius and `p-2.5`, and the avatar sat in a padded square.
            'flex items-center gap-3 transition-colors border shadow-sm',
            collapsed ? 'w-11 h-11 justify-center p-0 rounded-full' : 'flex-1 min-w-0 p-2.5 rounded-[var(--radius-lg)]',
            active === 'profile'
              ? 'bg-surface3 border-[color-mix(in_srgb,var(--accent)_45%,transparent)]'
              : 'bg-surface hover:bg-surface3 border-border2 hover:border-[color-mix(in_srgb,var(--accent)_45%,transparent)]',
          )}
        >
          <Avatar name={currentUser?.displayName || currentUser?.email} avatar={avatar} />
          {collapsed ? (
            <span className="sr-only">Your profile</span>
          ) : (
            <span className="flex flex-col overflow-hidden min-w-0">
              <span className="text-sm font-semibold text-textMain truncate">{name}</span>
              <span className="text-micro text-muted2 mt-0.5">Your profile</span>
            </span>
          )}
        </Link>
        <Link
          to="/account"
          aria-label="Settings"
          title="Settings"
          aria-current={active === 'account' ? 'page' : undefined}
          className={cn('touch-target inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-full border transition-colors', active === 'account' ? 'bg-surface3 text-textMain border-[color-mix(in_srgb,var(--accent)_45%,transparent)]' : 'border-border2 bg-surface text-muted hover:text-textMain hover:bg-surface3')}
        >
          <Settings2 size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() => setConfirmingLogout(true)}
          aria-label="Log out"
          title="Log out"
          // On a short rail the room goes to the destinations; Account has Log out too.
          className={`${collapsed ? '[@media(max-height:700px)]:hidden ' : ''}touch-target inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-full border border-border2 bg-surface text-muted hover:text-textMain hover:bg-surface3 cursor-pointer transition-colors`}
        >
          <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      {confirmingLogout && <Suspense fallback={null}><LogoutConfirm open onClose={() => setConfirmingLogout(false)} /></Suspense>}
    </aside>
  );
}
