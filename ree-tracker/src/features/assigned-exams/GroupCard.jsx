import { Card } from '../../components/ui';
import { cn } from '../../components/ui/cn';
import ModuleHeading from './ModuleHeading';
import { cardId } from './organize';

// One card of an assigned-exam list (a topic, the whole subject, or a
// section), shared by Exams › Assigned and Admin › Assigned exams.
//
// The heading folds the card in a long list (ModuleHeading); `meta` sits at
// its right (counts, the card's More). Open, `children` is the body; folded,
// `folded` is the one line shown instead. `above` sits between the heading
// and the body (a progress bar, the card's More panel).

export default function GroupCard({ block, subject, foldable, open, onToggle, meta, above, folded, children }) {
  const headingId = cardId(block.key);
  const bodyId = `${headingId}-sets`;
  return (
    <section aria-labelledby={headingId}>
      <Card padding="sm" className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <ModuleHeading id={headingId} name={block.name} subject={subject} foldable={foldable} open={open} onToggle={onToggle} controls={bodyId}>
            {meta}
          </ModuleHeading>
          {above}
        </div>
        {open ? <div id={bodyId} className="flex flex-col gap-4">{children}</div> : folded}
      </Card>
    </section>
  );
}

/**
 * A card's sets in their groups (sections inside a topic, or topics inside a
 * section), each a list named by the small label above it, with its count.
 * One group of a kind the card already names (a Topic Check card's Topic
 * Check sets) still gets its label, so every card reads the same way. A
 * label, not a heading: the app's headings stop at the card's (h3).
 */
export function SetGroups({ block, renderRow, className }) {
  return block.groups.map((g) => {
    const id = `${cardId(g.key)}-h`;
    return (
      <div key={g.key} className={cn('flex flex-col gap-2', className)}>
        <p id={id} className="text-xs font-semibold uppercase tracking-wide text-muted2">
          {g.name} <span className="font-normal normal-case tracking-normal tabular-nums">· {g.exams.length}</span>
        </p>
        <ul aria-labelledby={id} className="flex flex-col divide-y divide-border">
          {g.exams.map((exam) => renderRow(exam, g))}
        </ul>
      </div>
    );
  });
}
