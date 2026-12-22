// src/services/forecastAbility.js
//
// Ability as the forecast reads it: the Rankings method (services/rankScores,
// engine/rankScore) on the forecast's own difficulty scale. Graded first tries
// only, from the last 180 days, an answer counting half after 60.
//
// The running estimate on User and UserAbility isn't used here: repeats of a
// question already seen move it, and only the last few dozen answers really
// count in it, so projections swung by about 9 points a day.

'use strict';

const { eapEstimate } = require('../engine/rankScore');
const { forecastItemParams, SUBJECTS } = require('../engine/forecast');
const { toResponses } = require('./rankScores');

/**
 * Pure.
 * @param {Array} rows  one learner's rankScores.firstTries
 * @param {Date} now
 * @param {{Mathematics:number, ESAS:number, EE:number}} weights  board weights, summing to 1
 * @returns {{ ability: {theta:number, se:number}, subjects: Object<string, {theta:number, se:number, answered:number}> }}
 *   A subject with nothing counted sits at the neutral start (θ 0, se 1).
 */
function forecastAbility(rows, now, weights) {
    const responses = toResponses(rows, now, forecastItemParams);
    const subjects = {};
    let theta = 0;
    let variance = 0;
    for (const s of SUBJECTS) {
        const { n, ...estimate } = eapEstimate(responses[s]);
        subjects[s] = { ...estimate, answered: n };
        theta += weights[s] * estimate.theta;
        variance += (weights[s] * estimate.se) ** 2;
    }
    return { ability: { theta, se: Math.sqrt(variance) }, subjects };
}

module.exports = { forecastAbility };
