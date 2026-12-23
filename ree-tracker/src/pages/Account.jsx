// src/pages/Account.jsx
//
// Settings, as a list of short pages. It was one page of eleven sections, eight and a
// half screens long on a phone. A phone shows the list, then the page picked; a wide
// screen keeps the list beside it. Sections keep their old links (/account#offline),
// which the rest of the app and notices already on people's phones use: the page they
// are on now opens. The exam plan here is the only editor for the exam date and target.
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useShallow } from 'zustand/react/shallow';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../store/useStore';
import useMediaQuery from '../hooks/useMediaQuery';
import { syncDashboardStats } from '../services/analyticsSync';
import { THEMES } from '../theme/themes';
import { Page, PageHeader, Card, CardTitle, Button, Skeleton, cn } from '../components/ui';
import { Bell, ChevronLeft, ChevronRight, Cloud, Download, Lock, Palette, Shield, User } from '../components/ui/icons';
import ErrorBoundary from '../components/ErrorBoundary';
import { lazy } from '../utils/lazyWithRetry';
import { daysToExam } from '../features/today/todayActions';
import ThemingArchitecture from '../features/profile/ThemingArchitecture';
import ExamPlanForm from '../features/account/ExamPlanForm';
import NotificationSettings from '../features/account/NotificationSettings';
import OfflineSyncSettings from '../features/account/OfflineSyncSettings';
import DataSettings from '../features/account/DataSettings';
import ProfileForm from '../features/people/ProfileForm';
import PrivacySettings from '../features/account/PrivacySettings';
import SecuritySettings from '../features/account/SecuritySettings';
import AppVersion from '../features/account/AppVersion';
import { forgetTourSeen, tourSeen } from '../features/onboarding/tourKey';

// Lazy: it brings the quiz parser, and most visits to Settings never use it.
const BackupSettings = lazy(() => import('../features/backup/BackupSettings'));

// `sections`: the links that open each page. The first is the page's own.
const PAGES = [
  { id: 'you', label: 'You', icon: User, sections: ['profile', 'exam-plan'] },
  { id: 'look', label: 'Look', icon: Palette, sections: ['appearance'] },
  { id: 'alerts', label: 'Alerts and privacy', icon: Bell, sections: ['notifications', 'privacy'] },
  { id: 'storage', label: 'Offline and storage', icon: Cloud, sections: ['offline'] },
  { id: 'data', label: 'Your data', icon: Download, sections: ['data'] },
  { id: 'sign-in', label: 'Sign-in', icon: Lock, sections: ['security', 'about'] },
];
// Not settings, so they live with what they're about (2026-12-23). Old links follow them.
const MOVED = [
  { id: 'achievements', label: 'Achievements', to: '/progress?tab=overview#achievements' },
  { id: 'reports', label: 'Your reports', to: '/library?tab=notebook&view=reports' },
  { id: 'placement', label: 'Placement test', to: '/diagnostic' },
];

// Getting started back on Today, on every device (it's kept on the account).
function TourAgain({ uid, skipped }) {
  const navigate = useNavigate();
  const saveExamConfig = useStore((s) => s.saveExamConfig);
  const [busy, setBusy] = useState(false);
  const again = async () => {
    setBusy(true);
    try {
      await saveExamConfig({ tourDone: false });
      forgetTourSeen(uid);
      navigate('/');
    } catch (err) {
      toast.error(err?.message || 'Couldn’t bring it back. Try again.');
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted2">Getting started is the checklist on Today for a new account: placement test, exam date, study plan, first practice set. It leaves once all four are done, or when skipped.</p>
      {skipped && <Button variant="secondary" className="self-start" onClick={again} loading={busy} disabled={busy}>Show Getting started again</Button>}
    </div>
  );
}

// `first`: the page around it carries its link, so opening it starts at the page's top.
function Section({ id, title, description, first = false, children }) {
  return (
    <section id={first ? undefined : id} aria-labelledby={`${id}-title`} className="scroll-mt-[calc(var(--sticky-top,0.75rem)+0.75rem)]">
      <Card className="p-4 sm:p-5 flex flex-col gap-3">
        <div>
          <CardTitle size="lg" id={`${id}-title`}>{title}</CardTitle>
          {description && <p className="text-sm text-muted2 mt-1">{description}</p>}
        </div>
        {children}
      </Card>
    </section>
  );
}

function examLine(examDate) {
  const days = examDate ? daysToExam(examDate) : null;
  if (days === null) return 'Profile, and your exam date to set';
  if (days < -1) return 'Your exam date has passed';
  if (days === -1) return 'Day two of your exam is today';
  return days === 0 ? 'Your exam is today' : `${days} ${days === 1 ? 'day' : 'days'} to your exam`;
}

const ROW = 'group flex items-center gap-3 min-h-14 px-3 py-2 rounded-[var(--radius-default)] border border-transparent text-left transition-colors hover:bg-surface2 aria-[current]:bg-surface2 aria-[current]:border-border';
const rowId = (page) => `settings-${page.id}`;

function Row({ icon: Icon, label, detail, wide, ...link }) {
  return (
    <Link className={ROW} {...link}>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted2 group-aria-[current]:text-[var(--accent-text)]" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-textMain">{label}</span>{' '}
        <span className="block text-xs text-muted2 [overflow-wrap:anywhere]">{detail}</span>
      </span>
      {!wide && <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-muted" />}
    </Link>
  );
}

export default function Account() {
  const { currentUser, isAdmin } = useAuth();
  const { hash, state } = useLocation();
  const navigate = useNavigate();
  const { stats, theme, setTheme, plainBackground, setPlainBackground } = useStore(useShallow((s) => ({
    stats: s.stats, theme: s.theme, setTheme: s.setTheme, plainBackground: s.plainBackground, setPlainBackground: s.setPlainBackground,
  })));

  const section = hash.slice(1);
  // The list and a page side by side, or one at a time.
  const wide = useMediaQuery('(min-width: 1024px)');
  const picked = PAGES.find((p) => p.sections.includes(section)) || null;
  const page = picked || (wide ? PAGES[0] : null);
  // A page is kept once opened, so what's typed in it is there after a look at another.
  const [opened, setOpened] = useState([]);
  if (page && !opened.includes(page.id)) setOpened([...opened, page.id]);

  // The keyboard goes to a page opened from the list, and back to its row in the list.
  const pageRef = useRef(null);
  const before = useRef(picked);
  useEffect(() => {
    const left = before.current;
    if (left === picked) return;
    before.current = picked;
    if (picked) pageRef.current?.focus({ preventScroll: true });
    else if (left) document.getElementById(rowId(left))?.focus({ preventScroll: true });
  }, [picked]);

  // The exam plan form is keyed on the saved values, so a change saved
  // elsewhere re-seeds it — but not while it's being edited: stats landing
  // from the server mid-typing used to wipe what had been typed.
  const liveKey = `${stats?.examDate || ''}|${stats?.dailyTarget || ''}`;
  const [planDirty, setPlanDirty] = useState(false);
  const [planKey, setPlanKey] = useState(liveKey);
  if (!planDirty && planKey !== liveKey) setPlanKey(liveKey);

  // The exam plan reads store stats; hydrate them from the server aggregate so
  // a new device isn't blank.
  useEffect(() => {
    if (currentUser?.uid && navigator.onLine) syncDashboardStats(currentUser.uid).catch(() => {});
  }, [currentUser?.uid]);

  const moved = MOVED.find((m) => m.id === section);
  if (moved) return <Navigate to={moved.to} replace />;

  const details = {
    you: examLine(stats?.examDate),
    look: THEMES.find((t) => t.id === theme)?.label || 'Theme and background',
    alerts: 'Reminders, and who sees you online',
    storage: 'Questions saved here, and the space used',
    data: 'Back up, restore or delete',
    'sign-in': currentUser?.email || 'Password and log out',
  };

  const bodies = {
    you: (
      <>
        <Section first id="profile" title="Your profile" description="What other learners see when they open you in Rankings or a battle.">
          <ProfileForm />
        </Section>
        <Section id="exam-plan" title="Exam plan" description="Your board exam date and how many questions a day you aim for. Today, the forecast and your study plan all use these.">
          <ExamPlanForm key={planKey} onDirtyChange={setPlanDirty} offerPlan saveWhenChanged />
        </Section>
      </>
    ),
    look: (
      <Section first id="appearance" title="Appearance">
        <ThemingArchitecture theme={theme} setTheme={setTheme} plainBackground={plainBackground} setPlainBackground={setPlainBackground} />
      </Section>
    ),
    alerts: (
      <>
        <Section first id="notifications" title="Notifications"><NotificationSettings /></Section>
        <Section id="privacy" title="Privacy"><PrivacySettings /></Section>
      </>
    ),
    storage: <Section first id="offline" title="Offline & sync"><OfflineSyncSettings /></Section>,
    data: (
      <Section first id="data" title="Your data">
        <div className="flex flex-col gap-5 min-w-0">
          <ErrorBoundary name="Backup">
            <Suspense fallback={<Skeleton className="h-40" />}>
              <BackupSettings />
            </Suspense>
          </ErrorBoundary>
          <div className="border-t border-border2/60 pt-5">
            <DataSettings />
          </div>
        </div>
      </Section>
    ),
    'sign-in': (
      <>
        <Section first id="security" title="Sign-in & security"><SecuritySettings /></Section>
        <Section id="about" title="About this app">
          <TourAgain uid={currentUser?.uid} skipped={!!stats?.tourDoneAt || tourSeen(currentUser?.uid)} />
          <AppVersion />
        </Section>
      </>
    ),
  };

  // Back to the list the way it was come by, so Back afterwards leaves Settings.
  const toList = (e) => {
    if (!state?.fromList) return;
    e.preventDefault();
    navigate(-1);
  };

  return (
    <Page>
      {wide || !picked ? <PageHeader title="Settings" /> : <h1 className="sr-only">Settings</h1>}

      <div className={wide ? 'grid grid-cols-[14rem_minmax(0,42rem)] xl:grid-cols-[16rem_minmax(0,42rem)] gap-6 xl:gap-8 items-start' : undefined}>
        {(wide || !picked) && (
          <nav aria-label="Settings" className={cn('flex flex-col gap-5', wide && 'sticky top-4')}>
            <ul className="flex flex-col gap-1">
              {PAGES.map((p) => (
                <li key={p.id}>
                  <Row id={rowId(p)} wide={wide} icon={p.icon} label={p.label} detail={details[p.id]} to={{ pathname: '/account', hash: p.sections[0] }} state={{ fromList: !wide }} aria-current={p === page ? 'page' : undefined} />
                </li>
              ))}
              {isAdmin && <li><Row wide={wide} icon={Shield} label="Admin" detail="Questions, learners and the app’s health" to="/admin" /></li>}
            </ul>
            <div className="flex flex-col gap-1 px-3">
              <p className="text-xs text-muted2">Moved out of Settings</p>
              <ul className="flex flex-wrap gap-x-4">
                {MOVED.map((m) => (
                  <li key={m.id}><Link to={m.to} className="inline-flex items-center pointer-coarse:min-h-11 text-sm text-[var(--accent-text)] underline underline-offset-2">{m.label}</Link></li>
                ))}
              </ul>
            </div>
          </nav>
        )}

        <div className="min-w-0" hidden={!page}>
          {!wide && picked && (
            <Link to="/account" replace onClick={toList} className="inline-flex items-center gap-1 min-h-11 mb-2 text-sm font-medium text-muted2 hover:text-textMain">
              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> All settings
            </Link>
          )}
          {PAGES.filter((p) => opened.includes(p.id)).map((p) => (
            <div
              key={p.id}
              id={p === page ? p.sections[0] : undefined}
              ref={p === page ? pageRef : undefined}
              role="region"
              aria-label={`Settings: ${p.label}`}
              tabIndex={-1}
              hidden={p !== page}
              className={p === page ? 'flex flex-col gap-6 min-w-0 outline-hidden scroll-mt-40' : undefined}
            >
              {bodies[p.id]}
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}
