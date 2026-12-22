// src/features/progress/topicFigures.js
//
// Progress › Topics › Results: each topic's figures, and the order to read
// them in. Pure.
//
// The headline is how often a topic is right LATELY: mastery (engine/bkt.js)
// read back as answers right, because that is what the 70% pass mark can be
// set against. It showed mastery itself (54%) with this under it (60%).
// It is an estimate, and the screen calls it one: it leans on a starting guess
// with few answers, fades with time away, and stays between 25% and 90%.
import { GENERAL_AVERAGE, MASTERY_BANDS, masteryBand } from '@ree/shared';
import { boardItemsFor } from '@ree/shared/boardItems';

const normKey = (s) => String(s || '').trim().toLowerCase();

/**
 * The items a topic is worth in its subject's 100: PRC's table, a shared count
 * split evenly, 0 for a topic it doesn't itemize. PRC's own table, not an
 * admin's edit of it: it only orders a list.
 */
export function boardShare(subject, topic) {
  const group = boardItemsFor(subject, topic);
  return group ? group.items / (group.sharedWith.length + 1) : 0;
}

// Fewer, and the starting guess is most of it: 3 right of 3 read 66%.
export const MIN_ANSWERS = 5;

/** A mastery as percent right (guess 25%, slip 10%, as engine/bkt.js accuracyOf). */
export const rightAt = (m) => Math.round((0.25 + 0.65 * Math.min(1, Math.max(0, m))) * 100);

/** About what percent is right lately, or null with too few answers. */
export function rightLately(d) {
  const m = d.masteryEffective ?? d.mastery;
  if (!(d.masteryN >= MIN_ANSWERS) || m == null) return null;
  // Rounded up, 79.9% would read 80% while its word is still the one below.
  const above = MASTERY_BANDS[MASTERY_BANDS.indexOf(masteryBand(m)) - 1];
  return Math.min(rightAt(m), above ? rightAt(above.min) - 1 : 100);
}

const NONE = Infinity; // a topic without this view's figure goes last
const ORDER = {
  lately: (t) => [-t.gain, t.lately ?? NONE],
  all: (t) => [t.allTime],
  speed: (t) => [t.avgSecs == null ? NONE : -t.avgSecs],
};

/**
 * @param {string[]} names the subject's topics
 * @param {Record<string, object>} microTopics the dashboard's per-topic counts
 * @param {'lately'|'all'|'speed'} mode
 * @returns {{ answered: Array<object>, unanswered: string[] }} `gain`: right answers in the subject's 100 items that reaching the pass mark would add
 */
export function topicResults(names, microTopics, subject, mode) {
  // Case and spaces aside, so a stored name still finds its topic.
  const byName = new Map(Object.entries(microTopics || {}).map(([k, v]) => [normKey(k), v]));
  const answered = [];
  const unanswered = [];
  for (const name of names || []) {
    const d = byName.get(normKey(name));
    if (!(d?.attempts > 0)) { unanswered.push(name); continue; }
    const lately = rightLately(d);
    const items = boardShare(subject, name);
    const faded = masteryBand(d.mastery)?.key !== masteryBand(d.masteryEffective ?? d.mastery)?.key;
    answered.push({
      name,
      attempts: d.attempts,
      correct: d.correct,
      lately,
      // Its mastery word (topicWords.js), the same as on Syllabus once there are
      // enough answers. Syllabus gives one from the first.
      band: lately == null ? 'started' : masteryBand(d.masteryEffective ?? d.mastery).key,
      allTime: Math.round((d.correct / d.attempts) * 100),
      // Only answers with a plausible time: the rest would drag it to zero.
      avgSecs: d.timedAttempts > 0 && d.totalTime > 0 ? Math.round(d.totalTime / 1000 / d.timedAttempts) : null,
      items,
      gain: lately == null ? 0 : (items * Math.max(0, GENERAL_AVERAGE - lately)) / 100,
      // Time away has dropped it a mastery band.
      fadingDays: faded && d.daysSincePractice > 0 ? d.daysSincePractice : null,
      daysSince: d.daysSincePractice ?? null,
    });
  }
  const key = ORDER[mode] || ORDER.lately;
  answered.sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i] - y[i];
    return a.name.localeCompare(b.name);
  });
  return { answered, unanswered };
}
