// src/config/examStandards.js
// Single source of truth for PRC board-exam standards (per-subject time limits)
// and the Gauntlet tier progression. These times were previously hard-coded
// inline in several files (useSimulatorEngine, SimulatorConfig, the exam paper, Arena)
// and GAUNTLET_TIERS was duplicated in Arena (minutes) + useGauntletEngine
// (seconds) with different shapes — a change-one-forget-the-other trap.

import { apportionItems, boardPaceSeconds, DEFAULT_SYLLABUS_WEIGHTS, PRC_EXAM_FORMAT } from '@ree/shared';

// Per-subject PRC board exam durations, in SECONDS — derived from the shared
// PRC_EXAM_FORMAT so the Simulator, Gauntlet boards, battles and every copy
// string agree. These were literals here (with Mathematics still at the old
// 4h); BLENDED is the app's own full-blended mock, not a PRC sitting.
const sectionSecs = (subject) => PRC_EXAM_FORMAT[subject].minutes * 60;
export const PRC_TIMES = {
  EE: sectionSecs('EE'),
  Mathematics: sectionSecs('Mathematics'),
  ESAS: sectionSecs('ESAS'),
  BLENDED: 5 * 3600,
};

// The short mock's lengths, the middle one unless changed. 36 of the first 37 mocks
// anyone sat had under 100 items, most of them on one subject (2026-12-28).
export const SHORT_MOCK_COUNTS = [20, 30, 50];
export const SHORT_MOCK_COUNT = 30;

/**
 * The short mock's clock: `count` questions split by the board's weights, each at its
 * subject's own pace (Math 3 min, ESAS 2 min 24 s, EE 3 min 36 s), to the whole minute.
 */
export const shortMockSeconds = (count, weights = DEFAULT_SYLLABUS_WEIGHTS) => {
  const split = apportionItems(count, weights);
  return Math.round(Object.keys(split).reduce((sum, s) => sum + split[s] * boardPaceSeconds(s), 0) / 60) * 60;
};

const hoursLabel = (minutes) => `${minutes / 60}h`;
/** "Math 5h · ESAS 4h · EE 6h" — the one place UI copy reads the schedule from. */
export const PRC_FORMAT_SUMMARY = [
  ['Math', 'Mathematics'], ['ESAS', 'ESAS'], ['EE', 'EE'],
].map(([label, key]) => `${label} ${hoursLabel(PRC_EXAM_FORMAT[key].minutes)}`).join(' · ');

// Gauntlet progression: the tiers, the unlock level and the lock live in
// @ree/shared (gauntlet.js), because the server now applies the same ladder
// rule when it grades a run. Re-exported so existing imports keep working.
export {
  GAUNTLET_TIERS, BLENDED_TIER_COUNT, SUBJECT_UNLOCK_LEVEL, GAUNTLET_LOCK_MS,
  getGauntletTier, isSubjectTier,
} from '@ree/shared';
