import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, StatusPill } from '../../components/ui';
import { Play, RotateCcw } from '../../components/ui/icons';
import { availabilityLine, classLine, examLength, PASS, practisedLine, RESUME, shortTitle, topicsLine, triesLine } from './examMath';

// One set in a learner's card (Exams › Assigned). Its badge names where else
// it sits: its section in a topic card, its topic in a section card. Only the
// card's next set to take gets the filled button, so a card never shows a
// stack of equal purple bars.

// The pill for a set a learner can't start now.
const SHUT = { locked: { tone: 'amber', label: 'Locked' }, upcoming: { tone: 'velocity', label: 'Not open yet' }, closed: { tone: 'neutral', label: 'Closed' } };

const lengthLine = (exam, practice) => (practice
  ? `${exam.itemCount} items · untimed, or ${examLength(exam.timeLimitSecs)} timed`
  : `${exam.itemCount} items · ${examLength(exam.timeLimitSecs)} timed, or untimed practice`);

export default function SetRow({ exam, tag, cardName, practice, next, fresh, saved, onStart }) {
  const navigate = useNavigate();
  const resuming = saved?.assignedExamId === exam.id;
  const practised = practisedLine(exam.practised, exam.itemCount);
  const shut = SHUT[exam.availability];
  const when = availabilityLine(exam);
  const titleId = `exam-${exam.id}`;
  const covers = topicsLine(exam.topics);
  const title = shortTitle(exam.title, cardName);
  return (
    <li className="min-w-0 py-3 first:pt-0 last:pb-0">
      <article aria-labelledby={titleId} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0 flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {tag && <Badge tone="neutral">{tag}</Badge>}
            {exam.mine
              ? <StatusPill tone={exam.mine.best >= PASS ? 'success' : 'amber'}>{triesLine(exam.mine)}</StatusPill>
              : !shut && (next || fresh) && <StatusPill tone="velocity">{next ? 'Up next' : 'New'}</StatusPill>}
            {shut && <StatusPill tone={shut.tone}>{shut.label}</StatusPill>}
          </div>
          <p id={titleId} className="font-semibold text-textMain break-words">{title}</p>
          {/* The full title, when the short one dropped the card's name (not only the subject tag). */}
          {title !== shortTitle(exam.title) && <p className="text-xs text-muted2 break-words">{exam.title}</p>}
          <p className="text-sm text-muted2">{lengthLine(exam, practice)}</p>
          {covers && exam.topics.length > 1 && <p className="text-sm text-muted2 break-words">Covers {covers}</p>}
          {exam.description && <p className="text-sm text-muted2 line-clamp-2 break-words">{exam.description}</p>}
          {practised && <p className="text-sm text-muted2">{practised}</p>}
          {exam.class && <p className="text-sm text-muted2">{classLine(exam.class)}</p>}
          {resuming && <p className="text-sm text-textMain">Unfinished: {saved.summary}</p>}
          {exam.mine?.lastSessionId && (
            <Link to={`/exams/sittings/${encodeURIComponent(exam.mine.lastSessionId)}`} className="text-sm font-medium text-[var(--accent-text)] hover:underline self-start" aria-label={`Review last try: ${exam.title}`}>
              Review last try
            </Link>
          )}
          {when && <p className={shut ? 'text-sm text-textMain' : 'text-sm text-muted2'}>{when}</p>}
        </div>
        {!shut && resuming && (
          <Button size="sm" onClick={() => navigate('/simulator', { state: RESUME })} className="self-start shrink-0 sm:self-center" aria-label={`Resume: ${exam.title}`}>
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> Resume
          </Button>
        )}
        {!shut && !resuming && (
          <Button
            size="sm"
            variant={next ? 'primary' : 'secondary'}
            onClick={() => onStart(exam)}
            className="self-start shrink-0 sm:self-center"
            aria-label={`${exam.mine ? 'Take again' : 'Start'}: ${exam.title}`}
          >
            <Play size={14} strokeWidth={1.75} aria-hidden="true" /> {exam.mine ? 'Take again' : 'Start'}
          </Button>
        )}
      </article>
    </li>
  );
}
