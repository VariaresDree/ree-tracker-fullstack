// src/services/battle/room.js
//
// What the parts of a battle share: the row they read, and the room they speak to.

'use strict';

// The /battle namespace, set by setupBattleSocket. A settle started by an HTTP
// read or the sweep still tells anyone connected; without sockets (tests,
// scripts) it emits nowhere.
const NOOP_NS = { to: () => ({ emit() {} }) };

let battleNamespace = null;

function setBattleNamespace(ns) { battleNamespace = ns; }

const emitterFor = (ns) => ns || battleNamespace || NOOP_NS;

/**
 * Tell everyone in a battle's room (an HTTP handler has no socket of its own:
 * a rematch is started over REST and announced to the old battle's room).
 */
function notifyRoom(battleId, event, payload) {
    emitterFor(null).to(battleId).emit(event, payload);
}

const sleep = (ms) => new Promise((resolve) => { const t = setTimeout(resolve, ms); t.unref?.(); });

const toMs = (t) => (t == null ? null : t instanceof Date ? t.getTime() : Number(t));

const BATTLE_SELECT = {
    id: true, hostId: true, status: true, config: true, questions: true,
    timeLimitSecs: true, startedAt: true, createdAt: true, nightId: true, scheduledFor: true,
};

module.exports = { BATTLE_SELECT, setBattleNamespace, emitterFor, notifyRoom, sleep, toMs };
