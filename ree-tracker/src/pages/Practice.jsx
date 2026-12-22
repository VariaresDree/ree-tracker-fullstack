// src/pages/Practice.jsx
//
// Practice: the setup screen (presets, due reviews, a custom session), the
// running session, and the summary when it ends. Other screens start a
// session here with launchPractice(navigate, preset).
import { Suspense, useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import LatexRenderer from '../components/LatexRenderer';
import Scratchpad from '../components/Scratchpad';
import { lazy } from '../utils/lazyWithRetry';
import { Button, Badge, Modal, Page, QuestionSurface } from '../components/ui';
import ItemActions from '../components/exam/ItemActions';
import KeyLegend from '../components/exam/KeyLegend';
import SessionActions from '../components/exam/SessionActions';
import SessionBar from '../components/exam/SessionBar';
import { COPY, KEYS } from '../features/quiz/examCopy';
import { ITEM_FOCUS_CLASS, useItemFocus } from '../hooks/useItemFocus';
import ReviewSetup from '../features/active-recall/ReviewSetup';
import SessionSummary from '../features/active-recall/SessionSummary';
import { drillPreset, itemsPreset, todayLoopPreset } from '../features/active-recall/presets';
import MCQMode from '../features/active-recall/MCQMode';
import FlashcardMode from '../features/active-recall/FlashcardMode';
import LoopCardStep from '../features/active-recall/LoopCardStep';
import QuestionTimer from '../features/active-recall/QuestionTimer';
import { useReviewSession } from '../features/active-recall/useReviewSession';
import SolutionPanel from '../features/quiz/SolutionPanel';
import { explanationKey } from '../services/aiExplanations';
import NoteButton, { NoteView } from '../features/notebook/NoteButton';
import { questionTarget } from '../features/notebook/targets';
import TopicCardsLink from '../features/reference/TopicCardsLink';
import { shouldIgnoreHotkey } from '../utils/hotkeys';

// Only when asked for: a calculator most sessions never open.
const ToolsSheet = lazy(() => import('../features/conversion/ToolsSheet'));

export default function Practice() {
  const isOnline = useNetworkStatus();
  const { currentUser } = useAuth();
  
  const {
    config, session, setSession, questionStartedAt, bookmarks,
    startSession, endSession, loadNextQuestion, 
    handleAnswerSelection, handleFlashcardReveal, handleFlashcardRating, markCardRated,
    toggleBookmark, handleFlagQuestion, explainQuestion, safeTOS, isSubmitting,
    lastSummary, clearSummary, aiText, aiLoading,
    savedSession, resumeSession, discardSavedSession,
  } = useReviewSession(currentUser, isOnline);

  const [showScratchpad, setShowScratchpad] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const currentQ = session.questions[session.currentIndex];
  const itemRef = useItemFocus(session.currentIndex);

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
    const launch = session.isActive || session.loading ? Promise.resolve() : startSession(preset);
    Promise.resolve(launch).finally(() => setLaunchingPreset(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  useEffect(() => {
    const handleKeyDown = (e) => {
        if (!session.isActive || !currentQ || showScratchpad || confirmEnd || shouldIgnoreHotkey(e)) return;
        const key = e.key.toLowerCase();
        // Enter on a focused button already activates it. Handling it here as
        // well advanced the question, and then the button's own click landed
        // on the next one.
        if (key === 'enter' && e.target?.closest?.('button, a, [role="button"]')) return;

        // MCQ option (1-4 / A-D) and confidence (Q/W/E) keys belong to
        // QuestionCard, which MCQMode renders with `hotkeys`. They were ALSO
        // bound here, so both listeners fired on one keypress and each staged an
        // attempt under its own uuid — every keyboard answer was stored twice.
        // The page keeps only what QuestionCard does not own: advancing.
        if (config.sessionMode === 'mcq') {
            if (session.isAnswered && (key === 'enter' || key === 'arrowright')) {
                loadNextQuestion();
            }
        }

        if (config.sessionMode === 'flashcard') {
            if (key === ' ' && !session.isFlipped) {
                e.preventDefault(); 
                handleFlashcardReveal();
            } else if (session.isFlipped && !session.isAnswered) {
                if (key === '1') handleFlashcardRating('again');
                if (key === '2') handleFlashcardRating('hard');
                if (key === '3') handleFlashcardRating('good');
                if (key === '4') handleFlashcardRating('easy');
            } else if (session.isAnswered && (key === 'enter' || key === 'arrowright')) {
                loadNextQuestion();
            }
        }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [session, config.sessionMode, showScratchpad, confirmEnd, currentQ, handleFlashcardReveal, handleFlashcardRating, loadNextQuestion]);


  if (launchingPreset && !session.isActive) {
      return (
        <div role="status" className="flex flex-col items-center justify-center gap-4 h-[60vh] text-[var(--accent-text)]">
          <span className="telemetry-spinner !w-10 !h-10 border-t-transparent" aria-hidden="true"></span>
          <span className="text-sm font-semibold">Starting your session…</span>
        </div>
      );
  }

  if (!session.isActive && lastSummary) {
      // A problem set (its items in order) stopped partway: the ones not reached.
      const { source, keepOrder, items: setItems = [] } = lastSummary.config || {};
      const reached = new Set(lastSummary.items.map((i) => i.question.id));
      const rest = source === 'items' && keepOrder ? setItems.filter((q) => !reached.has(q.id)) : [];
      return (
        <SessionSummary
          summary={lastSummary}
          loading={session.loading}
          onAgain={() => startSession(lastSummary.config)}
          restCount={rest.length}
          onRest={() => startSession(itemsPreset(rest, { keepOrder: true }))}
          onRetry={() => startSession(itemsPreset(lastSummary.items.filter((i) => !i.isCorrect).map((i) => i.question)))}
          onDrill={(t) => startSession(drillPreset({ topic: t.topic, subject: t.subject }))}
          onDone={clearSummary}
          onNextLoop={() => startSession(todayLoopPreset())}
        />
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

  if (!currentQ) return <div className="flex justify-center items-center h-64 text-[var(--accent-text)]"><span className="telemetry-spinner !w-12 !h-12"></span></div>;

  const isBookmarked = bookmarks.has(currentQ.id);

  // The adaptive set's questions arrive one at a time, so its length is the
  // target, not what has loaded so far.
  const total = session.target || session.questions.length;
  const isLastQuestion = session.currentIndex + 1 >= total;
  const itemActions = (
    <ItemActions
      onScratchpad={() => setShowScratchpad(!showScratchpad)}
      onTools={() => setShowTools(true)}
      reported={currentQ.isFlagged}
      onReport={handleFlagQuestion}
      bookmarked={isBookmarked}
      onBookmark={toggleBookmark}
      more
      moreItems={<NoteButton withLabel variant="secondary" className="w-full justify-start" type="question" targetId={currentQ.id} target={questionTarget(currentQ)} />}
    />
  );

  return (
    // The Scratchpad is fixed on the layer scale (index.css): a sheet on a
    // phone held upright, docked beside the question otherwise. Nothing here
    // may contain it: with `z-0` the bottom bar covered the bottom of the
    // sheet, and a stroke there left the session.
    <Page width="reading" className="relative md:isolate">
      {/* The setup and summary screens have their own h1; the running session
          had none, and its solution panel's heading sat under nothing. */}
      <h1 className="sr-only">Practice</h1>
      <Scratchpad isOpen={showScratchpad} onClose={() => setShowScratchpad(false)} persistKey={currentQ?.id ? `q:${currentQ.id}` : null} />
      {showTools && <Suspense fallback={null}><ToolsSheet onClose={() => setShowTools(false)} /></Suspense>}
      <Modal
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        title="End this session?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmEnd(false)}>Keep going</Button>
            <Button onClick={() => { setConfirmEnd(false); endSession(); }}>End and see summary</Button>
          </>
        }
      >
        <p className="text-sm text-textMain">
          You’ve answered {session.totalAnswered} of {total}. Your answers are saved; the rest of the questions are skipped.
        </p>
      </Modal>

      <SessionBar
        index={session.currentIndex}
        total={total}
        noun="Question"
        action={(
          <Button variant="ghost" tone="danger" size="sm" className="shrink-0" onClick={() => (session.totalAnswered > 0 ? setConfirmEnd(true) : endSession())} disabled={isSubmitting}>
            End session
          </Button>
        )}
        detail={session.totalAnswered > 0 && (
          <span className="shrink-0 text-xs text-muted2 tabular-nums max-[359px]:hidden">
            <span style={{ color: 'var(--accent-success)' }} className="font-semibold">{session.correctHits}</span>/{session.totalAnswered} correct
          </span>
        )}
      >
        <span className="hidden sm:contents">
          <Badge tone={config.sessionMode === 'mcq' ? 'velocity' : 'signal'}>
            {config.sessionMode === 'mcq' ? 'MCQ' : 'Flashcards'}
          </Badge>
        </span>
        {/* Labelled: a bare "02:41" didn't say it was this question's time, or
            why it turns red (past three minutes, the board's slowest pace). */}
        <div className="flex flex-col items-end leading-tight">
          <span className="text-micro text-muted2 max-sm:sr-only">This question</span>
          <QuestionTimer
            key={questionStartedAt}
            startedAt={questionStartedAt}
            running={!session.isAnswered && !session.isFlipped && !session.isFinished}
          />
        </div>
        <KeyLegend keys={config.sessionMode === 'mcq' ? KEYS.practice : KEYS.flashcards} />
      </SessionBar>

      {session.offlineNote && <p role="status" className="text-xs text-muted2 min-w-0">{session.offlineNote}</p>}
      {/* Says why a question seen before is back in an ordinary set (mixDue). */}
      {currentQ.dueReview && <p className="text-xs text-muted2 min-w-0"><Badge tone="signal">Due review</Badge> From your review pile.</p>}
      <div ref={itemRef} tabIndex={-1} className={ITEM_FOCUS_CLASS}>
      <QuestionSurface className="overflow-hidden transition-colors duration-700">

          {/* Prompt + subject eyebrow + Item N badge are owned by QuestionCard
              (inside MCQMode below) — the standalone block that used to live
              here rendered them a second time, hence the visible duplicate.
              Item action icons (scratchpad / flag / bookmark) are injected
              through QuestionCard's `headerSlot` so they sit next to the
              eyebrow with no overlap. */}

          {currentQ.kind === 'card' ? (
              // A formula card due for review, in Today's loop: rated, not answered.
              <LoopCardStep key={currentQ.id} card={currentQ.card} rated={session.isAnswered} onRated={markCardRated} />
          ) : config.sessionMode === 'mcq' ? (
              <MCQMode
                  session={session}
                  setSession={setSession}
                  handleAnswerSelection={handleAnswerSelection}
                  headerSlot={itemActions}
              />
          ) : (
              // Flashcard mode still has its own flip surface; the prompt
              // rendering there is handled inside FlashcardMode.
              <>
                  <div className="flex justify-end mb-4">{itemActions}</div>
                  <div className="text-xl sm:text-2xl font-medium text-textMain leading-relaxed relative z-10 mb-10 overflow-x-auto math-scroll-mobile drop-shadow-sm [&_p]:!m-0 [&_.katex-display]:!m-0 [&_.katex-display]:!py-0">
                      <LatexRenderer content={currentQ.text || currentQ.question} />
                  </div>
                  <FlashcardMode session={session} handleFlashcardReveal={handleFlashcardReveal} handleFlashcardRating={handleFlashcardRating} />
              </>
          )}

          {session.isAnswered && currentQ.kind !== 'card' && (
              <div className="mt-10 pt-8 border-t border-border2/40 flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 relative z-10">
                  
                  <SolutionPanel
                      key={explanationKey(currentQ)}
                      question={currentQ}
                      isOnline={isOnline}
                      aiText={aiText}
                      aiLoading={aiLoading}
                      onExplain={(force) => explainQuestion(currentQ, { force })}
                      headingLevel={2}
                      defaultOpen
                  />
                  {/* A miss: the formula cards for its topic, when it has any. */}
                  {session.wrongSelection != null && (
                      <TopicCardsLink topicId={currentQ.topicId} topic={currentQ.subtopic || currentQ.topic} subject={currentQ.subject} />
                  )}
                  <NoteView type="question" targetId={currentQ.id} target={questionTarget(currentQ)} />
              </div>
          )}
      </QuestionSurface>
      </div>

      {session.isAnswered && (
          <SessionActions className="justify-end">
              <Button className="max-sm:w-full" tone={isLastQuestion ? 'success' : 'accent'} onClick={loadNextQuestion} loading={session.fetchingNext}>
                  {isLastQuestion ? COPY.finish : COPY.next}
              </Button>
          </SessionActions>
      )}
    </Page>
  );
}