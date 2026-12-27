// src/pages/Practice.jsx
//
// Practice: the setup screen (presets, due reviews, a custom session), the
// running session, and the summary when it ends. Other screens start a
// session here with launchPractice(navigate, preset).
import { Suspense, useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { lazy } from '../utils/lazyWithRetry';
import { Skeleton } from '../components/ui';
import ReviewSetup from '../features/active-recall/ReviewSetup';
import { drillPreset, itemsPreset, todayLoopPreset } from '../features/active-recall/presets';
import { useReviewSession } from '../features/active-recall/useReviewSession';
import { warmUp } from '../services/chunkRecovery';

let screens = null;
const loadScreens = () => import('../features/active-recall/sessionScreens').then((m) => { screens = m; return m; });
const part = (name) => lazy(() => loadScreens().then((m) => ({ default: m[name] })), () => screens && { default: screens[name] });
const PracticeSession = part('PracticeSession');
const SessionSummary = part('SessionSummary');

const Starting = () => (
  <div role="status" className="flex flex-col items-center justify-center gap-4 h-[60vh] text-[var(--accent-text)]">
    <span className="telemetry-spinner !w-10 !h-10 border-t-transparent" aria-hidden="true"></span>
    <span className="text-sm font-semibold">Starting your session…</span>
  </div>
);

export default function Practice() {
  const isOnline = useNetworkStatus();
  const { currentUser } = useAuth();
  
  const review = useReviewSession(currentUser, isOnline);
  const { config, session, startSession, safeTOS, lastSummary, clearSummary, savedSession, resumeSession, discardSavedSession } = review;

  // The setup screen is up first, and the session's code follows while it's being
  // read, so Start opens the first question at once.
  useEffect(() => {
    const t = setTimeout(() => { warmUp(loadScreens); }, 300);
    return () => clearTimeout(t);
  }, []);

  // Deep links (Today's next steps, Progress, the planner) navigate here with a
  // session preset in router state. Auto-start once, then clear the state so
  // back-navigation doesn't relaunch it.
  const location = useLocation();
  const navigate = useNavigate();
  const presetLaunched = useRef(false);
  // A session launched from another page shows "Starting…" until it opens;
  // the setup form used to flash up first, as if the tap had gone nowhere.
  const [launchingPreset, setLaunchingPreset] = useState(() => !!location.state?.preset);
  useEffect(() => {
    const preset = location.state?.preset;
    if (!preset || presetLaunched.current) return;
    presetLaunched.current = true;
    navigate(location.pathname, { replace: true, state: null });
    // The screen first: the question's clock starts with the session, not when it can be seen.
    warmUp(loadScreens).then(() => (session.isActive || session.loading ? undefined : startSession(preset))).finally(() => setLaunchingPreset(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  if (launchingPreset && !session.isActive) return <Starting />;

  if (!session.isActive && lastSummary) {
      // A problem set (its items in order) stopped partway: the ones not reached.
      const { source, keepOrder, daily, items: setItems = [] } = lastSummary.config || {};
      const reached = new Set(lastSummary.items.map((i) => i.question.id));
      const rest = source === 'items' && keepOrder ? setItems.filter((q) => !reached.has(q.id)) : [];
      return (
        <Suspense fallback={<Skeleton className="h-64" />}><SessionSummary
          summary={lastSummary}
          loading={session.loading}
          onAgain={() => startSession(lastSummary.config)}
          restCount={rest.length}
          onRest={() => startSession({ ...itemsPreset(rest, { keepOrder: true }), daily })}
          onRetry={() => startSession(itemsPreset(lastSummary.items.filter((i) => !i.isCorrect).map((i) => i.question)))}
          onDrill={(t) => startSession(drillPreset({ topic: t.topic, subject: t.subject }))}
          onDone={clearSummary}
          onNextLoop={() => startSession(todayLoopPreset())}
        /></Suspense>
      );
  }

  if (!session.isActive) {
      return (
        <ReviewSetup
          config={config}
          isOnline={isOnline}
          startSession={startSession}
          session={session}
          safeTOS={safeTOS}
          saved={savedSession}
          onResume={resumeSession}
          onDiscard={discardSavedSession}
        />
      );
  }

  return <Suspense fallback={<Starting />}><PracticeSession review={review} isOnline={isOnline} /></Suspense>;
}
