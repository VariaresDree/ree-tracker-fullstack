import { useEffect, useRef, useState, useCallback } from 'react';
import { auth } from '../config/firebaseDb';
import { confidenceField } from '../utils/confidence';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
const REJOIN_EVERY_MS = 5000;
const JOIN_RETRIES = 3;
// The server's message for a join that failed on its side, not a refusal.
const JOIN_FAILED = 'Failed to join battle';
const REMOVED = 'The host removed you from this battle.';

export function useBattleSocket(battleId) {
    const socketRef = useRef(null);
    const [connected, setConnected] = useState(false);
    // True once we've given up reaching the battle server (offline, no auth, or
    // no successful connect within the timeout). Lets the lobby show a clear
    // "can't reach the server" state instead of an infinite "Connecting…" spinner.
    // The battle this socket failed to reach, if any. Held with its id, so a
    // different battle starts clear without a reset in the effect.
    const [failedFor, setFailedFor] = useState(null);
    const connectionFailed = !!battleId && failedFor === battleId;
    // Bumped by reconnect() to open a new connection without reloading the page.
    const [attemptKey, setAttemptKey] = useState(0);
    const [participants, setParticipants] = useState([]);
    const [battleStatus, setBattleStatus] = useState(null);
    const [battleConfig, setBattleConfig] = useState(null);
    const [battleStarted, setBattleStarted] = useState(null);
    const [results, setResults] = useState(null);
    const [graded, setGraded] = useState(null);
    // This player's statistics and review are saved: a moment after the places.
    const [sittingSaved, setSittingSaved] = useState(false);
    const [answerKey, setAnswerKey] = useState(null);
    const [explanationKey, setExplanationKey] = useState(null);
    const [opponentProgress, setOpponentProgress] = useState(new Map());
    // The server's last refusal ("no longer accepting new players", "battle
    // is full", "not in progress"). It used to be logged to the console only,
    // so joining a battle that had already started showed "Waiting for
    // players" for good.
    const [error, setError] = useState(null);
    // The host removed this player from the lobby (live, or refused on a rejoin).
    const [removed, setRemoved] = useState(false);
    // A final submit the server hasn't acknowledged. One made while the socket
    // was down used to be dropped; it is resent once the server has us back in
    // the lobby, and the UI can say it is waiting to send.
    const pendingSubmitRef = useRef(null);
    const [submitPending, setSubmitPending] = useState(false);
    // When the running battle ends, on THIS device's clock: the server sends
    // its own clock with each update, so a phone whose clock is off still
    // counts down to the server's deadline. { endsAt, closesAt } (epoch ms).
    const [timing, setTiming] = useState(null);
    // The finished battle's rematch: { battleId, status, by: { userId,
    // displayName } }. Announced to the room when someone starts it
    // (`rematch-ready`), and carried in the results replayed to a player who
    // comes back later.
    const [rematch, setRematch] = useState(null);
    // A battle night's lobby, on this device's clock: { id, startsAt, goAt,
    // waitUntil, minPlayers }, only the id once it is over. `nightOff`: called
    // off, too few came.
    const [night, setNight] = useState(null);
    const [nightOff, setNightOff] = useState(false);

    useEffect(() => {
        if (!battleId) return;

        // Guards the async gap below: if the effect is torn down (unmount /
        // battleId change) during `getIdToken()`, we must NOT open a socket —
        // otherwise cleanup (which already ran) can't disconnect it, leaking a
        // phantom connection that keeps calling setState on the unmounted hook.
        let cancelled = false;
        // If we haven't connected within 10s (offline / server unreachable),
        // surface a failure state so the UI can offer a retry.
        let failTimer = setTimeout(() => { if (!cancelled) setFailedFor(battleId); }, 10000);
        let retryTimer = null;

        const connect = async () => {
            const user = auth.currentUser;
            if (!user) { clearTimeout(failTimer); if (!cancelled) setFailedFor(battleId); return; }

            // Loaded with the first battle: the mock board's setup uses this hook too.
            const [{ io }] = await Promise.all([import('socket.io-client'), user.getIdToken()]);
            if (cancelled) return; // torn down during the await — don't open a socket

            const socket = io(`${BACKEND_URL}/battle`, {
                // A function, so every reconnect sends a current token. A token
                // fixed at the first connect expired after an hour, the server
                // refused the reconnect, and only a reload got back in.
                auth: (cb) => {
                    (auth.currentUser || user).getIdToken()
                        .then((token) => cb({ token }), () => cb({}));
                },
                transports: ['websocket', 'polling']
            });

            socketRef.current = socket;

            // Self-heal (2026-11-15): players were shown "Disconnected" while in
            // the lobby, and left out at the start. When the server's list says
            // this player isn't here while this socket is up, or a join failed on
            // the server's side, join again: at most every 5 s, and a failed join
            // three times before saying so.
            let lastRejoinAt = 0;
            let joinRetries = 0;
            const rejoinIfLost = (list) => {
                const me = (list || []).find((p) => p.id === (auth.currentUser || user).uid);
                if (!me || me.connected !== false || me.finished || !socket.connected) return;
                if (Date.now() - lastRejoinAt < REJOIN_EVERY_MS) return;
                lastRejoinAt = Date.now();
                socket.emit('join-battle', { battleId });
            };

            socket.on('connect', () => {
                clearTimeout(failTimer);
                setFailedFor(null);
                setConnected(true);
                joinRetries = 0;
                socket.emit('join-battle', { battleId });
            });

            // Dropped after connecting: the same 10 s before saying so (the
            // timer used to arm only once, so a later drop spun forever).
            socket.on('disconnect', () => {
                setConnected(false);
                clearTimeout(failTimer);
                failTimer = setTimeout(() => { if (!cancelled && !socket.connected) setFailedFor(battleId); }, 10000);
            });

            socket.on('connect_error', () => {
                setConnected(false);
                // A refusal from the server (an expired token) stops socket.io's
                // own retries; try again shortly, with a fresh token.
                if (!socket.active && !cancelled) {
                    clearTimeout(retryTimer);
                    retryTimer = setTimeout(() => { if (!cancelled) socket.connect(); }, 3000);
                }
            });

            const takeTiming = (t) => {
                if (!t || !Number.isFinite(t.serverNow)) return;
                const skew = Date.now() - t.serverNow;
                setTiming({ endsAt: t.endsAt + skew, closesAt: t.closesAt + skew });
            };

            const takeNight = ({ serverNow, ...n }) => {
                const here = (t) => (t == null ? null : t + Date.now() - serverNow);
                setNight(serverNow ? { ...n, startsAt: here(n.startsAt), goAt: here(n.goAt), waitUntil: here(n.waitUntil) } : n);
            };
            socket.on('night-off', () => setNightOff(true));

            socket.on('lobby-update', (data) => {
                if (data.participants) setParticipants(data.participants);
                rejoinIfLost(data.participants);
                if (data.status) setBattleStatus(data.status);
                if (data.config) setBattleConfig(data);
                if (data.timing) takeTiming(data.timing);
                if (data.night) takeNight(data.night);
                setError(null);
                // Back in the lobby after a reconnect: send a submit that
                // hasn't been acknowledged (the server ignores a duplicate).
                if (pendingSubmitRef.current) socket.emit('battle-submit', { battleId, attempts: pendingSubmitRef.current });
            });

            socket.on('battle-started', (data) => {
                setBattleStarted(data);
                setBattleStatus('IN_PROGRESS');
                takeTiming(data);
            });

            socket.on('opponent-progress', (data) => {
                setOpponentProgress(prev => {
                    const next = new Map(prev);
                    next.set(data.id, data);
                    return next;
                });
            });

            socket.on('participant-finished', (data) => {
                setParticipants(prev =>
                    prev.map(p => p.id === data.id ? { ...p, finished: true, score: data.score, total: data.total } : p)
                );
            });

            // Server ack for OUR submission — authoritative score, no answer
            // key yet (opponents may still be playing).
            socket.on('battle-graded', (data) => {
                pendingSubmitRef.current = null;
                setSubmitPending(false);
                setGraded(data);
            });

            socket.on('sitting-saved', (data) => {
                if (data?.id === (auth.currentUser || user).uid) setSittingSaved(true);
            });

            socket.on('battle-complete', (data) => {
                setBattleStatus('COMPLETED');
                setResults(data.results);
                // Answer key + offline explanations revealed only once
                // everyone finished — feeds the post-battle review screen.
                if (data.answerKey) setAnswerKey(data.answerKey);
                if (data.explanationKey) setExplanationKey(data.explanationKey);
                if (data.rematch) setRematch(data.rematch);
            });

            socket.on('rematch-ready', (data) => {
                if (data?.battleId) setRematch({ battleId: data.battleId, status: 'WAITING', by: data.by || null });
            });

            socket.on('removed', (data) => {
                setRemoved(true);
                setParticipants([]);
                setError(data?.message || REMOVED);
            });

            socket.on('error', (data) => {
                // A join that failed on the server's side (a database blip) is
                // tried again; a refusal (full, already started) is final.
                if (data?.message === JOIN_FAILED && joinRetries < JOIN_RETRIES && socket.connected) {
                    joinRetries += 1;
                    clearTimeout(retryTimer);
                    retryTimer = setTimeout(() => { if (!cancelled && socket.connected) socket.emit('join-battle', { battleId }); }, 3000);
                    return;
                }
                if (data?.message === REMOVED) setRemoved(true);
                setError(data?.message || 'The battle server refused that.');
            });
        };

        connect().catch(() => { if (!cancelled) setFailedFor(battleId); });

        return () => {
            cancelled = true;
            clearTimeout(failTimer);
            clearTimeout(retryTimer);
            if (socketRef.current) {
                socketRef.current.disconnect();
                socketRef.current = null;
            }
        };
    }, [battleId, attemptKey]);

    /** Open a new connection (the "Try again" on the can't-connect screen). */
    const reconnect = useCallback(() => {
        setFailedFor(null);
        setAttemptKey((k) => k + 1);
    }, []);

    const startBattle = useCallback(() => {
        socketRef.current?.emit('start-battle', { battleId });
    }, [battleId]);

    // The host removes a player from the lobby, before the start.
    const removePlayer = useCallback((userId) => {
        socketRef.current?.emit('remove-player', { battleId, userId });
    }, [battleId]);

    // Live per-question answer — the server grades it against its own key
    // and broadcasts opponent progress itself. Replaces the old
    // client-computed `battle-progress` event (a score-forgery vector).
    const sendAnswer = useCallback((questionId, userAnswer, confidenceLevel = 'UNRATED', timeSpentMs = 0) => {
        socketRef.current?.emit('battle-answer', { battleId, questionId, userAnswer, ...confidenceField(confidenceLevel), timeSpentMs });
    }, [battleId]);

    // Ask again: the server answers a battle whose time is up by finishing it
    // and sending the results (used once the deadline has passed, in case the
    // server restarted and its own timer was lost).
    const rejoin = useCallback(() => {
        const socket = socketRef.current;
        if (socket?.connected) socket.emit('join-battle', { battleId });
        else socket?.connect?.();
    }, [battleId]);

    // Final submission carries only the attempts (for disconnect-gap
    // recovery); the server computes score/total/timing itself.
    const submitResult = useCallback((attempts = []) => {
        pendingSubmitRef.current = attempts;
        setSubmitPending(true);
        const socket = socketRef.current;
        if (socket?.connected) socket.emit('battle-submit', { battleId, attempts });
        // Otherwise it goes out with the next lobby-update after reconnecting.
    }, [battleId]);

    return {
        connected,
        connectionFailed,
        reconnect,
        participants,
        battleStatus,
        battleConfig,
        battleStarted,
        results,
        graded,
        sittingSaved,
        answerKey,
        explanationKey,
        opponentProgress: Array.from(opponentProgress.values()),
        error,
        removed,
        removePlayer,
        submitPending,
        timing,
        rematch,
        night,
        nightOff,
        rejoin,
        startBattle,
        sendAnswer,
        submitResult
    };
}
