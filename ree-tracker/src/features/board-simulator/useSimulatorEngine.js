// src/features/board-simulator/useSimulatorEngine.js
import { isMultiTopic } from '../syllabus/topicPick';
import { useState, useEffect, useRef } from 'react';
import {
  fetchVaultQuestions,
  finalizeExamSession, syncTelemetryBatch, getAnalyticsProfile,
  fetchMultiplayerBattle, fetchSyllabusWeights, fetchBoardGroups
} from '../../services/dbQueries';
import { removeBookmark, saveBookmark } from '../../services/bookmarks';
import { loadAi } from '../../services/loadAi';
import { useStore } from '../../store/useStore';
import { normalizeMicroTopics } from '../../services/analyticsSync';
import { useEngineActionsSlice } from '../../store/slices';
import { shuffleArray } from '../../utils/shuffle';
import { applyFocusFilter, boardWeightedSample, deepestGroup, poolLimit, stratifiedSample } from './poolFilters';
import { groupsForDraw } from './drawModes';
import { computeBattleDiagnostics, oneSubjectScores, weakTopicsOf } from './battleGrades';
import { reportQuestion } from '../../services/reportQuestion';
import {
  deriveVerdict, gradeBoardExam, toDisplaySubject, apportionItems,
  PRC_EXAM_FORMAT, prcSectionSeconds, boardPaceSeconds, TIME_SINK_MS,
  newSittingKey, OPTION_ORDER_VERSION, battleOrderKey, battleQuestionOrder,
} from '@ree/shared';
import { presentOptions } from '../quiz/presentOptions';
import { setupConfig } from './profiles';
import { PRC_TIMES } from '../../config/examStandards';
import { FULL_BOARD_SECTIONS, loadFullBoard, recordSection } from './fullBoard';

// Confidence recorded for an item. An answered item with no confidence picked
// is MED (the neutral middle, as battles already did); an UNANSWERED item is
// LOW. It used to default to HIGH, which turned every blank into a
// "confidently wrong" blind spot and inflated the dashboard matrix.
// No confidence chosen (or no answer) is UNRATED; it was MED or LOW, which skewed calibration.
const confidenceFor = (answer, picked) => (answer != null ? (picked || 'UNRATED') : 'UNRATED');
import toast from 'react-hot-toast';
import { confidenceField } from '../../utils/confidence';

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
  
  const [hasSavedSession, setHasSavedSession] = useState(!!localStorage.getItem('ree_sim_cache'));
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
    try {
      localStorage.setItem('ree_sim_cache', JSON.stringify({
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
      }));
    } catch { /* quota / serialization — best effort */ }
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

  // 🚀 BULLETPROOF EXAM POOL BUILDER
  // `cfg` is passed explicitly by startSimulation: a caller that sets the
  // config and starts in one gesture (the full PRC board's next section) would
  // otherwise build the pool from the PREVIOUS render's config.
  const buildExamPool = async (cfg = config) => {
      const config = cfg;
      let pool = [];
      let timeLimitSecs = config.timeLimitMins * 60;
      // A PRC subject sitting is that subject's board item count; the blended
      // mock is 100 items split by syllabus weight.
      const totalCount = config.isPrcStandard
          ? (config.mode === 'blended' ? 100 : (PRC_EXAM_FORMAT[config.subject]?.items || 100))
          : (config.count || 20);


      if (config.source === 'retake') {
          // A past sitting's misses (Exams › Past sittings › Review). The
          // questions come with the config, so this works offline; the time is
          // the board's pace for each item's subject.
          pool = Array.isArray(config.retakeQuestions) ? config.retakeQuestions.filter((q) => q?.id) : [];
          // An assigned exam keeps the time its reviewer set.
          timeLimitSecs = config.retake?.timeLimitSecs
              || Math.round(pool.reduce((acc, q) => acc + (boardPaceSeconds(q.subject) || 180), 0));
          if (pool.length === 0) throw new Error("There's nothing to retake from that sitting.");
      } else if (config.source === 'library') {
          // The learner's choice (drawModes); null is an even spread across topics.
          const drawGroups = await groupsForDraw(config, fetchBoardGroups);
          const sample = (filtered, subject, count) => (drawGroups
              ? boardWeightedSample(filtered, subject, count, drawGroups)
              : stratifiedSample(filtered, count));
          // One subject's share of the paper. It asks for what the share needs
          // (poolLimit), and for the old 2,000 only when that came back short
          // or the focus matched nothing in it. Cognitive filter: forgiving
          // matching (poolFilters, shared with the printed paper), so when
          // the focus matches nothing at all the mixed set is used instead.
          const focused = !!config.cognitiveFocus && config.cognitiveFocus !== 'mixed';
          const drawSubject = async (subject, subtopic, count, subtopicId, topics) => {
              if (!(count > 0)) return []; // a subject the blend gives no items
              const draw = async (limit) => {
                  const raw = await (subtopicId || topics ? fetchVaultQuestions(subject, subtopic, limit, 'random', { subtopicId, topics }) : fetchVaultQuestions(subject, subtopic, limit));
                  const { pool: filtered, fallback } = applyFocusFilter(raw || [], config.cognitiveFocus);
                  return { fallback, picked: sample(filtered, subject, count) };
              };
              const limit = poolLimit(count, {
                  filtered: focused,
                  perTopic: deepestGroup(subject, count, drawGroups),
                  topics: topics?.length || (dynamicTOS?.[subject] || []).length,
              });
              let got = await draw(limit);
              if (limit < 2000 && (got.fallback || got.picked.length < count)) got = await draw(2000);
              if (got.fallback) toast("No questions matched that focus, so this mock uses the mixed set.");
              return got.picked;
          };
          if (config.mode === 'blended') {
              // Blend by the PRC syllabus weights (server config, one source of
              // truth shared with the backend sampler); falls back to 25/30/45.
              const w = await fetchSyllabusWeights();
              // Largest-remainder split shared with the server sampler: the
              // counts always sum to totalCount (independent rounding turned a
              // 10-item blend into 3/3/5 = 11).
              const dist = apportionItems(totalCount, w);
              for (const subj of ['Mathematics', 'ESAS', 'EE']) {
                  pool = pool.concat(await drawSubject(subj, 'All', dist[subj] || 0));
              }
              timeLimitSecs = config.isPrcStandard ? PRC_TIMES.BLENDED : timeLimitSecs;
          } else {
              // Direct Deep Fetch
              // A PRC paper covers its whole subject, whatever the setup last held.
              const targetSubtopic = config.isPrcStandard || config.subtopic === 'All' || !config.subtopic ? 'All' : config.subtopic;
              // Stratified so a single-subject sim spans its subtopics rather than
              // collapsing onto the dominant one. (No-op for a pinned subtopic.)
              // One subtopic of that topic, when one was picked (Question.subtopicId).
              const subtopicId = targetSubtopic !== 'All' && config.subtopicId ? config.subtopicId : undefined;
              // Two or more picked topics (2026-11-16), drawn evenly across them.
              const topicSet = !config.isPrcStandard && isMultiTopic(config) ? config.topics : undefined;
              pool = await drawSubject(config.subject, targetSubtopic, totalCount, subtopicId, topicSet);
              // PRC schedule from @ree/shared: Math 5h, ESAS 4h, EE 6h.
              timeLimitSecs = config.isPrcStandard ? (prcSectionSeconds(config.subject) || PRC_TIMES.BLENDED) : totalCount * 120;
          }
      } else {
          if (!isOnline) throw new Error("You're offline. Choose the question bank saved on this device.");
          const subjectTopics = dynamicTOS[config.subject];
          if (!subjectTopics || subjectTopics.length === 0) throw new Error("TOS configuration missing.");
          
          const { generateQuestionsAI } = await loadAi();
          const aiPromises = [];
          for (let i = 0; i < Math.ceil(totalCount / 3); i++) {
              const subT = subjectTopics[Math.floor(Math.random() * subjectTopics.length)];
              aiPromises.push(generateQuestionsAI(config.subject, subT, false));
          }
          const aiResults = await Promise.all(aiPromises);
          aiResults.forEach(arr => { if (arr) pool = pool.concat(arr); });
          timeLimitSecs = totalCount * 120;
      }

      if (config.source !== 'retake' && pool.length < totalCount && pool.length > 0) {
          toast(`Only ${pool.length} questions were available for this mock.`);
      }
      if (pool.length === 0) throw new Error("No questions match these settings yet.");
      
      // Shuffled, so a drawn mock is never predictable; an assigned exam
      // keeps the numbered order its reviewer made it in.
      if (!['assigned', 'part'].includes(config.retake?.kind)) pool = shuffleArray(pool);

      // The choices are put in this sitting's order at start (presentOptions).
      return { pool, timeLimitSecs };
  };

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
      const [built] = await Promise.all([buildExamPool(runConfig), screens?.()]);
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
    const saved = localStorage.getItem('ree_sim_cache');
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved);
      // Back-compat: older drafts nested everything under `session`; newer ones
      // store questions/answers/confidences/currentIndex at the top level.
      const legacy = parsed.session || {};
      const questions = parsed.questions || legacy.questions || [];
      const answers = parsed.answers || legacy.answers || {};
      const confidences = parsed.confidences || legacy.confidences || {};
      const resumedIndex = parsed.currentIndex || 0;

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

      if (parsed.endTime) {
        endTimeRef.current = parsed.endTime;
      } else {
        // Pre-endTime drafts stored a countdown; rebase it onto a deadline.
        const fallback = legacy.timeRemaining || parsed.timeRemaining || 0;
        endTimeRef.current = Date.now() + fallback * 1000;
      }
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
      localStorage.removeItem('ree_sim_cache');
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
        const finalConf = currentConfidencesRef.current;
        const timeSpent = timeSpentPerQuestion.current;

        // BATTLE MODE: questions arrive sanitized (no answer keys), so local
        // grading is impossible — and telemetry is persisted server-side by
        // the battle socket (mode BATTLE), so syncing here would double-count
        // attempts. Lock in the answers, hand the attempt list to the socket
        // layer (via diagnostics.pendingAttempts), and wait for the server's
        // battle-graded / battle-complete events to fill in the real score.
        if (config.battleId) {
            const timeTakenActual = totalExamTime.current - remainingAtSubmit;
            const mappedQuestions = finalQs.map((q, idx) => ({
                ...q, userAnswer: finalAns[idx] ?? null, userConf: confidenceFor(finalAns[idx], finalConf[idx])
            }));
            const pendingAttempts = finalQs.map((q, idx) => ({
                questionId: q.id,
                userAnswer: finalAns[idx] ?? null,
                ...confidenceField(confidenceFor(finalAns[idx], finalConf[idx])),
                timeSpentMs: Math.round(timeSpent[idx]) || 0,
            })).filter((a) => a.questionId);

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

        let correct = 0;
        const subjBreakdown = { Math: {c:0, t:0}, ESAS: {c:0, t:0}, EE: {c:0, t:0} };
        const topicBreakdown = {};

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

        const attemptsPayload = finalQs.map((q, idx) => {
            const isCorrect = finalAns[idx] === q.answer;
            if (isCorrect) correct++;

            let sKey = toDisplaySubject(q.subject);
            if (subjBreakdown[sKey]) {
                subjBreakdown[sKey].t += 1;
                if (isCorrect) subjBreakdown[sKey].c += 1;
            }

            if (!topicBreakdown[q.subtopic]) topicBreakdown[q.subtopic] = { t:0, c:0 };
            topicBreakdown[q.subtopic].t += 1;
            if (isCorrect) topicBreakdown[q.subtopic].c += 1;

            return {
                questionId: q.id, subject: q.subject, subtopic: q.subtopic,
                isCorrect: isCorrect, ...confidenceField(confidenceFor(finalAns[idx], finalConf[idx])),
                // Send the selected option so the server re-grades against its own
                // answer key — offline client grading is never trusted for stats.
                // Omitted (not null) when unanswered — schema userAnswer is optional string.
                ...(finalAns[idx] != null ? { userAnswer: finalAns[idx] } : { blank: true }),
                // Where it sat in this sitting, for the sitting review's order.
                itemIndex: idx,
                // `timeSpent[idx]` is ALREADY milliseconds (accumulated as
                // Date.now() - lastActiveTime). The old `* 1000` inflated it 1000×,
                // so every attempt recorded ~hours and poisoned the per-question
                // time averages / Speed Mapping. Send the raw ms; 10s fallback.
                // 0, not a fabricated 10000. A missing timing is missing data;
                // the server's plausibility band already excludes sub-500ms
                // values from time aggregates, so 0 is correctly ignored rather
                // than silently inventing a 10-second answer.
                timeSpentMs: Math.round(timeSpent[idx]) || 0,
                clientAttemptId: `${sessionId}:${q.id}`,
            };
        });

        if (currentUser) {
            // A fully self-describing telemetry batch — carries its own sessionId,
            // BOARD_SIM mode, subject, and deterministic clientAttemptIds, so it
            // replays exactly-once even hours later.
            const bulkBody = { sessionId, targetSubject: config.subject, mode: 'BOARD_SIM', attempts: attemptsPayload };
            // Deferred (offline / circuit-breaker) submits are tagged offline so
            // the server flags the rows and logs any client/server grading
            // discrepancy when it re-grades on sync.
            const offlineBulkBody = { ...bulkBody, attempts: attemptsPayload.map((a) => ({ ...a, offline: true })) };
            // Finalising grades the sitting on the SERVER from its recorded
            // attempts and closes the session (it used to stay IN_PROGRESS
            // forever, with the only per-subject record in a device-local
            // ledger). The client only describes the sitting. Queued right
            // behind the telemetry when deferred, so the outbox replays them in
            // order; a 409 means the attempts have not landed yet and retries.
            const isRetake = config.source === 'retake';
            // A full board finalises once, after its last section, so it sends
            // the marks of every section.
            const markedIds = isFullBoard
                ? Array.from(new Set([...(loadFullBoard()?.sections || []).flatMap((sec) => sec?.markedQuestionIds || []), ...sectionMarkedIds]))
                : sectionMarkedIds;
            const examMeta = {
                kind: isFullBoard ? 'full-board' : isRetake ? (['mistakes', 'assigned'].includes(config.retake?.kind) ? config.retake.kind : config.retake?.kind === 'part' ? 'custom' : 'retake') : config.mode === 'blended' ? 'blended' : (config.isPrcStandard ? 'subject' : 'custom'),
                isPrcStandard: !!config.isPrcStandard,
                targetSubject: isFullBoard ? 'Full board' : String(config.subject || '').slice(0, 32),
                ...(markedIds.length > 0 ? { markedQuestionIds: markedIds.slice(0, 300) } : {}),
                // The server tags the sitting with the exam once its answers prove it.
                ...(isRetake && config.retake?.assignedExamId ? { assignedExamId: config.retake.assignedExamId } : {}),
                // The choices were shown in the order keyed on this id, so the
                // review shows them that way.
                ...(sittingIdRef.current && sittingIdRef.current === sessionId ? { optionOrder: OPTION_ORDER_VERSION } : {}),
            };
            const finalizePath = `/api/exams/sessions/${encodeURIComponent(sessionId)}/finalize`;
            const queueFinalize = () => { if (shouldFinalize) useStore.getState().queuePendingWrite(finalizePath, 'POST', examMeta); };

            if (isOnline) {
                try {
                    await syncTelemetryBatch(currentUser.uid, sessionId, config.subject, 'BOARD_SIM', attemptsPayload);
                    const freshProfile = await getAnalyticsProfile(currentUser.uid);
                    if (freshProfile?.data) {
                        setStats({
                            ...useStore.getState().stats,
                            ...freshProfile.data.profile,
                            activityCalendar: freshProfile.data.activityCalendar,
                            // normalizeMicroTopics, not the raw server shape.
                            // The server sends totalAttempts/correctHits/
                            // totalTimeSecs keyed by `Subject_Subtopic`; the
                            // client reads attempts/correct/totalTime keyed by
                            // subtopic. Writing the raw shape straight into
                            // stats made "Global accuracy" render 0% and blanked
                            // every heatmap tile immediately after finishing an
                            // exam, and mergeServerIntoStats then treated the
                            // unmatched keys as local-only and kept them forever.
                            microTopics: normalizeMicroTopics(freshProfile.data.microTopics, useStore.getState().dynamicTOS),
                            matrix: freshProfile.data.matrix
                        });
                    }
                    if (shouldFinalize) {
                        try {
                            await finalizeExamSession(sessionId, examMeta);
                        } catch {
                            queueFinalize();
                        }
                    }
                } catch (syncError) {
                    console.warn("Cloud Sync Failed", syncError);
                    // EVERY failure defers to the durable outbox — not just the
                    // [OFFLINE] sentinel. The old else-branch merely showed a
                    // toast, so a 500/401/parse error dropped the whole exam's
                    // telemetry on the floor: the draft was already deleted and
                    // attemptsPayload was a local const that got collected.
                    // queuePendingWrite is IndexedDB-backed, so a queued batch
                    // survives a reload and replays with its original
                    // clientAttemptIds (exactly-once on the server).
                    useStore.getState().queuePendingWrite('/api/analytics/telemetry-bulk', 'POST', offlineBulkBody);
                    queueFinalize();
                    if (syncError?.message === '[OFFLINE]') {
                        toast('Offline — exam queued; your results will sync when you reconnect.');
                    } else {
                        toast('Not synced yet — exam saved and queued; it will retry automatically.');
                    }
                }
            } else {
                // Fully offline mock exam — defer the batch with its correct
                // session + mode so it lands exactly like an online submit later.
                useStore.getState().queuePendingWrite('/api/analytics/telemetry-bulk', 'POST', offlineBulkBody);
                queueFinalize();
                toast('Offline — exam saved on this device; your results will sync when you reconnect.');
            }
        }

        const score = Math.round((correct / finalQs.length) * 100);
        const timeTakenActual = totalExamTime.current - remainingAtSubmit;

        // Computed BEFORE the verdict now: the PRC rule needs the per-subject
        // spread, not just the average. Subjects the exam never asked about stay
        // null and are left UNRATED rather than scored as zero.
        const spread = {
            Math: subjBreakdown.Math.t > 0 ? Math.round((subjBreakdown.Math.c / subjBreakdown.Math.t) * 100) : null,
            ESAS: subjBreakdown.ESAS.t > 0 ? Math.round((subjBreakdown.ESAS.c / subjBreakdown.ESAS.t) * 100) : null,
            EE: subjBreakdown.EE.t > 0 ? Math.round((subjBreakdown.EE.c / subjBreakdown.EE.t) * 100) : null
        };

        const subjectScores = ['assigned', 'part'].includes(config.retake?.kind) ? oneSubjectScores(finalQs, score) : spread;

        // ONE definition, shared with the API (@ree/shared): the PRC general
        // WEIGHTED average (25/30/45) plus the 50% subject floor. `score` stays
        // the raw share correct; the verdict used to be judged on it as though
        // it were the weighted average, which it is only when the item counts
        // happen to sit in exact syllabus proportion.
        const { generalAverage, verdict } = gradeBoardExam(subjectScores);

        const mappedQuestions = finalQs.map((q, idx) => ({
            ...q,
            userAnswer: finalAns[idx] || null,
            userConf: finalAns[idx] != null ? confidenceFor(finalAns[idx], finalConf[idx]) : null,
        }));

        // Full board: bank this section's result before revealing anything.
        // Keyed by section index, so a retried submit cannot skip a section.
        if (isFullBoard) {
            recordSection(loadFullBoard(), fullBoardSection, {
                correct, total: finalQs.length, timeTakenSecs: timeTakenActual,
                answered: finalQs.filter((_, idx) => finalAns[idx] != null).length,
                markedQuestionIds: sectionMarkedIds,
            });
        }

        const weakTopics = weakTopicsOf(topicBreakdown);
        const diagnosticsPayload = {
            score, generalAverage, verdict, timeTakenSecs: timeTakenActual, subjectScores, timedOut,
            weakTopics,
            // With each topic's subject, so a weak topic opens a drill on it.
            weakTopicDetails: weakTopics.map((topic) => ({ topic, subject: finalQs.find((q) => q.subtopic === topic)?.subject || null })),
            totalItems: finalQs.length, correctItems: correct,
            unansweredItems: finalQs.filter((_, idx) => finalAns[idx] == null).length,
            // The review page reads this sitting back (Exams › Past sittings).
            // An earlier full-board section isn't reviewable until the board
            // is finished, so it has none.
            sessionId: shouldFinalize && currentUser ? sessionId : null,
            pacingItems: finalQs.map((q, idx) => ({
                order: idx + 1, subject: q.subject, timeSpentMs: Math.round(timeSpent[idx]) || 0,
                isCorrect: finalAns[idx] === q.answer, text: q.text || q.question,
            })),
            // Over the board's pace for the item's subject (Mathematics 180 s,
            // ESAS 144 s, EE 216 s); it was a flat three minutes for all three.
            chronoAnomalies: mappedQuestions.filter((q, idx) => (timeSpent[idx] || 0) > (boardPaceSeconds(q.subject) || TIME_SINK_MS / 1000) * 1000),
            // Confidently WRONG. A blank is a miss, not a blind spot.
            blindSpots: mappedQuestions.filter((q) => q.userAnswer != null && q.userConf === 'HIGH' && q.userAnswer !== q.answer)
        };

        setSession(prev => ({ 
            ...prev, isFinished: true, isActive: true, 
            score, verdict, diagnostics: diagnosticsPayload, answers: finalAns,
            questions: mappedQuestions 
        }));
        
        setCurrentIndex(0);

        // Only NOW is the draft safe to drop: the attempts and the finalise are
        // either on the server or sitting in the IndexedDB-backed outbox. If anything above threw, we fall into catch with the draft
        // still on disk and the Resume affordance still available.
        try {
            localStorage.removeItem('ree_sim_cache');
            setHasSavedSession(false);
        } catch { /* storage unavailable — nothing left to protect */ }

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
      // `me` is null for someone who isn't a player (absent from an older
      // server, which never sent it: then open the room as before).
      const status = battle.status === 'COMPLETED' ? 'completed'
        : battle.status && battle.status !== 'IN_PROGRESS' ? 'waiting'
          : battle.me === null ? 'not-a-player'
            : battle.me?.finished ? 'finished' : 'started';
      if (status !== 'started') {
        setSession(prev => ({ ...prev, loading: false }));
        return status;
      }

      // Each player's own order of questions and choices, the same on every
      // open (a rejoin finds them where they were) and in the battle's review:
      // keyed by the battle and the player, the id of their sitting. Or one
      // order for everyone, when the host chose it (battleOrderKey), or the
      // assigned exam's own numbered order (battleQuestionOrder).
      const sittingKey = battleOrderKey(battleId, currentUser?.uid, battle.config);
      const pool = battleQuestionOrder(battle.questions, battleId, currentUser?.uid, battle.config).map((q) => presentOptions(q, sittingKey));

      if (pool.length === 0) throw new Error('No questions in battle');

      const timeLimitSecs = battle.timeLimitSecs || 1800;
      // The server's clock, moved onto this device's: the room counts down to
      // the battle's real end, however long ago it started.
      const timing = battle.timing;
      const remainingMs = timing ? Math.max(0, timing.remainingMs) : timeLimitSecs * 1000;
      const now = Date.now();
      battleClosesAtRef.current = timing ? now + (timing.closesAt - timing.serverNow) : null;

      // Saved picks, by question id (the pool is reshuffled on every open).
      const saved = battle.me?.answers || {};
      const answers = {};
      const confidences = {};
      pool.forEach((q, idx) => {
        const a = saved[q.id];
        if (a?.userAnswer == null) return;
        answers[idx] = a.userAnswer;
        confidences[idx] = a.confidenceLevel || 'UNRATED';
      });
      const restored = Object.keys(answers).length;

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

  // What the saved draft is, without loading it: so the full board's break
  // offers "Resume the section in progress" only for its OWN section, not any
  // unrelated mock left on this device.
  const savedDraftMeta = () => {
    try {
      const raw = localStorage.getItem('ree_sim_cache');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return { fullBoard: parsed?.config?.fullBoard || null, source: parsed?.config?.source || null, savedAt: parsed?.savedAt || null };
    } catch {
      return null;
    }
  };

  return {
    config, setConfig, session, setSession,
    currentIndex, setCurrentIndex, examEndTime, remainingSecsNow, showTime, setShowTime,
    bookmarks, toggleBookmark, marked, toggleMarked, examTotalSecs, startSimulation, startMultiplayerBattle, handleSelectOption,
    handleSelectConfidence, handleIndexChange, submitExam, applyServerScore, applyBattleGrades,
    hasSavedSession, resumeSimulation, handleFlagQuestion, getElapsedMs,
    isSubmitting, resetToSetup, savedDraftMeta
  };
};