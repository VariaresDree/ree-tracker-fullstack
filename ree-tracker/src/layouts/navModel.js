// src/layouts/navModel.js
//
// The app's destinations, stated once. The sidebar (tablet and desktop), the
// bottom bar (phone) and the active state all read from here. The old shell kept two
// hand-written lists that disagreed — Library and Materials were missing from
// the phone bar, Profile from the sidebar — and never lit /simulator.
//
// `counts` names the number the sidebar shows beside it (layouts/navCounts.js).
// `segments` are the first path segments that belong to a destination, so the
// exam runners (/simulator, /gauntlet/:n, /battle/:id) light Exams and the old
// URLs (redirected) light where they now land.
import { CalendarCheck, BrainCircuit, Zap, TrendingUp, Trophy, Library, User, ShieldCheck } from '../components/ui/icons';

// Where the shell changes. From a tablet up the navigation sits beside the page,
// so nothing passes under it at any scroll position; a stretched phone layout
// spent about 114px of a tablet's height on a top and a bottom bar. Below the
// wider width the sidebar stays an icon rail: its 288px would leave a small
// landscape tablet less room for the page than a phone has. A phone held sideways
// is wide but has no height for a rail (about one item showed), so it stays a phone.
export const RAIL_QUERY = '(min-width: 600px) and (min-height: 500px)';
export const FULL_SIDEBAR_QUERY = '(min-width: 1024px)';

export const PRIMARY_NAV = [
  { id: 'today', to: '/', label: 'Today', icon: CalendarCheck, desc: 'Your next step and today’s target', segments: ['', 'diagnostic', 'daily-five'] },
  { id: 'practice', to: '/practice', label: 'Practice', icon: BrainCircuit, counts: ['review due', 'reviews due'], desc: 'Questions, flashcards, due reviews', segments: ['practice', 'review'] },
  { id: 'exams', to: '/exams', label: 'Exams', icon: Zap, counts: ['new set', 'new sets'], desc: 'Mock boards, Gauntlet, battles', segments: ['exams', 'simulator', 'gauntlet', 'battle', 'battle-night', 'arena'] },
  { id: 'progress', to: '/progress', label: 'Progress', icon: TrendingUp, desc: 'Forecast, topics, study plan', segments: ['progress'] },
  // Reached from the sidebar and the phone header's trophy; the phone's bottom bar keeps its five (`bar: false`).
  { id: 'leaderboard', to: '/leaderboard', label: 'Leaderboard', icon: Trophy, desc: 'Today, this week and overall', segments: ['leaderboard'], bar: false },
  { id: 'library', to: '/library', label: 'Library', icon: Library, desc: 'Handouts, formula cards, notebook', segments: ['library', 'materials'] },
];

export const ACCOUNT_NAV = { id: 'account', to: '/account', label: 'Settings', icon: User, segments: ['account'] };
/** Your own page, opened from your name in the sidebar and the phone's account menu. */
export const PROFILE_NAV = { id: 'profile', to: '/profile', label: 'Your profile', icon: User, segments: ['profile'] };
export const ADMIN_NAV = { id: 'admin', to: '/admin', label: 'Admin', icon: ShieldCheck, segments: ['admin'] };

const ALL = [...PRIMARY_NAV, ACCOUNT_NAV, PROFILE_NAV, ADMIN_NAV];

/** The destination a path belongs to — by its whole first segment, never a prefix. */
export function activeNav(pathname = '/') {
  const segment = String(pathname).split('/')[1] || '';
  return ALL.find((item) => item.segments.includes(segment)) || null;
}
export const activeNavId = (pathname) => activeNav(pathname)?.id ?? null;
