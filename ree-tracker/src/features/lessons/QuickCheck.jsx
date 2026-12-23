// src/features/lessons/QuickCheck.jsx
//
// At the end of a subtopic: three questions from the bank, one at a time,
// marked at once with the solution. Two of three right passes, which ticks the
// subtopic.
//
// Never recordAttempt: answers given right after reading would lift the
// forecast, the rankings and the topic's results. Every question shown goes to
// the server for a review card instead (backend services/lessonCards.js): what
// was missed comes back tomorrow, what was right in a month.
import { useEffect, useRef, useState } from 'react';
import { newSittingKey } from '@ree/shared';
import { Button, Card, ProgressIndicator } from '../../components/ui';
import { CheckCircle2, ListChecks, RotateCcw } from '../../components/ui/icons';
import { fetchVaultQuestions } from '../../services/dbQueries';
import { writeOrQueue } from '../../services/writeOrQueue';
import ExplanationBody from '../quiz/ExplanationBody';
import QuestionCard from '../quiz/QuestionCard';
import { presentOptions } from '../quiz/presentOptions';

export const QUICK_CHECK = 3;
const TO_PASS = 2;
const CHECK = '/api/srs/lesson-check';
const IDLE = { phase: 'idle', questions: [], at: 0, picked: [], saved: false };

/** `pool`: how many questions the subtopic has tagged. */
export default function QuickCheck({ subject, topic, row, pool, onPass }) {
  const [run, setRun] = useState(IDLE);
  const { phase, questions, at, picked, saved } = run;
  const headRef = useRef(null);
  // The next question or the result takes the place of what had focus.
  useEffect(() => { if (phase === 'done' || phase === 'asking') headRef.current?.focus(); }, [phase, at]);

  const start = async () => {
    setRun({ ...IDLE, phase: 'loading' });
    try {
      const found = await fetchVaultQuestions(subject, topic, QUICK_CHECK, 'random', { subtopicId: row.subtopicId });
      const sitting = newSittingKey();
      // An answer is withheld while its question is in a battle still being played.
      const usable = found.filter((q) => q.answer && q.options?.includes(q.answer)).map((q) => presentOptions(q, sitting));
      setRun({ ...IDLE, phase: usable.length === QUICK_CHECK ? 'asking' : 'empty', questions: usable });
    } catch (err) {
      setRun({ ...IDLE, phase: err?.message === '[OFFLINE]' ? 'offline' : 'failed' });
    }
  };

  const answered = picked[at] != null;
  const right = questions.filter((q, i) => picked[i] === q.answer).length;
  const passed = right >= TO_PASS;
  const last = at === questions.length - 1;

  const next = () => {
    if (!last) { setRun((r) => ({ ...r, at: r.at + 1 })); return; }
    setRun((r) => ({ ...r, phase: 'done' }));
    if (passed) onPass();
    const items = questions.map((q, i) => ({ questionId: q.id, userAnswer: picked[i] }));
    // Refused (a server older than the app, for the minutes after a deploy):
    // the check stands, and nothing is promised.
    writeOrQueue(CHECK, 'POST', { items }, { queueKey: CHECK })
      .then(() => setRun((r) => (r.questions === questions ? { ...r, saved: true } : r)), () => {});
  };

  const missed = questions.length - right;
  return (
    <Card as="section" variant="inset" padding="md" aria-labelledby={`check-${row.id}`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={`check-${row.id}`} className="text-sm font-semibold text-textMain flex items-center gap-2">
          <ListChecks size={16} strokeWidth={1.75} aria-hidden="true" /> Quick check
        </p>
        {phase === 'asking' && <span ref={headRef} tabIndex={-1} className="text-xs text-muted2 tabular-nums outline-hidden">Question {at + 1} of {questions.length}</span>}
      </div>

      {phase === 'idle' && (
        <>
          <p className="text-sm text-muted2">Three questions on this, marked as you go. Two right ticks it as read. It doesn’t change your forecast or leaderboard place.</p>
          <Button className="self-start" onClick={start}>Start the quick check</Button>
        </>
      )}
      {phase === 'loading' && <p role="status" className="text-sm text-muted2">Picking three questions…</p>}
      {(phase === 'empty' || phase === 'offline' || phase === 'failed') && (
        <>
          <p role="status" className="text-sm text-muted2">
            {phase === 'offline' ? 'The questions for this need a connection.'
              : phase === 'empty' ? 'Not enough questions for a check right now.'
              : 'Couldn’t load the questions.'}
          </p>
          <Button size="sm" variant="secondary" className="self-start" onClick={start}>Try again</Button>
        </>
      )}

      {phase === 'asking' && (
        <>
          <ProgressIndicator size="sm" value={at + (answered ? 1 : 0)} max={questions.length} ariaLabel="Quick check progress" />
          <QuestionCard
            key={questions[at].id}
            question={{ ...questions[at], subject: undefined, subtopic: undefined }}
            selectedOption={picked[at] ?? null}
            state={answered ? 'reviewing' : 'answering'}
            showConfidence={false}
            onSelect={(option) => setRun((r) => (r.picked[r.at] != null ? r : { ...r, picked: [...r.picked, option] }))}
          />
          {answered && (
            <>
              {questions[at].fixedExplanation && (
                <div className="text-sm text-textMain leading-relaxed border-t border-border pt-4 min-w-0 math-scroll-mobile">
                  <ExplanationBody text={questions[at].fixedExplanation} />
                </div>
              )}
              <Button className="w-full sm:w-auto sm:self-start" onClick={next}>{last ? 'See how you did' : 'Next question'}</Button>
            </>
          )}
        </>
      )}

      {phase === 'done' && (
        <>
          <div className="flex flex-col gap-1" role="status">
            <p ref={headRef} tabIndex={-1} className="text-lg font-semibold text-textMain flex items-center gap-2 outline-hidden">
              {passed && <CheckCircle2 size={18} strokeWidth={2} aria-hidden="true" className="text-success" />}
              {right} of {questions.length} right
            </p>
            <p className="text-sm text-muted2">
              {passed ? 'Ticked as read.' : 'Read it over once more, then try again.'}
              {saved && missed > 0 && ` ${missed === 1 ? 'The one you missed comes' : `The ${missed} you missed come`} back in your reviews from tomorrow.`}
            </p>
          </div>
          <Button size="sm" variant="secondary" className="self-start" onClick={start}>
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> {pool > QUICK_CHECK ? 'Try three more' : 'Try again'}
          </Button>
        </>
      )}
    </Card>
  );
}
