// src/features/board-simulator/useSimulatorEngine.js
//
// A mock from setup to results, and the exam room of a battle: the state, the clock and what the
// learner does. Its parts are beside it: drawing a paper (examPool), the saved draft (simDraft),
// grading and results (sitting), sending it (sendSitting) and opening a battle (battleRoom).
import { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { deriveVerdict, newSittingKey } from '@ree/shared';
import { fetchMultiplayerBattle } from '../../services/dbQueries';
import { removeBookmark, saveBookmark } from '../../services/bookmarks';
import { reportQuestion } from '../../services/reportQuestion';
import { useStore } from '../../store/useStore';
import { useEngineActionsSlice } from '../../store/slices';
import { presentOptions } from '../quiz/presentOptions';
import { computeBattleDiagnostics } from './battleGrades';
import { openRoom, roomStatus } from './battleRoom';
import { buildExamPool } from './examPool';
import { FULL_BOARD_SECTIONS, loadFullBoard, recordSection } from './fullBoard';
import { setupConfig } from './profiles';
import { sendSitting } from './sendSitting';
import { clearDraft, draftMeta, hasDraft, readDraft, saveDraft } from './simDraft';
import { examMetaOf, gradeSitting, lockIn, sittingResults } from './sitting';

// `screens`: loads the exam's screens (pages/BoardSimulator). The clock starts after them, and not at all if they can't be had.
export const useSimulatorEngine = (currentUser, isOnline, { screens = null } = {}) => {
  // Narrow, stable-reference slice — no whole-store subscription on the
  // per-answer hot path (see useEngineActionsSlice).
  const { dynamicTOS, setStats, startSession: startStoreSession, endSession: endStoreSession } = useEngineActionsSlice();

  const [config, setConfig] = useState({
    mode: 'subject', subject: 'EE', count: 20, isPrcStandard: false, source: 'library', timeLimitMins: 30, cognitiveFocus: 'mixed'
  });

  const [session, setSession] = useState({
    isActive: false, isFinished: false, questions: [], answers: {},
    confidences: {}, loading: false, error: '', diagnostics: null
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  // The exam deadline as an ABSOLUTE epoch-ms timestamp. It changes only when a
  // run starts, resumes or ends — never once per second.
  //
  // This replaced a `timeRemaining` state that was set every second. That state
  // lives in the hook the PAGE consumes, so each tick reconciled the entire exam
  // tree: SimulatorActive, QuestionCard and its KaTeX subtree, and
  // ExamNavigator's one button per question (~100 for a PRC mock). At 3,600
  // ticks an hour for up to six hours, on the low-end Android devices this app
  // targets, that was the single largest avoidable render cost in the product.
  // The visible countdown now belongs to <ExamClock>, which derives it from this
  // value and re-renders only itself.
  const [examEndTime, setExamEndTime] = useState(null);

  // Wall-clock of the last draft autosave, so the cadence survives tab throttling.
  const AUTOSAVE_EVERY_MS = 5000;
  const lastAutosaveRef = useRef(0);

  // Seconds left right now, read imperatively for submit-time arithmetic.
  // Derived from the deadline rather than from state, so it is correct even
  // between ticks and after a throttled background tab.
  const remainingSecsNow = () => (endTimeRef.current
    ? Math.max(0, Math.round((endTimeRef.current - Date.now()) / 1000))
    : 0);
  const [showTime, setShowTime] = useState(true);
  const [bookmarks, setBookmarks] = useState(new Set()); 
  // Items marked for review in this sitting: a flag for the learner, separate
  // from Save to bookmarks (which writes to the account). It used to be the
  // only kind of mark, so marking an item to come back to saved it to
  // Library › Bookmarks for good. Kept in the draft and sent with the sitting,
  // so the review's "Marked" filter can show them.
  const [marked, setMarked] = useState(new Set());
  // The sitting's full time, for the toolbar's pace indicator.
  const [examTotalSecs, setExamTotalSecs] = useState(0);
  
  const [hasSavedSession, setHasSavedSession] = useState(hasDraft);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [timeIsUp, setTimeIsUp] = useState(false);

  // HIGH-PERFORMANCE REFS
  const endTimeRef = useRef(null);
  const questionsRef = useRef([]);
  const timeSpentPerQuestion = useRef({});
  const lastActiveTime = useRef(Date.now());
  const totalExamTime = useRef(0);
  const currentAnswersRef = useRef({});
  const currentConfidencesRef = useRef({});
  // A battle's close (its time limit plus the server's grace) on this device's
  // clock: when the results are due at the latest.
  const battleClosesAtRef = useRef(null);

  // Refs mirror the mutable pieces of exam state so the autosave draft never
  // closes over a stale snapshot. The timer effect below only re-subscribes on
  // isActive/isFinished, so without these refs its interval kept persisting the
  // INITIAL empty-answers `session` — a crash-resume then restored zero answers.
  const currentIndexRef = useRef(0);
  const configRef = useRef(config);
  // This sitting's id: its session on the server, and the key of the order its
  // choices are shown in (the review rebuilds the order from it). Kept in the
  // draft, so a resume submits under the same id.
  const sittingIdRef = useRef(null);
  const bookmarksRef = useRef(bookmarks);
  const markedRef = useRef(marked);
  useEffect(() => { markedRef.current = marked; }, [marked]);
  useEffect(() => { configRef.current = config; }, [config]);
  useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);
  useEffect(() => { bookmarksRef.current = bookmarks; }, [bookmarks]);

  // Single source of truth for the resumable draft. Reads ONLY refs, so it is
  // safe to call from anywhere (timer tick, per-answer, index change) without
  // stale-closure risk, and it persists currentIndex so resume lands on the
  // right item. Skipped for battles (server-authoritative, not resumable here).
  const persistDraft = () => {
    if (configRef.current?.battleId) return;
    if (!questionsRef.current?.length) return;
    saveDraft({
      config: configRef.current,
      questions: questionsRef.current,
      answers: currentAnswersRef.current,
      confidences: currentConfidencesRef.current,
      currentIndex: currentIndexRef.current,
      // Per-question timing MUST be part of the draft. Without it a resumed
      // exam submitted every pre-crash item with the hardcoded 10s fallback,
      // poisoning per-topic speed averages, "avg time / question" and the
      // chrono-anomaly detector. The Gauntlet draft has always carried this.
      timeSpent: { ...timeSpentPerQuestion.current },
      totalExamTime: totalExamTime.current,
      endTime: endTimeRef.current,
      bookmarks: Array.from(bookmarksRef.current || []),
      marked: Array.from(markedRef.current || []),
      sittingId: sittingIdRef.current,
      savedAt: Date.now(),
    });
  };

  // 🚀 ABSOLUTE TIMER: Decoupled from React State Loop
  useEffect(() => {
    let interval = null;
    if (session.isActive && !session.isFinished) {
      if (!endTimeRef.current && examEndTime) {
          endTimeRef.current = examEndTime;
      }
      
      // Ticks at 1s for accurate expiry, but deliberately sets NO state on a
      // normal tick — so it costs one comparison and zero re-renders. Expiry and
      // the periodic autosave are the only things a tick still needs to drive.
      interval = setInterval(() => {
        const now = Date.now();
        const timeLeft = Math.max(0, Math.floor((endTimeRef.current - now) / 1000));

        if (timeLeft <= 0) {
            clearInterval(interval);
            endTimeRef.current = null;
            setTimeIsUp(true); 
        } else if (now - lastAutosaveRef.current >= AUTOSAVE_EVERY_MS) {
            // Elapsed-time check, not `timeLeft % 5 === 0`. Under a hidden tab the
            // browser throttles this interval to roughly 1/minute, so timeLeft
            // fell by ~60 per tick and the modulo matched only about a fifth of
            // the time — the "autosaves every 5s" guarantee quietly did not hold
            // in exactly the situation (tab in the background) where a crash is
            // most likely.
            lastAutosaveRef.current = now;
            persistDraft();
        }
      }, 1000);
    } else {
        endTimeRef.current = null;
    }
    return () => clearInterval(interval);
    // examEndTime is a real dependency: the effect seeds endTimeRef from it. It
    // only changes on start/resume/finish — which already flip isActive — so
    // including it re-arms the interval exactly when the deadline moves and
    // never mid-exam.
  }, [session.isActive, session.isFinished, examEndTime]);

  useEffect(() => {
      if (timeIsUp) {
          submitExam({ timedOut: true });
          setTimeIsUp(false);
      }
  }, [timeIsUp]);

  const startSimulation = async (overrideConfig = null) => {
    // Only a real config object overrides — never a click event.
    const runConfig = overrideConfig?.mode ? overrideConfig : config;
    // A retake's questions build the pool but are never stored in the config
    // or the draft (the draft already holds the questions).
    // eslint-disable-next-line no-unused-vars
    const { retakeQuestions, ...storedConfig } = runConfig;
    if (runConfig !== config) setConfig(storedConfig);
    setSession(prev => ({ ...prev, loading: true, error: '' }));
    try {
      const [built] = await Promise.all([buildExamPool(runConfig, { dynamicTOS, isOnline }), screens?.()]);
      const { timeLimitSecs } = built;
      // This sitting's id keys the order of every question's choices: random
      // per sitting, kept through a resume (the draft holds the questions as
      // shown), and rebuilt by the sitting's review. A full-board section
      // shares the board's id, as the server grades the three as one sitting.
      const sittingId = runConfig.fullBoard?.sessionId || newSittingKey();
      sittingIdRef.current = sittingId;
      const pool = built.pool.map((q) => presentOptions(q, sittingId));
      
      timeSpentPerQuestion.current = {};
      currentAnswersRef.current = {};
      currentConfidencesRef.current = {};
      questionsRef.current = pool;
      lastActiveTime.current = Date.now();
      totalExamTime.current = timeLimitSecs;
      endTimeRef.current = Date.now() + timeLimitSecs * 1000;

      // Bracket the session in the store so the eventual submit uses a real
      // sessionId (one ExamSession upserted on the backend, not a phantom
      // UUID per submit).
      // A full-board section reuses the board's session id, so the server
      // grades all three sections as one sitting.
      startStoreSession({ mode: 'BOARD_SIM', subject: runConfig.subject, sessionId: sittingId });
      
      const newState = { 
        isActive: true, isFinished: false, questions: pool, answers: {}, 
        confidences: {}, loading: false, error: '', diagnostics: null 
      };

      setSession(newState);
      setCurrentIndex(0); 
      setExamEndTime(endTimeRef.current);
      setBookmarks(new Set());
      setMarked(new Set());
      setExamTotalSecs(timeLimitSecs);
      setIsSubmitting(false);
      
      currentIndexRef.current = 0;
      bookmarksRef.current = new Set();
      markedRef.current = new Set();
      configRef.current = storedConfig;
      persistDraft();
      setHasSavedSession(true);
    } catch (err) {
      setSession(prev => ({ ...prev, loading: false, error: err.message }));
      toast.error(err.message);
    }
  };

  const resumeSimulation = () => {
    if (!hasDraft()) return;
    try {
      const parsed = readDraft();
      const { questions, answers, confidences, currentIndex: resumedIndex } = parsed;

      setConfig(parsed.config);
      configRef.current = parsed.config;
      // Back under this sitting's id: a Practice session since may have moved
      // the store's. (Older drafts have none; they keep the store's, and their
      // choices weren't in the seeded order, so their review says so.)
      sittingIdRef.current = parsed.sittingId || null;
      if (parsed.sittingId) {
        startStoreSession({ mode: 'BOARD_SIM', subject: parsed.config?.subject, sessionId: parsed.sittingId });
      }
      setSession({
        isActive: true, isFinished: false, questions, answers, confidences,
        loading: false, error: '', diagnostics: null,
      });
      setCurrentIndex(resumedIndex);
      currentIndexRef.current = resumedIndex;

      endTimeRef.current = parsed.endTime;
      setExamEndTime(endTimeRef.current);

      totalExamTime.current = parsed.totalExamTime || remainingSecsNow();
      questionsRef.current = questions;
      currentAnswersRef.current = answers;
      currentConfidencesRef.current = confidences;
      const bm = parsed.bookmarks || [];
      setBookmarks(new Set(bm));
      bookmarksRef.current = new Set(bm);
      const mk = new Set(parsed.marked || []);
      setMarked(mk);
      markedRef.current = mk;
      setExamTotalSecs(totalExamTime.current);

      timeSpentPerQuestion.current = parsed.timeSpent || {};

      lastActiveTime.current = Date.now();
      // The draft is deliberately NOT deleted here. Deleting on resume left a
      // window (until the next autosave) where a second crash lost the entire
      // exam. It is cleared only once the attempts are durably synced or
      // queued, at the end of submitExam. The Gauntlet resume path does the
      // same, for the same reason.
      setHasSavedSession(false);
      toast.success("Mock restored. Picking up where you left off.");
    } catch {
      clearDraft();
      setHasSavedSession(false);
      toast.error("Your saved mock board couldn't be read, so it starts fresh.");
    }
  };

  const handleSelectOption = (opt) => {
      const newAnswers = { ...session.answers, [currentIndex]: opt };
      currentAnswersRef.current = newAnswers;
      setSession(prev => ({ ...prev, answers: newAnswers }));
      persistDraft();
  };

  // Elapsed ms for question `idx` as of RIGHT NOW — the accumulated total
  // from prior visits (timeSpentPerQuestion.current, only flushed on
  // handleIndexChange/submitExam) PLUS the running delta since the question
  // became active, mirroring the flush math above rather than duplicating a
  // second copy of it. Exists so callers outside this hook (multiplayer
  // Battle's live per-question `sendAnswer`) can attach a real timing value
  // instead of silently defaulting to 0 — every recorded Battle attempt was
  // 0ms before this, because `useBattleSocket.sendAnswer`'s only caller never
  // had access to this internal ref at all.
  const getElapsedMs = (idx) => {
    const banked = timeSpentPerQuestion.current[idx] || 0;
    const running = idx === currentIndex ? Date.now() - lastActiveTime.current : 0;
    return banked + running;
  };

  const handleSelectConfidence = (level) => {
      currentConfidencesRef.current[currentIndex] = level;
      setSession(prev => ({ ...prev, confidences: { ...prev.confidences, [currentIndex]: level } }));
      persistDraft();
  };

  const handleIndexChange = (newIdx) => {
    const now = Date.now();
    timeSpentPerQuestion.current[currentIndex] = (timeSpentPerQuestion.current[currentIndex] || 0) + (now - lastActiveTime.current);
    setCurrentIndex(newIdx);
    currentIndexRef.current = newIdx;
    lastActiveTime.current = now;
    persistDraft();
  };

  const toggleMarked = (idx) => {
    const next = new Set(markedRef.current);
    if (next.has(idx)) next.delete(idx); else next.add(idx);
    markedRef.current = next;
    setMarked(next);
    persistDraft();
  };

  const toggleBookmark = (idx) => {
    // The Set holds indices for the in-exam UI state (draft-persisted so a
    // reload keeps the marks). Also PERSIST to /api/bookmarks so the item
    // actually reaches the Materials → Bookmark Vault — the local Set alone
    // never left the client.
    const had = bookmarksRef.current.has(idx);
    const next = new Set(bookmarksRef.current);
    if (had) next.delete(idx); else next.add(idx);
    bookmarksRef.current = next;
    setBookmarks(next);
    persistDraft();

    const q = session.questions?.[idx];
    if (!q?.id) { toast.success(had ? "Bookmark removed." : "Bookmarked."); return; }
    const write = had ? removeBookmark(currentUser?.uid, q.id) : saveBookmark(currentUser?.uid, { questionId: q.id });
    write
      .then(() => toast.success(had ? "Bookmark removed." : "Bookmarked — find it in Library › Bookmarks."))
      .catch(() => {
        // Roll the UI Set back to match the server.
        const revert = new Set(bookmarksRef.current);
        if (had) revert.add(idx); else revert.delete(idx);
        bookmarksRef.current = revert;
        setBookmarks(revert);
        persistDraft();
        toast.error("Bookmark failed.");
      });
  };

  const submitExam = async ({ timedOut = false } = {}) => {
    if (isSubmitting || session.isFinished) return;
    setIsSubmitting(true);
    const loadingToastId = toast.loading("Submitting your exam…");

    try {
        // NOTE: the draft in localStorage is intentionally left in place until
        // the attempts are durably synced or queued (see the end of this try
        // block). Clearing it here meant a non-network failure — a 500, a 401,
        // a malformed response — discarded the draft AND the in-memory attempt
        // payload, losing a full board exam with a toast that claimed results
        // were "saved locally".
        const now = Date.now();
        timeSpentPerQuestion.current[currentIndex] = (timeSpentPerQuestion.current[currentIndex] || 0) + (now - lastActiveTime.current);
        // Read the remaining time BEFORE the deadline is cleared — the two
        // timeTakenActual computations below depend on it, and they used to read
        // a `timeRemaining` state that survived this line.
        const remainingAtSubmit = remainingSecsNow();
        endTimeRef.current = null;
        setExamEndTime(null);

        const finalQs = questionsRef.current;
        const finalAns = currentAnswersRef.current;
        const sat = { questions: finalQs, answers: finalAns, confidences: currentConfidencesRef.current, timeSpent: timeSpentPerQuestion.current };

        // BATTLE MODE: questions arrive sanitized (no answer keys), so local
        // grading is impossible — and telemetry is persisted server-side by
        // the battle socket (mode BATTLE), so syncing here would double-count
        // attempts. Lock in the answers, hand the attempt list to the socket
        // layer (via diagnostics.pendingAttempts), and wait for the server's
        // battle-graded / battle-complete events to fill in the real score.
        if (config.battleId) {
            const timeTakenActual = totalExamTime.current - remainingAtSubmit;
            const { mappedQuestions, pendingAttempts } = lockIn(sat);

            setSession(prev => ({
                ...prev, isFinished: true, isActive: true, answers: finalAns,
                questions: mappedQuestions,
                diagnostics: {
                    pending: true, score: null, verdict: null,
                    timeTakenSecs: timeTakenActual, totalItems: finalQs.length,
                    correctItems: null, subjectScores: {}, weakTopics: [],
                    chronoAnomalies: [], blindSpots: [], pendingAttempts, timedOut,
                    unansweredItems: finalQs.filter((_, idx) => finalAns[idx] == null).length,
                    // The battle server records this player's sitting under
                    // battleId:uid; it opens for review once everyone is done.
                    sessionId: currentUser?.uid ? `${config.battleId}:${currentUser.uid}` : null,
                    // The server finishes the battle by then whoever is left.
                    resultsBy: battleClosesAtRef.current,
                },
            }));
            setCurrentIndex(0);
            toast.success('Answers locked in. Awaiting server grading…', { id: loadingToastId });
            return;
        }

        // Session's lifecycle id, not a fresh UUID per submit — the backend
        // upserts the ExamSession row keyed on this id, and the deterministic
        // clientAttemptId below makes a retried submit a no-op server-side.
        // A full-board section always reports under the board's session —
        // also after a crash-resume, when the store pointer may have moved on.
        const sessionId = config.fullBoard?.sessionId || sittingIdRef.current || useStore.getState().currentSessionId || crypto.randomUUID();
        const fullBoardSection = config.fullBoard ? config.fullBoard.sectionIndex : null;
        const isFullBoard = fullBoardSection !== null && fullBoardSection !== undefined;
        // Only the LAST section closes a full board; the earlier ones leave the
        // session open for the next section's attempts.
        const shouldFinalize = !isFullBoard || fullBoardSection === FULL_BOARD_SECTIONS.length - 1;
        const sectionMarkedIds = Array.from(markedRef.current || []).map((i) => finalQs[i]?.id).filter(Boolean);

        const graded = gradeSitting({ ...sat, sessionId });
        if (currentUser) {
            const examMeta = examMetaOf({
                config, sessionId, sittingId: sittingIdRef.current, isFullBoard, sectionMarkedIds,
                bankedSections: (isFullBoard && loadFullBoard()?.sections) || [],
            });
            await sendSitting({ uid: currentUser.uid, sessionId, subject: config.subject, attemptsPayload: graded.attemptsPayload, examMeta, shouldFinalize, isOnline, setStats });
        }

        const timeTakenActual = totalExamTime.current - remainingAtSubmit;
        const { score, verdict, mappedQuestions, diagnostics } = sittingResults({
            ...sat, config, graded, timeTakenActual, timedOut,
            // The review page reads this sitting back (Exams › Past sittings).
            // An earlier full-board section isn't reviewable until the board
            // is finished, so it has none.
            sessionId: shouldFinalize && currentUser ? sessionId : null,
        });

        // Full board: bank this section's result before revealing anything.
        // Keyed by section index, so a retried submit cannot skip a section.
        if (isFullBoard) {
            recordSection(loadFullBoard(), fullBoardSection, {
                correct: graded.correct, total: finalQs.length, timeTakenSecs: timeTakenActual,
                answered: finalQs.filter((_, idx) => finalAns[idx] != null).length,
                markedQuestionIds: sectionMarkedIds,
            });
        }

        setSession(prev => ({ 
            ...prev, isFinished: true, isActive: true, 
            score, verdict, diagnostics, answers: finalAns,
            questions: mappedQuestions 
        }));
        
        setCurrentIndex(0);

        // Only NOW is the draft safe to drop: the attempts and the finalise are
        // either on the server or sitting in the IndexedDB-backed outbox. If anything above threw, we fall into catch with the draft
        // still on disk and the Resume affordance still available.
        clearDraft();
        setHasSavedSession(false);

        toast.success('Exam graded and saved.', { id: loadingToastId });

    } catch (err) {
        toast.error(`Error: ${err.message}`, { id: loadingToastId });
    } finally {
        // Clear the session pointer in the store so the next simulation
        // start gets a fresh id (and any pending debounced queue drains).
        try { await endStoreSession(); } catch { /* best effort */ }
        setIsSubmitting(false);
    }
  };

  const handleFlagQuestion = async (reason) => {
    const currentQ = session.questions[currentIndex];
    if (!currentQ || !currentQ.id) return toast.error("Cannot flag dynamic items.");
    try {
        await reportQuestion(currentQ.id, reason);
        // So its button says "Already reported". Practice and the Gauntlet do
        // this; here a second tap just reported it again.
        const flag = (q) => (q.id === currentQ.id ? { ...q, isFlagged: true } : q);
        questionsRef.current = questionsRef.current.map(flag);
        setSession(prev => ({ ...prev, questions: prev.questions.map(flag) }));
        toast.success("Thanks — we'll review this question.");
    } catch { toast.error("Flag failed."); }
  };

  // Opens the exam room for a running battle the player is in, and resolves
  // to what happened: 'started', or why not — 'waiting' (not started yet),
  // 'completed', 'finished' (this player already submitted) or 'not-a-player'
  // — so the page can send them to the battle room instead.
  //
  // A player coming back (closed the app, lost signal, another device) gets
  // their saved answers back and the time actually left on the server's clock.
  // It used to restart with blank answers and the full time limit.
  const startMultiplayerBattle = async (battleId) => {
    setSession(prev => ({ ...prev, loading: true, error: '' }));
    try {
      // First: the time left is counted from the server's answer.
      await screens?.();
      const data = await fetchMultiplayerBattle(battleId);
      if (!data?.battle) throw new Error('Battle not found');

      const battle = data.battle;
      const status = roomStatus(battle);
      if (status !== 'started') {
        setSession(prev => ({ ...prev, loading: false }));
        return status;
      }

      const { pool, timeLimitSecs, timing, now, remainingMs, closesAt, answers, confidences, restored } = openRoom(battle, battleId, currentUser?.uid);
      battleClosesAtRef.current = closesAt;

      setConfig({
        mode: battle.config?.mode || 'custom',
        subject: battle.config?.subject || 'EE',
        count: pool.length,
        isPrcStandard: battle.config?.isPrcStandard || false,
        source: 'library',
        timeLimitMins: Math.round(timeLimitSecs / 60),
        cognitiveFocus: 'mixed',
        battleId,
        nightId: battle.nightId || null,
      });

      timeSpentPerQuestion.current = {};
      currentAnswersRef.current = answers;
      currentConfidencesRef.current = confidences;
      questionsRef.current = pool;
      lastActiveTime.current = now;
      totalExamTime.current = timeLimitSecs;
      // With no time left the timer's first tick submits what was saved.
      endTimeRef.current = now + remainingMs;

      setSession({
        isActive: true, isFinished: false, questions: pool, answers,
        confidences, loading: false, error: '', diagnostics: null
      });
      setCurrentIndex(0);
      setExamEndTime(endTimeRef.current);
      setBookmarks(new Set());
      setMarked(new Set());
      markedRef.current = new Set();
      setExamTotalSecs(timeLimitSecs);
      setIsSubmitting(false);
      gradesAppliedRef.current = false;

      const minsLeft = Math.ceil(remainingMs / 60000);
      if (restored > 0 || (timing && remainingMs < timeLimitSecs * 1000 - 60000)) {
        toast.success(`Back in the battle: ${restored} answer${restored === 1 ? '' : 's'} kept, ${minsLeft} min left.`);
      } else {
        toast.success(`Battle loaded: ${pool.length} items, ${minsLeft} min`);
      }
      return 'started';
    } catch (err) {
      setSession(prev => ({ ...prev, loading: false, error: err.message }));
      toast.error(err.message);
      return 'error';
    }
  };

  // Server ack for OUR submission (battle-graded): authoritative score before
  // the full answer key exists (opponents may still be playing). Keeps the
  // per-question review pending until applyBattleGrades.
  const applyServerScore = ({ score, total }) => {
    setSession(prev => {
      if (!prev.isFinished || !prev.diagnostics?.pending) return prev;
      const pct = total > 0 ? Math.round((score / total) * 100) : 0;
      // No per-subject breakdown is available yet at this point in a battle —
      // the full key arrives at battle-complete — so only the general average
      // can be judged. applyBattleGrades recomputes with the subject spread.
      const verdict = deriveVerdict(pct);
      return {
        ...prev, score: pct, verdict,
        diagnostics: { ...prev.diagnostics, score: pct, verdict, correctItems: score },
      };
    });
  };

  // battle-complete revealed the answer key — patch the sanitized questions
  // with real answers and compute the full local diagnostics for the review
  // screen. Also persists the local ledger record (skipped at submit time
  // because the score wasn't known yet).
  const gradesAppliedRef = useRef(false);
  const applyBattleGrades = (answerKey, explanationKey = null) => {
    if (!session.isFinished || !session.diagnostics?.pending || !answerKey) return;
    if (gradesAppliedRef.current) return;
    gradesAppliedRef.current = true;

    const { mappedQuestions, diagnostics } = computeBattleDiagnostics({
      questions: session.questions,
      answerKey,
      explanationKey: explanationKey || {},
      timeSpentPerQuestion: timeSpentPerQuestion.current,
      timeTakenSecs: session.diagnostics.timeTakenSecs || 0,
      oneSubject: config.mode === 'assigned',
    });

    setSession(prev => ({
      ...prev,
      questions: mappedQuestions,
      score: diagnostics.score,
      verdict: diagnostics.verdict,
      // Over what submitting recorded, not instead of it: the sitting's id (its
      // Review every item) and whether the clock ended it live there.
      diagnostics: { ...prev.diagnostics, ...diagnostics, pending: false, pendingAttempts: undefined },
    }));

    // No local record: the battle server records and finalises each
    // player's sitting, so it appears in server-side mock history.
  };

  // Back to the setup screen after a run, with a config fit to start the next
  // one: a battle id, a full-board section or a retake's questions left in it
  // used to carry into the next mock (it never graded, or was filed under the
  // old board).
  const resetToSetup = () => {
    const next = setupConfig(configRef.current);
    configRef.current = next;
    setConfig(next);
    setSession({ isActive: false, isFinished: false, questions: [], answers: {}, confidences: {}, loading: false, error: '', diagnostics: null });
    setCurrentIndex(0);
    currentIndexRef.current = 0;
    gradesAppliedRef.current = false;
    battleClosesAtRef.current = null;
  };

  return {
    config, setConfig, session, setSession,
    currentIndex, setCurrentIndex, examEndTime, remainingSecsNow, showTime, setShowTime,
    bookmarks, toggleBookmark, marked, toggleMarked, examTotalSecs, startSimulation, startMultiplayerBattle, handleSelectOption,
    handleSelectConfidence, handleIndexChange, submitExam, applyServerScore, applyBattleGrades,
    hasSavedSession, resumeSimulation, handleFlagQuestion, getElapsedMs,
    isSubmitting, resetToSetup, savedDraftMeta: draftMeta
  };
};