// The Overall ranking score: a cautious, board-weighted ability estimate.
// Pure, no DB. Per subject we take the posterior mean (EAP) of θ on a grid,
// under an N(0,1) prior and a recency-weighted 3PL likelihood, then subtract
// one posterior SD so a thin record cannot outrank a deep one. The three
// subjects are combined with the board exam's weights; a subject with no
// answers sits at the prior (θ 0, SE 1, so cautious −1).

'use strict';

const irt = require('./irt');

const { THETA_MIN, THETA_MAX } = irt;

const HALF_LIFE_DAYS = 60;
const WINDOW_DAYS = 180;
const RANKED_MIN_ITEMS = 100;
const GRID_STEP = 0.05;
const DEFAULT_WEIGHTS = Object.freeze({ Mathematics: 0.25, ESAS: 0.30, EE: 0.45 });
const SUBJECTS = Object.freeze(['Mathematics', 'ESAS', 'EE']);

const PRIOR = Object.freeze({ theta: 0, se: 1, n: 0 });

// Grid and log N(0,1) prior, computed once.
const GRID = (() => {
  const size = Math.round((THETA_MAX - THETA_MIN) / GRID_STEP) + 1;
  return Array.from({ length: size }, (_, i) => THETA_MIN + i * GRID_STEP);
})();
const LOG_PRIOR = GRID.map((t) => -0.5 * t * t);

const LOG_FLOOR = 1e-12;

/** Weight of an answer given its age: halves every HALF_LIFE_DAYS. */
function answerWeight(ageDays) {
  return 0.5 ** (Math.max(0, ageDays) / HALF_LIFE_DAYS);
}

/**
 * Posterior mean and SD of θ.
 * @param {Array<{correct:boolean,a:number,b:number,c:number,weight:number}>} responses
 * @returns {{theta:number, se:number, n:number}}
 */
function eapEstimate(responses) {
  const n = responses ? responses.length : 0;
  if (n === 0) return { ...PRIOR };

  // Answers to alike items with the same result pull θ the same way, so their
  // weights are added up first: hundreds of answers become a handful of groups.
  const groups = new Map();
  for (const r of responses) {
    const w = Number.isFinite(r.weight) ? r.weight : 1;
    const key = `${r.a}|${r.b}|${r.c}|${r.correct ? 1 : 0}`;
    const group = groups.get(key);
    if (group) group.weight += w;
    else groups.set(key, { item: { a: r.a, b: r.b, c: r.c }, correct: r.correct, weight: w });
  }

  // Log posterior, built in log space so hundreds of answers do not underflow.
  const logPost = LOG_PRIOR.slice();
  for (const { item, correct, weight } of groups.values()) {
    for (let g = 0; g < GRID.length; g++) {
      const p = irt.p3pl(GRID[g], item);
      logPost[g] += weight * Math.log(Math.max(LOG_FLOOR, correct ? p : 1 - p));
    }
  }

  let max = -Infinity;
  for (const v of logPost) if (v > max) max = v;
  let sum = 0;
  let mean = 0;
  const post = logPost.map((v) => Math.exp(v - max));
  for (let g = 0; g < GRID.length; g++) {
    sum += post[g];
    mean += post[g] * GRID[g];
  }
  mean /= sum;
  let variance = 0;
  for (let g = 0; g < GRID.length; g++) variance += post[g] * (GRID[g] - mean) ** 2;
  variance /= sum;

  return { theta: mean, se: Math.sqrt(variance), n };
}

/**
 * Combine the three subjects into one cautious, board-weighted score.
 * @param {Object<string, Array>} rowsBySubject
 * @param {Object<string, number>} [weights]
 */
function rankScoreFor(rowsBySubject, weights = DEFAULT_WEIGHTS) {
  const subjects = {};
  let score = 0;
  let variance = 0;
  let items = 0;
  for (const s of SUBJECTS) {
    const est = eapEstimate((rowsBySubject && rowsBySubject[s]) || []);
    const w = Number.isFinite(weights?.[s]) ? weights[s] : DEFAULT_WEIGHTS[s];
    subjects[s] = est;
    score += w * (est.theta - est.se);
    variance += w * w * est.se * est.se;
    items += est.n;
  }
  return { score, se: Math.sqrt(variance), subjects, items };
}

/** θ on the existing 0–100 ability scale. */
function toPercent(theta) {
  const unit = (theta - THETA_MIN) / (THETA_MAX - THETA_MIN);
  return Math.round(Math.max(0, Math.min(1, unit)) * 100);
}

module.exports = {
  HALF_LIFE_DAYS,
  WINDOW_DAYS,
  RANKED_MIN_ITEMS,
  GRID_STEP,
  DEFAULT_WEIGHTS,
  answerWeight,
  eapEstimate,
  rankScoreFor,
  toPercent,
};
