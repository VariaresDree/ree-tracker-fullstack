// src/services/answerSaves.js
//
// Practice sends its last answers as it is left, so the next screen can ask
// "what should I practise?" before they are on the server, and be offered the
// questions just answered. Requests picked or counted from answers wait here
// for that save. No imports: the store and the request layer both use it.

// A slow save must never hold a screen up; past this, it asks anyway.
const MAX_WAIT_MS = 6000;
const READS = /^\/api\/(user\/(today-loop|mistakes|badges|daily-five)|battles\/nights|srs\/|smart-drill|assigned-exams)/;

let saving = null;

/** Remember a save that is going out. Returns it, so callers can await it. */
export function trackSave(save) {
  const settled = Promise.resolve(save).catch(() => {}).then(() => { if (saving === settled) saving = null; });
  saving = settled;
  return save;
}

/** Resolves once the save in progress has ended or taken too long. Null when there is none. */
export function answersSaved() {
  if (!saving) return null;
  return Promise.race([saving, new Promise((done) => { setTimeout(done, MAX_WAIT_MS); })]);
}

/** Whether a request's reply is picked or counted from the learner's answers. */
export const pickedFromAnswers = (endpoint) => READS.test(endpoint);
