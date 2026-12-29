// src/features/reference/QuestionFormulas.jsx
//
// Under a missed question's solution: the formula or two closest to it (relatedCards),
// as formula sheet rows that open in place, then the link to all the topic's cards. Before 2026-12-29 there was only the link, which leaves the
// question, and learners had reviewed three cards in all.
import { useMemo } from 'react';
import { Card } from '../../components/ui';
import { FormulaRows } from './QuickSheet';
import { relatedCards } from './relatedCards';
import TopicCardsLink from './TopicCardsLink';
import { useTopicCards } from './useTopicCards';

/** `subtopicId`: the syllabus subtopic it's tagged with, when the screen has it. */
export default function QuestionFormulas({ question, topicId = null, topic = null, subject = null, subtopicId = null }) {
  const cards = useTopicCards({ topicId, topic, subject });
  const text = question?.text || question?.question || '';
  const fixedExplanation = question?.fixedExplanation || null;
  const related = useMemo(() => relatedCards({ text, fixedExplanation, subtopicId }, cards), [text, fixedExplanation, subtopicId, cards]);
  if (cards.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 min-w-0">
      {related.length > 0 && (
        <div className="flex flex-col gap-1.5 min-w-0">
          <p className="text-label">{related.length === 1 ? 'Related formula' : 'Related formulas'}</p>
          <Card variant="inset" padding="sm" className="!py-0"><FormulaRows cards={related} /></Card>
        </div>
      )}
      <TopicCardsLink topicId={topicId} topic={topic} subject={subject} />
    </div>
  );
}
