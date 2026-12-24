// A running battle as this player sees it: their questions in their order, their saved picks
// and the time left on the server's clock. Pure, but for reading the clock.
import { battleOrderKey, battleQuestionOrder } from '@ree/shared';
import { presentOptions } from '../quiz/presentOptions';

/** 'started', or why the room can't open: 'waiting', 'completed', 'finished' (they submitted) or 'not-a-player'. */
export function roomStatus(battle) {
  // `me` is null for someone who isn't a player (absent from an older
  // server, which never sent it: then open the room as before).
  return battle.status === 'COMPLETED' ? 'completed'
    : battle.status && battle.status !== 'IN_PROGRESS' ? 'waiting'
      : battle.me === null ? 'not-a-player'
        : battle.me?.finished ? 'finished' : 'started';
}

/** Throws when the battle has no questions. */
export function openRoom(battle, battleId, uid) {
  // Each player's own order of questions and choices, the same on every
  // open (a rejoin finds them where they were) and in the battle's review:
  // keyed by the battle and the player, the id of their sitting. Or one
  // order for everyone, when the host chose it (battleOrderKey), or the
  // assigned exam's own numbered order (battleQuestionOrder).
  const sittingKey = battleOrderKey(battleId, uid, battle.config);
  const pool = battleQuestionOrder(battle.questions, battleId, uid, battle.config).map((q) => presentOptions(q, sittingKey));

  if (pool.length === 0) throw new Error('No questions in battle');

  const timeLimitSecs = battle.timeLimitSecs || 1800;
  // The server's clock, moved onto this device's: the room counts down to
  // the battle's real end, however long ago it started.
  const timing = battle.timing;
  const remainingMs = timing ? Math.max(0, timing.remainingMs) : timeLimitSecs * 1000;
  const now = Date.now();
  const closesAt = timing ? now + (timing.closesAt - timing.serverNow) : null;

  // Saved picks, by question id (the pool is reshuffled on every open).
  const saved = battle.me?.answers || {};
  const answers = {};
  const confidences = {};
  pool.forEach((q, idx) => {
    const a = saved[q.id];
    if (a?.userAnswer == null) return;
    answers[idx] = a.userAnswer;
    confidences[idx] = a.confidenceLevel || 'UNRATED';
  });
  const restored = Object.keys(answers).length;
  return { pool, timeLimitSecs, timing, now, remainingMs, closesAt, answers, confidences, restored };
}
