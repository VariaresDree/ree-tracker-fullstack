// src/features/board-simulator/SimulatorDiagnostics.jsx
//
// The results of a mock board or battle, above the per-item review.
//
// The headline is the PRC general WEIGHTED average — the number the verdict is
// judged on and the one Past sittings shows. It used to lead with the raw share
// correct, so a sitting could read "71%" here and "69.3" in history. The raw
// score sits beside it. Weak topics open a drill on the topic, pacing is
// against the board's pace per subject, and "Review every item" opens the
// sitting from the server (Exams › Past sittings), all three sections of a
// full board included.
import { Suspense, useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { VERDICT, GENERAL_AVERAGE, SUBJECT_FLOOR, mainSubject, normalizeSubject } from '@ree/shared';
import LatexRenderer from '../../components/LatexRenderer';
import InstallCard from '../../components/InstallCard';
import NotificationOptIn from '../../components/NotificationOptIn';
import NewBadgeCard from '../achievements/NewBadgeCard';
import { Badge, Button, Card, EmptyState, Grid, PageHeader, ProgressIndicator } from '../../components/ui';
import { ChevronDown, Shield, TriangleAlert, ClipboardList, Clock, Play, RotateCcw, Swords, Target } from '../../components/ui/icons';
import ItemActions from '../../components/exam/ItemActions';
import ResultsCard from '../../components/exam/ResultsCard';
import { useAuth } from '../../contexts/AuthContext';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { explanationKey } from '../../services/aiExplanations';
import PacingPanel from '../exams/PacingPanel';
import { retakeConfig } from '../exams/review/retake';
import NoteButton from '../notebook/NoteButton';
import { questionTarget } from '../notebook/targets';
import SolutionPanel from '../quiz/SolutionPanel';
import { useAiExplanation } from '../quiz/useAiExplanation';
import { useItemTools } from '../quiz/useItemTools';
import { formatDuration } from '../../utils/time';
import { drillPreset, launchPractice, topicsPreset } from '../active-recall/presets';
import { fetchMockHistory } from '../../services/dbQueries';
import { changeWords, halvesLine, sittingChange } from '../exams/sittingDelta';
import { listAssignedExams } from '../assigned-exams/assignedExamsApi';
import { classLine } from '../assigned-exams/examMath';
import { labelText, setLabel } from '../assigned-exams/setLabel';
import { scoreTone } from '../../utils/scoreTone';
import { bySubtopic, byTopic } from './bySubtopic';
import { lazy } from '../../utils/lazyWithRetry';
import { placeLabel } from '../exams/battleModes';
import BattleWait, { WhileYouWait } from './BattleWait';

const NextNight = lazy(() => import('../battle-nights/NextNight'));

const VERDICT_TONE = { [VERDICT.PASSED]: 'success', [VERDICT.CONDITIONAL]: 'amber', [VERDICT.FAILED]: 'danger' };

const SUBJECTS = [
  { key: 'Math', label: 'Mathematics' },
  { key: 'ESAS', label: 'ESAS' },
  { key: 'EE', label: 'EE' },
];
const shortDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });

// This sitting against the last one like it (sittingDelta.js), from the mock
// history. Null until it loads, for a first sitting of its format, a battle
// (formats differ from room to room), or when the history can't be reached.
function useSittingChange(sessionId, enabled) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (!sessionId || !enabled) return undefined;
    let live = true;
    fetchMockHistory(20).then((history) => { if (live) setLoaded({ sessionId, history }); }).catch(() => {});
    return () => { live = false; };
  }, [sessionId, enabled]);
  return loaded && loaded.sessionId === sessionId && enabled ? sittingChange(loaded.history, sessionId) : null;
}

// A topic's or subtopic's line: its name, "7 of 10" and a bar.
function GroupScore({ g, foldable = false }) {
  return (
    <>
      <span className="flex justify-between gap-x-2 text-sm">
        <span className="text-textMain font-medium min-w-0 break-words">{g.name}</span>
        <span className="tabular-nums text-textMain shrink-0 inline-flex items-center gap-1">
          {g.right} of {g.total}
          {foldable && <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" className="text-muted2 group-open:rotate-180" />}
        </span>
      </span>
      <ProgressIndicator value={g.pct} tone={scoreTone(g.pct)} size="sm" ariaLabel={`${g.name}: ${g.right} of ${g.total} right`} />
    </>
  );
}

// An assigned exam's class average (the learner has just sat it), once the
// server sends one: from 3 learners up.
function useClassLine(examId, enabled) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (!examId || !enabled) return undefined;
    let live = true;
    listAssignedExams({ fresh: true })
      .then((items) => { if (live) setLoaded({ examId, line: classLine(items.find((e) => e.id === examId)?.class) }); })
      .catch(() => {});
    return () => { live = false; };
  }, [examId, enabled]);
  return examId && loaded?.examId === examId ? loaded.line : null;
}

// A battle's results are due by `resultsBy` at the latest: the server
// finishes it then, scoring anyone who left on the answers it received. Past
// that, "Check for results" asks again. True once that time has come.
function useIsPast(at) {
  // The `at` that has passed (so a new deadline starts out not past).
  const [passed, setPassed] = useState(null);
  useEffect(() => {
    if (!at) return undefined;
    const t = setTimeout(() => setPassed(at), Math.max(0, at - Date.now()));
    return () => clearTimeout(t);
  }, [at]);
  return !!at && passed === at;
}

// `headingLevel`: 1 on its own; 2 under the full-board result, which has the
// h1. The sections (By subject, Pacing, Weak topics, Blind spots) sit one
// level below the title: they were fixed h2s, level with "Last section".
// At level 1 the title is the screen's PageHeader (never an h1 inside a
// card); at level 2 it is the hero card's eyebrow heading.
//
// The screen renders into BoardSimulator's <Page>, which owns the frame: the
// results sit above their item review there (SimulatorActive), on one page.
export default function SimulatorDiagnostics({ session, engine, isBattle = false, battle = null, onExit, headingLevel = 1, submitPending = false, onCheckResults }) {
  const Heading = `h${headingLevel}`;
  const Section = `h${headingLevel + 1}`;
  const navigate = useNavigate();
  const { diagnostics } = session;
  const uid = useAuth()?.currentUser?.uid;
  const isOnline = useNetworkStatus();
  const ai = useAiExplanation(uid);
  const tools = useItemTools(uid);
  const resultsBy = diagnostics?.pending ? diagnostics.resultsBy : null;
  const resultsDue = useIsPast(resultsBy);
  const change = useSittingChange(diagnostics?.sessionId, isOnline && !isBattle && !!diagnostics && !diagnostics.pending);
  const assigned = ['assigned', 'part'].includes(engine?.config?.retake?.kind) ? engine.config.retake : null;
  const isPart = assigned?.kind === 'part';
  const classAverage = useClassLine(assigned?.assignedExamId, isOnline && !!diagnostics && !diagnostics.pending);
  if (!diagnostics) return null;

  const pending = !!diagnostics.pending;
  // Our own score is back before the others finish.
  const scored = pending && diagnostics.correctItems != null;
  const place = battle?.results?.find((r) => r.id === uid);
  const hasGwa = typeof diagnostics.generalAverage === 'number';
  const tone = VERDICT_TONE[diagnostics.verdict] || 'neutral';
  const title = headingLevel === 1 ? (isBattle ? 'Battle results' : (assigned?.title && labelText(setLabel(assigned.title))) || 'Mock board results') : 'Last section';
  // An assigned set is on one subject, even when it reuses a few questions
  // filed under another: it reads as a score against the pass mark, by topic or
  // subtopic. The board's weighted average, its subject floor and "Not asked"
  // rows mean nothing for it.
  const oneSubjectSet = !!assigned && !isBattle;
  const topics = oneSubjectSet ? byTopic(session.questions) : null;
  // The topics to work on: the weakest few of the exam's own subject under the
  // pass mark (not the topic of one question it took from another subject).
  const subject = oneSubjectSet ? mainSubject(session.questions) : null;
  const ownTopics = new Set((session.questions || []).filter((q) => normalizeSubject(q.subject) === subject).map((q) => q.subtopic || 'Other'));
  const weak = (topics || []).filter((t) => t.pct < GENERAL_AVERAGE && ownTopics.has(t.name)).slice(0, 3).map((t) => t.name);
  const passedSet = oneSubjectSet && diagnostics.score >= GENERAL_AVERAGE;

  // A retake or another mock, from the results of an ordinary one. A battle has its
  // room for what comes next, and the full board's result has its own way out.
  const canGoAgain = !pending && !isBattle && !onExit && !!engine?.startSimulation;
  const missed = (session.questions || []).filter((q) => q.answer != null && q.userAnswer !== q.answer);

  const leave = () => {
    onExit?.();
    engine?.resetToSetup?.();
    navigate(assigned ? '/exams?tab=assigned' : '/exams?tab=history');
  };
  const takeAgain = () => engine.startSimulation(retakeConfig(engine.config, {
    questions: session.questions, kind: assigned.kind, assigned: { id: assigned.assignedExamId || 'part', title: assigned.title, timeLimitSecs: assigned.timeLimitSecs, section: assigned.section },
  }));

  return (
    <>
      {headingLevel === 1 && <PageHeader title={title} />}
      <ResultsCard
        score={pending ? (scored ? `${diagnostics.correctItems} / ${diagnostics.totalItems}` : null) : oneSubjectSet ? `${diagnostics.score}%` : `${hasGwa ? diagnostics.generalAverage.toFixed(1) : diagnostics.score}%`}
        tone={pending ? undefined : oneSubjectSet ? (passedSet ? 'success' : 'danger') : tone}
        caption={pending ? 'Your score' : oneSubjectSet ? `Score · pass mark ${GENERAL_AVERAGE}%` : `${hasGwa ? 'General weighted average' : 'Score'} · pass needs ${GENERAL_AVERAGE}% with no subject under ${SUBJECT_FLOOR}%`}
        verdict={!pending && !oneSubjectSet ? diagnostics.verdict : null}
        notes={[
          !pending && place && `You came ${placeLabel(place.placement, battle.results.length)}.`,
          oneSubjectSet && !pending && (passedSet ? `At or above the ${GENERAL_AVERAGE}% pass mark.` : `Under the ${GENERAL_AVERAGE}% pass mark.`),
          !pending && !isBattle && engine?.config?.mode === 'blended' && !engine.config.isPrcStandard && diagnostics.totalItems > 0 && `A short mock: one question moves the score about ${Math.max(1, Math.round(100 / diagnostics.totalItems))} points, so go by several, not one.`,
          isPart && 'A part of the exam: it doesn’t set your place or count for your reviewer.',
          diagnostics.timedOut && 'Time ran out, so your answers were submitted.',
          !pending && halvesLine(session.questions),
        ]}
        tiles={[
          ...(pending ? [] : [
            { label: 'Correct', value: `${diagnostics.correctItems} / ${diagnostics.totalItems}` },
            { label: 'Raw score', value: diagnostics.score == null ? '—' : `${diagnostics.score}%` },
          ]),
          { label: 'Left blank', value: diagnostics.unansweredItems ?? '—' },
          { label: 'Time used', value: formatDuration(diagnostics.timeTakenSecs) },
        ]}
        details={pending && <BattleWait participants={battle?.participants} uid={uid} resultsBy={resultsBy} due={resultsDue} submitPending={submitPending} onCheck={onCheckResults} />}
        actions={(
          <>
            {pending && <WhileYouWait online={isOnline} disabled={submitPending} />}
            {diagnostics.sessionId && !pending && (
              <Button as={Link} to={`/exams/sittings/${encodeURIComponent(diagnostics.sessionId)}`}>
                <ClipboardList size={16} strokeWidth={1.75} aria-hidden="true" /> Review every item
              </Button>
            )}
            {canGoAgain && missed.length > 0 && (
              <Button variant="secondary" onClick={() => engine.startSimulation(retakeConfig(engine.config, { questions: missed, sourceSessionId: diagnostics.sessionId }))}>
                <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" /> Retake missed ({missed.length})
              </Button>
            )}
            {canGoAgain && assigned && <Button variant="secondary" onClick={takeAgain}>Take it again</Button>}
            {canGoAgain && !assigned && <Button variant="secondary" onClick={() => engine.resetToSetup()}>Take another</Button>}
            {isBattle && !pending && engine?.config?.battleId && (
              <Button variant="secondary" as={Link} to={`/battle/${engine.config.battleId}`}>
                <Swords size={16} strokeWidth={1.75} aria-hidden="true" /> Places and rematch
              </Button>
            )}
            <Button variant="ghost" onClick={leave}>{assigned ? 'Back to Assigned' : 'Back to Exams'}</Button>
          </>
        )}
      >
        {headingLevel > 1 && <Heading className="text-eyebrow mb-2">{title}</Heading>}
        {pending && !scored && <p className="text-display text-3xl text-textMain">Waiting for the other players</p>}
        {isBattle && !pending && battle && !battle.sittingSaved && (
          <p className="text-xs text-muted2 flex items-center gap-2">
            <Clock size={14} strokeWidth={1.75} aria-hidden="true" /> Your statistics are being saved. That can take a minute after a battle.
          </p>
        )}
      </ResultsCard>

      {/* Counted from the saved answers, which follow a battle's places. */}
      {!pending && (!battle || battle.sittingSaved) && <NewBadgeCard />}
      {isBattle && !pending && engine?.config?.nightId && (
        <Suspense fallback={null}><NextNight nightId={engine.config.nightId} /></Suspense>
      )}

      {!pending && (
        <>
          {oneSubjectSet ? (
            <Card padding="md" className="flex flex-col gap-4">
              <Section className="text-base font-semibold text-textMain">{topics ? 'By topic' : 'By subtopic'}</Section>
              {classAverage && <p className="text-sm text-muted2">{classAverage}.</p>}
              {topics && <p className="text-sm text-muted2">Weakest first. Open a topic to see its subtopics.</p>}
              {weak.length > 0 && (
                <div className="flex flex-col items-start gap-1.5">
                  <Button variant="secondary" size="sm" onClick={() => launchPractice(navigate, topicsPreset({ subject, topics: weak }))}>
                    <Target size={16} strokeWidth={1.75} aria-hidden="true" /> {weak.length === 1 ? 'Practise your weakest topic' : `Practise your ${weak.length} weakest topics`}
                  </Button>
                  <p className="text-xs text-muted2">20 questions from the bank on {weak.length > 1 ? `${weak.slice(0, -1).join(', ')} and ${weak.at(-1)}` : weak[0]}.</p>
                </div>
              )}
              <ul className="flex flex-col gap-3">
                {(topics || bySubtopic(session.questions)).map((g) => (
                  <li key={g.name} className="min-w-0">
                    {g.subtopics ? (
                      <details className="group">
                        <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden min-h-11 flex flex-col justify-center gap-1.5 rounded-[var(--radius-sm)] hover:bg-surface2">
                          <GroupScore g={g} foldable />
                        </summary>
                        <ul aria-label={`${g.name}, by subtopic`} className="flex flex-col gap-3 mt-2 mb-1 pl-4 border-l border-border">
                          {g.subtopics.map((x) => <li key={x.name} className="flex flex-col gap-1.5 min-w-0"><GroupScore g={x} /></li>)}
                        </ul>
                      </details>
                    ) : <div className="flex flex-col gap-1.5"><GroupScore g={g} /></div>}
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
          <Card padding="md" className="flex flex-col gap-4">
            <Section className="text-base font-semibold text-textMain">By subject</Section>
            {classAverage && <p className="text-sm text-muted2">{classAverage}.</p>}
            {change && (
              <p className="text-sm text-muted2">
                Against your last sitting like this, on {shortDate(change.date)}: <span className="text-textMain tabular-nums">{changeWords(change.overall).toLowerCase()}{change.overall !== 0 && ' points'} overall</span>.
              </p>
            )}
            <Grid kind="tiles">
              {SUBJECTS.map(({ key, label }) => {
                const pct = diagnostics.subjectScores?.[key];
                const rated = pct !== null && pct !== undefined;
                return (
                  <div key={key} className="flex flex-col gap-2 min-w-0">
                    <div className="flex flex-wrap justify-between gap-x-2 text-sm">
                      <span className="text-textMain font-medium">{label}</span>
                      <span className="tabular-nums text-textMain">{rated ? `${pct}%` : 'Not asked'}</span>
                    </div>
                    <ProgressIndicator value={rated ? pct : 0} tone={rated ? scoreTone(pct) : 'velocity'} size="sm" ariaLabel={`${label} score`} />
                    {rated && pct < SUBJECT_FLOOR && <span className="text-xs" style={{ color: 'var(--accent-danger)' }}>Under the {SUBJECT_FLOOR}% floor</span>}
                    {change?.subjects[label] != null && <span className="text-xs text-muted2 tabular-nums">{changeWords(change.subjects[label])} from last time</span>}
                  </div>
                );
              })}
            </Grid>
          </Card>
          )}

          {diagnostics.pacingItems?.length > 0 && <PacingPanel items={diagnostics.pacingItems} headingLevel={headingLevel + 1} />}

          <Card padding="md" className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <TriangleAlert size={18} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: 'var(--accent-danger)' }} />
              <div className="min-w-0">
                <Section className="text-base font-semibold text-textMain">Weak topics</Section>
                <p className="text-sm text-muted2">Topics under 60% in this sitting. Drill one to work on it.</p>
              </div>
            </div>
            {(diagnostics.weakTopicDetails || diagnostics.weakTopics?.map((topic) => ({ topic })) || []).length > 0 ? (
              <ul className="flex flex-col gap-2">
                {(diagnostics.weakTopicDetails || diagnostics.weakTopics.map((topic) => ({ topic }))).map(({ topic, subject }) => (
                  <li key={topic} className="flex items-center justify-between gap-3 p-3 rounded-[var(--radius-default)] bg-surface2 border border-border">
                    <span className="text-sm text-textMain min-w-0 truncate">{topic}</span>
                    <Button size="sm" variant="ghost" onClick={() => launchPractice(navigate, drillPreset({ topic, subject }))}>
                      <Play size={14} strokeWidth={1.75} aria-hidden="true" /> Drill
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact icon={Shield} title="No weak topics" description="Every topic in this sitting scored 60% or better." />
            )}
          </Card>

          <Card padding="md" className="flex flex-col gap-4" style={{ borderColor: 'color-mix(in srgb, var(--accent-danger) 35%, transparent)' }}>
            <div>
              <Section className="text-base font-semibold text-textMain flex items-center gap-2">
                Blind spots <Badge tone="danger">{diagnostics.blindSpots?.length || 0}</Badge>
              </Section>
              <p className="text-sm text-muted2">Answers you were sure of that were wrong. Review these first.</p>
            </div>
            {diagnostics.blindSpots?.length > 0 ? (
              <ul className="flex flex-col gap-4">
                {diagnostics.blindSpots.map((q, i) => (
                  <li key={q.id || i} className="p-4 rounded-[var(--radius-default)] bg-surface2 border border-border flex flex-col gap-3 min-w-0">
                    <div className="text-sm sm:text-base text-textMain [&_p]:!m-0 overflow-x-auto custom-scrollbar [overflow-wrap:anywhere]">
                      <LatexRenderer content={q.text || q.question} />
                    </div>
                    <Grid kind="pair" gap="sm">
                      <div className="p-3 rounded-[var(--radius-default)] border min-w-0" style={{ borderColor: 'color-mix(in srgb, var(--accent-danger) 40%, transparent)' }}>
                        <span className="text-eyebrow block mb-1" style={{ color: 'var(--accent-danger)' }}>Your answer</span>
                        <div className="text-sm text-textMain line-through [&_p]:!m-0 overflow-x-auto [overflow-wrap:anywhere]"><LatexRenderer content={q.userAnswer || 'No answer'} /></div>
                      </div>
                      <div className="p-3 rounded-[var(--radius-default)] border min-w-0" style={{ borderColor: 'color-mix(in srgb, var(--accent-success) 40%, transparent)' }}>
                        <span className="text-eyebrow block mb-1" style={{ color: 'var(--accent-success)' }}>Correct answer</span>
                        <div className="text-sm font-semibold text-textMain [&_p]:!m-0 overflow-x-auto [overflow-wrap:anywhere]"><LatexRenderer content={q.answer} /></div>
                      </div>
                    </Grid>
                    {q.id && (
                      <ItemActions
                        reported={tools.reported.has(q.id) || q.isFlagged}
                        onReport={(reason) => tools.report(q.id, reason)}
                        bookmarked={tools.saved.has(q.id)}
                        onBookmark={() => tools.toggleSave(q.id)}
                      >
                        <NoteButton type="question" targetId={q.id} target={questionTarget(q)} />
                      </ItemActions>
                    )}
                    <SolutionPanel
                      key={explanationKey(q)}
                      question={q}
                      isOnline={isOnline}
                      aiText={ai.textFor(q)}
                      aiLoading={ai.isLoading(q)}
                      onExplain={(force) => ai.explain(q, { force })}
                      headingLevel={headingLevel + 2}
                      defaultOpen
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact icon={Shield} title="No blind spots" description="Your confidence matched your results on every question." />
            )}
          </Card>

          {/* The one-time reminder offer after a first session, in the page
              rather than floating over the buttons above. */}
          <div className="max-w-md w-full mx-auto flex flex-col gap-4">
            <NotificationOptIn inline />
            <InstallCard />
          </div>
        </>
      )}
    </>
  );
}
