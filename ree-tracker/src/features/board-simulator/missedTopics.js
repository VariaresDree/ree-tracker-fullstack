// src/features/board-simulator/missedTopics.js
import { DEFAULT_SYLLABUS_WEIGHTS, WEAK_TOPIC_ACCURACY, normalizeSubject } from '@ree/shared';
import { boardItemsFor } from '@ree/shared/boardItems';
import { grouped } from './bySubtopic';

const missed = (t) => t.total - t.right;
const boardItems = (t) => boardItemsFor(t.subject, t.name)?.items ?? 0;

/**
 * What a sitting says to work on, from its graded questions.
 *
 * `topics`: those under the weak mark. The subject that cost the most of the board's points
 * comes first; in a subject, the topic missed most, and where they tie, the one the board
 * asks most. (A short mock asks about one question a topic, so most tie.)
 * `start`: the first subject and its first three topics. Null when there is none.
 * `thin`: most topics had a single question, so one miss put them here.
 */
export function missedTopics(questions) {
  const subjectOf = (q) => normalizeSubject(q.subject);
  const subjects = [...new Set((questions || []).map(subjectOf))].map((subject) => {
    const own = questions.filter((q) => subjectOf(q) === subject);
    const right = own.filter((q) => q.answer != null && q.userAnswer === q.answer).length;
    const weight = DEFAULT_SYLLABUS_WEIGHTS[subject] ?? 0;
    const asked = grouped(own, (q) => q.subtopic || 'Other').map((t) => ({ ...t, subject }));
    const topics = asked
      .filter((t) => t.right / t.total < WEAK_TOPIC_ACCURACY)
      .sort((a, b) => missed(b) - missed(a) || a.pct - b.pct || boardItems(b) - boardItems(a) || a.name.localeCompare(b.name));
    return { subject, right, total: own.length, weight, asked, topics };
  }).sort((a, b) => b.weight * (1 - b.right / b.total) - a.weight * (1 - a.right / a.total));
  const first = subjects.find((s) => s.topics.length > 0);
  const asked = subjects.flatMap((s) => s.asked);
  return {
    topics: subjects.flatMap((s) => s.topics),
    start: first ? {
      subject: first.subject, right: first.right, total: first.total, weight: first.weight,
      topics: first.topics.slice(0, 3).map((t) => t.name),
    } : null,
    subjects: subjects.length,
    thin: asked.filter((t) => t.total === 1).length > asked.length / 2,
  };
}
