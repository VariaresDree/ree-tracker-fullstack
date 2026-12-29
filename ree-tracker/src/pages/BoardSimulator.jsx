// src/pages/BoardSimulator.jsx
import { Suspense, useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { useSimulatorEngine } from '../features/board-simulator/useSimulatorEngine';
import { useBattleSocket } from '../hooks/useBattleSocket';
import SimulatorConfig from '../features/board-simulator/SimulatorConfig';
import { FullBoardBreak, FullBoardResults } from '../features/board-simulator/FullBoardScreens';
import {
  FULL_BOARD_SECTIONS, loadFullBoard, startFullBoard, clearFullBoard, sectionConfig,
} from '../features/board-simulator/fullBoard';
import { hideExamSession } from '../services/dbQueries';
import MainLayout from '../layouts/MainLayout';
import ExamLayout from '../layouts/ExamLayout';
import PomodoroOwner from '../components/PomodoroOwner';
import { Card, Button, Page, Skeleton, StatusPill } from '../components/ui';
import { Layers } from '../components/ui/icons';
import { retakeConfig } from '../features/exams/review/retake';
import { formatClock } from '../utils/time';
import { toDisplaySubject } from '@ree/shared';

import { getAnalyticsProfile } from '../services/dbQueries';
import { useStore } from '../store/useStore';
import { useBattleWait } from '../store/battleWait';
import { normalizeMicroTopics } from '../services/analyticsSync';
import { loadQuietly, warmUp } from '../services/chunkRecovery';
import { lazy } from '../utils/lazyWithRetry';

let screens = null;
const loadScreens = () => import('../features/board-simulator/examScreens').then((m) => { screens = m; return m; });
const part = (name) => lazy(() => loadScreens().then((m) => ({ default: m[name] })), () => screens && { default: screens[name] });
const SimulatorActive = part('SimulatorActive');
const SimulatorDiagnostics = part('SimulatorDiagnostics');
// No exam starts without them: its clock would run with nothing on screen.
const ENGINE = {
  screens: () => loadQuietly(loadScreens).catch(() => {
    throw new Error('The exam couldn’t be downloaded. Check your connection, then reload the page.');
  }),
};

/** Questions handed over in the address's state are run only for the account they were handed to. */
const canRun = (retake, user) => !!user?.uid && retake?.ownerUid === user.uid && Array.isArray(retake.questions) && retake.questions.length > 0;

const formatTimerMinutes = (s) => formatClock(s, { pad: true });

export default function BoardSimulator() {
  const { currentUser } = useAuth();
  const isOnline = useNetworkStatus();
  const engine = useSimulatorEngine(currentUser, isOnline, ENGINE);

  // Setup is up first, and the exam's screens follow while it's being read.
  useEffect(() => {
    const t = setTimeout(() => warmUp(loadScreens), 300);
    return () => clearTimeout(t);
  }, []);

  // Full PRC board (features/board-simulator/fullBoard): three sections on one
  // server session, results withheld until the last. `board` is the between-
  // section state; the engine runs one section at a time.
  const lastSection = FULL_BOARD_SECTIONS.length - 1;
  const boardSection = engine.config.fullBoard?.sectionIndex;
  const sectionJustFinished = !!(engine.session.isFinished && engine.config.fullBoard);
  // A finished board left in storage (the tab closed on the result screen) is
  // done — its result is in mock history; don't leave it masquerading as pending.
  const [board, setBoard] = useState(() => {
    const stored = loadFullBoard();
    if (stored && stored.sectionIndex > lastSection && !sectionJustFinished) {
      clearFullBoard();
      return null;
    }
    return stored;
  });
  // An unfinished board no longer takes over the setup screen: setup shows a
  // banner, and its break screen opens only when asked (or right after a
  // section). It used to replace setup for up to seven days, so a format
  // picked on the Exams hub was ignored.
  const [boardOpen, setBoardOpen] = useState(false);
  // Reload the board state whenever a section lands (the engine banks it):
  // adjusted while rendering, when the flag turns on, not in an effect.
  const [sawFinish, setSawFinish] = useState(sectionJustFinished);
  if (sawFinish !== sectionJustFinished) {
    setSawFinish(sectionJustFinished);
    if (sectionJustFinished) setBoard(loadFullBoard());
  }

  const beginFullBoard = (draw) => {
    const fresh = startFullBoard(crypto.randomUUID(), Date.now(), draw);
    setBoard(fresh);
    engine.startSimulation(sectionConfig(fresh));
  };
  const continueFullBoard = () => {
    const current = loadFullBoard();
    if (!current) { setBoard(null); return; }
    setBoard(current);
    engine.startSimulation(sectionConfig(current));
  };
  const abandonFullBoard = () => {
    const current = loadFullBoard();
    clearFullBoard();
    setBoard(null);
    setBoardOpen(false);
    // Its finished sections still count in analytics; keep the half-board out
    // of mock history, where it would read as a failed sitting.
    if (current?.sessionId) hideExamSession(current.sessionId).catch(() => {});
    engine.resetToSetup();
  };
  const leaveBoardResults = () => {
    clearFullBoard();
    setBoard(null);
    setBoardOpen(false);
  };
  // The saved draft resumes from the break only if it is THIS board's section;
  // "Resume the section in progress" used to resume any mock left on the device.
  const draftMeta = engine.hasSavedSession ? engine.savedDraftMeta() : null;
  const boardDraft = !!board && draftMeta?.fullBoard?.sessionId === board.sessionId
    && draftMeta?.fullBoard?.sectionIndex === board.sectionIndex;

  // Which screen: a mid-board break (results withheld), the board result, or
  // the ordinary single-sitting flow.
  const showBoardBreak = !!board && board.sectionIndex <= lastSection && (
    (sectionJustFinished && boardSection < lastSection)
    || (boardOpen && !engine.session.isActive && !engine.session.isFinished)
  );
  const showBoardBanner = !!board && board.sectionIndex <= lastSection && !showBoardBreak
    && !engine.session.isActive && !engine.session.isFinished;
  const showBoardResult = !!sectionJustFinished && boardSection === lastSection;

  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  // A retake of a past sitting's misses (pages/SittingReview), the Notebook's
  // Mistakes mock, or an assigned exam (Exams › Assigned): the questions
  // come in router state, checked against the signed-in account, then the
  // state is cleared so Back doesn't start it again.
  const retakeStarted = useRef(false);
  // Until one of these starts, no setup form: a change there would drop which exam it is.
  const [arriving, setArriving] = useState(() => canRun(location.state?.retake, currentUser) || (!!location.state?.resumeDraft && engine.hasSavedSession));
  useEffect(() => {
    const retake = location.state?.retake;
    if (!retake || retakeStarted.current) return;
    retakeStarted.current = true;
    navigate(location.pathname, { replace: true, state: null });
    if (!canRun(retake, currentUser)) return;
    Promise.resolve(engine.startSimulation(retakeConfig(engine.config, { questions: retake.questions, sourceSessionId: retake.sourceSessionId || null, kind: retake.kind, assigned: retake.assigned }))).finally(() => setArriving(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // Resume from Exams › Assigned (a set's card, or "Resume that one"): the
  // saved timed sitting on this device, then the state is cleared.
  useEffect(() => {
    if (!location.state?.resumeDraft) return;
    navigate(location.pathname, { replace: true, state: null });
    if (engine.hasSavedSession) warmUp(loadScreens).then(engine.resumeSimulation).finally(() => setArriving(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  const activeBattleId = engine.config.battleId || searchParams.get('battleId');
  const { connected: battleConnected, participants, opponentProgress, graded, results, sittingSaved, answerKey, explanationKey, sendAnswer, submitResult, submitPending: battleSubmitPending, rejoin: rejoinBattle } = useBattleSocket(activeBattleId);

  // Leaving the review for setup: a clean config (no battle id, board section
  // or retake), and the battle id out of the URL, which otherwise kept the
  // battle socket open and the next mock waiting on it.
  const exitReview = () => {
    if (showBoardResult) leaveBoardResults();
    engine.resetToSetup();
    if (searchParams.get('battleId')) setSearchParams({}, { replace: true });
  };

  // A battle that isn't running for this player (not started, already
  // submitted, over, or not theirs) opens its battle room instead, which shows
  // where it stands: the exam room would have restarted it from scratch.
  useEffect(() => {
    const bId = searchParams.get('battleId');
    if (bId && !engine.session.isActive && !engine.session.loading) {
        engine.startMultiplayerBattle(bId).then((status) => {
          if (status && status !== 'started' && status !== 'error') navigate(`/battle/${bId}`, { replace: true });
        });
    }
  }, [searchParams]);

  // Stream each answered/changed question to the server, which grades it
  // against its own key and broadcasts opponent progress. Battle questions
  // are sanitized (no `answer` field), so grading can't happen client-side.
  // On every (re)connect everything is sent again: an answer given while the
  // connection was down reaches the server, and one it already has (the
  // answers restored on a rejoin) is ignored there, keeping its first time.
  const lastSentAnswersRef = useRef({});
  useEffect(() => { lastSentAnswersRef.current = {}; }, [activeBattleId, battleConnected]);
  useEffect(() => {
    if (!activeBattleId || !battleConnected || !engine.session.isActive || engine.session.isFinished) return;

    for (const [idx, ans] of Object.entries(engine.session.answers)) {
      if (lastSentAnswersRef.current[idx] === ans) continue;
      lastSentAnswersRef.current[idx] = ans;
      const q = engine.session.questions[idx];
      // getElapsedMs: every Battle attempt in production recorded
      // timeSpentMs=0 (100%, confirmed against the live DB) — sendAnswer's
      // parameter defaulted to 0 and this call site never passed anything,
      // because the engine's internal timing ref wasn't exposed at all until
      // now. Number(idx) since Object.entries keys are strings.
      if (q?.id) sendAnswer(q.id, ans, engine.session.confidences?.[idx] || 'UNRATED', engine.getElapsedMs(Number(idx)));
    }
  }, [engine.session.answers, activeBattleId, battleConnected]);

  // Bookmark persistence lives in the engine's toggleBookmark (it owns the
  // in-exam bookmark Set + draft), so it saves to /api/bookmarks directly —
  // no separate handler is threaded down here.

  // On finish, hand the server the full attempt list (covers answers it may
  // have missed during a disconnect). The server re-grades everything and
  // computes score/total/timing itself — nothing score-like leaves the client.
  useEffect(() => {
    if (activeBattleId && engine.session.isFinished && engine.session.diagnostics?.pending) {
      submitResult(engine.session.diagnostics.pendingAttempts || []);
      useBattleWait.getState().startWait(activeBattleId, currentUser?.uid);
    }
  }, [engine.session.isFinished, activeBattleId]);

  // The server finishes the battle by `resultsBy` whoever is left; its timer
  // tells everyone connected. Ask once just after, in case the server
  // restarted and lost the timer (the ask makes it finish the battle).
  const resultsBy = engine.session.diagnostics?.pending ? engine.session.diagnostics.resultsBy : null;
  useEffect(() => {
    if (!activeBattleId || !resultsBy) return undefined;
    const t = setTimeout(() => rejoinBattle(), Math.max(0, resultsBy - Date.now()) + 5000);
    return () => clearTimeout(t);
  }, [activeBattleId, resultsBy, rejoinBattle]);

  // Server ack for our own submission — authoritative score while opponents
  // are still playing.
  useEffect(() => {
    if (activeBattleId && graded) engine.applyServerScore(graded);
  }, [graded, activeBattleId]);

  // battle-complete revealed the answer + explanation keys — unlock the full
  // per-question review (correct answers, offline solutions, blind spots).
  useEffect(() => {
    if (activeBattleId && answerKey && engine.session.isFinished) {
      engine.applyBattleGrades(answerKey, explanationKey);
      useBattleWait.getState().endWait(activeBattleId);
    }
  }, [answerKey, explanationKey, activeBattleId, engine.session.isFinished]);

  // The statistics are saved a moment after the places: fetch the canonical
  // analytics then, so the dashboard is fresh the moment the user goes there
  // (mirrors the gauntlet's post-grade refetch).
  useEffect(() => {
    if (activeBattleId && sittingSaved && engine.session.isFinished) {
      if (currentUser?.uid) {
        getAnalyticsProfile(currentUser.uid).then((fresh) => {
          if (fresh?.data) {
            useStore.getState().setStats({
              ...useStore.getState().stats,
              ...fresh.data.profile,
              activityCalendar: fresh.data.activityCalendar,
              microTopics: normalizeMicroTopics(fresh.data.microTopics, useStore.getState().dynamicTOS),
              matrix: fresh.data.matrix,
            });
          }
        }).catch(() => {});
      }
    }
  }, [sittingSaved, activeBattleId, engine.session.isFinished, currentUser?.uid]);

  // Layout is chosen HERE, not by the route (App.jsx doesn't wrap this page
  // in either layout). Only a running exam gets the distraction-free
  // ExamLayout and its "exam in progress" banner. Setup, the break between
  // full-board sections and the results get the normal app chrome: the
  // results used to keep the red exam banner after the exam had ended.
  const inExamMode = engine.session.isActive && !engine.session.isFinished && !showBoardBreak;
  const Layout = inExamMode ? ExamLayout : MainLayout;

  // Switching layouts remounts the page body; start the results at the top,
  // not at the last question's scroll position.
  useEffect(() => {
    if (engine.session.isFinished) window.scrollTo?.(0, 0);
  }, [engine.session.isFinished]);

  // One frame for whichever screen shows. The screens (setup, the full-board
  // break, the exam, the results above their review) render into it rather
  // than each owning a <Page>: they are composed together here, and nested
  // pages doubled the top inset and the gaps. Setup reads at reading width,
  // the break is a short form, the exam and its results take the wide frame.
  const showSetup = !showBoardBreak && !engine.session.isActive && !engine.session.isFinished;
  const pageWidth = showBoardBreak ? 'narrow' : showSetup ? 'reading' : 'wide';

  const content = (
    <Page width={pageWidth}>

      {/* The opponents card just vanished when the connection dropped. Answers
          are kept and sent again on reconnecting. */}
      {activeBattleId && !battleConnected && engine.session.isActive && !engine.session.isFinished && (
        <div role="status" className="self-center">
          <StatusPill tone="amber">Reconnecting… your answers are safe</StatusPill>
        </div>
      )}

      {activeBattleId && battleConnected && opponentProgress.length > 0 && engine.session.isActive && !engine.session.isFinished && (
        <Card
          padding="sm"
          className="flex flex-col gap-3 shadow-sm animate-in fade-in"
          style={{ borderColor: 'color-mix(in srgb, var(--color-reeRed) 30%, transparent)' }}
        >
          <span className="text-micro font-black uppercase tracking-widest text-reeRed-text flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-reeGreen animate-pulse"></span> Live Opponents
          </span>
          <div className="flex flex-wrap gap-3">
            {opponentProgress.map(op => (
              <div key={op.id} className="bg-bg border border-border2 rounded-[var(--radius-default)] px-3 py-2 flex items-center gap-3 min-w-0">
                <span className="text-xs font-bold text-textMain truncate max-w-[120px]">{op.displayName}</span>
                <span className="text-xs font-mono text-reeCyan-text">{op.itemsAnswered} ans</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {showBoardBreak && (
        <FullBoardBreak
          board={board}
          hasDraft={boardDraft && !engine.session.isActive}
          loading={engine.session.loading}
          onContinue={continueFullBoard}
          onResumeDraft={engine.resumeSimulation}
          onAbandon={abandonFullBoard}
          onBack={sectionJustFinished ? undefined : () => setBoardOpen(false)}
        />
      )}

      {showBoardBanner && (
        <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between" role="region" aria-label="Full PRC board in progress">
          <div className="flex items-start gap-3 min-w-0">
            <Layers size={18} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: 'var(--accent-text)' }} />
            <div className="min-w-0">
              <p className="text-sm font-medium text-textMain">You have a full PRC board in progress</p>
              <p className="text-xs text-muted2">
                {board.sectionIndex} of {FULL_BOARD_SECTIONS.length} sections done. Next: {toDisplaySubject(FULL_BOARD_SECTIONS[board.sectionIndex])}.
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => setBoardOpen(true)}>Continue the board</Button>
        </Card>
      )}

      {showBoardResult && board && <FullBoardResults board={board} />}

      {showSetup && arriving && <Skeleton className="h-96" />}
      {showSetup && !arriving && (
        <SimulatorConfig
            initialProfile={searchParams.get('profile')}
            onStartFullBoard={beginFullBoard}
            config={engine.config}
            setConfig={engine.setConfig}
            session={engine.session}
            startSimulation={engine.startSimulation}
            engine={engine}
        />
      )}

      {engine.session.isFinished && !showBoardBreak && (
        <Suspense fallback={<Skeleton className="h-64" />}><SimulatorDiagnostics
            onExit={showBoardResult ? leaveBoardResults : undefined}
            headingLevel={showBoardResult ? 2 : 1}
            session={engine.session}
            engine={engine}
            isBattle={!!activeBattleId}
            battle={activeBattleId ? { participants, results, sittingSaved } : null}
            submitPending={!!activeBattleId && battleSubmitPending}
            onCheckResults={activeBattleId ? rejoinBattle : undefined}
        /></Suspense>
      )}

      {(engine.session.isActive || engine.session.isFinished) && !showBoardBreak && (
        <Suspense fallback={<Skeleton className="h-96" />}><SimulatorActive
          engine={engine}
          formatTime={formatTimerMinutes}
          onExitReview={exitReview}
          onLeave={() => navigate('/exams?tab=assigned')}
          isOnline={isOnline}
        /></Suspense>
      )}
    </Page>
  );

  // In an exam the floating Pomodoro (MainLayout) is gone; its owner clock
  // still has to end a running focus block on time.
  return <Layout>{inExamMode && <PomodoroOwner />}{content}</Layout>;
}