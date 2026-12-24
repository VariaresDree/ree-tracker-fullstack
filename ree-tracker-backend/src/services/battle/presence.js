// src/services/battle/presence.js
//
// Who is in each battle's room now.

'use strict';

// Who is in each battle's room now: battleId -> userId -> their open sockets.
// A player is connected while any of their sockets is (2026-11-15). It was one
// flag per player, set by a join and cleared by a disconnect: a refresh opens
// the new socket before the server notices the old one has gone (on a phone or
// behind a proxy, only at the ping timeout), so the old one's disconnect marked
// a player who was there as gone, and the start left them out. A lobby rebuilt
// from the database also marked everyone gone whose socket was still open.
const presence = new Map();

function markPresent(battleId, userId, socketId) {
    if (!presence.has(battleId)) presence.set(battleId, new Map());
    const users = presence.get(battleId);
    if (!users.has(userId)) users.set(userId, new Set());
    users.get(userId).add(socketId);
}

/** Forget one socket; true while the player still has another open. */
function markGone(battleId, userId, socketId) {
    const users = presence.get(battleId);
    const sockets = users?.get(userId);
    if (!sockets) return false;
    sockets.delete(socketId);
    if (sockets.size > 0) return true;
    users.delete(userId);
    if (users.size === 0) presence.delete(battleId);
    return false;
}

const isPresent = (battleId, userId) => (presence.get(battleId)?.get(userId)?.size ?? 0) > 0;

/** A player's open sockets in a battle's room, forgotten (the host removed them). */
function forgetPlayer(battleId, userId) {
    const users = presence.get(battleId);
    const sockets = Array.from(users?.get(userId) || []);
    users?.delete(userId);
    if (users && users.size === 0) presence.delete(battleId);
    return sockets;
}

module.exports = { markPresent, markGone, isPresent, forgetPlayer };
