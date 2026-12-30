// src/features/lessons/LessonReview.jsx
//
// A topic's review sheet (?view=review, 2026-12-30): for each subtopic, what to
// remember, its formulas and its board traps, one after another, for the last days
// before the exam. The discussion, drawings and examples stay in the lesson: the whole
// of it on one page is some fifty phone screens. Nothing here is written twice; it is
// the lesson's own text, so an edit to a lesson reaches it.
import { Link } from 'react-router-dom';
import { Button, Card } from '../../components/ui';
import { CheckCircle2, Crosshair, TriangleAlert } from '../../components/ui/icons';
import { FormulaList } from '../reference/QuickSheet';
import { anchorOf } from './lessonContent';
import { IconList, Markdown } from './LessonSection';

/**
 * @param {{ topic: string, rows: Array, sectionOf: (row) => object|null, cardsOf: (row) => Array,
 *   toPage: (id) => object, onPractise: () => void }} props
 */
export default function LessonReview({ topic, rows, sectionOf, cardsOf, toPage, onPractise }) {
  return (
    <>
      {rows.map((row) => {
        const section = sectionOf(row);
        const cards = cardsOf(row);
        if (!section && cards.length === 0) return null;
        const id = `review-${anchorOf(row)}`;
        return (
          <section key={row.id} aria-labelledby={id} className="flex flex-col gap-3 border-t border-border pt-5 min-w-0">
            <h3 id={id} className="text-h2 text-textMain [overflow-wrap:anywhere]">
              <Link {...toPage(row.id)} className="inline-flex items-center pointer-coarse:min-h-11 hover:text-[var(--accent-text)] hover:underline underline-offset-4">{row.name}</Link>
            </h3>
            {section?.inShort && <Markdown text={section.inShort} />}
            {section?.keyIdeas?.length > 0 && <IconList label="Remember" items={section.keyIdeas} icon={CheckCircle2} iconColor="var(--accent-success)" />}
            {cards.length > 0 && (
              <Card variant="inset" padding="sm" className="!py-0"><FormulaList cards={cards} /></Card>
            )}
            {section?.traps?.length > 0 && <IconList label="Board traps" items={section.traps} icon={TriangleAlert} iconColor="var(--color-reeAmber-text)" />}
          </section>
        );
      })}
      <Button size="lg" className="w-full sm:w-auto sm:self-start" onClick={onPractise}>
        <Crosshair size={16} strokeWidth={2} aria-hidden="true" /> Practise {topic}
      </Button>
    </>
  );
}
