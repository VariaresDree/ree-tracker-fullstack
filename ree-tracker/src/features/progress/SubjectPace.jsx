// src/features/progress/SubjectPace.jsx
//
// Progress › Habits: seconds a question in each subject, against what the board
// allows. It listed twelve topics slowest first and said to drill the top one,
// even at 65 seconds where the board gives 180. Topics › Results has each topic.
import { Link } from 'react-router-dom';
import { toDisplaySubject } from '@ree/shared';
import { MarkBar } from '../../components/ui/MarkBar';
import { ArrowRight } from '../../components/ui/icons';
import { farFill, goodFill, nearFill } from '../analytics/passBar';
import { SectionCard } from '../analytics/sections/shared';
import { looksGuessed, paceBySubject, QUICK_SECS } from './habitFacts';

const SLACK = 30; // seconds over that still count as near

const fillOf = ({ secs, pace, accuracy }) => {
  if (secs > pace + SLACK) return farFill;
  return secs > pace || looksGuessed(secs, accuracy) ? nearFill : goodFill;
};

const listed = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const overBy = ({ secs, pace }) => `${secs - pace} second${secs - pace === 1 ? '' : 's'}`;

function finding(rows) {
  const quick = rows.filter((r) => looksGuessed(r.secs, r.accuracy)).map((r) => toDisplaySubject(r.subject));
  if (quick.length > 0) return `Your ${listed(quick)} answers took under ${QUICK_SECS} seconds each, which looks like guessing. The board gives you far longer.`;
  const over = rows.filter((r) => r.secs > r.pace).sort((a, b) => (b.secs - b.pace) - (a.secs - a.pace));
  if (over.length === 0) return 'You answer within the board’s time in every subject here.';
  const [worst] = over;
  return `${toDisplaySubject(worst.subject)} takes ${overBy(worst)} a question more than the board allows.`;
}

export default function SubjectPace({ microTopics }) {
  const rows = paceBySubject(microTopics);
  return (
    <SectionCard title="Time per question">
      {rows.length === 0 ? (
        <p className="text-sm text-muted2">Answer a few more questions to see your time against the board’s.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-textMain">{finding(rows)}</p>
          <ul className="flex flex-col gap-4" aria-label="Seconds a question, by subject">
            {rows.map((r) => (
              <li key={r.subject} aria-label={`${toDisplaySubject(r.subject)}: ${r.secs} seconds a question, the board allows ${r.pace}`} className="flex flex-col gap-2">
                <span className="flex justify-between gap-3 text-sm">
                  <span className="font-medium text-textMain">{toDisplaySubject(r.subject)}</span>
                  <span className="text-muted2 tabular-nums"><span className="font-semibold text-textMain">{r.secs}s</span> of {r.pace}s</span>
                </span>
                <MarkBar value={r.secs} max={r.pace * 1.5} mark={r.pace} fill={fillOf(r)} />
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted2">The line is the time the board gives each question.</p>
          <Link to="/progress?tab=topics" className="self-start inline-flex items-center gap-1 pointer-coarse:min-h-11 text-sm font-medium text-[var(--accent-text)] hover:underline underline-offset-2">
            See each topic’s speed <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>
      )}
    </SectionCard>
  );
}
