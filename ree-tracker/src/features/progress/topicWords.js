// src/features/progress/topicWords.js
//
// Progress › Topics › Results: the word each topic's bar is given, its colour,
// and what it means in the figure on screen. Pure.
//
// Mastery's words and cut-offs are the app's one set (@ree/shared mastery.js),
// read back as answers right lately, like the bars. Speed keeps its own three.
import { MASTERY_BANDS } from '@ree/shared';
import { bandFill, farFill, goodFill, nearFill } from '../analytics/passBar';
import { MIN_ANSWERS, rightAt } from './topicFigures';

const ADVICE = {
  mastered: 'Well past the pass mark. A review now and then keeps it there.',
  proficient: 'Around the pass mark, or a little past it. A little more practice makes it safe.',
  developing: 'Getting there, but still short of the pass mark.',
  novice: 'Well short of the pass mark. Read the lesson, then practise.',
};
const quietFill = 'var(--text-muted)';

export const masteryWords = [
  ...MASTERY_BANDS.map(({ key, label, min }, i) => {
    const from = rightAt(min);
    const above = MASTERY_BANDS[i - 1];
    const range = !above ? `${from}% and up` : min === 0 ? `under ${rightAt(above.min)}%` : `${from}–${rightAt(above.min) - 1}%`;
    return { key, label, range, fill: bandFill[key], advice: ADVICE[key], next: above && { label: above.label, from: rightAt(above.min) } };
  }),
  { key: 'started', label: 'Just started', range: `under ${MIN_ANSWERS} answers`, fill: quietFill, advice: `Too few answers to say yet. ${MIN_ANSWERS} or more give it a word.`, rare: true },
];

/** Speed's words for a subject, whose board pace is `pace` seconds a question. `rare`: in the key only when a topic has it. */
export const speedWords = (pace) => [
  { key: 'optimal', label: 'Optimal speed', range: `${pace}s or less`, fill: goodFill },
  { key: 'borderline', label: 'Borderline', range: `${pace + 1}–${pace + 30}s`, fill: nearFill },
  { key: 'critical', label: 'Critical risk', range: `over ${pace + 30}s`, fill: farFill },
  { key: 'untimed', label: 'No timing yet', range: 'not timed', fill: quietFill, rare: true },
];

// All time's bars are every answer, while the words are how it's going lately: they say so.
const lateWords = masteryWords.map((w) => (w.rare ? w : { ...w, range: `${w.range} lately`, said: `${w.label} lately` }));

/** The words a view uses. `said`: how a row puts it, where that isn't the label. */
export function wordsFor(mode, pace) {
  if (mode === 'speed') return speedWords(pace);
  return mode === 'all' ? lateWords : masteryWords;
}

/** A topic's word in this view: how fast in Speed, how it's going lately in the others. */
export function wordFor(topic, mode, pace) {
  if (mode !== 'speed') return wordsFor(mode).find((w) => w.key === topic.band);
  const secs = topic.avgSecs;
  const key = secs == null ? 'untimed' : secs <= pace ? 'optimal' : secs <= pace + 30 ? 'borderline' : 'critical';
  return speedWords(pace).find((w) => w.key === key);
}

/** What the word means for this topic, and how far the next one is. */
export function adviceFor(topic) {
  const { advice, next } = masteryWords.find((w) => w.key === topic.band);
  if (!next || topic.lately == null) return advice;
  const short = next.from - topic.lately;
  return `${advice} About ${short} point${short === 1 ? '' : 's'} more makes it ${next.label}.`;
}
