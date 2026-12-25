import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, StatusPill } from '../../components/ui';
import { Play, RotateCcw } from '../../components/ui/icons';
import SetTitle from './SetTitle';
import { setLabel } from './setLabel';
import { availabilityLine, classLine, leftToPractise, practisedLine, RESUME, topicsLine } from './examMath';
import { rowChips, rowPills } from './rowFacts';

// One set in a learner's card (Exams › Assigned), in two lines: its name with
// its status beside it, then small facts (items, time). The action button
// stretches over the whole row, so a tap anywhere starts the set; the Review
// last try link stays above it. Only the list's first set to take gets the
// filled button (`primary`, its card's), so none competes with it. A shut
// set has no button, so nothing on its row is tappable.

// Stretches the button's hit area over the row (the article is `relative`).
// A transform or filter on the button would make it the containing block of
// its ::after and shrink the overlay to the button, so the press scale
// (.btn-press:active) and the primary hover brightness are switched off here;
// the article tints on hover instead (has-[button:hover]). The overlay covers
// the row's text, so any future link or tooltip on the row needs `relative
// z-10`, as Review last try has.
const STRETCH = "cursor-pointer after:absolute after:inset-0 after:cursor-pointer after:content-[''] active:!transform-none hover:!filter-none";

export default function SetRow({ exam, practice, next, primary, fresh, saved, onStart }) {
  const navigate = useNavigate();
  const resuming = saved?.assignedExamId === exam.id;
  const practised = practisedLine(exam.practised, exam.itemCount);
  const shut = exam.availability && exam.availability !== 'open';
  const when = availabilityLine(exam);
  // A problem set half done carries on with what's left (StartSheet).
  const verb = exam.mine ? 'Take again' : practice && leftToPractise(exam) > 0 ? 'Continue' : 'Start';
  const titleId = `exam-${exam.id}`;
  const covers = topicsLine(exam.topics);
  // The review-center code leads the facts line, so every row has it in one place.
  const series = setLabel(exam.title).series;
  const pills = rowPills(exam, { resuming, next, fresh });
  return (
    <li className="min-w-0 py-3 first:pt-0 last:pb-0">
      <article aria-labelledby={titleId} className="relative -mx-2 -my-1 flex min-h-11 flex-col gap-1 rounded-[var(--radius-default)] px-2 py-1 has-[button:hover]:bg-surface2">
        <div data-row-line className="flex items-start justify-between gap-3">
          <SetTitle id={titleId} title={exam.title} series={false} className="font-semibold text-textMain" />
          {pills.length > 0 && (
            <div className="flex shrink-0 flex-col items-end gap-1">
              {pills.map((p) => <StatusPill key={p.label} tone={p.tone}>{p.label}</StatusPill>)}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {series && <Badge tone="velocity">{series}</Badge>}
          {rowChips(exam, { practice }).map((c) => <Badge key={c} tone="neutral">{c}</Badge>)}
        </div>
        {covers && exam.topics.length > 1 && <p className="text-sm text-muted2 break-words">Covers {covers}</p>}
        {exam.description && <p className="text-sm text-muted2 line-clamp-2 break-words">{exam.description}</p>}
        {practised && <p className="text-sm text-muted2">{practised}</p>}
        {exam.class && <p className="text-sm text-muted2">{classLine(exam.class)}</p>}
        {resuming && <p className="text-sm text-textMain">Unfinished: {saved.summary}</p>}
        {exam.mine?.lastSessionId && (
          <Link to={`/exams/sittings/${encodeURIComponent(exam.mine.lastSessionId)}`} className="relative z-10 text-sm font-medium text-[var(--accent-text)] hover:underline self-start" aria-label={`Review last try: ${exam.title}`}>
            Review last try
          </Link>
        )}
        {when && <p className={shut ? 'text-sm text-textMain' : 'text-sm text-muted2'}>{when}</p>}
        {!shut && resuming && (
          // Quiet: the same Resume leads the page (AssignedExamsTab).
          <Button size="sm" variant="secondary" onClick={() => navigate('/simulator', { state: RESUME })} className={`self-start ${STRETCH}`} aria-label={`Resume: ${exam.title}`}>
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> Resume
          </Button>
        )}
        {!shut && !resuming && (
          <Button
            size="sm"
            variant={next && primary ? 'primary' : 'secondary'}
            onClick={() => onStart(exam)}
            className={`self-start ${STRETCH}`}
            aria-label={`${verb}: ${exam.title}`}
          >
            <Play size={14} strokeWidth={1.75} aria-hidden="true" /> {verb}
          </Button>
        )}
      </article>
    </li>
  );
}
