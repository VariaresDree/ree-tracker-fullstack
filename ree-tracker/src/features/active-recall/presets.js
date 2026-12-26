// src/features/active-recall/presets.js
//
// Session presets other screens start Practice with: launchPractice(navigate,
// preset) goes to /practice with { state: { preset } }, and Practice
// auto-starts it. Stated once — Today, Progress, the planner and the
// placement result each used to spell these objects (and the route) by hand.
import { topicFields } from '../syllabus/topicPick';

/** Start a practice session from anywhere. */
export const launchPractice = (navigate, preset) => navigate('/practice', { state: { preset } });

const BASE = {
  sessionMode: 'mcq',
  studyMode: 'interleaved',
  subject: 'All',
  subtopic: 'All',
  // Presets merge into Practice's saved form, so each clears the last session's
  // pick: its topics, and a subtopic drill's subtopic.
  topics: undefined,
  subtopicId: null,
  subtopicName: null,
  cognitiveFocus: 'mixed',
};

/** A mixed library set across every subject. */
export const quickReviewPreset = (count = 20) => ({ ...BASE, count, source: 'library' });

/** The learner's bookmarked questions, newest first. */
export const bookmarksPreset = (count = 20) => ({ ...BASE, count, source: 'bookmarks' });

/** The spaced-review queue (engine/srs). */
export const dueReviewPreset = (count = 20) => ({ ...BASE, count, source: 'srs-due' });

/**
 * The targeted, adaptive drill (routes/smartDrillRoutes). With no topic it
 * drills the weakest topics; `mode: 'blind-spot'` leads with confident misses.
 */
export const drillPreset = ({ topicId, topic, subject, mode, count = 10 } = {}) => ({
  ...BASE,
  studyMode: 'bleeding',
  count,
  source: 'smart-drill',
  drillTopicId: topicId || null,
  drillTopic: topic || null,
  drillSubject: subject || null,
  drillMode: mode || null,
});

/** Questions tagged with one subtopic of a topic (Question.subtopicId). */
export const subtopicDrillPreset = ({ subject, topic, subtopicId, subtopicName, count = 10 } = {}) => ({
  ...BASE,
  studyMode: 'subtopic',
  subject,
  subtopic: topic,
  subtopicId,
  subtopicName: subtopicName || null,
  count,
  source: 'library',
});

/**
 * Questions the learner has never answered (Progress › Topics › Question bank):
 * from one topic, a whole subject, or the board.
 */
export const unseenPreset = ({ subject = 'All', topic = null, count = 20 } = {}) => ({
  ...BASE,
  studyMode: topic ? 'subtopic' : subject === 'All' ? 'interleaved' : 'subject',
  subject,
  subtopic: topic || 'All',
  count,
  source: 'unseen',
});

/**
 * The adaptive set: questions picked one at a time to match the learner's
 * level (POST /api/exams/next-item), and on the device when offline
 * (adaptiveFallback.js). `subject` scopes it; 'All' spans the board.
 */
export const adaptivePreset = ({ subject = 'All', count = 20 } = {}) => ({ ...BASE, subject, count, source: 'adaptive' });

/** Today after a gap: five questions, on one subject or across the board. */
export const easyStartPreset = (subject) => (subject ? adaptivePreset({ subject, count: 5 }) : quickReviewPreset(5));

/** A set on several of a subject's topics, drawn evenly across them (syllabus/topicPick). */
export const topicsPreset = ({ subject, topics, count = 20 }) => {
  const fields = topicFields(topics);
  return { ...BASE, studyMode: fields.topics ? 'subject' : 'subtopic', subject, ...fields, count, source: 'library' };
};

/**
 * Today's loop (GET /api/user/today-loop): due reviews and open mistakes in
 * the server's order, by board weight. Started from Today with the loop it
 * already loaded; without one it asks for it. The summary then points to the
 * formula cards due.
 */
export const todayLoopPreset = (loop = null) => ({
  ...BASE,
  count: loop?.items?.length || 25,
  source: 'today-loop',
  items: loop?.items || null,
  cardsDue: loop?.cardsDue || 0,
});

/**
 * A fixed set of questions, e.g. the items missed in a past sitting (Exams ›
 * Past sittings › Review › Practise missed). The questions travel with the
 * preset, so it works offline once they are on screen.
 */
// keepOrder: run them in the order given (an assigned exam's numbering), not shuffled.
export const itemsPreset = (items = [], { keepOrder = false } = {}) => ({ ...BASE, count: items.length, source: 'items', items, ...(keepOrder ? { keepOrder: true } : {}) });
