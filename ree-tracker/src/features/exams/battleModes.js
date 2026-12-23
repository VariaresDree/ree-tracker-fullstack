// src/features/exams/battleModes.js
//
// Battle formats, named after the mock-board profiles they match
// (features/board-simulator/profiles.js): a "One subject (PRC clock)" battle
// and mock board are the same sitting.
import { pickedTopics, topicsLabel } from '../syllabus/topicPick';
import { SIM_PROFILES } from '../board-simulator/profiles';
import { labelText, setLabel } from '../assigned-exams/setLabel';

const profile = (id) => SIM_PROFILES.find((p) => p.id === id);

export const BATTLE_MODES = [
  { id: 'custom', profile: 'custom', description: 'Pick the item count and time limit yourself.' },
  { id: 'prc', profile: 'prc_subject' },
  { id: 'blended', profile: 'prc_blended' },
].map((m) => ({
  ...m,
  icon: profile(m.profile).icon,
  name: profile(m.profile).name,
  description: m.description || profile(m.profile).description,
}));

// A battle night's extra format, and its first: a full mixed paper is 100 items
// in 5 hours, too long for an evening.
export const NIGHT_MODES = [
  { id: 'mixed', icon: profile('prc_blended').icon, name: 'Mixed set', description: 'Math, ESAS and EE by the board’s weights, any length.' },
  ...BATTLE_MODES,
];

/** A battle's format in a few words, from its saved config: "EE", "EE · Electric Circuits 2", "Mathematics · Algebra and 2 more", "Full mock", "Assigned · Algebra · Test". */
export function battleLabel(config) {
  if (!config) return 'Battle';
  if (config.mode === 'blended') return config.count < 100 ? 'Mixed' : 'Full mock';
  if (config.mode === 'assigned') return config.title ? `Assigned · ${labelText(setLabel(config.title))}` : 'Assigned exam';
  const subject = config.subject || 'Battle';
  const topics = pickedTopics(config);
  return topics.length ? `${subject} · ${topicsLabel(topics, 1)}` : subject;
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 11 → "11th", 22 → "22nd". */
export function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
}

/** Where a player finished: "2nd of 3". */
export const placeLabel = (placement, players) => `${ordinal(placement)} of ${players}`;
