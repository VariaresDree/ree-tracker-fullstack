// What the server is in the middle of, so a restart can finish it first.
//
// Every deploy stops the old server. It used to exit at once, cutting off any
// save it was part-way through: the save's idempotency key stayed reserved, so
// each retry was refused as a duplicate for five minutes, until the hold ran
// out (middlewares/idempotency.js).

'use strict';

let running = 0;
let waiting = [];

/** Something has started. Returns the function to call when it ends (once counts). */
function startWork() {
    running += 1;
    let ended = false;
    return () => {
        if (ended) return;
        ended = true;
        running -= 1;
        if (running === 0) {
            for (const resolve of waiting) resolve(true);
            waiting = [];
        }
    };
}

/** Express middleware: a request counts until its response closes. */
function countRequest(req, res, next) {
    res.on('close', startWork());
    next();
}

/** Resolves true once nothing is running, or false after `timeoutMs`. */
function whenIdle(timeoutMs) {
    if (running === 0) return Promise.resolve(true);
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(false), timeoutMs);
        waiting.push((ok) => { clearTimeout(timer); resolve(ok); });
    });
}

module.exports = { startWork, countRequest, whenIdle };
