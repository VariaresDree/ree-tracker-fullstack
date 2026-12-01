// src/features/board-simulator/bySubtopic.js
/**
 * A module set's items by syllabus subtopic (the finer tag when it has one,
 * else its topic): [{ name, right, total, pct }], weakest first.
 */
export function bySubtopic(questions) {
  const groups = new Map();
  for (const q of questions || []) {
    const name = q.subtopicName || q.subtopic || 'Other';
    const g = groups.get(name) || { name, right: 0, total: 0 };
    g.total += 1;
    if (q.answer != null && q.userAnswer === q.answer) g.right += 1;
    groups.set(name, g);
  }
  return [...groups.values()].map((g) => ({ ...g, pct: Math.round((g.right / g.total) * 100) })).sort((a, b) => a.pct - b.pct || a.name.localeCompare(b.name));
}
