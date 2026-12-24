// The mock in progress, saved on this device so a closed tab or a crash resumes it
// (Exams reads it too: features/exams/savedRuns).
const KEY = 'ree_sim_cache';

export const hasDraft = () => !!localStorage.getItem(KEY);

export function saveDraft(draft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch { /* quota / serialization — best effort */ }
}

export function clearDraft() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable — nothing left to protect */ }
}

/** The draft, ready to resume. Throws when it can't be read. */
export function readDraft() {
  const parsed = JSON.parse(localStorage.getItem(KEY));
  // Back-compat: older drafts nested everything under `session`; newer ones
  // store questions/answers/confidences/currentIndex at the top level.
  const legacy = parsed.session || {};
  return {
    ...parsed,
    questions: parsed.questions || legacy.questions || [],
    answers: parsed.answers || legacy.answers || {},
    confidences: parsed.confidences || legacy.confidences || {},
    currentIndex: parsed.currentIndex || 0,
    // Pre-endTime drafts stored a countdown; rebase it onto a deadline.
    endTime: parsed.endTime || Date.now() + (legacy.timeRemaining || parsed.timeRemaining || 0) * 1000,
  };
}

/**
 * What the saved draft is, without loading it: so the full board's break
 * offers "Resume the section in progress" only for its OWN section, not any
 * unrelated mock left on this device.
 */
export function draftMeta() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return { fullBoard: parsed?.config?.fullBoard || null, source: parsed?.config?.source || null, savedAt: parsed?.savedAt || null };
  } catch {
    return null;
  }
}
