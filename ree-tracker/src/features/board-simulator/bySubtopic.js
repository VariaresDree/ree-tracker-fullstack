// src/features/board-simulator/bySubtopic.js
import { normalizeSubject } from '@ree/shared';

/**
 * A module set's items by syllabus subtopic (the finer tag when it has one,
 * else its topic): [{ name, right, total, pct }], weakest first.
 */
export const bySubtopic = (questions) => grouped(questions, (q) => q.subtopicName || q.subtopic || 'Other');

/** True when every question is on one subject: the board's three-subject verdict then says nothing. */
export const oneSubjectOnly = (questions) => new Set((questions || []).map((q) => normalizeSubject(q.subject))).size === 1;

// One topic holding this share of a set makes it that topic's (the server's homeTopic rule).
const HOME_SHARE = 0.7;

/**
 * A whole-subject set's items by syllabus topic, weakest first, each with its
 * own subtopics: [{ name, right, total, pct, subtopics }]. Null for a set that
 * is mostly one topic. (A weekly exam covers about 70 subtopics: one flat list.)
 */
export function byTopic(questions) {
  const topicOf = (q) => q.subtopic || 'Other';
  const topics = grouped(questions, topicOf);
  if (topics.length < 2 || topics.some((t) => t.total / questions.length >= HOME_SHARE)) return null;
  return topics.map((t) => ({ ...t, subtopics: bySubtopic(questions.filter((q) => topicOf(q) === t.name)) }));
}

export function grouped(questions, nameOf) {
  const groups = new Map();
  for (const q of questions || []) {
    const name = nameOf(q);
    const g = groups.get(name) || { name, right: 0, total: 0 };
    g.total += 1;
    if (q.answer != null && q.userAnswer === q.answer) g.right += 1;
    groups.set(name, g);
  }
  return [...groups.values()].map((g) => ({ ...g, pct: Math.round((g.right / g.total) * 100) })).sort((a, b) => a.pct - b.pct || a.name.localeCompare(b.name));
}
